/**
 * Cap-continuation regression tests for the agent-loop absolute safety cap.
 *
 * The bug being guarded: the 1000-round ABSOLUTE_SAFETY_CAP was a CLIFF — a
 * genuinely long task that needed more rounds died with
 *   "agent loop hit absolute safety cap (maxTurns=1000). Set a higher cap
 *    only if you have a real reason."
 * asking the USER to size a turn limit for a task they can't predict. The fix
 * turns the cap into a SEGMENT boundary:
 *
 *   1. lib/agent/loop.js throws a TYPED signal (code LOOP_CAP_ERROR_CODE,
 *      payload {turns, toolCalls, maxTurns}) with the transcript left in a
 *      perfectly valid state (last round's tool results all paired).
 *   2. src/commands/turn.js catches isLoopCapError, injects a continuation
 *      system message, and re-runs the loop with a fresh segment budget —
 *      zero user configuration. The continuation budget (default 8, env
 *      HK2_LOOP_CONTINUATION_LIMIT) bounds a non-converging task; 0 restores
 *      legacy fail-fast.
 *   3. Env overrides: HK2_MAX_TURNS (segment cap, 0 = uncapped), explicit
 *      maxTurns param wins over env, explicit 0 = uncapped.
 *
 * Same fakeLLM/fakeTools drivers as stuck_detection.test.js, so the whole
 * loop machinery (assistant push, tool exec, detection, cap check) runs for
 * real. The turn.js wiring assertions follow test/kb-priority-wiring.test.js's
 * source-check pattern (the full turn pipeline needs an LLM + KB + readline,
 * so we assert the wiring textually).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  runLoop, LOOP_CAP_ERROR_CODE, isLoopCapError,
  absoluteSafetyCap, loopContinuationLimit, buildCapContinuationText,
} from '../lib/agent/loop.js';

const here = path.dirname(fileURLToPath(import.meta.url));

/* ── shared drivers ──────────────────────────────────────────────────── */

/**
 * Fake LLM whose stream() replays a script of assistant turns. Each entry:
 * a string (plain text turn → loop returns) or an array of tool_calls
 * [{ name, arguments }] for that round. Identical to stuck_detection's.
 */
function fakeLLM(script) {
  let i = 0;
  return {
    stream(messages) {
      if (i >= script.length) throw new Error('fakeLLM script exhausted — loop ran past the scripted rounds');
      const step = script[i];
      i++;
      let queue = [];
      let text = '';
      if (Array.isArray(step)) {
        queue = step.map((c, k) => ({ type: 'tool_call', id: `call_${i}_${k}`, name: c.name, arguments: c.arguments }));
      } else {
        text = String(step);
      }
      const self = {
        async *[Symbol.asyncIterator]() {
          if (text) yield { type: 'delta', text };
          for (const q of queue) yield q;
        },
      };
      return self;
    },
  };
}

/** Registry of fake tools; each entry: name → fn(args) → result object. */
function fakeTools(registry) {
  return Object.entries(registry).map(([name, fn]) => ({
    name,
    description: name,
    parameters: { type: 'object', properties: {} },
    execute: async (args) => fn(args),
  }));
}

/** N identical single-call rounds, then a scripted escape + final text. */
function identicalRounds(n, call) {
  return Array.from({ length: n }, () => [{ ...call }]);
}

/** Preserve an env var across a test body; restore in all paths. */
async function withEnv(entries, fn) {
  const saved = new Map();
  for (const [k, v] of Object.entries(entries)) {
    saved.set(k, process.env[k]);
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    await fn();
  } finally {
    for (const [k, v] of saved) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

/* ── env parsing contracts ───────────────────────────────────────────── */

test('absoluteSafetyCap: unset/invalid → 1000; explicit 0 → uncapped; positive → override', async () => {
  await withEnv({ HK2_MAX_TURNS: undefined }, async () => {
    assert.equal(absoluteSafetyCap(), 1000);
  });
  await withEnv({ HK2_MAX_TURNS: '' }, async () => {
    assert.equal(absoluteSafetyCap(), 1000);
  });
  await withEnv({ HK2_MAX_TURNS: 'abc' }, async () => {
    assert.equal(absoluteSafetyCap(), 1000);
  });
  await withEnv({ HK2_MAX_TURNS: '-5' }, async () => {
    assert.equal(absoluteSafetyCap(), 1000);
  });
  await withEnv({ HK2_MAX_TURNS: '0' }, async () => {
    assert.equal(absoluteSafetyCap(), 0);
  });
  await withEnv({ HK2_MAX_TURNS: '2500' }, async () => {
    assert.equal(absoluteSafetyCap(), 2500);
  });
});

test('loopContinuationLimit: unset/invalid → 8; explicit 0 → legacy fail-fast; positive → override', async () => {
  await withEnv({ HK2_LOOP_CONTINUATION_LIMIT: undefined }, async () => {
    assert.equal(loopContinuationLimit(), 8);
  });
  await withEnv({ HK2_LOOP_CONTINUATION_LIMIT: '' }, async () => {
    assert.equal(loopContinuationLimit(), 8);
  });
  await withEnv({ HK2_LOOP_CONTINUATION_LIMIT: 'nope' }, async () => {
    assert.equal(loopContinuationLimit(), 8);
  });
  await withEnv({ HK2_LOOP_CONTINUATION_LIMIT: '-1' }, async () => {
    assert.equal(loopContinuationLimit(), 8);
  });
  await withEnv({ HK2_LOOP_CONTINUATION_LIMIT: '0' }, async () => {
    assert.equal(loopContinuationLimit(), 0);
  });
  await withEnv({ HK2_LOOP_CONTINUATION_LIMIT: '25' }, async () => {
    assert.equal(loopContinuationLimit(), 25);
  });
});

/* ── typed cap error + transcript validity ───────────────────────────── */

test('runLoop at the segment cap throws a TYPED error with payload, transcript pairing intact', async () => {
  await withEnv({ HK2_MAX_TURNS: '10', HK2_STUCK_NUDGE_LIMIT: undefined }, async () => {
    const call = { name: 'probe', arguments: '{"i":1}' };
    // Every round has a DIFFERENT fingerprint (i increments) so the stuck
    // detector never fires — this is a HEALTHY long task, not a stuck one.
    let i = 0;
    const tools = fakeTools({ probe: () => ({ content: `round ${++i}` }) });
    const llm = fakeLLM(identicalRounds(12, call).concat(['unreachable']));
    const messages = [{ role: 'user', content: 'long task' }];
    await assert.rejects(
      () => runLoop({ llm, messages, tools }),
      (err) => {
        assert.ok(isLoopCapError(err), 'cap error must be typed');
        assert.equal(err.code, LOOP_CAP_ERROR_CODE);
        assert.equal(err.maxTurns, 10);
        assert.equal(err.turns, 10, 'segment cap of 10 stops the loop at 10 turns');
        assert.equal(err.toolCalls, 10);
        assert.match(err.message, /absolute safety cap \(maxTurns=10\)/);
        return true;
      },
    );
    // Transcript validity — THE continuation precondition: the last message
    // must be a paired tool result, no dangling assistant tool_use.
    const last = messages.at(-1);
    assert.equal(last.role, 'tool');
    assert.ok(last.tool_call_id, 'tool result carries its pairing id');
    const assistantsWithCalls = messages.filter((m) => m.role === 'assistant' && m.tool_calls?.length);
    const toolResults = messages.filter((m) => m.role === 'tool');
    assert.equal(assistantsWithCalls.length, toolResults.length, 'every tool_use has its tool_result');
  });
});

test('isLoopCapError rejects plain errors (stuck abort, provider errors, aborts)', () => {
  assert.equal(isLoopCapError(new Error('agent stuck: 3 repeated identical...')), false);
  assert.equal(isLoopCapError(new Error('aborted')), false);
  assert.equal(isLoopCapError(new Error('Anthropic 400: prompt is too long')), false);
  assert.equal(isLoopCapError(null), false);
  assert.equal(isLoopCapError({ code: 'OTHER' }), false);
});

/* ── uncapped encodings ──────────────────────────────────────────────── */

test('env HK2_MAX_TURNS=0 uncaps the loop — a healthy long task runs to completion', async () => {
  await withEnv({ HK2_MAX_TURNS: '0', HK2_STUCK_NUDGE_LIMIT: undefined }, async () => {
    const call = { name: 'probe', arguments: '{"i":1}' };
    let i = 0;
    const tools = fakeTools({ probe: () => ({ content: `round ${++i}` }) });
    // 12 tool rounds + 1 final text turn — the loop must run ALL of them.
    const llm = fakeLLM(identicalRounds(12, call).concat(['all done']));
    const res = await runLoop({ llm, messages: [{ role: 'user', content: 'go' }], tools });
    assert.equal(res.turns, 13);
    assert.equal(res.toolCalls, 12);
    assert.ok(String(res.lastText).includes('all done'));
  });
});

test('explicit maxTurns=0 also uncaps (test convenience); explicit maxTurns wins over the env var', async () => {
  await withEnv({ HK2_MAX_TURNS: '3' }, async () => {
    const call = { name: 'probe', arguments: '{"i":1}' };
    let i = 0;
    const tools = fakeTools({ probe: () => ({ content: `round ${++i}` }) });
    // env says cap 3, explicit 0 says uncapped → 5 rounds must all run.
    const llm = fakeLLM(identicalRounds(5, call).concat(['done']));
    const res = await runLoop({ llm, messages: [{ role: 'user', content: 'go' }], tools, maxTurns: 0 });
    assert.equal(res.toolCalls, 5);
  });
});

/* ── continuation message builder ────────────────────────────────────── */

test('buildCapContinuationText: segment facts, no-restart directive, progressive convergence pressure', () => {
  const first = buildCapContinuationText({ totalTurns: 1000, toolCalls: 940, maxTurns: 1000, contNo: 1, contLimit: 8 });
  assert.match(first, /1000-round segment limit/);
  assert.match(first, /1000 rounds and 940 tool calls/);
  assert.match(first, /segment boundary, not an error/);
  assert.match(first, /Continue EXACTLY where you left off/);
  assert.match(first, /Do NOT restart the task/);
  assert.ok(!/FINAL/.test(first), 'first continuation is gentle');
  assert.ok(!/batched actions/.test(first), 'pressure starts at cont 2');

  const mid = buildCapContinuationText({ totalTurns: 3000, toolCalls: 2800, maxTurns: 1000, contNo: 3, contLimit: 8 });
  assert.match(mid, /decisive, batched actions/i);
  assert.ok(!/FINAL/.test(mid));

  const last = buildCapContinuationText({ totalTurns: 8000, toolCalls: 7500, maxTurns: 1000, contNo: 8, contLimit: 8 });
  assert.match(last, /FINAL automatic continuation \(8\/8\)/);
  assert.match(last, /non-converging/);
  assert.match(last, /Drive the task to completion now/);
});

/* ── turn.js wiring (source-level assertions) ────────────────────────── */

const TURN_SRC = () => fs.readFileSync(path.join(here, '..', 'src', 'commands', 'turn.js'), 'utf8');

test('turn.js catches the typed cap signal BEFORE the overflow branch and re-runs the loop', () => {
  const src = TURN_SRC();
  const capBranch = src.indexOf('if (isLoopCapError(loopErr))');
  const overflowBranch = src.indexOf('isContextTooLongError(loopErr)');
  assert.ok(capBranch >= 0, 'cap branch exists');
  assert.ok(overflowBranch >= 0, 'overflow branch still exists');
  assert.ok(capBranch < overflowBranch, 'cap continuation is checked first (a typed cap error is not a provider 400)');

  // Zero-configuration by default: the continuation limit is resolved from
  // the shared helper, not hardcoded per call site.
  assert.ok(src.includes('loopContinuationLimit()'), 'continuation budget resolved via loopContinuationLimit()');
  // The injected guidance reuses the exported builder (same message the
  // unit tests above pin down).
  assert.ok(src.includes('buildCapContinuationText('), 'continuation message built via buildCapContinuationText()');
  // Transcript audit + visible notice.
  assert.ok(src.includes("logMeta('loop-cap-continuation'"), 'continuations are audited in the transcript');
  // Result aggregation across segments (turns/toolCalls reflect the WHOLE task).
  assert.match(src, /turns: result\.turns \+ capTotalTurns/);
  assert.match(src, /toolCalls: result\.toolCalls \+ capTotalToolCalls/);
  // No `maxTurns:` argument smuggled into the production runLoop call — the
  // loop runs with the segment cap by default, continuation handled here.
  const loopCall = src.slice(src.indexOf('result = await runLoop({'), src.indexOf('break; // task finished normally'));
  assert.ok(!/maxTurns\s*:/.test(loopCall), 'production runLoop call leaves maxTurns to the default (env/config)');
});

test('turn.js budget-exhausted message reports segments and total rounds — never asks the user to set a higher cap', () => {
  const src = TURN_SRC();
  assert.ok(src.includes('capContinuations >= CAP_CONTINUATION_LIMIT'), 'budget check exists');
  assert.match(src, /did not converge within the continuation budget/);
  // The OLD unfriendly cliff text must not be the surfaced message anymore:
  // the only place it lives is inside lib/agent/loop.js's typed signal.
  assert.ok(!/Set a higher cap only if you have a real reason/.test(src));
});

test('loop.js doc header documents the env knobs so future readers know they exist', () => {
  const src = fs.readFileSync(path.join(here, '..', 'lib', 'agent', 'loop.js'), 'utf8');
  assert.match(src, /HK2_MAX_TURNS/);
  assert.match(src, /HK2_LOOP_CONTINUATION_LIMIT/);
  assert.match(src, /CAP CONTINUATION/);
});
