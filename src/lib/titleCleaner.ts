export interface ParsedTrackQuery {
  title: string;
  artist: string;
}

const NOISE_BRACKET_PATTERNS: RegExp[] = [
  /\s*[([]\s*(?:official\s*(?:music\s*)?video|official\s*audio|official\s*mv|official\s*lyric\s*video|lyric\s*video|lyrics?|mv|hd|4k|hq|audio|visualizer|live|(?:\d{4}\s+)?remaster(?:ed)?(?:\s*\d{4})?|explicit|clean|feat\.?[^)\]]*|ft\.?[^)\]]*)\s*[\])]/gi,
  /\s*【[^】]*(?:mv|lyrics?|official|歌词|字幕|高清)[^】]*】/gi,
];

const TRAILING_NOISE_PATTERNS: RegExp[] = [
  /\s*-\s*youtube$/i,
  /\s*\|\s*spotify$/i,
  /\s*[-–|]\s*(?:official\s*(?:music\s*)?video|lyric\s*video|official\s*audio)\s*$/i,
];

/**
 * Strips common web/video noise from browser media titles and splits
 * `"Artist - Title"` strings when the OS player omitted the artist field.
 */
export function cleanTrackMetadata(rawTitle: string, rawArtist: string): ParsedTrackQuery {
  let title = rawTitle.trim();
  let artist = rawArtist.trim();

  for (const pattern of TRAILING_NOISE_PATTERNS) {
    title = title.replace(pattern, '');
  }
  for (const pattern of NOISE_BRACKET_PATTERNS) {
    title = title.replace(pattern, '');
  }

  // Strip " - Topic" auto-generated YouTube channel suffix from artist
  artist = artist.replace(/\s*-\s*Topic$/i, '').trim();

  // Extract Japanese/CJK corner-bracketed song titles like `「星月夜」春茶 × 竹中雄大(Novelbright)`
  const cornerBracketMatch = title.match(/^[「『]([^」』]+)[」』]\s*(.*)$/);
  if (cornerBracketMatch) {
    title = cornerBracketMatch[1].trim();
    const trailingArtist = cornerBracketMatch[2].trim();
    if (!artist && trailingArtist) {
      artist = trailingArtist;
    }
  }

  // If artist is blank (common on YouTube tabs), try splitting "Artist - Title"
  if (!artist) {
    const separatorMatch = title.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    if (separatorMatch) {
      artist = separatorMatch[1].trim();
      title = separatorMatch[2].trim();
    }
  }

  // Clean trailing feat./ft. from title if still present
  title = title.replace(/\s+(?:feat\.|ft\.)\s+.+$/i, '').trim();
  title = title.replace(/\s{2,}/g, ' ').trim();
  artist = artist.replace(/\s{2,}/g, ' ').trim();

  return { title, artist };
}

/**
 * Builds a stable cache/override key from normalized song title and artist.
 */
export function makeSongKey(title: string, artist: string): string {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFKC')
      .replace(/[\s\p{P}]+/gu, ' ')
      .trim();
  const t = norm(title);
  const a = norm(artist);
  return a ? `${a}::${t}` : t;
}
