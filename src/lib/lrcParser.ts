import type { LyricLine } from '../types';

const LRC_TAG_REGEX = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

/**
 * Parses an LRC string into chronologically sorted LyricLine entries.
 */
export function parseLrc(lrcText: string): LyricLine[] {
  const lines: LyricLine[] = [];
  if (!lrcText.trim()) return lines;

  for (const rawLine of lrcText.split(/\r?\n/)) {
    const tags: number[] = [];
    let match: RegExpExecArray | null;
    LRC_TAG_REGEX.lastIndex = 0;

    while ((match = LRC_TAG_REGEX.exec(rawLine)) !== null) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fracRaw = match[3] ?? '0';
      const fracMs =
        fracRaw.length === 1
          ? Number(fracRaw) * 100
          : fracRaw.length === 2
            ? Number(fracRaw) * 10
            : Number(fracRaw.slice(0, 3));
      tags.push(minutes * 60_000 + seconds * 1_000 + fracMs);
    }

    if (tags.length === 0) continue;

    const text = rawLine.replace(LRC_TAG_REGEX, '').trim();
    if (!text) continue;

    for (const timeMs of tags) {
      lines.push({ timeMs, text });
    }
  }

  lines.sort((a, b) => (a.timeMs ?? 0) - (b.timeMs ?? 0));
  return lines;
}

/**
 * Splits plain unsynced lyrics into LyricLine entries with null timestamps.
 */
export function parsePlainLyrics(plainText: string): LyricLine[] {
  return plainText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((text) => ({ timeMs: null, text }));
}

/**
 * Finds the active lyric line index for a given playback position in milliseconds.
 */
export function findActiveLineIndex(lines: LyricLine[], positionMs: number): number {
  if (lines.length === 0) return -1;
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].timeMs;
    if (t === null) continue;
    if (t <= positionMs) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

export function formatTimestampMs(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(clamped / 60_000);
  const seconds = Math.floor((clamped % 60_000) / 1000);
  const centis = Math.floor((clamped % 1000) / 10);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export function serializeLrc(lines: LyricLine[]): string {
  return lines
    .map((line) =>
      line.timeMs !== null ? `[${formatTimestampMs(line.timeMs)}] ${line.text}` : line.text
    )
    .join('\n');
}
