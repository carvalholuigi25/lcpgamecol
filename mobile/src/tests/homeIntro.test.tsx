import { renderHook } from '@testing-library/react-native';
import { gsap } from 'gsap';

import { bakeHomeIntro, useHomeIntro } from '@/features/home/homeIntro';

const REST = { opacity: 1, y: 0, scale: 1, rotate: 0 };

afterAll(() => {
  gsap.ticker.sleep();
});

const frameAt = (track: ReturnType<typeof bakeHomeIntro>['tracks'][number], sample: number) => ({
  opacity: track.opacity.at(sample),
  y: track.y.at(sample),
  scale: track.scale.at(sample),
  rotate: track.rotate.at(sample),
});

describe('bakeHomeIntro', () => {
  it('samples one track per element, hidden at the start and at rest at the end', () => {
    const intro = bakeHomeIntro(7);
    expect(intro.tracks).toHaveLength(7);
    expect(intro.duration).toBeGreaterThan(0.5);
    expect(intro.duration).toBeLessThan(1.5);
    for (const track of intro.tracks) {
      expect(track.times[0]).toBe(0);
      expect(track.times.at(-1)).toBeCloseTo(intro.duration);
      expect(frameAt(track, 0).opacity).toBe(0);
      expect(frameAt(track, -1)).toEqual(REST);
    }
  });

  it('floats the logo up and back to where it started', () => {
    const { floatTimes, floatY } = bakeHomeIntro(5);
    expect(floatTimes[0]).toBe(0);
    expect(floatTimes.at(-1)).toBe(1);
    expect(floatY[0]).toBe(0);
    expect(floatY.at(-1)).toBeCloseTo(0);
    expect(Math.min(...floatY)).toBeCloseTo(-6);
  });
});

describe('useHomeIntro', () => {
  it('shows everything at rest when animations are off', async () => {
    const { result } = await renderHook(() => useHomeIntro(5, false));
    expect(result.current.clock.get()).toBe(result.current.animation.duration);
    expect(result.current.float.get()).toBe(0);
  });
});
