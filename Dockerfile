FROM node:24-alpine

WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4173 \
    JSYGAMES_SEED=/app/seed-questions.json

# 只复制运行所需文件：纯 JS 零依赖，无需安装 npm 包或构建工具链。
COPY --chown=node:node package.json server.mjs index.html favicon.svg ./
COPY --chown=node:node src ./src
COPY --chown=node:node lib ./lib
COPY --chown=node:node mcp ./mcp
COPY --chown=node:node data/seed-questions.json ./seed-questions.json

# /app/data 是运行时题库目录；compose 会把宿主机 ./data 挂载到这里。
# 首次挂载空目录时，server.mjs 会从 /app/seed-questions.json 初始化 questions.json。
RUN mkdir -p /app/data && chown node:node /app/data

USER node
EXPOSE 4173

CMD ["node", "server.mjs"]
