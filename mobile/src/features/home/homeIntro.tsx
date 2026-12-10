import { gsap } from 'gsap';
import { useEffect, useMemo, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

/** One animated element of the home intro. */
export type IntroFrame = { opacity: number; y: number; scale: number; rotate: number };

/** An element's sampled motion: its values at each time in `times` (seconds). */
export type IntroTrack = {
  times: number[];
  opacity: number[];
  y: number[];
  scale: number[];
  rotate: number[];
};

export type IntroAnimation = {
  /** Intro length in seconds. */
  duration: number;
  tracks: IntroTrack[];
  /** The logo's floating offset over one loop, sampled at `floatTimes` (0–1). */
  floatTimes: number[];
  floatY: number[];
};

/** Samples per second; Reanimated interpolates between them on every frame. */
const SAMPLES_PER_SECOND = 60;
const FLOAT_SECONDS = 3.6;
const FLOAT_SAMPLES = 48;

/** Where each element starts: 0 is the logo, 1 the title, 2 the subtitle, the rest chips. */
function startFrame(index: number): IntroFrame {
  if (index === 0) return { opacity: 0, y: 0, scale: 0.4, rotate: -20 };
  if (index === 1) return { opacity: 0, y: 24, scale: 1, rotate: 0 };
  if (index === 2) return { opacity: 0, y: 16, scale: 1, rotate: 0 };
  return { opacity: 0, y: 20, scale: 0.85, rotate: 0 };
}

const emptyTrack = (): IntroTrack => ({ times: [], opacity: [], y: [], scale: [], rotate: [] });

/**
 * Builds the intro as a GSAP timeline (the logo pops in, the title and subtitle rise, the
 * shortcut chips follow one by one) and samples it once. Playing the samples back with
 * Reanimated keeps every frame on the UI thread, so a busy JS thread can't make it stutter.
 */
export function bakeHomeIntro(count: number): IntroAnimation {
  const logo = startFrame(0);
  const title = startFrame(1);
  const subtitle = startFrame(2);
  const chips = Array.from({ length: Math.max(count - 3, 0) }, () => startFrame(3));
  const targets = [logo, title, subtitle, ...chips];

  const timeline = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } });
  timeline
    .to(logo, { opacity: 1, scale: 1, rotate: 0, duration: 0.6, ease: 'back.out(1.7)' })
    .to(title, { opacity: 1, y: 0, duration: 0.4 }, '-=0.35')
    .to(subtitle, { opacity: 1, y: 0, duration: 0.4 }, '-=0.3');
  if (chips.length) {
    timeline.to(
      chips,
      { opacity: 1, y: 0, scale: 1, duration: 0.35, stagger: 0.05, ease: 'back.out(1.4)' },
      '-=0.25',
    );
  }

  const duration = timeline.duration();
  const steps = Math.max(1, Math.ceil(duration * SAMPLES_PER_SECOND));
  const tracks = targets.map(emptyTrack);
  for (let step = 0; step <= steps; step++) {
    const time = (step / steps) * duration;
    timeline.seek(time, true);
    targets.forEach((target, index) => {
      const track = tracks[index]!;
      track.times.push(time);
      track.opacity.push(target.opacity);
      track.y.push(target.y);
      track.scale.push(target.scale);
      track.rotate.push(target.rotate);
    });
  }
  timeline.kill();

  // One float loop: up, then back down.
  const float = { y: 0 };
  const floating = gsap.to(float, {
    y: -6,
    duration: FLOAT_SECONDS / 2,
    ease: 'sine.inOut',
    yoyo: true,
    repeat: 1,
    paused: true,
  });
  const floatTimes: number[] = [];
  const floatY: number[] = [];
  for (let step = 0; step <= FLOAT_SAMPLES; step++) {
    const progress = step / FLOAT_SAMPLES;
    floating.totalProgress(progress, true);
    floatTimes.push(progress);
    floatY.push(float.y);
  }
  floating.kill();

  return { duration, tracks, floatTimes, floatY };
}

export type HomeIntro = {
  animation: IntroAnimation;
  /** Seconds into the intro. */
  clock: SharedValue<number>;
  /** Progress through the current float loop (0–1). */
  float: SharedValue<number>;
};

/**
 * The home screen intro. With `enabled` false everything shows at rest. The floating loop
 * runs only while the screen is in focus.
 */
export function useHomeIntro(count: number, enabled: boolean, focused = true): HomeIntro {
  const animation = useMemo(() => bakeHomeIntro(count), [count]);
  const clock = useSharedValue(enabled ? 0 : animation.duration);
  const float = useSharedValue(0);

  useEffect(() => {
    if (!enabled) {
      cancelAnimation(clock);
      clock.set(animation.duration);
      return;
    }
    clock.set(0);
    clock.set(
      withTiming(animation.duration, {
        duration: animation.duration * 1000,
        easing: Easing.linear,
      }),
    );
    return () => cancelAnimation(clock);
  }, [animation, clock, enabled]);

  useEffect(() => {
    cancelAnimation(float);
    float.set(0);
    if (!enabled || !focused) return;
    // Wait for whatever is left of the intro, then loop.
    const left = Math.max(animation.duration - clock.get(), 0);
    float.set(
      withDelay(
        left * 1000,
        withRepeat(withTiming(1, { duration: FLOAT_SECONDS * 1000, easing: Easing.linear }), -1),
      ),
    );
    return () => cancelAnimation(float);
  }, [animation, clock, enabled, float, focused]);

  return { animation, clock, float };
}

/** A view that follows element `index` of the home intro (0 is the logo). */
export function IntroItem({
  intro,
  index,
  style,
  children,
}: {
  intro: HomeIntro;
  index: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const { clock, float } = intro;
  const track = intro.animation.tracks[index];
  const floatTimes = intro.animation.floatTimes;
  const floatY = index === 0 ? intro.animation.floatY : null;

  const animatedStyle = useAnimatedStyle(() => {
    if (!track) return {};
    const time = clock.get();
    const at = (values: number[]) => interpolate(time, track.times, values, Extrapolation.CLAMP);
    const drift = floatY ? interpolate(float.get(), floatTimes, floatY) : 0;
    return {
      opacity: at(track.opacity),
      transform: [
        { translateY: at(track.y) + drift },
        { scale: at(track.scale) },
        { rotate: `${at(track.rotate)}deg` },
      ],
    };
  });
  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}
