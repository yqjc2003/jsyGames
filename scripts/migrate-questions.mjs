/**
 * 题库迁移 CLI：把只读种子题库同步到 SQLite 数据库（幂等）。
 *
 * 用法：
 *   npm run db:migrate                     # auto：旧库自动升级到新版种子，已同步则跳过
 *   node scripts/migrate-questions.mjs --mode replace   # 强制用种子覆盖题库（先自动备份）
 *   node scripts/migrate-questions.mjs --mode sync      # 仅补齐缺失题目，不覆盖已有题
 *   node scripts/migrate-questions.mjs --db /path/to/jsyGames.db --seed /path/to/seed-questions.json
 *   node scripts/migrate-questions.mjs --json           # 机器可读输出
 */
import { migrateQuestionBank, readBank } from '../lib/question-bank.mjs';

function parseArgs(argv) {
  const opts = { mode: 'auto', backup: true, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--mode') {
      opts.mode = argv[++i];
    } else if (arg.startsWith('--mode=')) {
      opts.mode = arg.slice('--mode='.length);
    } else if (arg === '--db') {
      opts.dbPath = argv[++i];
    } else if (arg.startsWith('--db=')) {
      opts.dbPath = arg.slice('--db='.length);
    } else if (arg === '--seed') {
      opts.seedPath = argv[++i];
    } else if (arg.startsWith('--seed=')) {
      opts.seedPath = arg.slice('--seed='.length);
    } else if (arg === '--no-backup') {
      opts.backup = false;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  if (!['auto', 'sync', 'replace'].includes(opts.mode)) {
    throw new Error(`--mode 只能是 auto / sync / replace，收到：${opts.mode}`);
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    process.stdout.write(
      '用法：node scripts/migrate-questions.mjs [--mode auto|sync|replace] [--db PATH] [--seed PATH] [--no-backup] [--json]\n'
    );
    return;
  }

  const result = await migrateQuestionBank({
    mode: opts.mode,
    dbPath: opts.dbPath,
    seedPath: opts.seedPath,
    backup: opts.backup
  });

  if (opts.json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  const labels = {
    replaced: '已用新版种子替换题库',
    synced: '已补齐缺失题目',
    'up-to-date': '题库已是最新，无需迁移',
    skipped: '跳过迁移（种子缺失或为空）'
  };
  process.stdout.write(`[migrate] ${labels[result.status] ?? result.status}（${result.mode}）\n`);
  process.stdout.write(`[migrate] 题目数：${result.before} → ${result.after}；种子版本：${result.seedVersion ?? '-'}\n`);
  if (result.backupPath) {
    process.stdout.write(`[migrate] 迁移前题库已备份：${result.backupPath}\n`);
  }
  if (result.status === 'skipped') {
    process.stdout.write(`[migrate] 种子路径：${result.seedPath}\n`);
    return;
  }

  const bank = await readBank({ dbPath: opts.dbPath, seedPath: opts.seedPath });
  const byEdition = {};
  for (const question of bank.questions) {
    byEdition[question.edition] = (byEdition[question.edition] ?? 0) + 1;
  }
  process.stdout.write(`[migrate] 当前各版本题量：${JSON.stringify(byEdition)}\n`);
}

main().catch((error) => {
  process.stderr.write(`[migrate] 失败：${error?.message ?? String(error)}\n`);
  process.exitCode = 1;
});
