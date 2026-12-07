import { StyleSheet, View } from 'react-native';

/**
 * Web build: react-native-webview has no web version, so the browser gets YouTube's
 * standard embed (its own controls) in an iframe.
 */
export function YouTubePlayer({
  videoId,
  autoPlay = true,
}: {
  videoId: string;
  url: string;
  accent: string;
  poster?: string[];
  autoPlay?: boolean;
}) {
  const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?playsinline=1&rel=0&autoplay=${autoPlay ? 1 : 0}`;
  return (
    <View style={styles.frame}>
      <iframe
        src={src}
        title="YouTube"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        style={{ border: 0, width: '100%', height: '100%' }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000' },
});
