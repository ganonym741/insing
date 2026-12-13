import { describe, expect, it } from 'vitest';
import {
  findActiveLineIndex,
  formatTimestampMs,
  parseLrc,
  parsePlainLyrics,
  serializeLrc,
} from '../lrcParser';

describe('lrcParser', () => {
  it('parses synced LRC timestamps and sorts chronologically', () => {
    const sample = `[00:15.50]Second line
[00:05.25]First line
[00:30.00][01:02.100]Chorus line`;

    const parsed = parseLrc(sample);
    expect(parsed).toEqual([
      { timeMs: 5250, text: 'First line' },
      { timeMs: 15500, text: 'Second line' },
      { timeMs: 30000, text: 'Chorus line' },
      { timeMs: 62100, text: 'Chorus line' },
    ]);
  });

  it('finds active line index at given playback position', () => {
    const lines = parseLrc('[00:05.00]One\n[00:10.00]Two\n[00:20.00]Three');
    expect(findActiveLineIndex(lines, 2000)).toBe(-1);
    expect(findActiveLineIndex(lines, 5000)).toBe(0);
    expect(findActiveLineIndex(lines, 14999)).toBe(1);
    expect(findActiveLineIndex(lines, 25000)).toBe(2);
  });

  it('parses plain lyrics and serializes LRC cleanly', () => {
    const plain = parsePlainLyrics('Line A\n\nLine B\n');
    expect(plain).toEqual([
      { timeMs: null, text: 'Line A' },
      { timeMs: null, text: 'Line B' },
    ]);
    expect(formatTimestampMs(65430)).toBe('01:05.43');
    expect(serializeLrc([{ timeMs: 65430, text: 'Hello' }])).toBe('[01:05.43] Hello');
  });
});
