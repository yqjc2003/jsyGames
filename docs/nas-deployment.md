# 绿联 NAS 部署与恢复手册

## 日常更新

已配置自动登录的电脑，在项目根目录运行以下命令即可。部署会打包当前工作区的应用文件，包含尚未提交的更改。升级会短暂停服，请等玩家保存进度后再执行。

```powershell
npm test
npm run deploy:nas -- --check
npm run deploy:nas
```

每一步成功后再执行下一步。看到“部署完成，拼豆数据库接口正常”后，访问 [游戏首页](http://192.168.31.168:4173/) 和 [彩虹拼豆](http://192.168.31.168:4173/#/beads)，打开「我的作品」核对旧进度。健康检查只验证容器内接口的 HTTP 状态，浏览器访问还取决于 NAS 端口映射和网络。

### 已验证的部署环境

| 项目 | 当前值 |
| --- | --- |
| SSH 主机 | `192.168.31.168` |
| NAS 项目目录 | `/volume1/docker/jsygames` |
| Compose 服务 / 容器 | `jsygames` / `jsygames-jsygames-1` |
| 实测 Compose / 镜像 | `v5.1.3` / `node:24-alpine` |
| 宿主机数据库 | `/volume1/docker/jsygames/storage/jsyGames.db` |
| 容器内数据库 | `/storage/jsyGames.db` |
| 备份目录 | `/volume1/docker/jsygames/backups/` |

本手册适用于 [NAS 编排文件](../scripts/nas-compose.yml) 的 `app` 和 `storage` 目录布局。仓库根目录的 Dockerfile 构建方案挂载 `./data`，请勿混用。

## 首次配置

本机需安装 Node.js 24 或更高版本、OpenSSH 和 tar。Windows 密码自动登录还会调用 Windows PowerShell 和 Git for Windows。NAS 需启用 SSH 和 Docker，能运行 `docker compose`，并能使用 `node:24-alpine` 镜像。无需开启 SFTP。

默认主机为 `192.168.31.168`，项目目录为 `/docker/jsygames`。在项目根目录用 PowerShell 执行以下命令。

SFTP 显示的目录可能与 SSH 绝对路径不同。默认路径没有编排文件时，脚本先从现有 jsygames 容器的 `/storage` 挂载定位项目，再尝试各存储卷上的 `docker/jsygames` 和 `Docker/jsygames`。发现多个候选目录会停止。若需手动指定，在 PowerShell 中设置 `$env:JSYGAMES_NAS_DIR = '/volume1/docker/jsygames'`，请换成实际路径。交互式 sudo 部署使用 NAS 的 `/tmp` 暂存 TAR 包。

```powershell
npm run deploy:nas -- --init
npm run deploy:nas -- --check
npm run deploy:nas
```

第一条只在本机创建 `~/.ssh/jsygames-nas.conf`，按提示输入用户名和 SSH 端口。已有文件不会覆盖，可以直接编辑。密码只在 OpenSSH 提示时输入。免交互运行时，先把本机 SSH 公钥添加到 NAS 账户的 `~/.ssh/authorized_keys`，在本机配置的 `IdentityFile` 指定相应私钥，带口令的密钥可通过 ssh-agent 解锁。不要把私钥或密码写入仓库。首次连接请核对 NAS 主机指纹。

第二条检查远程命令、Docker 权限和项目目录，不上传、不停服。请先核对输出的 SSH 目录及现有容器，再执行第三条。SSH 部署使用未压缩的 TAR 包，NAS 需要 Docker Compose 插件、tar、sha256sum、mktemp，无需 unzip。SSH 用户需能读写项目目录并有直接运行 Docker 或通过 sudo 运行 Docker 的权限，容器 UID 1000 需能写入 `storage`。

## Windows 自动登录

先用手动模式核对过主机指纹，再运行 `npm run deploy:nas -- --password`，按提示输入一次 NAS 密码。脚本使用 Windows 当前账户的 DPAPI 加密保存到 `~/.ssh/jsygames-nas.dpapi`。随后运行 `npm run deploy:nas -- --check` 或 `npm run deploy:nas`，脚本通过 Git for Windows 自带的 OpenSSH 自动登录，默认用同一个密码验证 sudo。更新密码时再次运行 `--password`，删除本机密文使用 `npm run deploy:nas -- --forget`。能以当前 Windows 用户运行的程序也能解密该文件，请仅在可信电脑上使用。

只在当前 PowerShell 窗口使用时，可执行 `$env:JSYGAMES_NAS_PASSWORD = (Get-Credential -UserName jingchen -Message 'NAS').GetNetworkCredential().Password`。环境变量优先于加密文件，sudo 密码不同时可单独设置 `JSYGAMES_NAS_SUDO_PASSWORD`。环境变量是明文，子进程可以继承，使用后执行 `Remove-Item Env:JSYGAMES_NAS_PASSWORD,Env:JSYGAMES_NAS_SUDO_PASSWORD -ErrorAction SilentlyContinue`。不要将密码写进脚本、仓库、命令历史或永久环境变量。

未配置自动登录时，如果 Docker 需要 sudo 密码，部署脚本会先暂存安装包，再打开交互式 SSH 连接。使用密码登录时可能要再次输入 SSH 密码，随后在 sudo 提示下输入 NAS 账号密码。脚本只对 Docker 命令使用 sudo，不改动 Docker 套接字权限。若账号没有 sudo 授权，请联系 NAS 管理员。

## 升级流程

`npm run deploy:nas` 重新打包并通过 SSH 上传，校验 SHA-256，使用新版脚本在临时数据库副本上预演迁移。升级时保留原 Compose 配置，停止服务后备份 `storage`、`app` 和编排文件至 `backups/时间戳.随机值/`，然后切换程序、重建容器并检查拼豆 API。旧备份不会自动删除。首次安装使用包内配置，默认端口 4173。

若新版已启动但健康检查失败，脚本会输出日志，不自动回写旧数据库。需要回退时，先停止服务并另存当前目录，再从同一份备份恢复应用、编排文件和存档。异常断电后如有残留的 `.deploy-lock`，请先确认没有部署在运行并检查备份和目录状态。

### 数据库迁移

1. [打包脚本](../scripts/pack-nas.mjs) 将应用、种子数据、迁移程序及整个 `lib/migrations` 放入安装包，排除本机数据库和备份。`npm run pack:nas` 生成手工上传用的 ZIP，SSH 部署自动生成 TAR。
2. [本机部署脚本](../scripts/deploy-nas.mjs) 调用 SSH 和[密码助手](../scripts/nas-askpass.sh)。[远程脚本](../scripts/nas-remote.sh) 校验包后启动一次性容器，在停服前执行 `node /release/scripts/db-schema.mjs check`。预演失败会中止升级。
3. 本次实机预演返回 `check-passed`、`target: 5` 和 `appliedOnCopy: []`，表示临时副本无需执行新的编号脚本。拼豆使用已有的 `game_state` 表。版本号是本次记录，后续升级以实际输出为准。
4. 正式迁移由新版服务启动时执行。新增 SQL 时遵循[迁移约定](../lib/migrations/README.md)，保留已执行脚本的文件名与内容。日常升级无需运行旧版题库替换命令。

## 查看日志与恢复备份

从 PowerShell 登录 NAS，之后的命令在 NAS 的 SSH 终端中执行。

```powershell
ssh -F "$HOME/.ssh/jsygames-nas.conf" jsygames-nas
```

```sh
cd /volume1/docker/jsygames
sudo docker compose ps
sudo docker compose logs --tail 80 jsygames
ls -lt backups
```

如果需要恢复，先确认选定的备份完整。此次成功升级的备份目录为 `backups/20270102-124144.PPdiJmwn`。以后应按目标版本选择对应目录。**恢复整份存档会让进度回到备份时刻**，务必保留当前数据以便找回之后的变化。

1. 核对备份中有 `app/server.mjs`、`docker-compose.yml` 和 `storage/jsyGames.db`，确认剩余空间充足。
2. 运行 `sudo docker compose stop jsygames`，确认容器已停止。将当前的 `app`、`storage` 和 `docker-compose.yml` 移到单独的保留目录，保持原有备份不变。
3. 从同一次备份完整复制上述三项回项目根目录，保留权限和属主。不要把不同时间的 SQLite 主文件、WAL 和 SHM 文件混合使用。
4. 运行 `sudo docker compose up -d --force-recreate --no-deps jsygames`，查看日志并在浏览器核对题库和作品。若项目名曾在绿联界面自定义，请在所有 Compose 命令中使用 `docker compose -p 实际项目名`。

## 常见问题

| 现象 | 处理方式 |
| --- | --- |
| 提示缺少 unzip | 确认本机使用最新脚本，SSH 部署输出应为 `jsyGames-UGREEN.tar`。 |
| Docker socket 权限不足 | 运行 `--check` 确认 sudo 验证通过。不要放宽 Docker 套接字权限。 |
| SSH 路径与 SFTP 不同 | 核对现有容器的挂载目录，必要时指定 `JSYGAMES_NAS_DIR` 后重新检查。 |
| 自动登录失败 | 检查环境变量是否覆盖了保存的密码。主机指纹异常时先独立核实 NAS 身份。 |
| 预演失败或容器无法写入 | 检查磁盘空间、`storage` 权限、数据库路径及迁移历史，修复后再部署。 |
| 服务启动后检查失败 | 查看日志和容器状态。先确认迁移执行情况，再决定是否恢复完整备份。 |
