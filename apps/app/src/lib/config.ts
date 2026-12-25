// The app's settings, in one place. Each is read from an EXPO_PUBLIC_* variable at build time and has
// a safe default, so with nothing set the app runs on sample data. Nothing here is a secret: the
// sign-in address and the client id are public identifiers. See `.env.example`.
export type Mode = 'sample' | 'preview' | 'live';

// Expo only fills these in when each is written out in full, so no loop over names here.
export const config = {
  /** `sample`: the designed screens on sample data, no sign-in. `preview`: sign-in first, then the same
   *  sample data (what app.flexmywork.com runs until the API exists). `live`: sign-in and the API. */
  mode: (process.env.EXPO_PUBLIC_MODE === 'live' ? 'live' : process.env.EXPO_PUBLIC_MODE === 'preview' ? 'preview' : 'sample') as Mode,
  /** Where the API answers. The same address as the app, behind CloudFront. */
  apiBase: (process.env.EXPO_PUBLIC_API_BASE || '/api').replace(/\/+$/, ''),
  /** The hosted sign-in page of the user pool. */
  authDomain: (process.env.EXPO_PUBLIC_AUTH_DOMAIN || 'https://flexmywork.auth.ap-south-1.amazoncognito.com').replace(/\/+$/, ''),
  /** The app's client in the user pool. */
  clientId: process.env.EXPO_PUBLIC_CLIENT_ID || '7anptoo7senphlgv70ihs3a2a8',
} as const;
