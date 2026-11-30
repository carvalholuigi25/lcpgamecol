import { Redirect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { Loading } from '@/components';

// Where the server sends the browser after a Google / Microsoft sign-in
// (src/auth/oauth.ts). On the web this page runs inside the sign-in popup and hands the
// URL back to the app window; on iOS and Android the auth session has already captured the
// redirect, so this route only shows up if the system opens the link again.
const completed = Platform.OS === 'web' ? WebBrowser.maybeCompleteAuthSession() : null;

export default function OAuthReturnScreen() {
  if (completed?.type === 'success') return <Loading />; // the popup closes itself
  return <Redirect href="/" />;
}
