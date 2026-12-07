import { act, render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { Text } from 'react-native';

import { ThemeProvider } from '@/theme';

import { RemoteImage } from './RemoteImage';

const Themed = (props: ComponentProps<typeof RemoteImage>) => (
  <ThemeProvider>
    <RemoteImage {...props} />
  </ThemeProvider>
);

// A View stands in for expo-image so the test can read its source and fire its onError.
jest.mock('expo-image', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories may not use imports
  const { View } = require('react-native') as typeof import('react-native');
  return { Image: (props: object) => <View testID="remote-image" {...props} /> };
});

const image = () => screen.getByTestId('remote-image');
const currentSource = () => image().props.source as string;
const failImage = () => act(async () => image().props.onError());

describe('RemoteImage', () => {
  it('tries each source in turn, then shows the fallback', async () => {
    const onFailed = jest.fn();
    await render(
      <Themed
        sources={['https://a.test/1.jpg', null, 'https://a.test/1.jpg', 'https://a.test/2.jpg']}
        fallback={<Text>nothing to show</Text>}
        onFailed={onFailed}
      />,
    );
    // Blanks and repeats are skipped.
    expect(currentSource()).toBe('https://a.test/1.jpg');

    await failImage();
    expect(currentSource()).toBe('https://a.test/2.jpg');
    expect(onFailed).not.toHaveBeenCalled();

    await failImage();
    expect(screen.getByText('nothing to show')).toBeTruthy();
    expect(screen.queryByTestId('remote-image')).toBeNull();
    expect(onFailed).toHaveBeenCalledTimes(1);
  });

  it('shows the fallback right away without sources, and starts over when they change', async () => {
    const view = await render(<Themed sources={[null, '']} fallback={<Text>no image</Text>} />);
    expect(screen.getByText('no image')).toBeTruthy();

    await view.rerender(<Themed sources={['https://a.test/3.jpg']} />);
    expect(currentSource()).toBe('https://a.test/3.jpg');
  });
});
