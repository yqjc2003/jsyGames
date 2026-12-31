# SQLite 迁移目录

新增的数据库变更统一放在这里，按唯一递增编号命名，例如 `0002_add_score_index.sql`。迁移脚本进入 Git；实际数据库、快照和用户存档不进入 Git。

## 两个执行阶段

- **结构迁移（默认）**：建表、增加字段、索引等。数据库首次打开时先兼容历史版本（基础结构版本 5），再执行未登记的结构脚本。HTTP、MCP 和命令行共享该入口。
- **数据迁移**：脚本的独立一行注释写 `-- jsy-migration: data`，服务启动先初始化旧题库/花卉，随后再执行数据脚本，避免覆盖旧 JSON。手工执行 `npm run db:schema -- apply` 也会处理数据脚本。

同一个阶段按版本顺序执行。编号不可复用，已执行的脚本不得删除、改名或改内容。已应用 SQL 使用 SHA-256 校验；原先未记录校验值的脚本第一次升级仅登记当前文件，不重复执行。

每次升级先锁住写入，并为已有 SQLite 数据库生成一致性备份 `jsyGames.db.bak-schema-<时间>-<随机值>.db`。同一阶段的待执行脚本、历史记录和基础结构升级在同一事务内提交；失败回滚，备份仍保留，服务不会继续启动。脚本中不得自带 BEGIN / COMMIT / ROLLBACK / SAVEPOINT、ATTACH / DETACH、PRAGMA 或 VACUUM。

## 维护者命令

```bash
npm run db:schema -- status             # 只读查看当前版本和待执行脚本
npm run db:schema -- check              # 在独立临时快照上预演，不修改原数据库
npm run db:schema -- apply              # 停服后的手工升级，自动备份
```

默认使用 `JSYGAMES_DB` 或项目数据目录，支持 `--db PATH` 和 `--json`；测试可通过 `JSYGAMES_MIGRATIONS_DIR` 指定隔离脚本目录。升级 NAS 时继续保留原 storage 目录，通常只需替换 app 并重启。建议升级前停服并备份整个 storage。恢复时先停服、保留现有数据库和 WAL 等文件，再用对应升级前的完整备份恢复；程序不会未经确认自动覆盖现有库。

`0001_seed_questions.sql` 是从 `data/seed-questions.sql` 转换的 1000 道三年级题数据迁移，已有同 ID 题目不替换，其他题目、设置、成绩、作答权重等数据不删除。已登记后重启不会再次导入。若需要有意替换旧题库，使用独立题库迁移工具并另行备份，勿把覆盖操作混入自动结构升级。
