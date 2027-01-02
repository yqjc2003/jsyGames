import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const stage = fs.mkdtempSync(path.join(root, '.nas-build-'));
const sshDeploy = process.argv[2] === '--tar';
const output = path.join(root, sshDeploy ? 'jsyGames-UGREEN.tar' : 'jsyGames-UGREEN.zip');
try {
  for (const file of [
    'src', 'lib', 'mcp', 'server.mjs', 'index.html', 'favicon.svg', 'package.json',
    'LICENSE', 'data/seed-flowers.json', 'data/seed-questions.json', 'scripts/migrate-questions.mjs', 'scripts/db-schema.mjs'
  ]) {
    fs.cpSync(path.join(root, file), path.join(stage, 'app', file), { recursive: true });
  }
  fs.copyFileSync(path.join(root, 'scripts/nas-compose.yml'), path.join(stage, 'docker-compose.yml'));
  fs.mkdirSync(path.join(stage, 'storage'));
  fs.writeFileSync(path.join(stage, 'storage/keep.txt'), 'Game saves live here. Keep this directory when upgrading.');
  const entries = ['app', 'storage', 'docker-compose.yml'];
  const archive = sshDeploy ? 'release.tar' : 'release.zip';
  const useTar = process.platform === 'win32' || process.platform === 'darwin';
  const [command, ...flags] = sshDeploy ? ['tar','-cf'] : useTar ? ['tar','-a','-cf'] : ['zip','-qr'];
  execFileSync(command, [...flags, archive, ...entries], { cwd: stage, stdio: 'inherit' });
  fs.renameSync(path.join(stage, archive), output);
  console.log(output);
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
