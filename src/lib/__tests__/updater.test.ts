import { describe, expect, it, vi } from 'vitest';
import {
  checkForAppUpdates,
  compareSemver,
  pickRecommendedAsset,
} from '../updater';

describe('updater', () => {
  it('compares semantic versions accurately', () => {
    expect(compareSemver('0.1.4', '0.1.3')).toBe(1);
    expect(compareSemver('v1.0.0', '0.9.9')).toBe(1);
    expect(compareSemver('0.1.3', 'v0.1.3')).toBe(0);
    expect(compareSemver('0.1.2', '0.1.3')).toBe(-1);
    expect(compareSemver('0.2.0-beta.1', '0.2.0')).toBe(-1);
  });

  it('picks matching installer asset for target OS', () => {
    const assets = [
      { name: 'Insing_0.2.0_x64-setup.exe', browser_download_url: 'https://x/win.exe', size: 3000 },
      { name: 'Insing_0.2.0_universal.dmg', browser_download_url: 'https://x/mac.dmg', size: 5000 },
      { name: 'Insing_0.2.0_amd64.AppImage', browser_download_url: 'https://x/lin.AppImage', size: 7000 },
    ];
    expect(pickRecommendedAsset(assets, 'windows')?.name).toBe('Insing_0.2.0_x64-setup.exe');
    expect(pickRecommendedAsset(assets, 'macos')?.name).toBe('Insing_0.2.0_universal.dmg');
    expect(pickRecommendedAsset(assets, 'linux')?.name).toBe('Insing_0.2.0_amd64.AppImage');
  });

  it('detects newer GitHub release cleanly', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: 'v0.2.0',
        name: 'Insing v0.2.0',
        body: 'Added auto update checker',
        html_url: 'https://github.com/ganonym741/insing/releases/tag/v0.2.0',
        published_at: '2026-12-14T00:00:00Z',
        assets: [
          {
            name: 'Insing_0.2.0_x64-setup.exe',
            browser_download_url: 'https://github.com/ganonym741/insing/releases/download/v0.2.0/Insing_0.2.0_x64-setup.exe',
            size: 3200000,
          },
        ],
      }),
    });

    const res = await checkForAppUpdates(mockFetch as unknown as typeof fetch, '0.1.3');
    expect(res.status).toBe('update-available');
    expect(res.latestVersion).toBe('0.2.0');
    expect(res.releaseName).toBe('Insing v0.2.0');
    expect(res.assets).toHaveLength(1);
  });

  it('reports up-to-date and handles 404 no-releases gracefully', async () => {
    const upToDateFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: 'v0.1.3',
        html_url: 'https://github.com/ganonym741/insing/releases/tag/v0.1.3',
        assets: [],
      }),
    });
    const r1 = await checkForAppUpdates(upToDateFetch as unknown as typeof fetch, '0.1.3');
    expect(r1.status).toBe('up-to-date');

    const notFoundFetch = vi.fn().mockResolvedValue({ ok: false, status: 404 });
    const r2 = await checkForAppUpdates(notFoundFetch as unknown as typeof fetch, '0.1.3');
    expect(r2.status).toBe('no-releases');
  });
});
