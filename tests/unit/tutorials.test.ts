import { describe, expect, it } from 'vitest';
import { buildEmbedUrl, TUTORIAL_CAPSULES } from '@/config/tutorials';

describe('tutorials.ts', () => {
  it('defines 5 structured tutorial capsules with step-by-step guides', () => {
    expect(TUTORIAL_CAPSULES).toHaveLength(5);
    for (const cap of TUTORIAL_CAPSULES) {
      expect(cap.title.length).toBeGreaterThan(5);
      expect(cap.steps.length).toBeGreaterThanOrEqual(3);
      expect(cap.targetHref.startsWith('/')).toBe(true);
    }
  });

  it('builds privacy-enhanced YouTube, Loom, and HTTPS MP4 embed URLs safely', () => {
    expect(buildEmbedUrl('youtube', '')).toBeNull();
    expect(buildEmbedUrl('youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0'
    );
    expect(buildEmbedUrl('youtube', 'https://youtu.be/abc123')).toBe(
      'https://www.youtube-nocookie.com/embed/abc123?rel=0'
    );
    expect(buildEmbedUrl('loom', 'https://www.loom.com/share/99887766')).toBe(
      'https://www.loom.com/embed/99887766'
    );
    expect(buildEmbedUrl('mp4', 'https://cdn.avelonn.com/demo.mp4')).toBe(
      'https://cdn.avelonn.com/demo.mp4'
    );
    expect(buildEmbedUrl('mp4', 'http://insecure.example.com/demo.mp4')).toBeNull();
  });
});
