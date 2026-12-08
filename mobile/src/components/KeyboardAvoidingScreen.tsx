import { useCallback, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, View, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Keeps a screen's focused text field above the Android keyboard.
 *
 * The app draws edge to edge, so Android's `adjustResize` no longer shrinks the window
 * when the keyboard opens and a scroll view's fields end up under it. This pads the
 * screen by the part the keyboard covers; the scroll view inside then scrolls the
 * focused field into view by itself.
 *
 * `KeyboardAvoidingView` compares its own frame, measured relative to its parent, with
 * the keyboard's position on screen, so under a stack header it pads too little by the
 * header's height. Its offset here is its real top in the window instead.
 *
 * iOS is left alone: give the scroll view `automaticallyAdjustKeyboardInsets`, which
 * also scrolls to the focused field.
 */
export function KeyboardAvoidingScreen({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const frame = useRef<ComponentRef<typeof View>>(null);
  const [top, setTop] = useState(0);

  const measure = useCallback(() => {
    frame.current?.measureInWindow((_x, y) => {
      if (Number.isFinite(y)) setTop(y);
    });
  }, []);

  if (Platform.OS !== 'android') return <View style={[{ flex: 1 }, style]}>{children}</View>;

  return (
    <View ref={frame} style={[{ flex: 1 }, style]} onLayout={measure} collapsable={false}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={top}>
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}
