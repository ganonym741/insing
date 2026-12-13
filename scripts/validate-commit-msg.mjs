#!/usr/bin/env node
import fs from 'node:fs';
import process from 'node:process';

const ALLOWED_TYPES = [
  'feat',
  'fix',
  'docs',
  'style',
  'refactor',
  'perf',
  'test',
  'build',
  'ci',
  'chore',
  'revert',
];

const COMMITIZEN_REGEX = new RegExp(
  `^(${ALLOWED_TYPES.join('|')})\\(([a-z0-9][a-z0-9._-]*)\\)(!)?: (.+)$`
);

export function validateCommitMessage(rawMessage) {
  const firstLine = rawMessage
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0 && !line.startsWith('#'));

  if (!firstLine) {
    return { ok: false, error: 'Commit message cannot be empty.' };
  }

  if (firstLine.startsWith('Merge ') || firstLine.startsWith('Revert "')) {
    return { ok: true };
  }

  const match = firstLine.match(COMMITIZEN_REGEX);
  if (!match) {
    return {
      ok: false,
      error: [
        `Invalid Commitizen commit message: "${firstLine}"`,
        'Expected format: <type>(<scope>): <subject>',
        `Allowed types: ${ALLOWED_TYPES.join(', ')}`,
        'Example: feat(overlay): make entire lyrics body draggable',
      ].join('\n'),
    };
  }

  const subject = match[4];
  if (subject.length > 100) {
    return {
      ok: false,
      error: `Commit subject must be <= 100 characters (got ${subject.length}).`,
    };
  }
  if (subject.endsWith('.')) {
    return {
      ok: false,
      error: 'Commit subject must not end with a trailing period.',
    };
  }

  return { ok: true };
}

function main() {
  const arg = process.argv[2];
  if (arg === '--self-check') {
    const sampleOk = validateCommitMessage('feat(overlay): support drag anywhere');
    const sampleBad = validateCommitMessage('bad commit message');
    if (!sampleOk.ok || sampleBad.ok) {
      console.error('[commitizen] Self-check failed.');
      process.exit(1);
    }
    console.log('[commitizen] Validator ready (enforced on commit-msg).');
    return;
  }

  if (!arg) {
    console.error('Usage: node scripts/validate-commit-msg.mjs <commit-msg-file>');
    process.exit(1);
  }

  const content = fs.readFileSync(arg, 'utf8');
  const result = validateCommitMessage(content);
  if (!result.ok) {
    console.error(`\n[commit-msg] ${result.error}\n`);
    process.exit(1);
  }
}

main();
