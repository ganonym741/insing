import type { TransliterationPackPayload } from '../../types';

// Hangul Revised Romanization Jamo tables (used ONLY when ko-roman pack is installed)
const HANGUL_INITIALS = [
  'g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h',
];
const HANGUL_MEDIALS = [
  'a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo',
  'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i',
];
const HANGUL_FINALS = [
  '', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'p', 'l', 'l', 'p', 'l',
  'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't',
];

// Japanese Kana -> Hepburn Romaji table (used ONLY when ja-romaji pack is installed)
const KANA_DIGRAPHS: Record<string, string> = {
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo',
  しゃ: 'sha', しゅ: 'shu', しょ: 'sho',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho',
  にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
  ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo',
  みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
  りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo',
  ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo',
  びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo',
  てぃ: 'ti', でぃ: 'di', ヴぁ: 'va', ヴぃ: 'vi', ヴぇ: 've', ヴぉ: 'vo',
};

const KANA_MONOS: Record<string, string> = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', ゐ: 'wi', ゑ: 'we', を: 'wo', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o',
  ゃ: 'ya', ゅ: 'yu', ょ: 'yo', ゎ: 'wa',
  ー: '-', '　': ' ',
};

export function hasNonLatinLetters(text: string): boolean {
  // Detects any Unicode letter outside Latin/Common scripts
  return /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Arabic}\p{Script=Thai}\p{Script=Devanagari}]/u.test(
    text
  );
}

function isHangulSyllable(cp: number): boolean {
  return cp >= 0xac00 && cp <= 0xd7a3;
}

function isKana(ch: string): boolean {
  const cp = ch.codePointAt(0) ?? 0;
  return (cp >= 0x3040 && cp <= 0x309f) || (cp >= 0x30a0 && cp <= 0x30ff);
}

function isHanzi(ch: string): boolean {
  const cp = ch.codePointAt(0) ?? 0;
  return (cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0x3400 && cp <= 0x4dbf);
}

function toHiragana(text: string): string {
  return text.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

function romanizeKana(kanaText: string): string {
  const hira = toHiragana(kanaText);
  let out = '';
  let geminate = false;
  let i = 0;

  while (i < hira.length) {
    const ch = hira[i];
    if (ch === 'っ') {
      geminate = true;
      i += 1;
      continue;
    }

    let syl = '';
    if (i + 1 < hira.length) {
      const pair = hira.slice(i, i + 2);
      if (KANA_DIGRAPHS[pair]) {
        syl = KANA_DIGRAPHS[pair];
        i += 2;
      }
    }
    if (!syl) {
      if (KANA_MONOS[ch]) {
        syl = KANA_MONOS[ch];
      } else {
        syl = ch;
      }
      i += 1;
    }

    if (geminate && syl.length > 0 && /^[bcdfghjklmnpqrstvwxyz]/i.test(syl)) {
      const first = syl[0] === 'c' && syl.startsWith('ch') ? 't' : syl[0];
      out += first;
    }
    geminate = false;
    out += syl;
  }

  return out;
}

function romanizeHangulWord(text: string): string {
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if (isHangulSyllable(cp)) {
      const idx = cp - 0xac00;
      const initial = Math.floor(idx / 588);
      const medial = Math.floor((idx % 588) / 28);
      const final = idx % 28;
      out +=
        (HANGUL_INITIALS[initial] ?? '') +
        (HANGUL_MEDIALS[medial] ?? '') +
        (HANGUL_FINALS[final] ?? '');
    } else {
      out += ch;
    }
  }
  return out;
}

function transliterateJapanese(
  text: string,
  pack: TransliterationPackPayload
): string {
  // Replace Kanji with Kana readings from pack.charMap, then convert Kana -> Hepburn Romaji
  let expanded = '';
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (isHanzi(ch) && pack.charMap[ch]) {
      const needsSpace = expanded.length > 0 && !/\s$/.test(expanded);
      expanded += (needsSpace ? ' ' : '') + pack.charMap[ch];
    } else {
      expanded += ch;
    }
  }

  // Convert contiguous Kana runs into Romaji
  let out = '';
  let kanaBuf = '';
  const flushKana = () => {
    if (!kanaBuf) return;
    out += romanizeKana(kanaBuf);
    kanaBuf = '';
  };

  for (const ch of Array.from(expanded)) {
    if (isKana(ch) || ch === 'ー' || ch === 'っ') {
      kanaBuf += ch;
    } else {
      flushKana();
      out += ch;
    }
  }
  flushKana();
  return out.replace(/\s{2,}/g, ' ').trim();
}

function transliteratePinyin(
  text: string,
  pack: TransliterationPackPayload
): string {
  const chars = Array.from(text);
  const tokens: string[] = [];
  const hasPhrases = Object.keys(pack.phraseMap).length > 0;
  let i = 0;

  while (i < chars.length) {
    let matchedPhrase = false;
    if (hasPhrases) {
      for (let len = Math.min(4, chars.length - i); len >= 2; len--) {
        const sub = chars.slice(i, i + len).join('');
        const reading = pack.phraseMap[sub];
        if (reading) {
          tokens.push(reading);
          i += len;
          matchedPhrase = true;
          break;
        }
      }
    }
    if (matchedPhrase) continue;

    const ch = chars[i];
    if (pack.charMap[ch]) {
      tokens.push(pack.charMap[ch]);
    } else {
      const last = tokens[tokens.length - 1];
      if (last !== undefined && !isHanzi(ch) && !/[\u4e00-\u9fff]/.test(last) && !/\s/.test(ch)) {
        tokens[tokens.length - 1] += ch;
      } else if (ch !== ' ') {
        tokens.push(ch);
      }
    }
    i += 1;
  }

  return tokens.join(' ').replace(/\s+([,.!?;:)\]】」』])/g, '$1').trim();
}

function transliterateUnicodeMap(
  text: string,
  pack: TransliterationPackPayload
): string {
  let out = '';
  for (const ch of Array.from(text)) {
    out += pack.charMap[ch] ?? ch;
  }
  return out;
}

/**
 * Transliterates a lyric line using ONLY the packs currently installed by the user.
 * Returns null if no installed pack transforms the text (e.g. already Latin or missing pack).
 */
export function transliterateText(
  text: string,
  installedPacks: TransliterationPackPayload[]
): string | null {
  if (!text.trim() || installedPacks.length === 0) return null;
  if (!hasNonLatinLetters(text)) return null;

  const hasKana = Array.from(text).some((ch) => isKana(ch));
  const hasHangul = Array.from(text).some((ch) => isHangulSyllable(ch.codePointAt(0) ?? 0));

  let current = text;

  // Prefer Japanese pack when Kana is present alongside Kanji
  if (hasKana) {
    const jaPack = installedPacks.find((p) => p.kind === 'japanese');
    if (jaPack) {
      current = transliterateJapanese(current, jaPack);
    }
  }

  // Hangul pack
  if (hasHangul) {
    const koPack = installedPacks.find((p) => p.kind === 'korean');
    if (koPack) {
      current = romanizeHangulWord(current);
    }
  }

  // Chinese Pinyin pack (runs on remaining Hanzi)
  const zhPack = installedPacks.find((p) => p.kind === 'pinyin');
  if (zhPack && Array.from(current).some((ch) => isHanzi(ch))) {
    current = transliteratePinyin(current, zhPack);
  }

  // Any installed unicode-map packs (Cyrillic, Greek, Arabic, Thai, custom)
  for (const pack of installedPacks) {
    if (pack.kind === 'unicode-map') {
      current = transliterateUnicodeMap(current, pack);
    }
  }

  const normalized = current.replace(/\s{2,}/g, ' ').trim();
  return normalized !== text.trim() ? normalized : null;
}
