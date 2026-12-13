import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';
const devUrl = 'http://127.0.0.1:5173';

function runStep(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: rootDir,
      stdio: 'inherit',
      shell: isWin,
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(' ')} exited with code ${code}`));
    });
    child.on('error', reject);
  });
}

function waitForUrl(url, timeoutMs = 30000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const probe = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timed out waiting for ${url}`));
        } else {
          setTimeout(probe, 250);
        }
      });
    };
    probe();
  });
}

await runStep(process.execPath, [path.join(rootDir, 'scripts', 'build-electron.mjs')]);

const viteProc = spawn(
  npmCmd,
  ['run', 'dev', '--', '--host', '127.0.0.1', '--port', '5173', '--strictPort'],
  {
    cwd: rootDir,
    stdio: 'inherit',
    shell: isWin,
  },
);

const cleanup = () => {
  if (!viteProc.killed) {
    viteProc.kill();
  }
};

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);

try {
  await waitForUrl(devUrl);
  const electronBin = path.join(
    rootDir,
    'node_modules',
    '.bin',
    isWin ? 'electron.cmd' : 'electron',
  );
  const electronProc = spawn(electronBin, ['.'], {
    cwd: rootDir,
    stdio: 'inherit',
    shell: isWin,
    env: {
      ...process.env,
      VITE_DEV_SERVER_URL: devUrl,
    },
  });

  await new Promise((resolve) => {
    electronProc.on('exit', resolve);
  });
} finally {
  cleanup();
}
