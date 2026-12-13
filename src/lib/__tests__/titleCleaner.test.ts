import { describe, expect, it } from 'vitest';
import { cleanTrackMetadata, makeSongKey } from '../titleCleaner';

describe('titleCleaner', () => {
  it('cleans noisy YouTube titles and splits Artist - Song', () => {
    const res = cleanTrackMetadata('Jay Chou - Sunny Day (Official Music Video) [HD]', '');
    expect(res).toEqual({
      artist: 'Jay Chou',
      title: 'Sunny Day',
    });
  });

  it('strips - Topic suffix from YouTube Music artists', () => {
    const res = cleanTrackMetadata('The Chain (2004 Remaster)', 'Fleetwood Mac - Topic');
    expect(res).toEqual({
      artist: 'Fleetwood Mac',
      title: 'The Chain',
    });
  });

  it('extracts corner-bracketed song title from YouTube cover titles', () => {
    const res = cleanTrackMetadata(
      '「星月夜」春茶 × 竹中雄大(Novelbright)',
      'Yudai Takenaka 竹中雄大'
    );
    expect(res).toEqual({
      artist: 'Yudai Takenaka 竹中雄大',
      title: '星月夜',
    });
  });

  it('builds consistent normalized song keys', () => {
    expect(makeSongKey('Still Alive!', 'Jonathan Coulton')).toBe(
      'jonathan coulton::still alive'
    );
  });
});
