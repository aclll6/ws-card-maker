import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const env = {
  ...process.env,
  ELECTRON_MIRROR:
    process.env.ELECTRON_MIRROR || 'https://npmmirror.com/mirrors/electron/',
  ELECTRON_BUILDER_BINARIES_MIRROR:
    process.env.ELECTRON_BUILDER_BINARIES_MIRROR ||
    'https://npmmirror.com/mirrors/electron-builder-binaries/',
};

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: rootDir,
      stdio: 'inherit',
      shell: isWin,
      env,
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(' ')} exited with code ${code}`));
    });
    child.on('error', reject);
  });
}

await run(npmCmd, ['run', 'build']);
await run(npmCmd, ['run', 'desktop:build']);

const builderBin = path.join(
  rootDir,
  'node_modules',
  '.bin',
  isWin ? 'electron-builder.cmd' : 'electron-builder',
);

await run(builderBin, ['--win', '--dir']);

const rceditBin = path.join(
  rootDir,
  'node_modules',
  'electron-winstaller',
  'vendor',
  'rcedit.exe',
);
const targetExe = path.join(rootDir, 'release', 'win-unpacked', 'WS Card Maker.exe');
const iconIco = path.join(rootDir, 'build', 'icon.ico');
if (isWin && fs.existsSync(rceditBin) && fs.existsSync(targetExe) && fs.existsSync(iconIco)) {
  await run(rceditBin, [targetExe, '--set-icon', iconIco]);
}
