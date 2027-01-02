# jsyGames

给孩子的本地课间小游戏合集，共六局：**森林赛跑**、**老师点名**、**魔法花园**、**魔法甜品屋**、**小小侦探社** 与 **梦幻换装屋**。五款答题游戏按首页年级使用语文 / 数学 / 英语题库驱动玩法，支持人教/统编版、苏教版数学与译林版英语多版本并存，边玩边复习功课。零 npm 依赖、无需打包与构建、离线可玩；自带一个零依赖服务器和本地 MCP 题库服务，可通过 AI 把题库文档整理后写入 SQLite 数据库（默认 `data/jsyGames.db`）。

首页采用彩色手账风格。老师点名和魔法花园共用本地 Three.js r169（src/vendor/three.js，许可证见同目录 THREE-LICENSE.txt）。WebGL 2 不可用时使用简化的 2D 场景。无需联网或构建。

## 快速开始

要求：Node.js **24 及以上**（题库、设置与最佳成绩使用 Node 内置的 `node:sqlite`，零 npm 依赖；开发与测试使用 Node v24.21.0）。

```bash
npm start          # 启动静态服务器，默认 http://127.0.0.1:4173
npm run mcp        # 启动题库 MCP 服务（stdio，一般由 MCP 客户端拉起，无需手工运行）
npm test           # 运行全部自动化测试（node:test）
```

- 浏览器打开终端里打印的地址（默认 <http://127.0.0.1:4173>）即可游玩。
- 换端口：`PORT=4174 npm start` 或 `node server.mjs --port 4174`（Windows PowerShell 用 `$env:PORT=4174; npm start`）。
- 监听地址：默认仅 `127.0.0.1`（本机）；`HOST=0.0.0.0` 可开放给局域网。
- 服务器只暴露 `/`、`/index.html`、`/favicon.svg`、`/src/**`、由 SQLite 实时生成的只读题库 `/data/questions.json`，以及 JSON 接口 `/api/settings`、`/api/quiz-best`、`/api/question-result`、`/api/game-state/:game`、`/api/flowers`、`/api/flowers/:id`；其余路径（`LICENSE`、`mcp/`、`lib/`、`tests/`、`server.mjs`、`data/seed-questions.json`、`data/seed-flowers.json`、数据库文件等）一律 404。

## 玩法

### 首页 `#/`

- 六个游戏入口：`01 森林赛跑`、`02 老师点名`、`03 魔法花园`、`04 魔法甜品屋`、`05 小小侦探社`、`06 梦幻换装屋`。
- 右上角设置：**年级**（一至六年级，手动选择，默认三年级）、**教材版本**（人教 / PEP 版、苏教 / 译林版，数学与英语分别按版本出题，语文统一统编版）与**音效开关**，保存在 SQLite 数据库的 `settings` 表（通过 `/api/settings` 读写，所有浏览器/设备共用同一份设置）；浏览器 `localStorage` 仅作为接口异常时的回退缓存，并会在首次启用时把旧本机设置迁入数据库。年级不会自动升级。

### 森林赛跑 `#/race`

- 准备页：6 只动物（兔子、狐狸、小鹿、小熊、松鼠、小老虎）选 1；4 档难度（简单 / 普通 / 困难 / 超级难）选 1。
- 倒计时 `3 → 2 → 1 → 开始！` 后，**交替**按 `←` / `→`（或 `A` / `D`）迈步前进；一直按同一个键不算，困难与超级难还会掉速。
- 按键节奏落在当前难度的理想区间内最有效：按得太快（乱按）或太慢都会明显变慢。赛道长 80 米，与 3 只电脑对手同时竞速，共 4 条赛道。
- 倒计时或比赛期间离开窗口会暂停，回来后点「继续比赛」接着跑。
- 结算页显示名次、用时与鼓励文案；可「再跑一次」「换只动物」或「回首页」。返回首页后按键与动画循环都会清理干净。
- 各档难度大致手感（由 `tests/race-physics.test.mjs` 锁定）：

| 难度 | 理想按键间隔 | 想拿第 1 名大致需要 | 明显赢不了的节奏 |
| --- | --- | --- | --- |
| 简单 | 180–420 ms | 500 ms 交替也能第 1 | — |
| 普通 | 160–380 ms | 400 ms 交替能第 1 | 600 ms 交替 |
| 困难 | 140–340 ms | 300 ms 交替能第 1 | 450 ms 交替 |
| 超级难 | 120–300 ms | 220 ms 交替能第 1 | 350 ms 交替 |

### 老师点名 `#/quiz`

- 准备页：沿用首页年级、选教材版本（人教 / PEP 版、苏教 / 译林版，写回设置）、选科目（语文 / 数学 / 英语），每科显示当前年级与版本可用题数与历史最佳成绩；题池不足时提示实际抽取数量，题池为空时给出提示并禁用「开始上课」。
- 课堂流程：每局从 20 人中抽取 10 人 → 显示题目 → 3–5 名同学举手 → 点一名举手的同学（点到没举手的会提示「这位同学没举手哦」）→ 气泡显示「名字：我选 B，xxx」→ 由你判断「答对了 / 答错了」→ 展示判定结果、该同学实际对错、正确答案与解析 → 下一题。
- 每局 5 题（题池不足时取全部）；同一页面会话内按「年级 + 科目」记录已出题目，同一轮不重复，剩余不足 5 题时按剩余抽取，整池出完一轮后自动重洗进入下一轮；题目按权重随机抽取（初始 1.0，答对降权、答错提权），玩家判断是否正确会通过 `/api/question-result` 更新权重。满分 5，按判断正确数给出评语（5 对「火眼金睛的老师！」、3–4 对「很不错的老师」、其余「再听一节课吧」），并记录各科最佳成绩到 SQLite 的 `quiz_best` 表（通过 `/api/quiz-best` 读写，只保留更优成绩；`localStorage` 仅作回退缓存与首次迁移）。
- 小结页可「再来一局」（同科目同年级换题）、「换个科目」或「回首页」。每次重开与返回准备页都会重新拉取题库，MCP 写入新题后刷新页面即生效。

### 魔法花园 `#/garden`

- 资源：**阳光 ☀** 用来播种，**雨露 💧** 用来种稀有的花；初始 6 阳光、4 雨露，答对题目会补充（答对 +2 阳光 +1 雨露，答错也给 1 阳光安慰奖）。
- 8 块花圃：选一种花种下 → 点花苗「照料」打开答题卡（语文 / 数学 / 英语轮流出现，同一轮不重复、按权重随机）→ 答对成长 1 个阶段，长满即盛开 → 收获进图鉴，花圃空出可继续种；答错花苗不长大。作答结果会上报更新题目权重。
- 花卉目录来自 SQLite 的 `flowers` 表（首次启动从 `data/seed-flowers.json` 导入 50 种花，含序号、中文花名、花语、英文名、英文花语，以及 `stage1Path ~ stage5Path` 各阶段贴图路径，按 stages 依次取图）。播种弹窗支持按花名/花语/英文名搜索，图鉴点花朵可查看中英文花语、切换各阶段预览，并可在游戏内直接补齐/修改贴图路径（PUT `/api/flowers/:id`）。仅显示各阶段贴图，目录或首屏素材加载失败时提示重试；50 种花共使用 177 张整株透明贴图。
- 50 种花分别记录累计收获量与可用库存；旧版存档的花朵 ID 会自动映射到新版目录。在道具栏选择扇形或圆形模板，调整花枝、包装和丝带。确认后扣花且不能拆回，作品集可切换展示。
- 进度（阳光、雨露、花圃、图鉴、统计）自动保存到 `/api/game-state/garden`，刷新或换设备都能接着种。

### 魔法甜品屋 `#/bakery`

- 营业时读英文订单，选甜品、加食材、沿碗边搅拌或点按搅拌，再按订单数量分装。听订单需要设备安装本地英语语音。
- 烤炉沿用年级与教材题库，答题结果不影响收入。装饰好甜品后，用不同面额组合找零，算错可重试。
- 在甜品屋首页切换普通版和高难度版，两版进度独立保存。普通版沿用原存档，金额如 ￥12元。高难度版按分计算，金额如 ￥12元5角8分，单笔最高 1000 元。用百元纸钞和角分硬币等组合找零，刚好付清时直接确认。
- 每轮 5 单，完整营业后更新最高营业额并切换默认昼夜光景。累计每 5 单升一级，最高 6 级。订单收入等于商品总价。余额可解锁甜品、桌布、窗景和挂饰。
- 交付时点亮甜品与装饰对应的 36 种配方。送上喜欢的装饰可获得额外好感。自由创作无需答题，可命名并收藏最多 30 件作品。
- 沿用 `/api/game-state/bakery`，兼容旧存档。刷新保留已结算进度、装修、图鉴、好感和收藏，未完成的订单不保留。

### 小小侦探社 `#/detective`

- 共 4 起案件（消失的草莓蛋糕、谁拿走了月光宝石、音乐盒为什么哑了、不翼而飞的冠军奖杯），按顺序解锁；每起案件有 4 位嫌疑人、3 条线索，线索题目覆盖语文 / 数学 / 英语三科。
- 每条线索都藏在一道题后面：点「🔍 寻找线索」打开答题卡，按当前设置年级与线索对应科目从题库随机抽题（同一轮不重复、按权重随机；题库不可用或该科目无题时回退案件内固定题，且不更新权重），**第一次就答对**得 1 颗推理星（每案 3 颗，全游戏共 12 颗）；答错也能拿到线索，只是没有星。题库题作答后同样上报更新权重。
- 拿到线索后自动得出推理结论（如「小兔子没有这么高大，排除跳跳兔。」），对应嫌疑人被盖上「排除」章并灰化，卡片上会写明排除依据。
- 3 条线索齐了就可以「指认 TA」：指认真凶即破案，显示结案报告（真凶、推理步骤、评星、案件结局）；指认无辜者会给出该嫌疑人的小提示，可以再想想。
- 进度（每条线索是否揭晓、是否首答得星、是否结案、答题统计）保存到 `/api/game-state/detective`，刷新后继续调查。

### 梦幻换装屋 `#/dressup`

- 舞台采用 480 × 640 坐标，按后发、后衣片、素体、前衣片、前发、头饰和配饰分层。
- 189 件素材包括 35 款发型、60 件服装、33 件头饰、40 件配饰和 21 张背景。另有素体、不戴头饰和空手选项。
- 4 个穿搭主题（国风·春日游园、现代·甜心出游、宫廷·城堡舞会、童话·冰雪奇缘），每个主题有 3 条要求（分布在服装、头饰、配饰、背景等部位），面板里实时显示每条要求是否满足、当前穿的是哪件、还差哪一项；主题标签上用小圆点标出已满足的条数。
- 62 个穿搭主题，每页 4 场。前 4 场按风格自由搭配，后 58 场指定 4 至 5 件单品，点未完成的要求可定位到衣柜中的目标。
- 入门主题首通奖励 3 颗灵感星。进阶首场只需免费单品，之后按顺序走秀，首通奖励足够购买下一场新增单品，最终集齐 189 件贴图。已完成的主题可用任意搭配无限次走秀，奖励只发一次。
- 走秀时人物由远及近走向镜头并定格亮相。舞台下方可导出 1440 × 1920 的穿搭 PNG。灵感答题每答对一题加 1 颗星。
- 换装、解锁、走秀结果实时保存在 `/api/game-state/dressup`，刷新后衣柜、星数与已完成主题全部恢复。

### 芽芽岛

- 同一服务共享一只宠物。首次升级请先从原浏览器和原网址进入，等待“已保存到服务器”。服务器空档时自动导入旧版 `jsyGames.pet.v1`，未孵化的初始蛋不会写入数据库。离线每次最多成长 8 小时。

## 数据存储（SQLite）

单一数据源：`data/jsyGames.db`（SQLite，使用 Node 内置 `node:sqlite`，零 npm 依赖；默认路径相对仓库根解析，不依赖启动时的工作目录）。同一个数据库文件包含：

| 表 | 内容 |
| --- | --- |
| `questions` | 题库（每道题一行，含教材版本 `edition`，`options` 以 JSON 数组文本保存） |
| `question_stats` | 题目出题权重与作答统计（按题目 `id` 关联：`weight`、`correct_count`、`wrong_count`、`updated_at`；未答过的题默认权重 1.0） |
| `settings` | 年级、音效与各科教材版本设置（单行） |
| `quiz_best` | 「老师点名」各科各年级最佳成绩 |
| `game_state` | 五个游戏（garden / bakery / detective / dressup / pet）的进度 JSON（每个游戏一行） |
| `meta` | 版本、更新时间、初始化标记等元数据 |

- Web 端通过 `GET /data/questions.json` 读取题库（由 SQLite 实时生成的只读 JSON 视图，`Cache-Control: no-store`）；MCP 服务通过 `lib/question-bank.mjs` 读写同一数据库；设置、最佳成绩与五个游戏的进度分别通过 `lib/settings-store.mjs`、`lib/game-state-store.mjs` 读写同一数据库。
- 游戏进度（`game_state` 表）：`lib/game-state-store.mjs` 只接受 `garden`、`bakery`、`detective`、`dressup` 和 `pet` 五个 game id，每个保存一段不超过 1 MiB 的 JSON 状态；芽芽岛由 `src/views/pet/save.js` 通过 X-Save-Version 检测写入冲突（409），其余游戏由 `src/core/game-state.js` 先读服务器、失败时回退到 `localStorage`（键 `jsygames.gameState.v1.<gameId>`），每次写入串行 `PUT` 到服务器；读取时用各游戏 `logic.js` 里的 `normalize*State` 修复损坏或被篡改的数据，不会让页面崩。
- 题库 JSON 视图的题目字段（在旧版字段基础上增加只读 `weight`）：

```json
{
  "version": 1,
  "updatedAt": "2026-12-28T06:00:00.000Z",
  "editions": ["rjb", "sjb", "yl"],
  "editionLabels": { "rjb": "人教 / 统编版", "sjb": "苏教版", "yl": "译林版" },
  "questions": [
    {
      "id": "math-g3-001",
      "subject": "math",
      "edition": "rjb",
      "grade": 3,
      "stem": "24 × 3 = ?",
      "options": ["62", "72", "82", "69"],
      "answer": 1,
      "explain": "20×3=60，4×3=12，60+12=72。",
      "weight": 1
    }
  ]
}
```

- `subject`：`chinese`（语文）/ `math`（数学）/ `english`（英语）。
- `edition`：教材版本，缺省 `rjb`（人教/统编版，兼容旧题）；`sjb` = 苏教版（仅 `math`）；`yl` = 译林版（仅 `english`）。
- `grade`：整数 `1–6`。
- 题型：统一四选一形式，`options` 长度 2–6（默认 4），`answer` 为正确选项下标（从 0 开始）。
- `explain`：非空字符串（可为 `""`，会给出警告但不阻断保存）。
- `id`：可省略；保存时自动生成 `{subject}-g{grade}-{3 位序号}`（默认版本）或 `{subject}-{edition}-g{grade}-{3 位序号}`（其他版本），取同前缀现有最大序号 +1。
- `weight`：只读的出题权重，保存在 `question_stats` 表，未答过的题默认 `1.0`。答对后 ×0.6 降权（保底 0.2），答错后 ×2 提权（封顶 6.0），保留两位小数；权重只影响抽题概率（同一轮内仍不重复），不是题目内容，保存题目时传入会被忽略；删除题目会同步清理其权重，同 `id` 重新导入时从 1.0 开始。常量集中在 `lib/question-weight.mjs`。
- 校验：批量保存**全有或全无**——任意一条不合法整批拒绝，并返回逐条错误。
- 去重：同 `subject + edition + grade` 下规范化题干（去空白、全角转半角、转小写）相同视为重复，不同教材版本允许同题干并存；无 `id` 且重复会跳过并计入 `skippedDuplicates`；带已存在的 `id` 视为原地更新；`mode: "append"` 时已存在 `id` 会报错。
- 写入：SQLite 事务（`BEGIN IMMEDIATE` … `COMMIT`）整批原子提交；并发写入由 `busy_timeout` 等待锁；`updatedAt` 每次实际写入更新。
- 首次初始化与迁移：数据库为空时，服务器或 MCP 首次调用会自动建表并导入题目——若旧版 `data/questions.json` 存在则优先导入（保留已有题目与 `updatedAt`），否则导入只读种子 `data/seed-questions.json`，都没有则建空库。完成后写入初始化标记，此后即使删光题目也不会重新灌入种子。数据库文件损坏或旧版 JSON 损坏时会报错拒绝读写，不会覆盖数据。
- 题库数据升级通过编号 SQL 迁移脚本完成（见下方数据库结构迁移），不会在每次服务启动时自动替换旧题库。独立的原题库命令 `npm run db:migrate` 支持 `--mode auto|sync|replace`；注意原工具的 auto/replace 可能替换题库，非必要请使用 sync 或新的结构迁移命令。
- 种子题库：`data/seed-questions.json` 为只读种子（version 2），共 1000 道三年级上学期选择题：统编语文 200、人教数学 200、人教 PEP 英语 200、苏教版数学 200、译林版英语 200，带 `edition` 教材版本字段。
- 环境变量：`JSYGAMES_DB` 覆盖 SQLite 数据库路径（容器、测试隔离用），`JSYGAMES_SEED` 覆盖种子文件路径；`JSYGAMES_BANK` 仅作为旧版 JSON 题库的迁移来源路径。
- `data/jsyGames.db`、`data/questions.backup-*.json` 是运行时文件，已被 `.gitignore` / `.dockerignore` 忽略；全新克隆或挂载空数据目录首次启动会自动用种子创建 1000 题，挂载旧目录则自动应用尚未执行的数据迁移，保留已编辑题目。

### 服务器接口

| 方法与路径 | 说明 |
| --- | --- |
| `GET /data/questions.json` | 只读题库 JSON 视图（SQLite 实时生成，`no-store`） |
| `GET /api/settings` | 读取设置：`{ grade, sound, editions, updatedAt }`；从未保存过时 `updatedAt` 为 `null`，返回默认三年级 + 音效开 + 全 `rjb` |
| `PUT /api/settings` | 保存设置，可只传 `{ grade }`、`{ sound }`、`{ editions }`（如 `{ math: "sjb", english: "yl" }`）或其组合；非法值返回 400 |
| `GET /api/quiz-best` | 读取全部最佳成绩：`{ "math-g3": { correct, total, at }, ... }` |
| `PUT /api/quiz-best` | 提交一局成绩 `{ subject, grade, correct, total }`；仅当更优（正确率更高，或正确率相同且题数更多）时写入，返回 `{ entry, isNewBest }` |
| `POST /api/question-result` | 记录一次作答并更新题目权重（`{ id, correct }`，`correct` 为布尔值；答对降权、答错提权）；返回 `{ id, correct, weight, previousWeight }`；仅允许 `POST`（其他方法 405）、非法 JSON / 字段 400、未知 id 404、请求体超 8 KB 413 |
| `GET /api/game-state/:game` | 读取某游戏保存的进度：`{ game, state, updatedAt }`；从未保存过时 `state` 与 `updatedAt` 为 `null`；未知游戏 404；支持 `HEAD` |
| `PUT /api/game-state/:game` | 保存某游戏进度（请求体即状态 JSON，须为对象、不超过 1 MiB）；返回 `{ game, state, updatedAt }`；未知游戏 404、非法 JSON 400、超限 413、其他方法 405 |
| `GET /api/flowers` | 读取 SQLite `flowers` 表全部花朵：`{ version, updatedAt, flowers }`，按 `seq` 升序；含中英文花语、成长参数与各阶段资源路径 |
| `GET /api/flowers/:id` | 读取单朵花；未知 id 404 |
| `POST /api/flowers` | 新增花朵（需 `id`、`name`，其余可选；`seq` 省略时自动递增）；重复 id/seq 409、字段非法 400 |
| `PUT /api/flowers/:id` | 局部更新花朵信息或 `stage1Path ~ stage5Path`；路径须留空或以 `/`、`http(s)://`、`data:image/` 开头 |
| `DELETE /api/flowers/:id` | 删除花朵；未知 id 404 |

## MCP 题库服务

`mcp/server.mjs` 用 Node 内置模块手写 stdio 行分隔 JSON-RPC 2.0，不依赖 `@modelcontextprotocol/sdk`。stdout 只输出协议消息，日志只写 stderr；支持 `initialize`（协议版本协商，兼容 `2025-11-25` / `2025-06-18` / `2025-03-26` / `2024-11-05`）、`notifications/*`、`ping`、`tools/list`、`tools/call`，请求按到达顺序串行处理。

### 提供的工具（7 个）

| 工具 | 作用 |
| --- | --- |
| `get_question_bank_overview` | 返回 `storage: "sqlite"`、`dbPath`（SQLite 数据库路径）、总题数、按年级与科目的计数矩阵、`version`、`updatedAt` |
| `get_question_schema` | 返回字段说明（含只读 `weight` 说明）、合法枚举、示例题目与导入约定（写题前先看这个） |
| `list_questions` | 按 `grade` / `subject` 过滤分页列出题目摘要（含 `weight`；`limit` 默认 50、最大 200，`offset` 默认 0） |
| `get_question` | 按 `id` 读取完整题目（含只读 `weight`） |
| `validate_questions` | 只校验不写入：逐条合法性、错误、去重与即将生成的 ID 预览 |
| `save_questions` | 校验后整批保存（默认 `mode: "upsert"`，可选 `"append"`），返回 `added` / `updated` / `skippedDuplicates` / `ids` |
| `delete_questions` | 按 `ids` 批量删除，返回 `deleted` / `notFound` |

推荐工作流：用户提供文档 → Agent 用自身读文件能力读取并理解 → 按 `get_question_schema` 拆成题目数组 → 先 `validate_questions` 校验 → 最后 `save_questions` 保存。保存成功后刷新网页，准备页题数与抽题立即包含新题。

### 接入 MCP 客户端

在 MCP 客户端（如 MiniMax Code、Claude Desktop、Cursor 等）的 MCP 配置中加入下面片段（本仓库不包含任何客户端配置）。本机 MiniMax Code 的 `mcp.json` 已按「方式一」配置并启用 `jsygames`，7 个工具已通过客户端实际调用与读写验证。

**方式一：本地仓库运行**

```json
{
  "mcpServers": {
    "jsygames": {
      "command": "node",
      "args": ["E:\\mine\\develop\\projects\\jsyGames\\mcp\\server.mjs"]
    }
  }
}
```

- 请把 `args` 换成你机器上 `mcp/server.mjs` 的绝对路径（JSON 中反斜杠需写成 `\\`，或改用 `/`）。
- 若客户端环境找不到 `node`，把 `command` 换成 `node` 可执行文件的绝对路径（Windows 如 `C:\\Program Files\\nodejs\\node.exe`）。
- 本地 MCP 直接读写本仓库的 `data/jsyGames.db`（与网页共用同一 SQLite 数据库）。

**方式二：直连 NAS 上的 Docker 容器（与网页共用同一份题库卷）**

```json
{
  "mcpServers": {
    "jsygames": {
      "command": "docker",
      "args": ["exec", "-i", "jsygames", "node", "/app/mcp/server.mjs"]
    }
  }
}
```

- 容器需正在运行，且 MCP 客户端所在的电脑能通过本机 Docker CLI 访问该宿主机的 Docker 引擎（同机部署最省事；跨机需自行配置 Docker context / `DOCKER_HOST`）。
- 该方式下 MCP 与网页读写的是容器内同一个 `/app/data/jsyGames.db`（即宿主机 `./data/jsyGames.db`）。

## Docker / NAS 部署

### 绿联 NAS 默认打包方式

#### 从本机通过 SSH 部署

完成首次配置后，在项目根目录运行 `npm run deploy:nas -- --check` 检查环境，运行 `npm run deploy:nas` 上传、备份并升级。详见[绿联 NAS 部署与恢复手册](docs/nas-deployment.md)，包含 Windows 加密登录、数据库迁移、备份恢复与排错。

#### 手工打包上传

在项目根目录运行 `npm run pack:nas`，生成或替换 `jsyGames-UGREEN.zip`。Windows 和 macOS 使用系统 tar，Linux 需要 zip。上传解压后在绿联 Docker 项目中选择解压目录和 docker-compose.yml。首次启动需有 node:24-alpine 镜像，storage 需允许 UID 1000 写入。

升级时停止容器，备份整个 storage，只替换 app 并启动。保留原有 storage 和自定义端口。打包不包含本地数据库。下方 Dockerfile 构建方式使用不同的数据目录，请勿混用。

新增 SQL 放入 `lib/migrations/0002_name.sql`（编号唯一递增），打包后正常重启即可升级。结构迁移在打开数据库时执行，标记为数据迁移的 SQL 在题库和花卉初始化后执行；已有数据库自动创建完整 SQLite 快照，校验已执行脚本内容，失败回滚并停止启动。

日常维护：`npm run db:schema -- status` 查看状态，`npm run db:schema -- check` 在临时副本预演，`npm run db:schema -- apply` 手工升级（也支持 `--db PATH` 与 `--json`）。默认使用现有数据库路径，不要在运行中的生产容器上重复启动旧版程序。详情见 [迁移约定](lib/migrations/README.md)。

仓库提供 `Dockerfile`、`docker-compose.yml`、`.dockerignore`：

- 基础镜像 `node:24-alpine`（多架构，amd64 / arm64 通用；纯 JS 无原生模块，无需编译工具链；使用镜像内 Node 24 自带的 `node:sqlite`）。
- 容器内以非 root 用户 `node`（UID 1000）运行，`HOST=0.0.0.0`、`PORT=4173`、`JSYGAMES_DB=/app/data/jsyGames.db`。
- 数据通过 bind mount 挂载宿主机 `./data` 到容器 `/app/data`；镜像内自带 `/app/seed-questions.json`（1000 题，含教材版本），首次挂载空目录时会自动建库并导入；若挂载的是旧版题库，启动时按编号补充缺失题目，迁移前备份整个 SQLite 数据库。
- 自带 healthcheck，每 30 秒请求一次 `http://127.0.0.1:4173/`。

### 部署步骤

1. 把仓库放到 NAS（`git clone` 或上传整个目录），进入该目录。
2. 构建并启动：

   ```bash
   docker compose up -d --build
   ```

   群晖 Container Manager、飞牛、威联通等 NAS 的「项目 / Compose」界面也可以直接粘贴 `docker-compose.yml` 内容导入（无需已弃用的 `version:` 字段）。
3. 浏览器访问 `http://<NAS_IP>:4173`。
4. 升级：拉取新代码后重新执行 `docker compose up -d --build`。题库、设置与最佳成绩都在 `./data/jsyGames.db`，重建容器不会丢数据；备份时建议先 `docker compose stop jsygames` 再复制整个 `./data` 目录（数据库运行时请勿只拷一半的活动日志文件）。
5. 可选 MCP 联调：在 MCP 客户端使用上面的「方式二」配置；也可以手动验证握手：

   ```bash
   echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"smoke","version":"1.0"}}}' | docker exec -i jsygames node /app/mcp/server.mjs
   ```

### 目录写入权限

容器以 UID 1000（`node`）写 `/app/data/jsyGames.db`（以及同目录的 SQLite 临时文件）。如果 NAS 上 `./data` 目录属主是 root 导致保存题库或设置失败，任选一种方式处理：

- 在 NAS 上放宽 `./data` 权限，或把目录属主改成 UID 1000，例如 `sudo chown -R 1000:1000 ./data`（群晖等系统也可用 `chmod -R a+rwX ./data`）。
- 若不方便改宿主机目录权限，在 `docker-compose.yml` 的 `jsygames` 服务下增加一行 `user: "0:0"` 以 root 运行容器（仅建议在家庭内网环境这样做）。

### 安全边界

本服务**没有登录与鉴权**，定位为家庭局域网使用：请只在可信内网访问，**不要直接映射到公网**。确有远程访问需要，请自行放在带身份认证的反向代理（如 HTTPS + Basic Auth / Authelia 等）之后。

## 测试与已知验收说明

- 自动化测试（`npm test`，Node 内置 `node:test`，使用 `os.tmpdir()` 临时目录与独立 SQLite 数据库路径，不触碰真实 `data/jsyGames.db`）：
  - `tests/question-bank.test.mjs`：字段校验、批量全有或全无、upsert / append 自动 ID、重复题干跳过、SQLite 事务后完整性、`JSYGAMES_DB` / `JSYGAMES_SEED` / `JSYGAMES_BANK` 覆盖、旧版 JSON 迁移、种子初始化与损坏数据库保护等；
  - `tests/settings-store.test.mjs`：设置默认值与合并保存、非法输入拒绝、最佳成绩只保留更优、题库/设置/最佳成绩共用同一数据库；
  - `tests/server-api.test.mjs`：HTTP `/api/settings`、`/api/quiz-best`、`/api/question-result`、`/api/game-state/:game` 与 `/api/flowers` 读写和校验（含权重更新与 `/data/questions.json` 联动）、`/data/questions.json` 由 SQLite 实时生成、静态白名单、404/405/413/HEAD；
  - `tests/flower-store.test.mjs`：`flowers` 表 50 种花种子导入与各阶段路径预留、CRUD/冲突/非法路径校验、幂等初始化、前端目录应用与旧存档 ID 兼容、各阶段路径映射；
  - `tests/game-state.test.mjs`：`game_state` 表与进度 API（合法 game id、空状态、保存与覆盖、非法 JSON、超限 413、未知游戏 404、方法 405）；
  - `tests/question-pool.test.mjs`：统一抽题池 `createQuestionDeck`（按年级 / 科目过滤、科目轮换、按权重随机、一轮内不重复、整池出完自动重洗且不连续重复、指定科目优先、单科 / 多科场景与空池）；`tests/question-weight.test.mjs`：权重公式 `nextWeight` 的升降权、保底 0.2、封顶 6.0、两位小数取整与 `normalizeWeight` 边界；
  - `tests/question-bank.test.mjs` 中的权重用例：默认权重 1、`recordQuestionResult` 原子更新、更新题目保留权重、删除题目清理权重、缺少 `question_stats` 的旧库自动补表；
  - `tests/garden-logic.test.mjs`：魔法花园播种扣资源与占用校验、照料答对成长 / 答错不成长、盛开收获进图鉴、状态修复；
  - `tests/bakery-logic.test.mjs`：魔法甜品屋订单生成与英文数量、英文选甜品校验、收银总价与找零、余额解锁甜品、营业结算；
  - `tests/detective-logic.test.mjs`：小小侦探社案件结构可解性（4 嫌疑人 / 3 线索 / 覆盖三科 / 恰排除 3 人）、首答得星与补答无星、线索排除与指认、锁定案件拒绝、四案全破、状态修复；
  - `tests/dressup-logic.test.mjs`：梦幻换装屋 189 件素材数据与图层完整性、主题要求与风格标签判定（国风 / 现代 / 宫廷 / 童话与混搭）、灵感答题 ± 星、解锁与换装校验、走秀奖励（仅首通发奖）、零氪通关可解性、状态修复；
  - `tests/mcp-server.test.mjs`：子进程端到端 JSON-RPC（`initialize` 握手、`tools/list` 7 个工具、`get_question_schema`、校验失败 `isError`、保存后查询与概览、删除、非法 JSON 不崩溃、stdout 无杂输出）；
  - `tests/race-physics.test.mjs`：四档难度校准断言、同键与乱按更慢、固定种子 AI 可复现、冲线名次；
  - `tests/quiz-logic.test.mjs`：抽题数量与过滤、不重复、带权重题池抽题、对错混合、举手 3–5 人不重复、错答不会选到正确项、判定计分、题池不足与空池。
- 前端页面曾在 Chromium（1280×720、1920×1080 与 1052×878 视口）实测：首页、森林赛跑与老师点名各页面及关键状态均无横向滚动、无布局溢出、按钮均在视口内；首页设置持久化、森林赛跑选动物/难度/倒计时/交替按键/同键反馈/失焦暂停/结算与重开、老师点名三科题数、完整 5 题流程（点击未举手提示、气泡、判定、反馈、解析、结算与最佳成绩）、题池为空提示、MCP 保存后刷新题数联动、静态服务器白名单 / MIME / 缓存头 / HEAD 请求均正常，浏览器控制台无报错。改用 SQLite 后再次实测：首页切换年级/音效写入 `/api/settings` 并落库，刷新页面与「老师点名」准备页同步恢复；完成一局点名后最佳成绩写入 `/api/quiz-best` 并落库。
- 四个新玩法页曾在 Chromium 浏览器实测：魔法花园（播种 → 答题照料 → 盛开收获 → 图鉴与刷新恢复）、魔法甜品屋（英文订单 → 选甜品 → 烘焙答题 → 收银找零 → 5 位顾客小结 → 余额解锁新甜品 → 刷新恢复）、小小侦探社（案件列表 → 寻找线索答题 → 线索排除嫌疑人 → 指认结案 → 四案全破）、梦幻换装屋（贴图舞台：背景 / 素体 / 发型 / 服装 / 头饰 / 配饰全部为 `<img>` 叠放并成功加载、各部位衣柜缩略图与「不戴头饰 / 空手」占位图标、切换部位与主题实时判定、解锁并换上的扣星与弹出动画、走秀 CSS 动画与结果卡片 + 星数、灵感答题弹窗、刷新后 HUD 与穿搭恢复），并逐项核对了 `/api/game-state/:game` 中落库的数据。
- **Docker 构建与 NAS 部署未在本机验证**（开发机没有 Docker）：`Dockerfile`、`docker-compose.yml`、`.dockerignore` 已按 Node 24 Alpine 与 Compose 规范编写并静态核对，但未实际执行 `docker compose up --build`；首次部署请在 NAS 上确认能拉取 `node:24-alpine`（内置 `node:sqlite`）并检查容器日志与 `/app/data` 写入权限。
- **真实 MCP 客户端联调**：本机 MiniMax Code 的 `~/.minimax/mcp.json` 已配置并启用 `jsygames`（stdio：`node.exe` + 本仓库 `mcp/server.mjs`），已通过客户端工具实际调用 `mcp__jsygames__get_question_bank_overview` 验证接入；迁移 SQLite 后的 7 个工具读取、校验、写入、读回、删除与数据恢复由 `tests/mcp-server.test.mjs` 以相同 stdio 协议端到端覆盖。其他客户端（Claude Desktop、Cursor 等）需按上面的配置片段自行添加。若客户端拒绝握手或有兼容问题，请反馈客户端名称与版本。

## 目录结构

```
package.json                 scripts: start / db:migrate / mcp / test；无 dependencies
server.mjs                   零依赖服务器（静态白名单、题库 JSON 视图、设置/成绩/游戏进度 JSON API、MIME/缓存头/HEAD）
index.html                   单页入口（hash 路由：#/、#/race、#/quiz、#/garden、#/bakery、#/detective、#/dressup）
favicon.svg
Dockerfile                   node:24-alpine，非 root 用户 node
docker-compose.yml           NAS 一键部署编排（题库挂载 ./data）
.dockerignore
data/
  jsyGames.db                运行时 SQLite 数据库（git 忽略，首次启动自动生成；含题库/设置/最佳成绩/游戏进度/花卉目录）
  seed-questions.json        种子题库（只读，1000 题，version 2，含教材版本，首次建库与迁移兜底）
  seed-flowers.json          种子花卉目录（只读，50 种花，含中英文花语与各阶段贴图路径预留）
lib/
  db.mjs                     SQLite 连接、历史结构兼容、事务、元数据与路径解析（node:sqlite）
  migration-engine.mjs       脚本校验、升级前快照、事务及迁移历史
  migrations/               版本化 SQL（结构/数据）
  question-schema.mjs        科目/年级枚举、校验规则、规范化与 ID 生成
  question-bank.mjs          题库读取、预览、保存、删除、概览、作答权重记录（SQLite 事务）、旧 JSON 迁移与种子版本迁移
  question-weight.mjs        题目出题权重纯函数（初始 1.0 / 答对 ×0.6 / 答错 ×2 / 0.2–6.0）
  settings-store.mjs         年级/音效设置与「老师点名」最佳成绩（SQLite）
  game-state-store.mjs       游戏进度读写（game_state 表）
  flower-store.mjs           花卉目录（flowers 表）种子导入与 CRUD，含各阶段贴图路径
mcp/
  server.mjs                 MCP stdio JSON-RPC 2.0 入口
  tools.mjs                  7 个工具定义、输入 schema 与 handler
scripts/
  migrate-questions.mjs      独立题库迁移 CLI（原命令，可能替换题库）
  db-schema.mjs              数据库迁移 CLI（status / check / apply）
src/
  app.js                     hash 路由 + 全局设置 + 音效上下文
  core/                      dom / storage / rng / audio / labels / game-state / question-pool / quiz-card / critters 等公共模块
  views/
    home.js                  首页（六局入口）
    race/                    森林赛跑：config、physics、animals、scene、race-view
    quiz/                    老师点名：students、logic、classroom、quiz-view
    garden/                  魔法花园：flowers、flower-images、flower-detail、logic、scene、meadow、bouquet、garden-view
    bakery/                  魔法甜品屋：menu、logic、scene、bakery-view
    detective/               小小侦探社：cases、logic、scene、detective-view
    dressup/                 梦幻换装屋：items、layout、logic、dressup-view（纯贴图叠放，无 Canvas）
  assets/
    dressup/                 梦幻换装屋人物与单品 PNG
    garden/                  花圃草坪与花床 PNG
    flowers/                 花朵各阶段透明贴图：{id}-stage{n}.png
  styles/                    base / home / race / quiz / quiz-card / garden / bakery / detective / dressup
tests/                       自动化测试（node:test）
README.md
LICENSE                      MITNC-1.0
```
