import type {
  InstalledPackMeta,
  PackCatalogEntry,
  TransliterationPackPayload,
} from '../../types';
import { BROWSER_PACKS_EVENT, isTauriRuntime, tauriEmit, tauriInvoke } from '../platform';

const PACKS_STORAGE_KEY = 'insing:translit-packs:v1';
const memoryPacks = new Map<string, TransliterationPackPayload>();

export const PACK_CATALOG: PackCatalogEntry[] = [
  {
    id: 'zh-pinyin',
    name: 'Chinese (Hanzi → Pinyin)',
    description:
      'Downloads Unihan single-character readings (mozillazg/pinyin-data) plus Modern Chinese phrase segmentation (@pinyin-pro/data) for accurate tone-marked Pinyin.',
    scriptsCovered: 'Hanzi (Simplified & Traditional)',
    approxSizeLabel: '~2.8 MB',
    kind: 'pinyin',
    downloadStrategy: 'rust-remote',
    sourceUrl: 'https://raw.githubusercontent.com/mozillazg/pinyin-data/master/pinyin.txt',
  },
  {
    id: 'ja-romaji',
    name: 'Japanese (Kana & Kanji → Romaji)',
    description:
      'Downloads the Joyo Kanji readings dataset (kanji-jouyou.json) combined with Hepburn Hiragana/Katakana rules for offline Romaji.',
    scriptsCovered: 'Hiragana, Katakana, Joyo Kanji',
    approxSizeLabel: '~1.2 MB',
    kind: 'japanese',
    downloadStrategy: 'rust-remote',
    sourceUrl:
      'https://raw.githubusercontent.com/davidluzgouveia/kanji-data/master/kanji-jouyou.json',
  },
  {
    id: 'ko-roman',
    name: 'Korean (Hangul → Revised Romanization)',
    description:
      'Installs the offline Hangul Jamo decomposition & Revised Romanization pack for all 11,172 modern Hangul syllables.',
    scriptsCovered: 'Hangul',
    approxSizeLabel: '~12 KB',
    kind: 'korean',
    downloadStrategy: 'builtin-generator',
  },
  {
    id: 'cyrillic-latin',
    name: 'Cyrillic (Russian / Ukrainian / etc. → Latin)',
    description: 'Installs offline Cyrillic-to-Latin phonetic transliteration tables.',
    scriptsCovered: 'Cyrillic',
    approxSizeLabel: '~6 KB',
    kind: 'unicode-map',
    downloadStrategy: 'builtin-generator',
  },
  {
    id: 'greek-latin',
    name: 'Greek → Latin',
    description: 'Installs offline Greek alphabet & monotonic diacritic transliteration tables.',
    scriptsCovered: 'Greek',
    approxSizeLabel: '~4 KB',
    kind: 'unicode-map',
    downloadStrategy: 'builtin-generator',
  },
  {
    id: 'arabic-latin',
    name: 'Arabic → Latin',
    description: 'Installs offline Arabic script romanization mappings.',
    scriptsCovered: 'Arabic',
    approxSizeLabel: '~5 KB',
    kind: 'unicode-map',
    downloadStrategy: 'builtin-generator',
  },
  {
    id: 'thai-latin',
    name: 'Thai → Latin',
    description: 'Installs offline Thai consonant/vowel romanization mappings.',
    scriptsCovered: 'Thai',
    approxSizeLabel: '~5 KB',
    kind: 'unicode-map',
    downloadStrategy: 'builtin-generator',
  },
];

function buildGeneratorPayload(packId: string): TransliterationPackPayload {
  const now = Date.now();
  switch (packId) {
    case 'ko-roman':
      return {
        id: 'ko-roman',
        name: 'Korean (Hangul → Revised Romanization)',
        version: '1.0.0',
        kind: 'korean',
        charMap: {},
        phraseMap: {},
        installedAtMs: now,
      };
    case 'cyrillic-latin':
      return {
        id: 'cyrillic-latin',
        name: 'Cyrillic (Russian / Ukrainian / etc. → Latin)',
        version: '1.0.0',
        kind: 'unicode-map',
        charMap: {
          А: 'A', а: 'a', Б: 'B', б: 'b', В: 'V', в: 'v', Г: 'G', г: 'g',
          Д: 'D', д: 'd', Е: 'E', е: 'e', Ё: 'Yo', ё: 'yo', Ж: 'Zh', ж: 'zh',
          З: 'Z', з: 'z', И: 'I', и: 'i', Й: 'Y', й: 'y', К: 'K', к: 'k',
          Л: 'L', л: 'l', М: 'M', м: 'm', Н: 'N', н: 'n', О: 'O', о: 'o',
          П: 'P', п: 'p', Р: 'R', р: 'r', С: 'S', с: 's', Т: 'T', т: 't',
          У: 'U', у: 'u', Ф: 'F', ф: 'f', Х: 'Kh', х: 'kh', Ц: 'Ts', ц: 'ts',
          Ч: 'Ch', ч: 'ch', Ш: 'Sh', ш: 'sh', Щ: 'Shch', щ: 'shch', Ъ: '', ъ: '',
          Ы: 'Y', ы: 'y', Ь: '', ь: '', Э: 'E', э: 'e', Ю: 'Yu', ю: 'yu',
          Я: 'Ya', я: 'ya', І: 'I', і: 'i', Ї: 'Yi', ї: 'yi', Є: 'Ye', є: 'ye',
          Ґ: 'G', ґ: 'g',
        },
        phraseMap: {},
        installedAtMs: now,
      };
    case 'greek-latin':
      return {
        id: 'greek-latin',
        name: 'Greek → Latin',
        version: '1.0.0',
        kind: 'unicode-map',
        charMap: {
          Α: 'A', α: 'a', Ά: 'A', ά: 'a', Β: 'V', β: 'v', Γ: 'G', γ: 'g',
          Δ: 'D', δ: 'd', Ε: 'E', ε: 'e', Έ: 'E', έ: 'e', Ζ: 'Z', ζ: 'z',
          Η: 'I', η: 'i', Ή: 'I', ή: 'i', Θ: 'Th', θ: 'th', Ι: 'I', ι: 'i',
          Ί: 'I', ί: 'i', Ϊ: 'I', ϊ: 'i', Κ: 'K', κ: 'k', Λ: 'L', λ: 'l',
          Μ: 'M', μ: 'm', Ν: 'N', ν: 'n', Ξ: 'X', ξ: 'x', Ο: 'O', ο: 'o',
          Ό: 'O', ό: 'o', Π: 'P', π: 'p', Ρ: 'R', ρ: 'r', Σ: 'S', σ: 's',
          ς: 's', Τ: 'T', τ: 't', Υ: 'Y', υ: 'y', Ύ: 'Y', ύ: 'y', Φ: 'F',
          φ: 'f', Χ: 'Ch', χ: 'ch', Ψ: 'Ps', ψ: 'ps', Ω: 'O', ω: 'o',
          Ώ: 'O', ώ: 'o',
        },
        phraseMap: {},
        installedAtMs: now,
      };
    case 'arabic-latin':
      return {
        id: 'arabic-latin',
        name: 'Arabic → Latin',
        version: '1.0.0',
        kind: 'unicode-map',
        charMap: {
          ا: 'a', أ: 'a', إ: 'i', آ: 'aa', ب: 'b', ت: 't', ث: 'th', ج: 'j',
          ح: 'h', خ: 'kh', د: 'd', ذ: 'dh', ر: 'r', ز: 'z', س: 's', ش: 'sh',
          ص: 's', ض: 'd', ط: 't', ظ: 'z', ع: 'a', غ: 'gh', ف: 'f', ق: 'q',
          ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', ة: 'a', و: 'w', ي: 'y',
          ى: 'a', ء: "'", ئ: 'y', ؤ: 'w', 'َ': 'a', 'ِ': 'i', 'ُ': 'u',
        },
        phraseMap: {},
        installedAtMs: now,
      };
    case 'thai-latin':
      return {
        id: 'thai-latin',
        name: 'Thai → Latin',
        version: '1.0.0',
        kind: 'unicode-map',
        charMap: {
          ก: 'k', ข: 'kh', ค: 'kh', ฆ: 'kh', ง: 'ng', จ: 'ch', ฉ: 'ch', ช: 'ch',
          ซ: 's', ฌ: 'ch', ญ: 'y', ฎ: 'd', ฏ: 't', ฐ: 'th', ฑ: 'th', ฒ: 'th',
          ณ: 'n', ด: 'd', ต: 't', ถ: 'th', ท: 'th', ธ: 'th', น: 'n', บ: 'b',
          ป: 'p', ผ: 'ph', ฝ: 'f', พ: 'ph', ฟ: 'f', ภ: 'ph', ม: 'm', ย: 'y',
          ร: 'r', ล: 'l', ว: 'w', ศ: 's', ษ: 's', ส: 's', ห: 'h', ฬ: 'l',
          อ: 'o', ฮ: 'h', ะ: 'a', า: 'a', '\u0e34': 'i', '\u0e35': 'i', '\u0e36': 'ue', '\u0e37': 'ue',
          '\u0e38': 'u', '\u0e39': 'u', เ: 'e', แ: 'ae', โ: 'o', ใ: 'ai', ไ: 'ai', '\u0e31': 'a',
        },
        phraseMap: {},
        installedAtMs: now,
      };
    default:
      throw new Error(`No generator available for pack: ${packId}`);
  }
}

function readBrowserPacks(): Record<string, TransliterationPackPayload> {
  if (typeof window !== 'undefined' && window.localStorage) {
    const raw = window.localStorage.getItem(PACKS_STORAGE_KEY);
    if (raw) {
      try {
        return JSON.parse(raw) as Record<string, TransliterationPackPayload>;
      } catch {
        return {};
      }
    }
    return {};
  }
  return Object.fromEntries(memoryPacks.entries());
}

function writeBrowserPacks(packs: Record<string, TransliterationPackPayload>): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(PACKS_STORAGE_KEY, JSON.stringify(packs));
  } else {
    memoryPacks.clear();
    for (const [k, v] of Object.entries(packs)) {
      memoryPacks.set(k, v);
    }
  }
}

export async function listInstalledPacks(): Promise<InstalledPackMeta[]> {
  if (isTauriRuntime()) {
    return tauriInvoke<InstalledPackMeta[]>('list_installed_packs');
  }
  const packs = readBrowserPacks();
  return Object.values(packs).map((p) => ({
    id: p.id,
    name: p.name,
    version: p.version,
    sizeBytes: JSON.stringify(p).length,
    entryCount: Object.keys(p.charMap).length + Object.keys(p.phraseMap).length,
    installedAtMs: p.installedAtMs,
  }));
}

export async function loadInstalledPackPayloads(): Promise<TransliterationPackPayload[]> {
  const metas = await listInstalledPacks();
  if (isTauriRuntime()) {
    const loaded = await Promise.all(
      metas.map((m) => tauriInvoke<TransliterationPackPayload>('load_pack_payload', { packId: m.id }))
    );
    return loaded;
  }
  const packs = readBrowserPacks();
  return Object.values(packs);
}

export async function installPackFromCatalog(packId: string): Promise<InstalledPackMeta> {
  const entry = PACK_CATALOG.find((p) => p.id === packId);
  if (!entry) {
    throw new Error(`Unknown pack ID: ${packId}`);
  }

  let meta: InstalledPackMeta;
  if (entry.downloadStrategy === 'builtin-generator') {
    const payload = buildGeneratorPayload(packId);
    meta = await savePackPayload(payload);
  } else if (isTauriRuntime()) {
    meta = await tauriInvoke<InstalledPackMeta>('download_transliteration_pack', { packId });
    await tauriEmit('packs-updated', packId);
  } else {
    // Browser preview fallback: fetch open-source data directly in browser when CORS permits
    const payload = await downloadPackInBrowser(entry);
    meta = await savePackPayload(payload);
  }

  return meta;
}

async function downloadPackInBrowser(entry: PackCatalogEntry): Promise<TransliterationPackPayload> {
  const now = Date.now();
  if (entry.id === 'zh-pinyin') {
    const charMap: Record<string, string> = {};
    const phraseMap: Record<string, string> = {};

    const txtResp = await fetch(
      'https://raw.githubusercontent.com/mozillazg/pinyin-data/master/pinyin.txt'
    );
    if (!txtResp.ok) {
      throw new Error(`Failed downloading pinyin.txt (${txtResp.status})`);
    }
    const text = await txtResp.text();
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const colonIdx = trimmed.indexOf(':');
      if (colonIdx === -1) continue;
      const cpHex = trimmed.slice(0, colonIdx).trim().replace(/^U\+/i, '');
      const cp = Number.parseInt(cpHex, 16);
      if (Number.isNaN(cp)) continue;
      const rest = trimmed.slice(colonIdx + 1).split('#')[0].trim();
      const first = rest.split(',')[0]?.trim();
      if (first) {
        charMap[String.fromCodePoint(cp)] = first;
      }
    }

    try {
      const modernResp = await fetch(
        'https://cdn.jsdelivr.net/npm/@pinyin-pro/data@latest/modern.json'
      );
      if (modernResp.ok) {
        const modern = (await modernResp.json()) as Record<string, string>;
        Object.assign(phraseMap, modern);
      }
    } catch {
      // Optional phrase dictionary
    }

    return {
      id: 'zh-pinyin',
      name: entry.name,
      version: '1.0.0',
      kind: 'pinyin',
      charMap,
      phraseMap,
      installedAtMs: now,
    };
  }

  if (entry.id === 'ja-romaji') {
    const resp = await fetch(
      'https://raw.githubusercontent.com/davidluzgouveia/kanji-data/master/kanji-jouyou.json'
    );
    if (!resp.ok) {
      throw new Error(`Failed downloading kanji-jouyou.json (${resp.status})`);
    }
    const data = (await resp.json()) as Record<
      string,
      { readings_kun?: string[]; readings_on?: string[] }
    >;
    const charMap: Record<string, string> = {};
    for (const [kanji, info] of Object.entries(data)) {
      const raw = info.readings_kun?.[0] ?? info.readings_on?.[0];
      if (!raw) continue;
      const clean = raw.split('.')[0].replace(/^-/, '');
      if (clean) {
        charMap[kanji] = clean.replace(/[\u30a1-\u30f6]/g, (c) =>
          String.fromCharCode(c.charCodeAt(0) - 0x60)
        );
      }
    }
    return {
      id: 'ja-romaji',
      name: entry.name,
      version: '1.0.0',
      kind: 'japanese',
      charMap,
      phraseMap: {},
      installedAtMs: now,
    };
  }

  return buildGeneratorPayload(entry.id);
}

export async function savePackPayload(
  payload: TransliterationPackPayload
): Promise<InstalledPackMeta> {
  if (isTauriRuntime()) {
    const meta = await tauriInvoke<InstalledPackMeta>('save_pack_payload', { payload });
    await tauriEmit('packs-updated', payload.id);
    return meta;
  }
  const packs = readBrowserPacks();
  packs[payload.id] = payload;
  writeBrowserPacks(packs);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BROWSER_PACKS_EVENT, { detail: payload.id }));
  }
  return {
    id: payload.id,
    name: payload.name,
    version: payload.version,
    sizeBytes: JSON.stringify(payload).length,
    entryCount: Object.keys(payload.charMap).length + Object.keys(payload.phraseMap).length,
    installedAtMs: payload.installedAtMs,
  };
}

export async function removeInstalledPack(packId: string): Promise<void> {
  if (isTauriRuntime()) {
    await tauriInvoke<void>('delete_pack', { packId });
    await tauriEmit('packs-updated', packId);
    return;
  }
  const packs = readBrowserPacks();
  delete packs[packId];
  writeBrowserPacks(packs);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BROWSER_PACKS_EVENT, { detail: packId }));
  }
}
