import pkg from '../../package.json';
import { isTauriRuntime } from './platform';

const GITHUB_LATEST_RELEASE_URL =
  'https://api.github.com/repos/ganonym741/insing/releases/latest';
export const GITHUB_RELEASES_PAGE_URL =
  'https://github.com/ganonym741/insing/releases';

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

export interface GitHubReleaseResponse {
  tag_name: string;
  name?: string;
  body?: string;
  html_url: string;
  published_at?: string;
  prerelease?: boolean;
  draft?: boolean;
  assets?: GitHubReleaseAsset[];
}

export interface RecommendedAsset {
  name: string;
  downloadUrl: string;
  sizeBytes: number;
}

export interface UpdateCheckResult {
  status: 'update-available' | 'up-to-date' | 'no-releases' | 'error';
  currentVersion: string;
  latestVersion?: string;
  releaseName?: string;
  releaseNotes?: string;
  releaseUrl?: string;
  publishedAt?: string;
  recommendedAsset?: RecommendedAsset | null;
  assets?: RecommendedAsset[];
  errorMessage?: string;
}

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string;
}

export function parseSemver(raw: string): ParsedSemver | null {
  const cleaned = raw.trim().replace(/^v/i, '');
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ?? '',
  };
}

/**
 * Returns 1 if a > b, -1 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) {
    if (a === b) return 0;
    return a > b ? 1 : -1;
  }

  for (const [va, vb] of [
    [pa.major, pb.major],
    [pa.minor, pb.minor],
    [pa.patch, pb.patch],
  ]) {
    if (va > vb) return 1;
    if (va < vb) return -1;
  }

  if (pa.prerelease === pb.prerelease) return 0;
  if (!pa.prerelease && pb.prerelease) return 1;
  if (pa.prerelease && !pb.prerelease) return -1;
  return pa.prerelease > pb.prerelease ? 1 : -1;
}

export function detectClientOs(): 'windows' | 'macos' | 'linux' | 'unknown' {
  if (typeof navigator === 'undefined') return 'unknown';
  const ua = `${navigator.userAgent} ${navigator.platform}`.toLowerCase();
  if (ua.includes('win')) return 'windows';
  if (ua.includes('mac')) return 'macos';
  if (ua.includes('linux')) return 'linux';
  return 'unknown';
}

export function pickRecommendedAsset(
  assets: GitHubReleaseAsset[],
  os: 'windows' | 'macos' | 'linux' | 'unknown' = detectClientOs()
): RecommendedAsset | null {
  if (!Array.isArray(assets) || assets.length === 0) return null;

  const toRec = (a: GitHubReleaseAsset): RecommendedAsset => ({
    name: a.name,
    downloadUrl: a.browser_download_url,
    sizeBytes: a.size,
  });

  if (os === 'windows') {
    const setup = assets.find((a) => /x64-setup\.exe$/i.test(a.name));
    if (setup) return toRec(setup);
    const anySetup = assets.find((a) => /-setup\.exe$/i.test(a.name));
    if (anySetup) return toRec(anySetup);
    const msi = assets.find((a) => /\.msi$/i.test(a.name));
    if (msi) return toRec(msi);
  }

  if (os === 'macos') {
    const universalDmg = assets.find((a) => /universal.*\.dmg$/i.test(a.name));
    if (universalDmg) return toRec(universalDmg);
    const dmg = assets.find((a) => /\.dmg$/i.test(a.name));
    if (dmg) return toRec(dmg);
  }

  if (os === 'linux') {
    const appImage = assets.find((a) => /\.AppImage$/i.test(a.name));
    if (appImage) return toRec(appImage);
    const deb = assets.find((a) => /\.deb$/i.test(a.name));
    if (deb) return toRec(deb);
  }

  return toRec(assets[0]);
}

export async function getAppVersion(): Promise<string> {
  if (isTauriRuntime()) {
    try {
      const { getVersion } = await import('@tauri-apps/api/app');
      return await getVersion();
    } catch {
      // Fallback to package.json
    }
  }
  return pkg.version;
}

export async function checkForAppUpdates(
  fetchImpl: typeof fetch = fetch,
  currentVersionOverride?: string
): Promise<UpdateCheckResult> {
  const currentVersion = currentVersionOverride ?? (await getAppVersion());

  try {
    const resp = await fetchImpl(GITHUB_LATEST_RELEASE_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
    });

    if (resp.status === 404) {
      return {
        status: 'no-releases',
        currentVersion,
        releaseUrl: GITHUB_RELEASES_PAGE_URL,
      };
    }

    if (!resp.ok) {
      return {
        status: 'error',
        currentVersion,
        releaseUrl: GITHUB_RELEASES_PAGE_URL,
        errorMessage: `GitHub API returned HTTP ${resp.status}`,
      };
    }

    const release = (await resp.json()) as GitHubReleaseResponse;
    const latestVersion = release.tag_name.replace(/^v/i, '').trim();
    const cmp = compareSemver(latestVersion, currentVersion);
    const rawAssets = Array.isArray(release.assets) ? release.assets : [];
    const assets: RecommendedAsset[] = rawAssets.map((a) => ({
      name: a.name,
      downloadUrl: a.browser_download_url,
      sizeBytes: a.size,
    }));

    return {
      status: cmp > 0 ? 'update-available' : 'up-to-date',
      currentVersion,
      latestVersion,
      releaseName: release.name || release.tag_name,
      releaseNotes: release.body ?? '',
      releaseUrl: release.html_url || GITHUB_RELEASES_PAGE_URL,
      publishedAt: release.published_at,
      recommendedAsset: pickRecommendedAsset(rawAssets),
      assets,
    };
  } catch (err) {
    return {
      status: 'error',
      currentVersion,
      releaseUrl: GITHUB_RELEASES_PAGE_URL,
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}
