# 模型、项目与会话

[English](../../en/guides/models-projects-and-sessions.md) | 简体中文

本指南讲解构成一次 hk2 会话的三类数据：多提供商模型注册表
（`models.json`）、项目注册表（`projects.json`）与会话记录，以及阶段模型、
Claude Code 首启导入与 MCP 服务器。完整参数参考见
[斜杠命令](../reference/slash-commands.md)；文件布局见[配置](../reference/configuration.md)。

## 提供商与模型

**提供商（provider）**是一个端点：一种 API 方言（`openai` 或
`anthropic`）、一个 base URL 和一个 API 密钥。**模型（model）**是提供商
下的一个条目，拥有独立的调优参数。引用一律使用 `<provider>/<model-id>`
形式，如 `local/mymodel`。

- hk2 支持两种 API 方言：OpenAI 兼容的 chat-completions 协议
  （`--api=openai`，自建网关的常见选择）与 Anthropic messages 协议
  （`--api=anthropic`）。
- 一次安装可管理多个提供商与模型。

### `id` 与 `name`

每个模型有 `id` 和 `name`：

- `id`——`provider/id` 引用中的标识键；可携带末尾方括号形式的上下文窗口
  提示（如 `[1m]`）。
- `name`——实际**发送到 API 请求体**的模型代码（请求中的 `model` 字段）。
  请设为提供商期望的精确字符串（如 `mymodel`，而非 `MY MODEL`）。

将提示后缀保留在 `id` 上，`name` 只填写提供商要求的模型名称，可避免部分网关拒绝
`mymodel[1m]` 之类的 `model` 值而报“模型代码不存在”错误。`/model set
--id=NEW_ID` 只重命名引用键——发送给提供商的 `name` 不受影响。

### 默认模型解析顺序

1. **会话模型**——`/model use <ref>`（仅当前会话，不持久化）
2. **项目默认**——`/model set-default current <ref>`（覆盖该项目的全局
   默认；`--clear` 清除）
3. **全局默认**——`/model set-default <ref>`（持久化在 `models.json`）

## 配置模型

```text
/model add local mymodel --api=openai --base-url=http://localhost:8000/v1 --api-key=sk-example --context-window=128000
/model set-default local/mymodel
/model list
/model show
```

常用参数（完整列表见[斜杠命令](../reference/slash-commands.md)）：

| 参数 | 含义 |
|---|---|
| `--api=openai\|anthropic` | 提供商 API 方言（提供商级） |
| `--base-url=URL` | API 端点 base URL（提供商级）；以 `/chat/completions`（openai）或 `/messages`（anthropic）结尾的 URL 会作为完整端点原样使用 |
| `--api-key=KEY` | API 密钥（提供商级） |
| `--name=NAME` | 实际发送到 API 请求中的模型代码 |
| `--reasoning=on\|off` | 开启 / 关闭推理 |
| `--context-window=N` | 上下文窗口大小（token 数） |
| `--max-tokens=N` | 最大输出 token 数 |
| `--temperature=N` | 采样温度 |
| `--model-type=TYPE` | 模型家族（`/model types` 列出全部取值） |
| `--model-options=JSON` | 模型专属选项，如 `'{"enable_thinking":true}'`；anthropic 方言模型可透传官方 Messages API 参数（`stop_sequences`、`tool_choice`、`cache_control`、`service_tier` 等）到请求体 |
| `--built-in-tools=on\|off` | 服务端内建工具声明（anthropic 方言）；默认 `on`——官方 ToolUnion 工具类型（网页搜索/抓取、代码执行等）在每个 `/v1/messages` 请求体中通告。`off` 按模型关闭；`--model-options` 的 `tools` 仍作为未来/未知变体与按家族版本覆盖的逃生舱 |
| `--multimodal=on\|off` | 多模态输入（默认 `off`）；`on` 后可附图片 / 视频 / 语音——见[多模态输入](#多模态输入) |

`--model-type` 声明模型家族，hk2 据此应用家族专属行为。声明了特性的类型会
校验 `--model-options` 取值——例如 `--model-type=glm-5.4`（与 glm-5.3、
`glm-5.3-flash`）接受 `{"reasoning_effort":"max"}`，默认且推荐 max（深度
推理），可选 high（增强推理）/ low（轻量推理）。省略该参数（或旧记录缺少该字段）
默认 `generic`；传入**未知**类型会被命令拒绝。

## 多模态输入

配置了 `--multimodal=on` 的模型可以在文本之外接受图片 / 视频 / 语音输入。
该参数默认 `off`，且只对具备多模态能力的模型类型开放——目前为
`glm-5.3-flash`（参见[智谱 glm-5.3-flash 官方文档](https://docs.bigmodel.cn/cn/guide/models/vlm/glm-5.3-flash)）
与 `deepseek-flash`。
对不具备多模态能力的模型设置 `--multimodal=on` 会**报错拒绝**；
`/model types` 会列出具备该能力的类型。

```text
/model add bigmodel glm-5.3-flash --model-type=glm-5.3-flash --multimodal=on
/model set bigmodel/glm-5.3-flash --multimodal=on    （已存在的模型）
```

多模态模型处于会话激活状态时，最常见的用法是**什么都不用做**：直接让智能体
分析媒体文件即可。智能体用 `read` 读取图片 / 视频 / 语音文件时，hk2 自动
把真实内容（Base64 Data URL 内容块）注入对话，智能体下一轮就能真正"看到"
图片内容，无需任何手动步骤（详见[智能体工具 — read](../reference/agent-tools.md#read)）：

```text
分析 ./screenshots/error.png 里报告了什么问题
```

也可用 `/attach` 手动暂存附件，随下一条消息发送（两种方式等价，均受单文件
20 MB 上限约束）：

```text
/attach ./screenshots/error.png ./demo/trace.mp3
这张图片里报告了什么问题？
```

- 支持的媒体：图片（png / jpg / jpeg / gif / webp / bmp）、视频
  （mp4 / mov / mkv / avi / webm / flv / m4v）、语音
  （wav / mp3 / m4a / aac / ogg / flac / opus）。
- 本地文件在发送时读取并**编码为 Base64 Data URL**（单文件 20 MB 上限）；
  远程图片 / 视频的 http(s) URL 原样传递。
- `/attach` 附件只随**一条**用户消息发送，之后自动清空；`/attach` 列出已暂存
  附件，`/attach clear` 全部丢弃。`read` 自动注入的媒体同理——只随注入的那条
  消息发送，重复读取同一文件只注入一次。
- 传输层上，hk2 将多模态消息作为 `messages[].content[]` 内容块发送
  （OpenAI 风格端点用 `image_url` / `video_url` / `input_audio`；
  anthropic 风格端点转换为 Anthropic image 块，视频 / 语音降级为
  文本占位符）。

除手动录入外，模型注册表文件**首次创建时**，环境中的 `ANTHROPIC_API_KEY`
或 `OPENAI_API_KEY` 会用来初始化对应提供商——之后的启动不会重新扫描或追加。

## 阶段模型

四个处理阶段可以为每个项目单独使用不同于会话模型的模型：

| 阶段 | 运行内容 |
|---|---|
| `rewrite-query` | BM25 检索前的查询改写 |
| `request-assess` | 请求清晰度评估 |
| `plan-review` | 已确认计划的自动复审（`HK2_ENABLE_PLANREVIEW=1`） |
| `code-review` | 轮末对已完成任务的自动审查（`HK2_ENABLE_CODEREVIEW=1`）；手动 `/review code` 命令的模型单独解析 |

```text
/model set-phase --phase=rewrite-query local/mymodel
/model set-phase --phase=code-review --clear
```

未设置时阶段使用会话模型。自动处理阶段与手动 `/review code` 命令的模型选择
行为不同：

- **自动阶段**（`rewrite-query`、`request-assess` 以及自动的 `plan-review` /
  `code-review`）——分为三种结果：
  - **过期 / 无法解析的注册表引用**（未知提供商或模型——`resolveModelRef`
    返回 null）：本次解析会**静默**视为没有覆盖。阶段使用会话模型，无警告、
    也不产生 fallback/skip 审计事件。配置中的引用仍然保留；提供商 / 模型恢复
    后仍可能重新解析成功。
  - **解析本身抛出异常**（例如注册表读取或解析异常）：调用方警告并使用会话
    模型，这不同于返回 `null` 的过期引用。
  - **已成功解析但实际调用失败**（传输 / HTTP / 超时）：`rewrite-query` /
    `request-assess` 按 `HK2_ENABLE_PHASEMODEL_FALLBACK` 处理（默认警告并用
    会话模型重跑；`0` = 警告并跳过）；自动审查则警告并跳过，绝不静默替换
    审查者。只有这类 fallback/skip 结果会作为审计记录。
- **手动 `/review code`**——显式无效或不存在的 `--model` 直接终止、绝不回退；
  无显式 `--model` 时，项目 `code-review` 阶段引用过期、或阶段引用解析抛出
  异常，都会警告并使用会话模型；审查者一旦选定，实际调用失败时警告并跳过
  审查，不再换用另一个模型。

见[规划与审查](planning-and-review.md#审查模型)中的模型解析对照表；自动阶段的
静默过期引用行为是已知限制。

## Claude Code 首启导入

未配置默认模型且不存在 `claude` 提供商时，`hk2 --tui` 会自动从 Claude Code 的
`~/.claude/settings.json` 导入一个模型——取 `env` 块的
`ANTHROPIC_BASE_URL` 加 `ANTHROPIC_AUTH_TOKEN` / `ANTHROPIC_API_KEY`，
模型提示来自 `ANTHROPIC_DEFAULT_*_MODEL` 与 `ANTHROPIC_MODEL`（重复项会去重；
若均未设置，导入器会填充 `claude-sonnet-4-6`）。欢迎卡下方会显示导入提示。

- **仅填充**——已有默认模型或 `claude` 提供商时绝不覆盖。
- **幂等**——第二次启动且没有 Claude 配置时不会再做任何导入。
- **开关**——`HK2_AUTOIMPORT_CLAUDE=0` 禁用导入。

Anthropic 适配器同时发送 `x-api-key` 与 `Authorization: Bearer`，因此
`ANTHROPIC_AUTH_TOKEN` 类网关无需改动即可通过认证。

## MCP 服务器

为模型挂载 Model Context Protocol 服务器；其工具以
`mcp__<name>__<tool>` 形式提供给智能体：

```text
/model add-mcpserver local/mymodel --type=http --name=web-reader \
  --options='{"url":"https://example.invalid/mcp","headers":{"Authorization":"Bearer $APIKEY"}}'
```

- `--type=http` 已实现；`stdio` 为预留。
- `--name` 在模型内唯一；再次添加同名服务器会替换原配置。
- `--options` 中的 `$APIKEY` 在**使用时**替换为该提供商的 `--api-key`——存储的
  配置只保留占位符，绝不保存密钥。
- 每个智能体回合都会在内置工具之后挂载 MCP 工具；无法访问的服务器会被跳过并发出警告。

## 项目

项目记录存储在 `~/.hk2/projects.json`，并分配生成的 UUID。`current` 是共享注册表
中的默认项目指针：`/project list` 用 `*` 标记，`/project set current` 修改它。
`hk2 --project=<name>` 与 `--project-id=<id>` 只固定当前会话，因此会话绑定可以
不同于共享指针，多个进程也可以使用不同的绑定。

```text
/project init --name=myapp --source=/path/to/repo --source-root=src
/project list
/project set current <id|name>
/project set name new-name
/project set source /new/path
/project set source-root src
/project set include <完整 glob 列表并加上你的新增项>
/project set exclude <完整 glob 列表并加上你的新增项>   # 两者都会整体替换默认集合
/project show
/project drop myapp
```

注册参数（`/project init`）：

| 参数 | 含义 |
|---|---|
| `--name=<name>` | 显示名称（默认取目录名） |
| `--source=<path>` | 源码路径（必填） |
| `--source-root=<rel>` | 被索引的子目录（如 `src`）；默认为整个目录树 |
| `--include=<globs>` | 逗号分隔的 include globs——**整体替换默认集合**（见下方警告） |
| `--exclude=<globs>` | 逗号分隔的 exclude globs——**整体替换默认集合**（见下方警告） |
| `--extra=<name>:<rel>,...` | 命名的额外根，如 `docs:docs,spec:spec` |

- **`sourceRoot` / `extraRoots`**——项目的索引根目录。主源码根与所有命名
  额外根都会被 `/kb init` 遍历。
- **include/exclude globs——整体替换，不是追加。**传入任一项都会完整替换
  该项目的默认 glob 列表（`/project set include` / `set exclude` 同样覆盖
  整个数组）。因此 `/project init --include=**/*.cs` 只会扫描 `.cs` 文件，
  而 `/project set exclude vendor/**` 会静默移除默认的 `node_modules` /
  `.git` / 构建产物排除项。要新增扩展名，请从
  [配置](../reference/configuration.md) 复制默认集合并自行追加。
- **切换**——`/project set current` 把当前会话保存到原项目下，并在目标
  项目上开启新会话（等同 `/quit` 后 `hk2 --project=<target>`）；切换到当前已
  选中的项目时不做任何操作。
- **`/project drop`** 移除注册时**没有确认提示**。知识库目录会留在磁盘上，
  但它位于项目 UUID 对应的目录下——由于 `/project init` 每次生成**新的 UUID**，
  重新注册同一路径**不会**自动接回旧知识库，而是从新库开始。旧目录成为
  `$HK2_KB_DIR/<old-uuid>/` 下的孤立目录（默认根目录为 `$HK2_HOME/kb/`；如需删除请手动操作）。目前要复用
  旧库只能恢复带原 UUID 的原项目记录，CLI 尚无对应命令。

同样的注册也可在 shell 中完成：
`hk2 --mode=project-init --name=myapp --source=/path/to/repo`。

### 共享 current 指针与会话固定绑定

`projects.json.current` 是共享注册表的默认项目指针；`/project list` 用 `*` 标记它，
`/project set current` 修改它并切换当前交互会话。`hk2 --project=<name>` 与
`--project-id=<id>` 只固定当前会话，不修改共享指针。因此，会话固定绑定可以不同于
`current`，多个进程可以同时使用不同的绑定。

## 会话

会话以 JSONL 记录存储在
`~/.hk2/sessions/<projectId>/<sessionId>.jsonl`。

新会话记录会在同一循环回合的工具结果之前，持久化每个完整 assistant 消息。
因此恢复时能重建原始 assistant/tool 顺序，包括工具调用前输出的 assistant 正文。
失败的重试尝试与中断的部分流式输出，不会作为完整的 assistant 消息保存。
`session.lastAnswer` 与代码审查使用最后一个不含工具调用的 assistant 回合；之前
工具轮次的正文仍属于对话历史，不会拼接进最终答案。旧的扁平会话记录仍会尽力
恢复，但并不总能重建连续工具轮次原本的边界。

```text
/session info
/session list --limit=5
/session new
/session resume            # 恢复上一条会话
/session resume 3f9c1a2e   # 按 id（支持唯一前缀匹配）
/compact                   # 将之前的对话压缩为摘要
```

- `hk2 --resume`（可选 `--resume <id>`）在启动时恢复会话，还原完整对话
  上下文、工具调用历史与中断任务状态。配合 `--project`/`--project-id`
  可恢复其他项目的会话。
- `/session compact` 与 `/compact` 把之前的对话总结为简短摘要以释放上下文
  空间；自动压缩默认开启（`HK2_ENABLE_AUTOCOMPACT`，见
  [环境变量](../reference/environment-variables.md)）。
- `/remember <fact>` 成功持久化后，会在整个会话上下文中保留该环境事实，且不受
  压缩影响；`/forget` 删除它。见
  [斜杠命令](../reference/slash-commands.md#remember)。
- `/clear` 只清空内存中的上下文——磁盘上的会话记录保留，之后可恢复。
- `/session new` 保留当前项目与模型选择，创建新的会话记录，并清除当前会话的
  对话、任务、计划、审查快照、会话事实、计数器与冷却计时等状态。它会将旧会话记录
  的缓冲内容写入磁盘，但不会直接删除项目级 `taskstate.json`。
- `/session resume` 先从目标会话记录重建消息，再清除旧的任务 / 审查 / 计划状态，
  当保存的 `userRequest` 存在且 `sessionId` 与该会话记录匹配时恢复任务锚点；
  只有保存的计划仍有未完成步骤时才恢复进度面板。
  `lastCompletedTask` 只存在进程内存：每次恢复与 `/session new` 都会清除；切换到
  不同项目也会清除；若共享指针设置的目标就是本会话已绑定的项目，则有意不做任何操作。
  恢复后的 `/review code` 通过确定性的会话记录扫描推导原始需求。

## 相关文档

- [斜杠命令](../reference/slash-commands.md)——完整的 `/model`、`/project`、`/session` 参考
- [配置](../reference/configuration.md)——`models.json` / `projects.json` 结构
- [REPL 与 TUI](repl-and-tui.md)——这些命令的使用场景
