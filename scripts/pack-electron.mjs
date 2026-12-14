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
  const useShell = isWin && /\.(cmd|bat)$/i.test(cmd);
  const finalArgs = useShell
    ? args.map((a) => (/\s/.test(a) ? `"${a}"` : a))
    : args;
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, finalArgs, {
      cwd: rootDir,
      stdio: 'inherit',
      shell: useShell,
      env,
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(' ')} exited with code ${code}`));
    });
    child.on('error', reject);
  });
}

function syncDir(srcDir, dstDir) {
  if (!fs.existsSync(srcDir)) return;
  fs.rmSync(dstDir, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(dstDir), { recursive: true });
  fs.cpSync(srcDir, dstDir, { recursive: true });
}

function globToRegExp(globPattern) {
  let regex = '^';
  for (let i = 0; i < globPattern.length; i += 1) {
    const ch = globPattern[i];
    if (ch === '*') {
      if (globPattern[i + 1] === '*') {
        if (globPattern[i + 2] === '/') {
          regex += '(?:.*/)?';
          i += 2;
        } else {
          regex += '.*';
          i += 1;
        }
      } else {
        regex += '[^/]*';
      }
    } else if ('\\^$.|+?()[]{}'.includes(ch)) {
      regex += `\\${ch}`;
    } else {
      regex += ch;
    }
  }
  return new RegExp(`${regex}$`);
}

function loadDistWhitelistPatterns(ymlPath) {
  const raw = fs.readFileSync(ymlPath, 'utf8');
  const lines = raw.split(/\r?\n/);
  const includes = [];
  const excludes = [];
  let inFiles = false;
  for (const line of lines) {
    if (/^files:\s*$/.test(line)) {
      inFiles = true;
      continue;
    }
    if (inFiles && /^\S/.test(line)) {
      break;
    }
    if (!inFiles) continue;
    const match = /^\s*-\s*(?:"([^"]+)"|'([^']+)'|(\S.*))\s*$/.exec(line);
    if (!match) continue;
    const entry = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (entry.startsWith('!dist/')) {
      excludes.push(globToRegExp(entry.slice(1)));
    } else if (entry.startsWith('dist/')) {
      includes.push(globToRegExp(entry));
    }
  }
  return { includes, excludes };
}

function walkFilesRel(baseDir, currentDir = baseDir, acc = []) {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      walkFilesRel(baseDir, fullPath, acc);
    } else if (entry.isFile()) {
      acc.push(path.relative(baseDir, fullPath).replace(/\\/g, '/'));
    }
  }
  return acc;
}

function syncWhitelistedDist(srcDistDir, dstDistDir, ymlPath) {
  const { includes, excludes } = loadDistWhitelistPatterns(ymlPath);
  if (includes.length === 0) {
    throw new Error(`No dist/* whitelist entries found in ${ymlPath}`);
  }
  const allRel = walkFilesRel(srcDistDir);
  const kept = allRel.filter((rel) => {
    const prefixed = `dist/${rel}`;
    const included = includes.some((re) => re.test(prefixed));
    if (!included) return false;
    return !excludes.some((re) => re.test(prefixed));
  });

  fs.rmSync(dstDistDir, { recursive: true, force: true });
  fs.mkdirSync(dstDistDir, { recursive: true });
  let totalBytes = 0;
  for (const rel of kept) {
    const srcFile = path.join(srcDistDir, rel);
    const dstFile = path.join(dstDistDir, rel);
    fs.mkdirSync(path.dirname(dstFile), { recursive: true });
    fs.copyFileSync(srcFile, dstFile);
    totalBytes += fs.statSync(srcFile).size;
  }
  return { count: kept.length, totalBytes };
}

const syncOnly = process.argv.includes('--sync');

await run(npmCmd, ['run', 'build']);
await run(npmCmd, ['run', 'desktop:build']);

const unpackedDir = path.join(rootDir, 'release', 'win-unpacked');
const appDir = path.join(unpackedDir, 'resources', 'app');
const projectsDir = path.join(unpackedDir, 'projects');
const rceditBin = path.join(
  rootDir,
  'node_modules',
  'electron-winstaller',
  'vendor',
  'rcedit.exe',
);
const targetExe = path.join(unpackedDir, 'WS Card Maker.exe');
const iconIco = path.join(rootDir, 'build', 'icon.ico');

if (syncOnly && fs.existsSync(appDir)) {
  // Fast incremental sync into existing asar:false unpacked app; enforces electron-builder.yml whitelist & never touches projects/
  const ymlPath = path.join(rootDir, 'electron-builder.yml');
  const { count, totalBytes } = syncWhitelistedDist(
    path.join(rootDir, 'dist'),
    path.join(appDir, 'dist'),
    ymlPath,
  );
  syncDir(path.join(rootDir, 'dist-electron'), path.join(appDir, 'dist-electron'));
  const pkgSrc = path.join(rootDir, 'package.json');
  if (fs.existsSync(pkgSrc)) {
    fs.copyFileSync(pkgSrc, path.join(appDir, 'package.json'));
  }
  const buildSrc = path.join(rootDir, 'build');
  const buildDst = path.join(appDir, 'build');
  if (fs.existsSync(buildSrc)) {
    fs.mkdirSync(buildDst, { recursive: true });
    for (const iconName of ['icon.ico', 'icon.png']) {
      const srcFile = path.join(buildSrc, iconName);
      if (fs.existsSync(srcFile)) {
        fs.copyFileSync(srcFile, path.join(buildDst, iconName));
      }
    }
  }
  const mb = (totalBytes / (1024 * 1024)).toFixed(2);
  console.log(
    `Synced ${count} whitelisted dist files (${mb} MB), dist-electron/, package.json, build/icon.* -> ${appDir} (projects/ untouched)`,
  );
} else {
  const builderBin = path.join(
    rootDir,
    'node_modules',
    '.bin',
    isWin ? 'electron-builder.cmd' : 'electron-builder',
  );

  // Atomically preserve release/win-unpacked/projects before electron-builder cleans win-unpacked/
  let projectsBackupDir = null;
  if (fs.existsSync(projectsDir)) {
    const backupCandidate = path.join(
      rootDir,
      'release',
      `.projects-backup-${Date.now()}`,
    );
    fs.mkdirSync(path.dirname(backupCandidate), { recursive: true });
    fs.renameSync(projectsDir, backupCandidate);
    projectsBackupDir = backupCandidate;
    console.log(`Preserved existing projects/ -> ${projectsBackupDir}`);
  }

  try {
    await run(builderBin, ['--win', '--dir']);
  } finally {
    if (projectsBackupDir && fs.existsSync(projectsBackupDir)) {
      if (fs.existsSync(unpackedDir)) {
        if (fs.existsSync(projectsDir)) {
          fs.rmSync(projectsDir, { recursive: true, force: true });
        }
        fs.renameSync(projectsBackupDir, projectsDir);
        console.log(`Restored projects/ -> ${projectsDir}`);
      } else {
        console.warn(
          `Warning: ${unpackedDir} missing after build; your projects/ backup is preserved at ${projectsBackupDir}`,
        );
      }
    }
  }

  if (isWin && fs.existsSync(targetExe) && fs.existsSync(iconIco)) {
    if (fs.existsSync(rceditBin)) {
      await run(rceditBin, [targetExe, '--set-icon', iconIco]);
    } else {
      console.warn(
        `[pack-electron] Warning: ${rceditBin} not found; ${targetExe} kept default Electron executable icon.`,
      );
    }
  }
}
