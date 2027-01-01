// 시험용 서버: 저장소와 소스의 사본으로 wrangler dev 를 띄우고, 띄운 것만 끈다. wrangler 를 설치하지 않았으면 office-dev.mjs 가 대신한다.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function devServer(port) {
  await new Promise((resolve, reject) => {
    const probe = createServer()
      .once('error', () => reject(new Error(`${port} 포트가 이미 사용 중입니다.`)))
      .listen(port, '127.0.0.1', () => probe.close(resolve));
  });
  const state = mkdtempSync(join(tmpdir(), 'sajang-test-'));
  // wrangler dev 는 파일이 바뀌면 서버를 다시 띄운다. 시험 중에 누가 고쳐도 끊기지 않게 사본으로 돌린다.
  const app = join(state, 'app');
  for (const name of ['src', 'public', 'wrangler.jsonc']) cpSync(join(ROOT, name), join(app, name), { recursive: true });
  let server;
  const dev = { base: `http://127.0.0.1:${port}`, state, log: '', group: 0 };

  dev.start = async (vars) => {
    const real = existsSync(join(ROOT, 'node_modules/.bin/wrangler'));
    server = spawn(real ? 'npx' : process.execPath, [
      ...(real ? ['wrangler'] : ['--disable-warning=ExperimentalWarning', join(ROOT, 'test/office-dev.mjs')]), 'dev', '--config', join(app, 'wrangler.jsonc'), '--ip', '127.0.0.1', '--port', String(port), '--inspector-port', '0', '--persist-to', state,
      ...vars.flatMap((v) => ['--var', v]),
    ], { cwd: ROOT, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    dev.group = server.pid;
    server.stdout.on('data', (d) => { dev.log += d; });
    server.stderr.on('data', (d) => { dev.log += d; });
    for (let i = 0; ; i += 1) {
      if (server.exitCode !== null || i > 300) throw new Error(`wrangler dev 시작 실패\n${dev.log}`);
      try {
        if ((await fetch(`${dev.base}/api/config`)).ok) break;
      } catch { /* 아직 */ }
      await sleep(200);
    }
  };
  // detached 로 띄웠으므로 이 시험이 만든 프로세스 묶음만 종료된다.
  dev.stop = async () => {
    if (!server || server.exitCode !== null) return;
    const exited = new Promise((r) => server.once('exit', r));
    const kill = (sig) => (process.platform === 'win32' ? server.kill(sig) : process.kill(-server.pid, sig));
    try { kill('SIGTERM'); } catch { /* 이미 종료 */ }
    await Promise.race([exited, sleep(5000)]);
    try { kill('SIGKILL'); } catch { /* 이미 종료 */ }
  };
  dev.close = async () => {
    await dev.stop();
    rmSync(state, { recursive: true, force: true });
  };
  // 시험을 중간에 끊어도(Ctrl+C, timeout) 서버를 남기지 않는다.
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => {
      await dev.close();
      process.exit(1);
    });
  }
  return dev;
}
