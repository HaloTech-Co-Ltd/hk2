# 环境变量

[English](../../en/reference/environment-variables.md) | 简体中文

这是 hk2 专有环境变量的完整清单，由全代码范围的 `process.env` 搜索重新生成——
而非照搬旧文档。默认值来自解析代码。新增或修改变量时，请重新执行搜索并
同步更新中英文两个版本。hk2 遵从的标准终端变量在文末单独列出。

约定：`HK2_ENABLE_*` 功能开关经 `envFlag()` 解析——`1`、`yes`、`true`、`on`（不区分大小写）为开；其余任何值（含 `0`/`no`/`false`/`off`/未识别字符串）为关。另外，`HK2_NO_COLOR`、`HK2_ASCII` 与 `NO_COLOR` 按非空值判断：任意非空值（即使为 `0`）都会激活相应覆盖行为（关闭颜色或强制 ASCII）；空字符串无效果，未设置则使用默认值。数值类变量的解析规则各不相同——LLM 超时 / 重试 / 并行度
变量把未设置 / 空 / 非法 / 负数视为“使用默认值”（超时类显式 `0` 表示
“不设超时”，重试类表示“仅尝试一次”）；`HK2_AUTOCOMPACT_PCTUSED` 这类
阈值变量则按各自范围钳制。每个条目都写明自己的解析规则。

## 路径与安装

| 变量 | 用途 | 默认值 | 说明 |
|---|---|---|---|
| `HK2_HOME` | 配置 / 数据主目录 | `~/.hk2` | 存放 models.json、projects.json、sessions/、logs/；仅当未设置 `HK2_KB_DIR` 时，知识库才位于 `HK2_HOME/kb/` |
| `HK2_KB_DIR` | 知识库根目录覆盖 | `$HK2_HOME/kb` | 注意：旧版 `--mode` 命令按默认 `$HK2_HOME/kb` 路径检测当前项目知识库——自定义 `HK2_KB_DIR` 时，该自动检测可能找不到真实 KB 而回退到 `default`；此时请显式设置 `HK2_KB_NAME` |
| `HK2_KB_NAME` | 旧版 `--mode` 命令使用的知识库名。解析顺序：先取非空的 `HK2_KB_NAME`；否则，若共享当前项目的知识库目录已有 `meta.json`，则使用其 UUID；否则使用字面量 `default` | 非空值 / 项目 UUID / `default` | |
| `HK2_PREFIX` | `install.sh` 放置符号链接的安装前缀 | `/usr/local` | 仅 install.sh |
| `HK2_INSTALL_DIR` | `install.sh` 自包含源码副本位置 | `~/.hk2` | 仅 install.sh |
| `HK2_PROJECT_SOURCE` | 工具沙箱使用的项目源码根目录 | - | 交互模式下自动设置 |
| `HK2_PROJECT_ID` | 用于定位项目级权限文件的项目 ID | - | 交互模式下自动设置；缺省时按 source 路径反查 `projects.json` |

## UI 与显示

| 变量 | 用途 | 默认值 | 说明 |
|---|---|---|---|
| `HK2_UI` | 交互前端：`tui` 或 `repl` | `repl` | `--tui` / `--repl` 参数优先 |
| `HK2_TUI_STREAM` | TUI 绘制输出所用的流；设为 `stdout` 即翻转默认值 | `stderr` | TTY 能力检测跟随该流 |
| `HK2_WELCOME` | TUI 欢迎卡级别：`full` / `compact` / `auto` | `auto` | `auto`：首次启动显示完整版；再次使用的用户或屏幕少于 30 行时显示紧凑版。完整模式需 ≥88 列；更窄时自动降级 |
| `HK2_REPL_HINTS` | `0` 禁用 REPL 的实时斜杠补全提示 | 开 | 恢复为无提示的普通提示符 |
| `HK2_HIDE_THINKING` | `1`（默认）：`✎ thinking` 窗口最多渲染 9 行，TUI 思考过程折叠为 `Thought for Ns`；`0`：完整流式显示 | `1` | |
| `HK2_NO_COLOR` | 设为**任意非空值**即禁用 ANSI 颜色——`HK2_NO_COLOR=0` 依然禁用（字符串 “0” 非空）；空值或未设置仅移除该覆盖，其他颜色规则仍会生效。标准 `NO_COLOR` 同样按非空值语义遵从 | 未设置 |
| `HK2_ASCII` | 设为**任意非空值**即强制使用 ASCII 字符渲染制表符/边框线、加载动画和图标（`0` 依然启用——字符串 “0” 非空；空值或未设置会取消覆盖） | 未设置 | 适用于非 UTF-8 终端 |

## LLM 请求、超时与重试

| 变量 | 用途 | 默认值 | 说明 |
|---|---|---|---|
| `HK2_LLMAPI_TIMEOUT_MS` | 所有 LLM API 请求（流式与非流式）的默认超时（毫秒） | `3600000`（3600 秒） | 优先级：单次调用 `opts.timeoutMs` > 每模型 `config.timeout` > 本环境变量。当本环境变量实际生效时，显式 `0` = 不设超时（不启动中止定时器——计划 / 代码审查依赖此行为）。未设置 / 非法 / 负数回退默认值 |
| `HK2_LLMAPI_TIMEOUT_MS_SIMPLE` | 轻量单次 LLM 阶段的超时（毫秒）：查询改写与请求清晰度评估（轮次开始的两趟调用与 `kb_search` 的内联改写） | `300000`（300 秒） | 由 `lib/llm/timeout.js` 的 `llmApiTimeoutMsSimple()` 解析；单次调用传入 `opts.timeoutMs` 仍优先。当本环境变量实际生效时，显式 `0` = 不设超时。此前硬编码为 15000ms |
| `HK2_LLMAPI_NUMOFRETRIES` | 暂态 LLM 故障（网络错误、HTTP 408/429/5xx、请求超时）的最大连续重试次数；指数退避从 1s 起、封顶 30s；尝试间发出 `{type:'retry'}` 事件。确定性 4xx 与用户中止不重试。显式 `0` = 仅尝试一次 | `10` | |
| `HK2_LLM_RETRY_UNKNOWN_POST` | 结果不确定的失败（请求发出后的传输层错误——连接重置、读 / 写阶段超时，以及 HTTP 500/502/503/504；反向代理可能在上游已执行后才返回）默认重试；设 `0` 可显式关闭（担心重复请求 / 重复计费时使用——提供商不提供幂等键）。连接建立失败（拒绝连接、DNS 错误、连接超时；错误消息显示为 `(CODE)` 或 `(CODE/connect)`）以及 HTTP 408/429 属于结果安全类，始终重试。重试次数受 `HK2_LLMAPI_NUMOFRETRIES` 约束 | `1` | |

### 重试可见文本边界

每次重试只重启当前 LLM 调用。失败尝试的正文增量、推理缓冲区与尚未执行的
工具调用会被丢弃。此前成功的工具轮次以独立 assistant/tool 消息保留在会话记录
和恢复后的对话中。`session.lastAnswer` 与代码审查只使用清理后的、未携带工具
调用而结束循环的最后一个 assistant 回合，不会拼接之前工具轮次的文本。用量
统计仍可能保留不同 attempt 的峰值；其统计口径未明确规定为“仅计最终一次
尝试”或“按计费总量统计”。

## 请求处理流程（评估、改写、快速通道）

| 变量 | 用途 | 默认值 | 说明 |
|---|---|---|---|
| `HK2_ENABLE_QUERYREWRITE` | `1`：BM25 检索前先用 LLM 将有实质内容的查询改写为英文函数名和关键词（轮次开始；快速通道后续输入跳过整个预处理流程）。`kb_search` 工具仅在有可用 LLM 且未传 `skip_rewrite=true` 时才内联改写 | `1` | 是评估与快速通道的前提 |
| `HK2_ENABLE_REQUEST_ASSESS` | `1`（且改写开启）：在第一次查询改写**和**知识库检索之后，LLM 判断请求是否清晰——让评估模型能够看到已检索到的项目上下文；不清晰的请求弹出编号澄清菜单，选定答案驱动第二次改写 + 检索。结合会话摘要判断以免误判后续输入；仅交互式 TTY；仅一轮且有上限；尽力而为。调用始终使用 `enableReasoning:true`，但提供商不一定返回独立 reasoning 流。判定字段记入会话记录的 `assess` 元数据 | `1` | 超时使用 `HK2_LLMAPI_TIMEOUT_MS_SIMPLE` |
| `HK2_ASSESS_MIN_CONFIDENCE` | 置信度阈值（0.0–1.0），低于该值的“不清晰”结论按清晰处理 | `0.8` | 误触发菜单的代价高于让主智能体内联追问 |
| `HK2_ENABLE_FOLLOWUP_FASTLANE` | `1`（且改写开启）：确定为会话性后续输入的内容（继续指令、纯确认词、刚显示菜单时用于选择的纯数字、有活跃计划时的推进指令）跳过整个预处理流程，直接进入智能体循环 | `1` | 设 `0` 恢复完整处理流程以便 A/B 对比 |
| `HK2_ENABLE_CONTINUATION_UPGRADE` | 仅为未被 tier 1 识别的输入启用 tier-2 continuation upgrade。使用 `envFlag()`（仅 `1`/`yes`/`true`/`on` 生效）；依赖请求评估实际运行，因此关闭 / 跳过评估或查询改写时不会升级 | `1` | assessor 的 followup 结论还必须达到置信度阈值并找到可被后续输入指代的先前对象（活跃 plan、`lastTask` 或此前对话） |
| `HK2_CONTINUATION_UPGRADE_MIN_CONFIDENCE` | tier-2 continuation upgrade 的最小评估置信度；使用 `parseFloat()` 并钳制到 `0–1` | `0.6` | 非数字回退到 `0.6`；没有活跃 plan、`lastTask` 或会话上下文时不会升级 |
| `HK2_ENABLE_PHASEMODEL_FALLBACK` | `rewrite-query` 或 `request-assess` 阶段模型已成功解析、但实际调用失败时：`1` 警告并用会话模型重跑；`0` 警告并跳过。审查阶段始终跳过（绝不替换审查者）。失效的模型引用若解析为 `null`，则不发出警告，直接使用会话模型；解析异常则警告并使用会话模型 | `1` | |

## 智能体循环

| 变量 | 用途 | 默认值 | 说明 |
|---|---|---|---|
| `HK2_STUCK_NUDGE_LIMIT` | 智能体循环卡死检测器的纠正预算：同一工具调用签名且结果完全相同的轮次连续出现 4 次时，注入递进式纠正性 system 提示（诊断根因 / 改为单次更长等待 / 停止等待直接作答）并重置重复窗口。预算**按签名累计**：短暂换成别的调用又落回同一重复调用时，纠正提示会递进而非从 1 重新开始（修复在"1/10"上无限振荡的缺陷）；仅当同一签名累计忽略这么多次纠正仍未跳出循环时才会中止。债务在该签名连续 24 轮不再出现后衰减。由 `lib/agent/loop.js` 的 `stuckNudgeLimit()` 解析 | `10` | 显式 `0` 恢复旧的立即中止行为（首次触发即中止）。未设置 / 非法 / 负数回退默认值 |
| `HK2_MAX_TURNS` | 智能体循环的**分段**轮次上限。触到它不再终止任务：循环抛出类型化信号，回合管线自动以全新分段预算重跑（长任务不中断地继续）。由 `lib/agent/loop.js` 的 `absoluteSafetyCap()` 解析 | `1000` | 显式 `0` 完全解除上限。仅为可选调优旋钮——普通长任务无需设置 |
| `HK2_LOOP_CONTINUATION_LIMIT` | 单个任务可用的自动续跑次数（每次注入带递进收敛压力的续跑提示）。预算耗尽时任务停止并报告为不收敛，而非无限循环。由 `lib/agent/loop.js` 的 `loopContinuationLimit()` 解析 | `8` | 显式 `0` 恢复旧的立即终止悬崖。未设置 / 非法 / 负数回退默认值 |

## 计划审查与代码审查

| 变量 | 用途 | 默认值 | 说明 |
|---|---|---|---|
| `HK2_ENABLE_PLANREVIEW` | `1`：用户确认计划后、执行开始前，LLM 对该计划进行复审（需求清单、逐点覆盖、顺序、可行性、风险）；问题逐一确认；无法解析判定 = UNKNOWN。仅交互式 TTY；尽力而为 | `0` | |
| `HK2_ENABLE_CODEREVIEW` | `1`：本轮确认了计划或开始时正在继续计划，且智能体正常返回时，收尾可能清除面板并触发对 diff、变更文件与最终摘要的代码审查；普通的计划中提问也可能触发。问题逐条列出；无法解析的结论 = UNKNOWN。仅交互式 TTY；尽力而为 | `0` | |

## 知识库构建与学习

| 变量 | 用途 | 默认值 | 说明 |
|---|---|---|---|
| `HK2_KB_CHECKPOINT_INTERVAL` | 检查点间隔输入。交互式 `/kb init` 对 `parseInt(value, 10)` 的结果套用 `|| 100`；直接 indexer 调用则把解析值原样传入，因此不同入口的执行频率不同。详见下方详细表格。 | `100` | 单次运行可用 `--checkpoint-interval=N` / `--no-checkpoint` |
| `HK2_INDEX_PARALLEL` | 知识库解析池并行度。只有严格的正整数字符串（`1`、`4`、`+8`）生效；未设置、空串、`0`、负数、非法值、小数（`1.5`）和科学计数法（`1e3`）走自动：`availableParallelism()`，再 `cpus().length`，最后 4 | `自动（availableParallelism() → cpus().length → 4）` | |
| `HK2_PLAN_TIMEOUT_MS` | `/kb knowledge learn` 阶段 1 规划超时（毫秒）。按 `parseInt(value) \|\| 300000` 解析：`0` 与非法值都会回到默认值（与 LLM 超时不同，这**不是** “0 = 禁用” 变量） | `300000` | 单次运行可用 `--plan-timeout-ms=N` |
| `HK2_ENABLE_AUTOUPDATEKB` | `1`：当某轮智能体回退到 bash 搜索源文件时，轮末静默执行增量 `/kb update`。该更新重建派生索引，**并同步解析器管理的 `doc:<relpath>` Eden 条目**（见 `/kb update`） | `0` | 否则提示 y/N |
| `HK2_ENABLE_AUTO_LEARN` | `1`：轮末抽取的知识条目静默写入 Eden。Holy 无论此标志如何始终提示 y/N | `0` | |
| `HK2_KB_LEARN_COOLDOWN_MIN` | 正数分钟：若本会话任务的知识捕获已在该窗口内处理过（智能体保存、已回答的提案或模型跳过），则跳过轮末 `[kb learn]` 询问。锚点经 `--resume` 恢复。智能体本轮通过 `kb_save_knowledge` 保存时始终跳过询问 | `0`（关闭） | |
| `HK2_KB_LEARN_VALIDATE` | `1`：学习条目在写入磁盘前对照现有知识库校验（预筛 + 一次语义判定）——重复跳过、相近合并、冲突裁决（Holy 交由用户）。尽力而为 | `1` | |

### 按入口解析检查点

不同入口处理检查点间隔的方式不同。下表列出各入口的有效值或执行频率：

| 入口 | 输入 | 有效间隔 |
|---|---|---|
| 交互式 `/kb init` 环境变量 | 未设置 / 空值 / `0` / 非法 | `100` |
| 交互式 `/kb init` 环境变量 | 正整数 `N` | `N` |
| 交互式 `/kb init` 环境变量 | 负数 | 负数；几乎每处理一个文件就保存一次 |
| 显式 flag | `--checkpoint-interval=0` | `0`；几乎每处理一个文件就保存一次 |
| 显式 flag | 非法值或裸 flag | `NaN`；几乎每处理一个文件就保存一次 |
| 显式 flag | `--checkpoint-interval=` | 回退到环境变量/默认值 |
| 交互式禁用 | `--no-checkpoint` | 禁用 |
| 直接 `buildIndex()` 环境变量 | `0`、负数或非法 | 原样传入；几乎每处理一个文件就保存一次 |

交互式 `/kb init` 对 `parseInt(value, 10)` 的结果套用 `|| 100`；直接 indexer 调用不套用。
直接调用没有等价的环境变量禁用值；禁用请使用 `/kb init --no-checkpoint`。

## 压缩

| 变量 | 用途 | 默认值 | 说明 |
|---|---|---|---|
| `HK2_ENABLE_AUTOCOMPACT` | `1`（默认开启）：轮次开始时，若上下文使用率达到阈值则压缩。最近 4 条 user/assistant **消息**原样保留（不是 4 个完整轮次），更早的由 LLM 总结为一条 system 消息；朴素截断回退只拼接并按长度截断较早的消息，不做语义总结。阈值检查仅在轮次边界运行。另有任务中错误恢复：若提供商因上下文过长而拒绝请求，系统会立即压缩对话、注入恢复上下文并重新运行智能体循环（每轮最多两次）；其他错误不会走此路径。经 `/remember` 或 `remember` 工具显式保存的事实必然免受压缩；用于保护开头陈述事实的压缩时抽取与首尾摘要输入则属于**尽力而为** | `1` | |
| `HK2_AUTOCOMPACT_PCTUSED` | 上下文使用率触发阈值（1–100） | `90` | |

## 首启导入

| 变量 | 用途 | 默认值 | 说明 |
|---|---|---|---|
| `HK2_AUTOIMPORT_CLAUDE` | `0`、`no`、`false` 或 `off`（不区分大小写）禁用首次启动时从 Claude Code 的 `~/.claude/settings.json` 导入模型（仅 TUI）；其他值（包括空值 / 未设置）保持导入开启 | 开 | 仅填充缺失项；绝不覆盖已有默认 |

## 调试与兼容性

| 变量 | 用途 | 默认值 | 说明 |
|---|---|---|---|
| `HK2_DEBUG` | 打印错误堆栈（致命错误、斜杠命令错误） | - | |

## 提供商 API 密钥

| 变量 | 用途 | 默认值 | 说明 |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | 进程环境变量：模型注册表文件首次创建时预置（初始化）一个 `anthropic` 提供商（之后的启动不再扫描） | - | Claude Code 导入读取的是 `~/.claude/settings.json` 中的同名字段——另一条来源（见下文） |
| `OPENAI_API_KEY` | 进程环境变量：模型注册表文件首次创建时预置（初始化）一个 `openai` 提供商 | - | |

## 遵从的标准终端环境变量

这些并非 hk2 专有；hk2 按终端工具的惯例读取它们：

| 变量 | 用途 |
|---|---|
| `NO_COLOR` | 非空时禁用 ANSI 颜色（效果同 `HK2_NO_COLOR=1`）；空值 / 未设置无效果 |
| `TERM` | 颜色模式与 TUI 能力检测：`dumb` 禁用颜色并阻止 TUI；`linux` 或空值选择 ANSI 256 色；其他 TERM（含 `xterm-256color`）回退到真彩色。`xterm-256color` 另作为 Windows UTF-8 推断信号 |
| `COLORTERM` | 真彩色检测（`truecolor` / `24bit` → 24 位颜色模式） |
| `WT_SESSION` | Windows Terminal 检测：真彩色推断 + Windows UTF-8 能力推断 |
| `TERM_PROGRAM` | `vscode` 参与 Windows UTF-8 能力推断（不用于真彩色判定） |
| `LC_ALL` / `LC_CTYPE` / `LANG` | UTF-8 区域检测（字形与 ASCII 回退渲染） |

## 从 Claude Code settings 首次导入时读取的环境变量

TUI 首次启动导入从 `~/.claude/settings.json` 的 `env` 对象读取以下键——
**不是** hk2 进程环境变量：

- `ANTHROPIC_BASE_URL`
- `ANTHROPIC_AUTH_TOKEN`
- `ANTHROPIC_API_KEY`
- `ANTHROPIC_DEFAULT_SONNET_MODEL` / `ANTHROPIC_DEFAULT_OPUS_MODEL` / `ANTHROPIC_DEFAULT_HAIKU_MODEL`
- `ANTHROPIC_MODEL`

进程级 `ANTHROPIC_API_KEY` 通过另一条路径为注册表提供初始值（首次创建时）；
settings 文件中的同名键只供导入使用。

## 相关文档

- [智能体工作流](../concepts/agent-workflow.md)——各流程开关作用在哪里
- [配置](configuration.md)——这些变量指向的文件
- [问题排查](../guides/troubleshooting.md)——超时与重试诊断
