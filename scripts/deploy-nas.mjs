import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { pipeline } from 'node:stream/promises';

const root = path.resolve(import.meta.dirname, '..');
const config = path.join(os.homedir(), '.ssh', 'jsygames-nas.conf');
const secretFile = path.join(os.homedir(), '.ssh', 'jsygames-nas.dpapi');
const sessionPassword = process.env.JSYGAMES_NAS_PASSWORD;
const sudoPassword = process.env.JSYGAMES_NAS_SUDO_PASSWORD;
delete process.env.JSYGAMES_NAS_PASSWORD;
delete process.env.JSYGAMES_NAS_SUDO_PASSWORD;
const archive = path.join(root, 'jsyGames-UGREEN.tar');
const remoteDir = process.env.JSYGAMES_NAS_DIR || '/docker/jsygames';

function windowsSecret(save) {
  if (process.platform!=='win32') throw Error('加密存储仅支持 Windows，请使用 JSYGAMES_NAS_PASSWORD');
  const code = save ? `
    $value = Read-Host 'NAS password' -AsSecureString
    if (!$value.Length) { throw 'Password is empty' }
    $value | ConvertFrom-SecureString | Set-Content -LiteralPath $env:JSYGAMES_SECRET_FILE -Encoding ASCII
  ` : `
    $value = Get-Content -LiteralPath $env:JSYGAMES_SECRET_FILE | ConvertTo-SecureString
    $cred = [pscredential]::new('nas',$value)
    [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
    [Console]::Write($cred.GetNetworkCredential().Password)
  `;
  const setup = "$ErrorActionPreference='Stop'; $env:PSModulePath = Join-Path $PSHOME 'Modules';";
  return execFileSync('powershell.exe',['-NoProfile','-Command',setup+code],{
    env:{...process.env,JSYGAMES_SECRET_FILE:secretFile},encoding:'utf8',
    stdio:save ? 'inherit' : ['ignore','pipe','inherit']
  });
}

function passwordClient() {
  if (process.platform!=='win32') return 'ssh';
  const git = execFileSync('where.exe',['git.exe'],{encoding:'utf8'}).split(/\r?\n/)[0];
  const client = path.resolve(path.dirname(git),'../usr/bin/ssh.exe');
  if (!fs.existsSync(client)) throw Error('自动登录需要 Git for Windows 自带的 OpenSSH');
  return client;
}

async function configure() {
  if (fs.existsSync(config)) return;
  if (!process.stdin.isTTY) throw Error('首次使用请在终端运行 npm run deploy:nas -- --init');
  const prompt = createInterface({input: process.stdin, output: process.stdout});
  try {
    const user = (await prompt.question('NAS SSH 用户名（不填密码）：')).trim();
    if (!/^[\p{L}\p{N}_.@-]+$/u.test(user)) throw Error('请输入有效用户名');
    const port = (await prompt.question('SSH 端口（默认 22）：')).trim() || '22';
    if (!/^\d{1,5}$/.test(port) || +port<1 || +port>65535) throw Error('SSH 端口无效');
    fs.mkdirSync(path.dirname(config), {recursive:true, mode:0o700});
    fs.writeFileSync(config, [
      'Host jsygames-nas', '  HostName 192.168.31.168', '  User '+user, '  Port '+port,
      '  # IdentityFile ~/.ssh/id_ed25519', '  ConnectTimeout 12', '  ServerAliveInterval 15', ''
    ].join('\n'), {flag:'wx',mode:0o600});
  } finally { prompt.close(); }
}

async function main() {
  const [mode='--deploy',...extra] = process.argv.slice(2);
  if (extra.length || !['--init','--check','--deploy','--help','--password','--forget'].includes(mode)) throw Error('参数无效，使用 --help 查看帮助');
  if (mode==='--help') {
    console.log('npm run deploy:nas -- --init   创建本机 SSH 配置\nnpm run deploy:nas -- --check  只检查远程环境\nnpm run deploy:nas             打包、上传、备份和部署');
    console.log('npm run deploy:nas -- --password  加密保存或更新密码\nnpm run deploy:nas -- --forget    删除本机保存的密码');
    return;
  }
  if (mode==='--forget') {
    fs.rmSync(secretFile,{force:true});
    console.log('已清除本机保存的 NAS 密码。');
    return;
  }
  await configure();
  console.log('SSH 配置：', config);
  if (mode==='--init') return;
  if (mode==='--password') {
    windowsSecret(true);
    console.log('密码已由 Windows 当前用户加密保存。请运行 npm run deploy:nas -- --check');
    return;
  }
  if (!/^\/[\p{L}\p{N}_. -]+(?:\/[\p{L}\p{N}_. -]+)+$/u.test(remoteDir) ||
      remoteDir.split('/').some(part=>part==='.' || part==='..')) throw Error('请指定 NAS 上的绝对项目路径');
  const deploy = mode==='--deploy';
  let digest = '-';
  if (deploy) {
    execFileSync(process.execPath, ['scripts/pack-nas.mjs','--tar'], {cwd:root,stdio:'inherit'});
    const hash = createHash('sha256');
    for await (const chunk of fs.createReadStream(archive)) hash.update(chunk);
    digest = hash.digest('hex');
  }
  const script = fs.readFileSync(path.join(import.meta.dirname,'nas-remote.sh'),'utf8').replaceAll('\r\n','\n');
  const quote = s => "'" + s.replaceAll("'", "'\\''") + "'";
  const command = 'sh -c '+quote(script)+' nas '+quote(remoteDir)+' '+digest+' '+randomUUID();
  const password = sessionPassword || (fs.existsSync(secretFile) ? windowsSecret(false) : '');
  if (password) {
    if (/[\r\n\0]/.test(password+(sudoPassword || ''))) throw Error('密码不能包含换行符或空字符');
    const code = await connect(command+' automatic',deploy,password);
    if (code!==0) throw Error('自动连接或部署失败，退出码 '+code+'。如密码已变更，请重新运行 --password。');
    return;
  }
  if (deploy) {
    const code = await connect(command+' upload',true);
    if (code===0) return;
    if (code!==77) throw Error('SSH 或远程部署失败，退出码 '+code);
    console.log('安装包已暂存。正在重新连接 NAS，请按提示完成 SSH 登录及 sudo 验证。');
  }
  const code = await connect(command+' interactive',false);
  if (code!==0) throw Error('SSH 或远程部署失败，退出码 '+code);
}

async function connect(command,uploading,password='') {
  const client = password ? passwordClient() : 'ssh';
  const args = [uploading || password ? '-T' : '-tt','-F',config];
  const env = {...process.env};
  if (password) {
    args.push('-o','StrictHostKeyChecking=yes','-o','NumberOfPasswordPrompts=1','-o','PreferredAuthentications=password');
    env.SSH_ASKPASS_REQUIRE='force';
    env.SSH_ASKPASS=path.join(import.meta.dirname,'nas-askpass.sh').replaceAll('\\','/');
    env.JSYGAMES_ASKPASS=password;
    if (process.platform==='win32') {
      const key = Object.keys(env).find(k=>k.toUpperCase()==='PATH');
      env[key]=path.dirname(client)+';'+env[key];
    }
  }
  const ssh = spawn(client,[...args,'jsygames-nas',command],{
    env,stdio:[uploading || password ? 'pipe' : 'inherit','inherit','inherit']
  });
  const closed = new Promise((resolve,reject)=>{
    ssh.once('error',reject);
    ssh.once('close',resolve);
  });
  async function* input() {
    if (password) yield Buffer.from((sudoPassword || password)+'\n');
    if (uploading) yield* fs.createReadStream(archive);
  }
  const upload = uploading || password ? pipeline(input(),ssh.stdin) : Promise.resolve();
  const results = await Promise.allSettled([closed,upload]);
  if (results[0].status==='rejected') throw results[0].reason;
  const code = results[0].value;
  if ((code===0 || code===77) && results[1].status==='rejected') throw results[1].reason;
  return code;
}

main().catch(error=>{console.error(error.message);process.exitCode=1;});
