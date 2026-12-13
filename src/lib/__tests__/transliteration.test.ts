import { describe, expect, it } from 'vitest';
import type { TransliterationPackPayload } from '../../types';
import { hasNonLatinLetters, transliterateText } from '../transliteration/engine';

describe('offline transliteration engine', () => {
  it('does not transliterate when no packs are installed', () => {
    expect(hasNonLatinLetters('你好')).toBe(true);
    expect(hasNonLatinLetters('Hello world')).toBe(false);
    expect(transliterateText('你好世界', [])).toBeNull();
  });

  it('transliterates Chinese Hanzi using installed zh-pinyin pack', () => {
    const zhPack: TransliterationPackPayload = {
      id: 'zh-pinyin',
      name: 'Chinese',
      version: '1.0.0',
      kind: 'pinyin',
      charMap: { 你: 'nǐ', 好: 'hǎo', 世: 'shì', 界: 'jiè' },
      phraseMap: { 世界: 'shì jiè' },
      installedAtMs: 1,
    };
    expect(transliterateText('你好世界', [zhPack])).toBe('nǐ hǎo shì jiè');
  });

  it('transliterates Japanese Kana and Kanji using installed ja-romaji pack', () => {
    const jaPack: TransliterationPackPayload = {
      id: 'ja-romaji',
      name: 'Japanese',
      version: '1.0.0',
      kind: 'japanese',
      charMap: { 夜: 'よる' },
      phraseMap: {},
      installedAtMs: 1,
    };
    expect(transliterateText('夜に駆ける', [jaPack])).toContain('yoru');
    expect(transliterateText('こんにちは', [jaPack])).toBe('konnichiha');
  });

  it('transliterates Korean Hangul using installed ko-roman pack', () => {
    const koPack: TransliterationPackPayload = {
      id: 'ko-roman',
      name: 'Korean',
      version: '1.0.0',
      kind: 'korean',
      charMap: {},
      phraseMap: {},
      installedAtMs: 1,
    };
    expect(transliterateText('안녕하세요', [koPack])).toBe('annyeonghaseyo');
  });

  it('transliterates Cyrillic using installed unicode-map pack', () => {
    const cyrPack: TransliterationPackPayload = {
      id: 'cyrillic-latin',
      name: 'Cyrillic',
      version: '1.0.0',
      kind: 'unicode-map',
      charMap: { П: 'P', р: 'r', и: 'i', в: 'v', е: 'e', т: 't' },
      phraseMap: {},
      installedAtMs: 1,
    };
    expect(transliterateText('Привет', [cyrPack])).toBe('Privet');
  });
});
