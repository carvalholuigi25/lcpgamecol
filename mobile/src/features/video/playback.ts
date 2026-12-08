/** What the custom controls show; each player backend (file, YouTube) fills it in. */
export type PlaybackStatus = 'loading' | 'ready' | 'ended' | 'error';

export type PlaybackState = {
  status: PlaybackStatus;
  playing: boolean;
  /** Seconds. */
  currentTime: number;
  /** Seconds; 0 while unknown. */
  duration: number;
  /** Seconds loaded ahead, for the lighter part of the seek bar. */
  buffered: number;
  muted: boolean;
  error: string | null;
};

/** What the custom controls can ask a player backend to do. */
export type PlaybackActions = {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  setMuted: (muted: boolean) => void;
  /** Only where the backend has a native full-screen mode. */
  enterFullscreen?: () => void;
};

export const INITIAL_PLAYBACK: PlaybackState = {
  status: 'loading',
  playing: false,
  currentTime: 0,
  duration: 0,
  buffered: 0,
  muted: false,
  error: null,
};

export const SKIP_SECONDS = 10;

/** A player that has shown nothing after this long is reported as failed (with a retry). */
export const VIDEO_LOAD_TIMEOUT_MS = 20_000;

/** 75 → "1:15", 3725 → "1:02:05"; unknown or negative → "0:00". */
export function formatTime(seconds: number): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Where a skip of `delta` seconds lands, kept inside the video. */
export function skipTarget(state: Pick<PlaybackState, 'currentTime' | 'duration'>, delta: number) {
  const end = state.duration > 0 ? state.duration : Number.POSITIVE_INFINITY;
  return clamp(state.currentTime + delta, 0, end);
}
