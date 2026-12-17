import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PG_BIN = process.env.PG_BIN || 'C:\\Program Files\\PostgreSQL\\16\\bin';
const PG_DATA = path.join(ROOT, '.pgdata');
const PG_PORT = 5433;
const VITE_BIN = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const PW_BIN = path.join(ROOT, 'node_modules', '@playwright', 'test', 'cli.js');

function checkPort(port) {
  const tryHost = (host) =>
    new Promise((resolve) => {
      const sock = net.createConnection({ host, port });
      sock.setTimeout(600);
      sock.on('connect', () => { sock.destroy(); resolve(true); });
      sock.on('error', () => resolve(false));
      sock.on('timeout', () => { sock.destroy(); resolve(false); });
    });
  return Promise.all([tryHost('127.0.0.1'), tryHost('::1')]).then(([v4, v6]) => v4 || v6);
}

async function waitForPort(port, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await checkPort(port)) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for port ${port}`);
}

async function ensurePg() {
  if (await checkPort(PG_PORT)) return false;
  const pgCtl = path.join(PG_BIN, 'pg_ctl.exe');
  if (!fs.existsSync(pgCtl)) throw new Error('PostgreSQL 16 pg_ctl.exe not found');
  const statusRes = spawnSync(pgCtl, ['-D', PG_DATA, 'status'], { cwd: ROOT, stdio: 'ignore' });
  if (statusRes.status === 0) return false;
  const pidFile = path.join(PG_DATA, 'postmaster.pid');
  if (fs.existsSync(pidFile)) {
    try { fs.rmSync(pidFile, { force: true }); } catch {}
  }
  const logDir = path.join(ROOT, 'node_modules', '.cache');
  fs.mkdirSync(logDir, { recursive: true });
  const logFile = path.join(logDir, `pg-${Date.now()}.log`);
  const res = spawnSync(pgCtl, ['-D', PG_DATA, '-l', logFile, '-o', `-p ${PG_PORT} -h 127.0.0.1`, 'start'], {
    cwd: ROOT,
    stdio: 'inherit'
  });
  if (res.status !== 0) throw new Error(`Failed to start PostgreSQL (see ${logFile})`);
  return true;
}

function stopPg() {
  const pgCtl = path.join(PG_BIN, 'pg_ctl.exe');
  spawnSync(pgCtl, ['-D', PG_DATA, '-m', 'fast', 'stop'], { cwd: ROOT, stdio: 'inherit' });
}

async function main() {
  const runE2e = process.argv.includes('--e2e');
  const startedPg = await ensurePg();

  const children = [];
  const spawnNode = (args, cwd, label) => {
    const child = spawn(process.execPath, args, {
      cwd,
      stdio: 'inherit',
      shell: false,
      env: process.env
    });
    child.on('error', (err) => console.error(`[${label}] error:`, err));
    children.push(child);
    return child;
  };

  const cleanup = () => {
    for (const c of children) {
      try {
        if (process.platform === 'win32' && c.pid) {
          spawnSync('taskkill', ['/PID', String(c.pid), '/T', '/F'], { stdio: 'ignore' });
        } else {
          c.kill('SIGTERM');
        }
      } catch {}
    }
    if (startedPg) stopPg();
  };

  process.on('SIGINT', () => { cleanup(); process.exit(0); });
  process.on('SIGTERM', () => { cleanup(); process.exit(0); });

  try {
    spawnNode([path.join(ROOT, 'apps', 'api', 'src', 'server.js')], path.join(ROOT, 'apps', 'api'), 'API');
    spawnNode([VITE_BIN, '--port', '5173'], path.join(ROOT, 'apps', 'buyer'), 'BUYER');
    spawnNode([VITE_BIN, '--port', '5174'], path.join(ROOT, 'apps', 'seller'), 'SELLER');
    spawnNode([VITE_BIN, '--port', '5175'], path.join(ROOT, 'apps', 'admin'), 'ADMIN');

    await Promise.all([waitForPort(4100), waitForPort(5173), waitForPort(5174), waitForPort(5175)]);
    console.log('\n✅ CartNest is live!');
    console.log('   • Buyer Storefront: http://localhost:5173');
    console.log('   • Seller Central:   http://localhost:5174');
    console.log('   • Admin Console:    http://localhost:5175');
    console.log('   • REST API v1 Docs: http://localhost:4100/api/v1/docs\n');

    if (runE2e) {
      const pw = spawnSync(process.execPath, [PW_BIN, 'test'], { cwd: ROOT, stdio: 'inherit', shell: false });
      cleanup();
      process.exit(pw.status ?? 1);
    }
  } catch (err) {
    cleanup();
    throw err;
  }
}

main().catch((err) => {
  console.error('❌ Launcher failed:', err);
  process.exit(1);
});
