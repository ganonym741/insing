#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import process from 'node:process';

const HOST_TARGETS = {
  win32: [
    { label: 'Windows x64 (MSVC)', target: 'x86_64-pc-windows-msvc' },
    { label: 'Windows x64 (GNU/MinGW)', target: 'x86_64-pc-windows-gnu' },
    { label: 'Windows x86 (32-bit)', target: 'i686-pc-windows-msvc' },
    { label: 'Windows ARM64', target: 'aarch64-pc-windows-msvc' },
  ],
  darwin: [
    { label: 'macOS Universal (arm64 + x64)', target: 'universal-apple-darwin' },
    { label: 'macOS Apple Silicon (arm64)', target: 'aarch64-apple-darwin' },
    { label: 'macOS Intel (x64)', target: 'x86_64-apple-darwin' },
  ],
  linux: [
    { label: 'Linux x64 (amd64)', target: 'x86_64-unknown-linux-gnu' },
    { label: 'Linux ARM64', target: 'aarch64-unknown-linux-gnu' },
  ],
};

function run(cmd, args, capture = false) {
  return spawnSync(cmd, args, {
    stdio: capture ? 'pipe' : 'inherit',
    encoding: 'utf8',
    shell: false,
  });
}

function runTauriBuild(extraArgs) {
  const cliEntry = 'node_modules/@tauri-apps/cli/tauri.js';
  if (fs.existsSync(cliEntry)) {
    return run(process.execPath, [cliEntry, 'build', ...extraArgs]);
  }
  return run(process.platform === 'win32' ? 'cmd.exe' : 'npx', [
    ...(process.platform === 'win32' ? ['/c', 'npx', 'tauri', 'build'] : ['tauri', 'build']),
    ...extraArgs,
  ]);
}

function hasCommand(cmd) {
  const res = run(cmd, ['--version'], true);
  return res.status === 0;
}

function hasWindowsMsvcComponent(componentId) {
  if (process.platform !== 'win32') return false;
  const vswhere = 'C:\\Program Files (x86)\\Microsoft Visual Studio\\Installer\\vswhere.exe';
  if (!fs.existsSync(vswhere)) return false;
  const res = run(
    vswhere,
    ['-latest', '-products', '*', '-requires', componentId, '-property', 'installationPath'],
    true
  );
  return res.status === 0 && Boolean(res.stdout?.trim());
}

function getInstalledRustTargets() {
  const res = run('rustup', ['target', 'list', '--installed'], true);
  if (res.status !== 0 || !res.stdout) return [];
  return res.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function main() {
  const strict = process.argv.includes('--strict') || process.env.INSING_STRICT_BUILD === '1';
  const fast = process.argv.includes('--fast');
  const noBundle = fast || process.argv.includes('--no-bundle');
  const host = process.platform;
  const hostTargets = HOST_TARGETS[host] ?? [];

  console.log(`[build-targets] Host OS: ${host} (${process.arch})`);

  if (!hasCommand('cargo') || !hasCommand('rustup')) {
    const msg =
      '[build-targets] Rust/Cargo is not installed on this host. Skipping native Tauri binary compilation.\n' +
      '  -> Install Rust via https://rustup.rs/ (plus MSVC Build Tools on Windows) to build locally,\n' +
      '  -> or push a version tag (v*) to trigger full multi-OS/multi-arch builds via GitHub Actions.';
    if (strict) {
      console.error(msg);
      process.exit(1);
    }
    console.warn(msg);
    return;
  }

  const msvcX86X64Ready = hasWindowsMsvcComponent('Microsoft.VisualStudio.Component.VC.Tools.x86.x64');
  const msvcArm64Ready = hasWindowsMsvcComponent('Microsoft.VisualStudio.Component.VC.Tools.ARM64');
  const gnuReady = process.platform === 'win32' ? hasCommand('gcc') : true;
  const installedTargets = getInstalledRustTargets();
  const buildable = hostTargets.filter((entry) => {
    if (entry.target === 'universal-apple-darwin') {
      return (
        installedTargets.includes('aarch64-apple-darwin') &&
        installedTargets.includes('x86_64-apple-darwin')
      );
    }
    if (entry.target === 'aarch64-pc-windows-msvc' && !msvcArm64Ready) {
      return false;
    }
    if (entry.target.endsWith('-pc-windows-msvc') && !msvcX86X64Ready) {
      return false;
    }
    if (entry.target.endsWith('-pc-windows-gnu')) {
      if (msvcX86X64Ready || !gnuReady) return false;
    }
    return installedTargets.includes(entry.target);
  });

  const extraFlags = noBundle ? ['--no-bundle'] : [];

  if (buildable.length === 0) {
    console.log('[build-targets] No host matrix target explicitly installed; running default host build.');
    const res = runTauriBuild(extraFlags);
    if (res.status !== 0) {
      process.exit(res.status ?? 1);
    }
    return;
  }

  console.log('[build-targets] Note: Cross-OS Tauri builds (e.g. macOS/Linux from Windows) require native OS runners or GitHub Actions.');
  for (let i = 0; i < buildable.length; i++) {
    const item = buildable[i];
    if (fast && i > 0) {
      console.log(`\n[build-targets] Checking ${item.label} (${item.target})...`);
      const res = run('cargo', [
        'check',
        '--manifest-path',
        'src-tauri/Cargo.toml',
        '--target',
        item.target,
      ]);
      if (res.status !== 0) {
        console.error(`[build-targets] Failed checking ${item.target}`);
        process.exit(res.status ?? 1);
      }
      continue;
    }

    console.log(`\n[build-targets] Building ${item.label} (${item.target})...`);
    const res = runTauriBuild(['--target', item.target, ...extraFlags]);
    if (res.status !== 0) {
      console.error(`[build-targets] Failed building ${item.target}`);
      process.exit(res.status ?? 1);
    }
  }

  console.log('\n[build-targets] All available host targets compiled cleanly.');
}

main();
