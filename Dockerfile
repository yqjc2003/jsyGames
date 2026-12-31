FROM node:24-alpine

WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4173 \
    JSYGAMES_DB=/app/data/jsyGames.db \
    JSYGAMES_FLOWER_SEED=/app/seed-flowers.json \
    JSYGAMES_SEED=/app/seed-questions.json

# 只复制运行所需文件：纯 JS 零依赖，无需安装 npm 包或构建工具链。
COPY --chown=node:node package.json server.mjs index.html favicon.svg ./
COPY --chown=node:node src ./src
COPY --chown=node:node lib ./lib
COPY --chown=node:node mcp ./mcp
COPY --chown=node:node scripts/migrate-questions.mjs scripts/db-schema.mjs ./scripts/
COPY --chown=node:node data/seed-flowers.json ./seed-flowers.json
COPY --chown=node:node data/seed-questions.json ./seed-questions.json

# /app/data 是运行时数据目录（SQLite 数据库 jsyGames.db）；compose 会把宿主机 ./data 挂载到这里。
# 首次挂载空目录时，server.mjs 会自动建库并从 /app/seed-questions.json 导入 1000 道种子题；
# 旧目录启动时按编号迁移结构、补齐缺失题目；迁移前生成完整 SQLite 备份。
RUN mkdir -p /app/data && chown node:node /app/data

USER node
EXPOSE 4173

CMD ["node", "server.mjs"]
