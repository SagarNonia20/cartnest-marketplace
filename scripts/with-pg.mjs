import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PG_BIN = process.env.PG_BIN || 'C:\\Program Files\\PostgreSQL\\16\\bin';
const PG_DATA = path.join(ROOT, '.pgdata');
const PG_PORT = Number(process.env.PG_PORT || 5433);

function checkPortOpen(host, port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    socket.setTimeout(800);
    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

function runBin(exeName, args, opts = {}) {
  const fullExe = fs.existsSync(path.join(PG_BIN, `${exeName}.exe`))
    ? path.join(PG_BIN, `${exeName}.exe`)
    : exeName;
  const res = spawnSync(fullExe, args, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: false,
    ...opts
  });
  return res.status ?? 1;
}

async function ensurePgRunning() {
  const alreadyUp = await checkPortOpen('127.0.0.1', PG_PORT);
  if (alreadyUp) return { startedByUs: false };

  const initdbExe = path.join(PG_BIN, 'initdb.exe');
  if (!fs.existsSync(initdbExe)) {
    throw new Error(`PostgreSQL not listening on 127.0.0.1:${PG_PORT} and ${initdbExe} was not found. Start Docker Compose ("docker compose up -d") or install PostgreSQL 16.`);
  }

  if (!fs.existsSync(path.join(PG_DATA, 'PG_VERSION'))) {
    console.log('🐘 Initializing local PostgreSQL 16 cluster in .pgdata...');
    const pwFile = path.join(ROOT, '.pgpass_init.tmp');
    fs.writeFileSync(pwFile, 'cartnest_dev_pass\n', 'utf8');
    try {
      const code = runBin('initdb', [
        '-D', PG_DATA,
        '-U', 'cartnest',
        '-A', 'scram-sha-256',
        '--encoding=UTF8',
        '--locale=C',
        `--pwfile=${pwFile}`
      ]);
      if (code !== 0) throw new Error(`initdb exited with code ${code}`);
    } finally {
      fs.rmSync(pwFile, { force: true });
    }
  }

  console.log('🐘 Starting local PostgreSQL 16 server...');
  const logFile = path.join(PG_DATA, 'postgres.log');
  const startCode = runBin('pg_ctl', [
    '-D', PG_DATA,
    '-l', logFile,
    '-o', `-p ${PG_PORT} -h 127.0.0.1`,
    'start'
  ]);
  if (startCode !== 0) {
    throw new Error(`pg_ctl start exited with code ${startCode}. Check ${logFile}`);
  }

  // Ensure both cartnest_db and cartnest_test_db exist
  const envWithPw = { ...process.env, PGPASSWORD: 'cartnest_dev_pass' };
  for (const dbName of ['cartnest_db', 'cartnest_test_db']) {
    const check = spawnSync(path.join(PG_BIN, 'psql.exe'), [
      '-h', '127.0.0.1',
      '-p', String(PG_PORT),
      '-U', 'cartnest',
      '-d', 'postgres',
      '-tAc', `SELECT 1 FROM pg_database WHERE datname='${dbName}'`
    ], { env: envWithPw, encoding: 'utf8' });

    if (!String(check.stdout || '').trim().includes('1')) {
      console.log(`🗄️  Creating database ${dbName}...`);
      runBin('createdb', ['-h', '127.0.0.1', '-p', String(PG_PORT), '-U', 'cartnest', dbName], { env: envWithPw });
    }
  }

  return { startedByUs: true };
}

function stopPg() {
  console.log('🛑 Stopping temporary local PostgreSQL server...');
  runBin('pg_ctl', ['-D', PG_DATA, '-m', 'fast', 'stop']);
}

async function main() {
  const args = process.argv.slice(2);
  const keepAlive = args.includes('--keep-alive');
  const cmdArgs = args.filter((a) => a !== '--keep-alive');

  if (cmdArgs.length === 0) {
    console.error('Usage: node scripts/with-pg.mjs [--keep-alive] <command...>');
    process.exit(1);
  }

  const { startedByUs } = await ensurePgRunning();
  let exitCode = 0;

  try {
    const cmdLine = cmdArgs.join(' ');
    const child = spawnSync(cmdLine, {
      cwd: ROOT,
      stdio: 'inherit',
      shell: true,
      env: process.env
    });
    exitCode = child.status ?? 1;
  } finally {
    if (startedByUs && !keepAlive) {
      stopPg();
    }
  }

  process.exit(exitCode);
}

main().catch((err) => {
  console.error('❌ with-pg error:', err.message);
  process.exit(1);
});
