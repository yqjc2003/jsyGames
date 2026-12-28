# jsyGames

给孩子的本地课间 2D 小游戏合集：**森林赛跑** 与 **老师点名**。零 npm 依赖、无需打包与构建、离线可玩；自带一个零依赖服务器和本地 MCP 题库服务，可通过 AI 把题库文档整理后写入 SQLite 数据库（默认 `data/jsyGames.db`）。

页面采用明快活泼的现代儿童游戏风格：渐变色块、圆角卡片与丰富配色（紫 / 蓝 / 绿 / 橙 / 粉），深色文字保持清晰可读；两个游戏的场景、动物和学生全部用 Canvas 2D 程序化绘制，不加载任何外部字体、图片或 CDN 资源。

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
- 服务器只暴露 `/`、`/index.html`、`/favicon.svg`、`/src/**`、由 SQLite 实时生成的只读题库 `/data/questions.json`，以及 JSON 接口 `/api/settings`、`/api/quiz-best`；其余路径（`LICENSE`、`mcp/`、`lib/`、`tests/`、`server.mjs`、`data/seed-questions.json`、数据库文件等）一律 404。

## 玩法

### 首页 `#/`

- 两行游戏入口：`01 森林赛跑`、`02 老师点名`。
- 右上角设置：**年级**（一至六年级，手动选择，默认三年级）与**音效开关**，保存在 SQLite 数据库的 `settings` 表（通过 `/api/settings` 读写，所有浏览器/设备共用同一份设置）；浏览器 `localStorage` 仅作为接口异常时的回退缓存，并会在首次启用时把旧本机设置迁入数据库。年级不会自动升级。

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

- 准备页：手动选年级（写回设置）、选科目（语文 / 数学 / 英语），每科显示该年级可用题数与历史最佳成绩；题池不足时提示实际抽取数量，题池为空时给出提示并禁用「开始上课」。
- 课堂流程：显示题目 → 3–5 名同学举手 → 点一名举手的同学（点到没举手的会提示「这位同学没举手哦」）→ 气泡显示「名字：我选 B，xxx」→ 由你判断「答对了 / 答错了」→ 展示判定结果、该同学实际对错、正确答案与解析 → 下一题。
- 每题 5 题（题池不足时取全部）；满分 5，按判断正确数给出评语（5 对「火眼金睛的老师！」、3–4 对「很不错的老师」、其余「再听一节课吧」），并记录各科最佳成绩到 SQLite 的 `quiz_best` 表（通过 `/api/quiz-best` 读写，只保留更优成绩；`localStorage` 仅作回退缓存与首次迁移）。
- 小结页可「再来一局」（同科目同年级换题）、「换个科目」或「回首页」。每次重开与返回准备页都会重新拉取题库，MCP 写入新题后刷新页面即生效。

## 数据存储（SQLite）

单一数据源：`data/jsyGames.db`（SQLite，使用 Node 内置 `node:sqlite`，零 npm 依赖；默认路径相对仓库根解析，不依赖启动时的工作目录）。同一个数据库文件包含：

| 表 | 内容 |
| --- | --- |
| `questions` | 题库（每道题一行，`options` 以 JSON 数组文本保存） |
| `settings` | 年级与音效设置（单行） |
| `quiz_best` | 「老师点名」各科各年级最佳成绩 |
| `meta` | 版本、更新时间、初始化标记等元数据 |

- Web 端通过 `GET /data/questions.json` 读取题库（由 SQLite 实时生成的只读 JSON 视图，`Cache-Control: no-store`）；MCP 服务通过 `lib/question-bank.mjs` 读写同一数据库；设置与最佳成绩通过 `lib/settings-store.mjs` 读写同一数据库。
- 题库 JSON 视图的题目字段与旧版一致：

```json
{
  "version": 1,
  "updatedAt": "2026-12-28T06:00:00.000Z",
  "questions": [
    {
      "id": "math-g3-001",
      "subject": "math",
      "grade": 3,
      "stem": "24 × 3 = ?",
      "options": ["62", "72", "82", "69"],
      "answer": 1,
      "explain": "20×3=60，4×3=12，60+12=72。"
    }
  ]
}
```

- `subject`：`chinese`（语文）/ `math`（数学）/ `english`（英语）。
- `grade`：整数 `1–6`。
- 题型：统一四选一形式，`options` 长度 2–6（默认 4），`answer` 为正确选项下标（从 0 开始）。
- `explain`：非空字符串（可为 `""`，会给出警告但不阻断保存）。
- `id`：可省略；保存时自动生成 `{subject}-g{grade}-{3 位序号}`（取该科目该年级现有最大序号 +1）。
- 校验：批量保存**全有或全无**——任意一条不合法整批拒绝，并返回逐条错误。
- 去重：同 `subject + grade` 下规范化题干（去空白、全角转半角、转小写）相同视为重复；无 `id` 且重复会跳过并计入 `skippedDuplicates`；带已存在的 `id` 视为原地更新；`mode: "append"` 时已存在 `id` 会报错。
- 写入：SQLite 事务（`BEGIN IMMEDIATE` … `COMMIT`）整批原子提交；并发写入由 `busy_timeout` 等待锁；`updatedAt` 每次实际写入更新。
- 首次初始化与迁移：数据库为空时，服务器或 MCP 首次调用会自动建表并导入题目——若旧版 `data/questions.json` 存在则优先导入（保留已有题目与 `updatedAt`），否则导入只读种子 `data/seed-questions.json`，都没有则建空库。完成后写入初始化标记，此后即使删光题目也不会重新灌入种子。数据库文件损坏或旧版 JSON 损坏时会报错拒绝读写，不会覆盖数据。
- 种子题库：`data/seed-questions.json` 为只读种子，60 道自编模拟题，语文 / 数学 / 英语各 20 道，其中三年级各 12 道，其余年级各有示例题，保证一至六年级都能抽题。
- 环境变量：`JSYGAMES_DB` 覆盖 SQLite 数据库路径（容器、测试隔离用），`JSYGAMES_SEED` 覆盖种子文件路径；`JSYGAMES_BANK` 仅作为旧版 JSON 题库的迁移来源路径。
- `data/jsyGames.db` 是运行时文件，已被 `.gitignore` 忽略；全新克隆后首次启动会自动用种子创建 60 题。

### 服务器接口

| 方法与路径 | 说明 |
| --- | --- |
| `GET /data/questions.json` | 只读题库 JSON 视图（SQLite 实时生成，`no-store`） |
| `GET /api/settings` | 读取设置：`{ grade, sound, updatedAt }`；从未保存过时 `updatedAt` 为 `null`，返回默认三年级 + 音效开 |
| `PUT /api/settings` | 保存设置，可只传 `{ grade }`、`{ sound }` 或两者；非法值返回 400 |
| `GET /api/quiz-best` | 读取全部最佳成绩：`{ "math-g3": { correct, total, at }, ... }` |
| `PUT /api/quiz-best` | 提交一局成绩 `{ subject, grade, correct, total }`；仅当更优（正确率更高，或正确率相同且题数更多）时写入，返回 `{ entry, isNewBest }` |

## MCP 题库服务

`mcp/server.mjs` 用 Node 内置模块手写 stdio 行分隔 JSON-RPC 2.0，不依赖 `@modelcontextprotocol/sdk`。stdout 只输出协议消息，日志只写 stderr；支持 `initialize`（协议版本协商，兼容 `2025-11-25` / `2025-06-18` / `2025-03-26` / `2024-11-05`）、`notifications/*`、`ping`、`tools/list`、`tools/call`，请求按到达顺序串行处理。

### 提供的工具（7 个）

| 工具 | 作用 |
| --- | --- |
| `get_question_bank_overview` | 返回 `storage: "sqlite"`、`dbPath`（SQLite 数据库路径）、总题数、按年级与科目的计数矩阵、`version`、`updatedAt` |
| `get_question_schema` | 返回字段说明、合法枚举、示例题目与导入约定（写题前先看这个） |
| `list_questions` | 按 `grade` / `subject` 过滤分页列出题目摘要（`limit` 默认 50、最大 200，`offset` 默认 0） |
| `get_question` | 按 `id` 读取完整题目 |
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

仓库提供 `Dockerfile`、`docker-compose.yml`、`.dockerignore`：

- 基础镜像 `node:24-alpine`（多架构，amd64 / arm64 通用；纯 JS 无原生模块，无需编译工具链；使用镜像内 Node 24 自带的 `node:sqlite`）。
- 容器内以非 root 用户 `node`（UID 1000）运行，`HOST=0.0.0.0`、`PORT=4173`、`JSYGAMES_DB=/app/data/jsyGames.db`。
- 数据通过 bind mount 挂载宿主机 `./data` 到容器 `/app/data`；镜像内自带 `/app/seed-questions.json`，首次挂载空目录时会自动建库并导入种子题目（若旧版 `./data/questions.json` 存在则优先导入它）。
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
  - `tests/server-api.test.mjs`：HTTP `/api/settings` 与 `/api/quiz-best` 读写和校验、`/data/questions.json` 由 SQLite 实时生成、静态白名单、405/413/HEAD；
  - `tests/mcp-server.test.mjs`：子进程端到端 JSON-RPC（`initialize` 握手、`tools/list` 7 个工具、`get_question_schema`、校验失败 `isError`、保存后查询与概览、删除、非法 JSON 不崩溃、stdout 无杂输出）；
  - `tests/race-physics.test.mjs`：四档难度校准断言、同键与乱按更慢、固定种子 AI 可复现、冲线名次；
  - `tests/quiz-logic.test.mjs`：抽题数量与过滤、不重复、对错混合、举手 3–5 人不重复、错答不会选到正确项、判定计分、题池不足与空池。
- 前端页面曾在 Chromium（1280×720、1920×1080 与 1052×878 视口）实测：首页、森林赛跑与老师点名各页面及关键状态均无横向滚动、无布局溢出、按钮均在视口内；首页设置持久化、森林赛跑选动物/难度/倒计时/交替按键/同键反馈/失焦暂停/结算与重开、老师点名三科题数、完整 5 题流程（点击未举手提示、气泡、判定、反馈、解析、结算与最佳成绩）、题池为空提示、MCP 保存后刷新题数联动、静态服务器白名单 / MIME / 缓存头 / HEAD 请求均正常，浏览器控制台无报错。改用 SQLite 后再次实测：首页切换年级/音效写入 `/api/settings` 并落库，刷新页面与「老师点名」准备页同步恢复；完成一局点名后最佳成绩写入 `/api/quiz-best` 并落库。
- **Docker 构建与 NAS 部署未在本机验证**（开发机没有 Docker）：`Dockerfile`、`docker-compose.yml`、`.dockerignore` 已按 Node 24 Alpine 与 Compose 规范编写并静态核对，但未实际执行 `docker compose up --build`；首次部署请在 NAS 上确认能拉取 `node:24-alpine`（内置 `node:sqlite`）并检查容器日志与 `/app/data` 写入权限。
- **真实 MCP 客户端联调**：本机 MiniMax Code 的 `~/.minimax/mcp.json` 已配置并启用 `jsygames`（stdio：`node.exe` + 本仓库 `mcp/server.mjs`），已通过客户端工具实际调用 `mcp__jsygames__get_question_bank_overview` 验证接入；迁移 SQLite 后的 7 个工具读取、校验、写入、读回、删除与数据恢复由 `tests/mcp-server.test.mjs` 以相同 stdio 协议端到端覆盖。其他客户端（Claude Desktop、Cursor 等）需按上面的配置片段自行添加。若客户端拒绝握手或有兼容问题，请反馈客户端名称与版本。

## 目录结构

```
package.json                 scripts: start / mcp / test；无 dependencies
server.mjs                   零依赖服务器（静态白名单、题库 JSON 视图、设置/成绩 JSON API、MIME/缓存头/HEAD）
index.html                   单页入口（hash 路由：#/、#/race、#/quiz）
favicon.svg
Dockerfile                   node:24-alpine，非 root 用户 node
docker-compose.yml           NAS 一键部署编排（题库挂载 ./data）
.dockerignore
data/
  jsyGames.db                运行时 SQLite 数据库（git 忽略，首次启动自动生成；含题库/设置/最佳成绩）
  seed-questions.json        种子题库（只读，首次建库兜底）
lib/
  db.mjs                     SQLite 连接、建表、事务、元数据与路径解析（node:sqlite）
  question-schema.mjs        科目/年级枚举、校验规则、规范化与 ID 生成
  question-bank.mjs          题库读取、预览、保存、删除、概览（SQLite 事务）与旧 JSON 迁移
  settings-store.mjs         年级/音效设置与「老师点名」最佳成绩（SQLite）
mcp/
  server.mjs                 MCP stdio JSON-RPC 2.0 入口
  tools.mjs                  7 个工具定义、输入 schema 与 handler
src/
  app.js                     hash 路由 + 全局设置 + 音效上下文
  core/                      dom / storage（设置与成绩 API + 缓存回退）/ rng / audio / labels 小工具
  views/
    home.js                  首页
    race/                    森林赛跑：config、physics、animals、scene、race-view
    quiz/                    老师点名：students、logic、classroom、quiz-view
  styles/                    base / home / race / quiz
tests/                       自动化测试（node:test）
README.md
LICENSE                      MITNC-1.0
```
