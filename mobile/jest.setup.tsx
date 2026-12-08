// react-native-webview registers a native TurboModule on import, which Jest does not have.
// The stub renders a plain View and accepts injected scripts. (Mock factories may only use
// what they require themselves.)
jest.mock('react-native-webview', () => {
  const { forwardRef, useImperativeHandle } = require('react') as typeof import('react');
  const { View } = require('react-native') as typeof import('react-native');
  const WebView = forwardRef<{ injectJavaScript: (script: string) => void }, object>(
    function WebView(props, ref) {
      useImperativeHandle(ref, () => ({ injectJavaScript: () => {} }));
      return <View testID="webview" {...props} />;
    },
  );
  return { __esModule: true, WebView, default: WebView };
});
