#!/bin/sh
set -eu
dir=$1
digest=$2
ticket=${3:-}
mode=${4:-upload}
fail() { echo "$*" >&2; exit 1; }
use_sudo=no
engine() {
  if [ "$use_sudo" != yes ]; then
    docker "$@"
  elif [ "$mode" = automatic ]; then
    # 非交互 SSH 的子 shell 可能不共享 sudo 时间戳。
    printf '%s\n' "$nas_password" | sudo -S -p '' docker "$@"
  else
    sudo docker "$@"
  fi
}
compose() {
  if [ -n "${COMPOSE_PROJECT_NAME:-}" ]; then
    engine compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.yml "$@" </dev/null
  else
    engine compose -f docker-compose.yml "$@" </dev/null
  fi
}

for tool in docker tar sha256sum mktemp; do
  command -v "$tool" >/dev/null || fail "缺少命令 $tool"
done
case "$dir" in /*/*) ;; *) fail '部署路径无效' ;; esac
case "$ticket" in *[!a-f0-9-]*) fail '无效的传输编号' ;; esac
# sudo 验证前尚不能从容器获知真实的宿主机路径。
incoming="/tmp/jsygames-upload-$ticket"
drop_upload() {
  if [ "$mode" = interactive ] && [ "$digest" != - ] && [ -n "$ticket" ]; then
    rm -f "$incoming/release.tar"
    rmdir "$incoming" 2>/dev/null || true
  fi
}
if [ "$mode" = interactive ] && [ "$digest" != - ]; then
  [ -n "$ticket" ] && [ -f "$incoming/release.tar" ] || fail '未找到暂存包，请重新部署'
  trap drop_upload EXIT
fi
if [ "$mode" = automatic ]; then
  IFS= read -r nas_password || fail '未收到 sudo 凭据'
fi
if ! docker info </dev/null >/dev/null 2>&1; then
  command -v sudo >/dev/null || fail '当前账号无法访问 Docker，NAS 也没有 sudo。请使用 NAS 管理员授权的账号。'
  use_sudo=yes
  if [ "$mode" = automatic ]; then
    engine info >/dev/null || fail 'sudo 验证失败，请检查密码和 Docker 权限'
  elif [ "$mode" = interactive ]; then
    echo '当前账号无法直接访问 Docker，请按 sudo 提示输入 NAS 账号密码。'
    sudo docker info >/dev/null || fail 'sudo 无法访问 Docker，请确认账号有 sudo 权限且 Docker 服务已启动。'
  elif ! sudo -n docker info </dev/null >/dev/null 2>&1; then
    [ -n "$ticket" ] && [ "$digest" != - ] || fail '请用新版部署脚本进行交互验证'
    (umask 077; mkdir "$incoming") || fail '无法在 NAS 的 /tmp 暂存安装包'
    trap 'rm -f "$incoming/release.tar"; rmdir "$incoming"' EXIT
    echo 'Docker 需要交互验证，正在暂存安装包…'
    cat > "$incoming/release.tar"
    printf '%s  %s\n' "$digest" "$incoming/release.tar" | sha256sum -c -
    trap - EXIT
    exit 77
  fi
fi
if [ "$use_sudo" = no ]; then unset nas_password; fi
engine compose version </dev/null
ids=$(engine ps -aq --filter label=com.docker.compose.service=jsygames </dev/null)
found=''
consider_dir() {
  candidate=$1
  if [ -n "$found" ] && ! [ "$candidate" -ef "$found" ]; then
    fail "找到多个项目：$found 和 $candidate，请指定 JSYGAMES_NAS_DIR"
  fi
  found=$candidate
}
if [ "$dir" = /docker/jsygames ] && [ ! -f "$dir/docker-compose.yml" ]; then
  for id in $ids; do
    mount=$(engine inspect -f '{{range .Mounts}}{{if eq .Destination "/storage"}}{{.Source}}{{end}}{{end}}' "$id" </dev/null)
    case "$mount" in
      /*/storage) consider_dir "${mount%/storage}" ;;
      *) fail "现有容器 $id 没有标准的 storage 挂载，已停止以防覆盖数据" ;;
    esac
  done
  if [ -z "$found" ]; then
    for candidate in /volume[0-9]*/docker/jsygames /volume[0-9]*/Docker/jsygames; do
      if [ -d "$candidate" ]; then consider_dir "$candidate"; fi
    done
  fi
  if [ -n "$found" ]; then dir=$found; fi
fi
echo "SSH 部署目录：$dir"
if [ -n "$ids" ] && [ ! -f "$dir/docker-compose.yml" ]; then
  fail '已发现 jsygames 容器，但无法读取该目录的 docker-compose.yml。请核对路径和 SSH 目录权限。'
fi
if [ ! -d "$dir" ]; then
  [ -w "$(dirname "$dir")" ] || fail "未找到可用目录 $dir，请用 JSYGAMES_NAS_DIR 指定 SSH 下的实际路径"
  if [ "$digest" = - ]; then echo "首次安装将创建 $dir"; exit 0; fi
  mkdir "$dir"
fi
cd "$dir"
[ -w . ] || fail "目录不可写 $dir"
[ ! -e .deploy-lock ] || fail '已有部署锁，请确认没有部署正在运行'
existing=no
if [ -f docker-compose.yml ]; then
  existing=yes
  [ -f app/server.mjs ] && [ -d storage ] || fail '目录与绿联 NAS 包不匹配，请检查 app 和 storage'
  compose config --services | grep -qx jsygames || fail '没有找到 jsygames 服务'
  [ -w storage ] || fail 'SSH 用户无法写入 storage'
  # 绿联界面的项目名可能与目录名不同，避免另起一套同名服务。
  for id in $ids; do
    mounted=$(engine inspect -f '{{range .Mounts}}{{if eq .Destination "/storage"}}{{.Source}}{{end}}{{end}}' "$id" </dev/null)
    if [ -d "$mounted" ] && [ "$mounted" -ef storage ]; then
      COMPOSE_PROJECT_NAME=$(engine inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$id" </dev/null)
      export COMPOSE_PROJECT_NAME
      break
    fi
  done
  current=$(compose ps -aq jsygames)
  for id in $current; do
    data_dir=$(engine inspect -f '{{range .Mounts}}{{if eq .Destination "/storage"}}{{.Source}}{{end}}{{end}}' "$id" </dev/null)
    [ -d "$data_dir" ] && [ "$data_dir" -ef storage ] || fail '现有容器数据目录与部署目录不符，停止部署'
  done
  echo "升级现有项目 $dir，保留 docker-compose.yml 和 storage"
  compose ps
else
  [ ! -e app ] && [ ! -e storage ] || fail '发现已有数据但没有 docker-compose.yml，请核对目录'
  echo "首次安装到 $dir"
fi
[ "$digest" != - ] || exit 0

mkdir .deploy-lock
stage=''
backup=''
stopped=no
cleanup() {
  result=$?
  trap - EXIT
  drop_upload
  if [ "$result" != 0 ]; then
    echo "部署失败，备份位置：$backup" >&2
    # 只在新版尚未启动、数据库尚未变更时恢复旧服务。
    if [ "$stopped" = yes ]; then
      if [ ! -e app ] && [ -d "$backup/app" ]; then mv "$backup/app" app; fi
      compose start jsygames || true
    fi
  fi
  if [ -n "$stage" ]; then rm -rf "$stage"; fi
  rmdir .deploy-lock
  exit "$result"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
stage=$(mktemp -d "$dir/.release.XXXXXXXX")
if [ "$mode" = interactive ]; then
  mv "$incoming/release.tar" "$stage/release.tar"
else
  echo '正在接收 NAS 包…'
  cat > "$stage/release.tar"
fi
printf '%s  %s\n' "$digest" "$stage/release.tar" | sha256sum -c -
tar -xf "$stage/release.tar" -C "$stage"
for file in server.mjs scripts/db-schema.mjs lib/migrations/0001_seed_questions.sql; do
  [ -f "$stage/app/$file" ] || fail "缺少 $file"
done
if [ "$existing" = no ]; then
  mkdir storage
  mv "$stage/docker-compose.yml" .
  mv "$stage/app" .
fi

echo '检查容器写权限，在临时副本上预演数据库迁移…'
if [ "$existing" = yes ]; then release="$stage/app"; else release="$dir/app"; fi
compose run --rm --no-deps -T -v "$release:/release:ro" jsygames sh -ec '
  test "$JSYGAMES_DB" = /storage/jsyGames.db && test -w /storage || {
    echo "请检查数据库路径及 storage 对容器 UID 1000 的写权限" >&2; exit 1;
  }
  node /release/scripts/db-schema.mjs check
'
if [ "$existing" = yes ]; then
  mkdir -p backups
  backup=$(mktemp -d "$dir/backups/$(date +%Y%m%d-%H%M%S).XXXXXXXX")
  cp docker-compose.yml "$backup/"
  running=$(compose ps -q jsygames)
  compose stop jsygames
  if [ -n "$running" ]; then stopped=yes; fi
  cp -a storage "$backup/"
  mv app "$backup/app"
  mv "$stage/app" app
  echo "旧版及数据库备份：$backup"
fi
stopped=no
compose up -d --force-recreate --no-deps jsygames
for attempt in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
  if compose exec -T jsygames node -e '
    fetch("http://127.0.0.1:4173/api/game-state/beads",{signal:AbortSignal.timeout(2500)})
      .then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))
  ' 2>/dev/null; then
    echo '部署完成，拼豆数据库接口正常'
    compose port jsygames 4173
    exit 0
  fi
  sleep 2
done
compose logs --tail 40 jsygames
fail '健康检查失败，请查看日志。未自动回退数据库。'
