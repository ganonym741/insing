#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function parseArgs(argv) {
  let type = 'patch';
  let dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--type' && argv[i + 1]) {
      type = argv[i + 1];
      i++;
    } else if (argv[i] === '--dry-run') {
      dryRun = true;
    }
  }
  return { type, dryRun };
}

function incrementSemver(version, type) {
  const match = version.trim().match(/^(\d+)\.(\d+)\.(\d+)(.*)$/);
  if (!match) {
    throw new Error(`Invalid semver version: ${version}`);
  }
  let major = Number(match[1]);
  let minor = Number(match[2]);
  let patch = Number(match[3]);

  if (type === 'major') {
    major += 1;
    minor = 0;
    patch = 0;
  } else if (type === 'minor') {
    minor += 1;
    patch = 0;
  } else if (type === 'patch') {
    patch += 1;
  } else {
    throw new Error(`Unsupported bump type: ${type}. Use patch, minor, or major.`);
  }

  return `${major}.${minor}.${patch}`;
}

function main() {
  const { type, dryRun } = parseArgs(process.argv.slice(2));
  const pkgPath = path.join(rootDir, 'package.json');
  const pkgLockPath = path.join(rootDir, 'package-lock.json');
  const tauriConfPath = path.join(rootDir, 'src-tauri', 'tauri.conf.json');
  const cargoTomlPath = path.join(rootDir, 'src-tauri', 'Cargo.toml');
  const cargoLockPath = path.join(rootDir, 'src-tauri', 'Cargo.lock');

  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const oldVersion = pkg.version;
  const nextVersion = incrementSemver(oldVersion, type);

  if (dryRun) {
    console.log(nextVersion);
    return;
  }

  pkg.version = nextVersion;
  fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

  if (fs.existsSync(pkgLockPath)) {
    const lock = JSON.parse(fs.readFileSync(pkgLockPath, 'utf8'));
    lock.version = nextVersion;
    if (lock.packages && lock.packages['']) {
      lock.packages[''].version = nextVersion;
    }
    fs.writeFileSync(pkgLockPath, `${JSON.stringify(lock, null, 2)}\n`, 'utf8');
  }

  if (fs.existsSync(tauriConfPath)) {
    const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, 'utf8'));
    tauriConf.version = nextVersion;
    fs.writeFileSync(tauriConfPath, `${JSON.stringify(tauriConf, null, 2)}\n`, 'utf8');
  }

  if (fs.existsSync(cargoTomlPath)) {
    const cargo = fs.readFileSync(cargoTomlPath, 'utf8');
    const updatedCargo = cargo.replace(
      /(^\[package\][\s\S]*?^version\s*=\s*)"[^"]+"/m,
      `$1"${nextVersion}"`
    );
    fs.writeFileSync(cargoTomlPath, updatedCargo, 'utf8');
  }

  if (fs.existsSync(cargoLockPath)) {
    const cargoLock = fs.readFileSync(cargoLockPath, 'utf8');
    const updatedLock = cargoLock.replace(
      /(name\s*=\s*"insing"\r?\nversion\s*=\s*)"[^"]+"/,
      `$1"${nextVersion}"`
    );
    fs.writeFileSync(cargoLockPath, updatedLock, 'utf8');
  }

  console.log(nextVersion);
}

main();
