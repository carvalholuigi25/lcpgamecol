import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { i18n } from '@/i18n';
import { I18nextProvider } from 'react-i18next';

import { clamp, formatTime, INITIAL_PLAYBACK, skipTarget, type PlaybackActions } from './playback';
import { VideoControls } from './VideoControls';
import {
  parseYouTubeMessage,
  YOUTUBE_PAGE_ORIGIN,
  youtubeCommandScript,
  youtubeErrorIsPermanent,
  youtubePageOrigin,
  youtubePlayerHtml,
} from './youtubeHtml';

describe('playback helpers', () => {
  it('formats times as m:ss or h:mm:ss', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(75.9)).toBe('1:15');
    expect(formatTime(3725)).toBe('1:02:05');
    expect(formatTime(-4)).toBe('0:00');
    expect(formatTime(Number.NaN)).toBe('0:00');
  });

  it('keeps skips inside the video', () => {
    expect(skipTarget({ currentTime: 5, duration: 60 }, -10)).toBe(0);
    expect(skipTarget({ currentTime: 55, duration: 60 }, 10)).toBe(60);
    expect(skipTarget({ currentTime: 20, duration: 60 }, 10)).toBe(30);
    // Unknown duration: only the start is a limit.
    expect(skipTarget({ currentTime: 20, duration: 0 }, 10)).toBe(30);
    expect(clamp(5, 0, 3)).toBe(3);
  });
});

describe('YouTube page', () => {
  it('embeds the video with YouTube controls hidden and our origin', () => {
    const html = youtubePlayerHtml('PIF_fqFZEuk');
    expect(html).toContain('"videoId":"PIF_fqFZEuk"');
    expect(html).toContain('"controls":0');
    expect(html).toContain('"playsinline":1');
    expect(html).toContain(`"origin":"${YOUTUBE_PAGE_ORIGIN}"`);
    expect(html).toContain('https://www.youtube.com/iframe_api');
    expect(youtubePlayerHtml('PIF_fqFZEuk', { autoPlay: false })).toContain('"autoplay":0');
  });

  it('cannot be broken out of its script tag', () => {
    expect(youtubePlayerHtml('</script><b>')).not.toContain('</script><b>');
    expect(youtubeCommandScript({ type: 'seek', seconds: 12.5 })).toBe(
      'window.rnCommand && window.rnCommand({"type":"seek","seconds":12.5}); true;',
    );
  });

  it('reads messages from the page and ignores junk', () => {
    expect(parseYouTubeMessage('{"type":"state","state":1}')).toEqual({ type: 'state', state: 1 });
    expect(parseYouTubeMessage('not json')).toBeNull();
    expect(parseYouTubeMessage('{"nope":1}')).toBeNull();
  });

  it('knows which errors are final', () => {
    expect(youtubeErrorIsPermanent(150)).toBe(true);
    expect(youtubeErrorIsPermanent(101)).toBe(true);
    expect(youtubeErrorIsPermanent(5)).toBe(false);
    expect(youtubeErrorIsPermanent('network')).toBe(false);
  });
});

const press = (element: Parameters<typeof fireEvent.press>[0]) =>
  act(async () => fireEvent.press(element));

describe('VideoControls', () => {
  const actions = (): jest.Mocked<Required<PlaybackActions>> => ({
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn(),
    setMuted: jest.fn(),
    enterFullscreen: jest.fn(),
  });
  const renderControls = async (state: Partial<typeof INITIAL_PLAYBACK>, handlers = actions()) => {
    await i18n.changeLanguage('en');
    await render(
      <I18nextProvider i18n={i18n}>
        <VideoControls
          state={{ ...INITIAL_PLAYBACK, status: 'ready', duration: 120, ...state }}
          actions={handlers}
          accent="#0a0"
        />
      </I18nextProvider>,
    );
    return handlers;
  };

  it('plays, pauses, skips and mutes', async () => {
    const handlers = await renderControls({ currentTime: 30 });
    await press(screen.getByLabelText('Play'));
    expect(handlers.play).toHaveBeenCalled();
    await press(screen.getByLabelText('Forward 10 seconds'));
    expect(handlers.seekTo).toHaveBeenLastCalledWith(40);
    await press(screen.getByLabelText('Back 10 seconds'));
    expect(handlers.seekTo).toHaveBeenLastCalledWith(20);
    await press(screen.getByLabelText('Mute'));
    expect(handlers.setMuted).toHaveBeenCalledWith(true);
    await press(screen.getByLabelText('Full screen'));
    expect(handlers.enterFullscreen).toHaveBeenCalled();
    expect(screen.getByText('0:30 / 2:00')).toBeTruthy();
  });

  it('pauses while playing and replays from the start once ended', async () => {
    const playing = await renderControls({ playing: true });
    await press(screen.getByLabelText('Pause'));
    expect(playing.pause).toHaveBeenCalled();

    const ended = await renderControls({ status: 'ended', currentTime: 120 });
    await press(screen.getByLabelText('Replay'));
    expect(ended.seekTo).toHaveBeenCalledWith(0);
    expect(ended.play).toHaveBeenCalled();
  });

  it('hides full screen when the backend has none', async () => {
    const { enterFullscreen: _, ...withoutFullscreen } = actions();
    await renderControls({}, withoutFullscreen as jest.Mocked<Required<PlaybackActions>>);
    expect(screen.queryByLabelText('Full screen')).toBeNull();
  });
});

describe('youtubePageOrigin', () => {
  const config = {
    android: { package: 'com.example.Games' },
    ios: { bundleIdentifier: 'com.example.games-ios' },
  };

  it('is https://<app ID> for the platform, lowercased', () => {
    expect(youtubePageOrigin('android', config)).toBe('https://com.example.games');
    expect(youtubePageOrigin('ios', config)).toBe('https://com.example.games-ios');
  });

  it('falls back to the Android package, then the app package name', () => {
    expect(youtubePageOrigin('ios', { android: { package: 'com.example.games' } })).toBe(
      'https://com.example.games',
    );
    expect(youtubePageOrigin('android', null)).toBe('https://com.luiscardev29.lcpgamecolwapp');
  });
});
