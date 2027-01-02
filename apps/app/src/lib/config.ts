// The app's settings, in one place. Each is read from an EXPO_PUBLIC_* variable at build time and has
// a safe default, so with nothing set the app runs on sample data. Nothing here is a secret: the
// sign-in address and the client id are public identifiers. See `.env.example`.
export type Mode = 'sample' | 'preview' | 'live';

// Expo only fills these in when each is written out in full, so no loop over names here.
export const config = {
  /** `sample`: the designed screens on sample data, no sign-in. `preview`: sign-in first, then the same
   *  sample data. `live`: sign-in and the app API; what a person writes is saved. In `preview` and `live`
   *  a person can also come in as a guest, on the sample data. Whether a screen shows saved data is
   *  decided while the app runs: `useLive()` in `session.tsx`. */
  mode: (process.env.EXPO_PUBLIC_MODE === 'live' ? 'live' : process.env.EXPO_PUBLIC_MODE === 'preview' ? 'preview' : 'sample') as Mode,
  /** Where the API answers. The same address as the app, behind CloudFront. */
  apiBase: (process.env.EXPO_PUBLIC_API_BASE || '/api').replace(/\/+$/, ''),
  /** The hosted sign-in page of the user pool. */
  authDomain: (process.env.EXPO_PUBLIC_AUTH_DOMAIN || 'https://flexmywork.auth.ap-south-1.amazoncognito.com').replace(/\/+$/, ''),
  /** The user pool, for signing in from our own form (lib/cognito.ts): its region is the part before "_". */
  poolId: process.env.EXPO_PUBLIC_POOL_ID || 'ap-south-1_UdlcFcDxy',
  /** "Make an account" on the sign-in screen: EXPO_PUBLIC_SIGNUP=1. The pool has to take new people too: `AllowAdminCreateUserOnly`
   *  off, and infra/create-signin-check.sh open. Put the captcha on it first (SECURITY.md, "Signing in"). */
  signUp: process.env.EXPO_PUBLIC_SIGNUP === '1',
  /** The app's client in the user pool. */
  clientId: process.env.EXPO_PUBLIC_CLIENT_ID || '7anptoo7senphlgv70ihs3a2a8',
  /** The one address where analytics runs (`lib/analytics.ts`). Anywhere else, nothing is counted. */
  analyticsHost: process.env.EXPO_PUBLIC_ANALYTICS_HOST || 'app.flexmywork.com',
  /** "Continue with Google" on the sign-in screen. Off until Google is set up as a sign-in provider
   *  on the user pool: set EXPO_PUBLIC_GOOGLE_SIGNIN=1 to show the button. */
  googleSignIn: process.env.EXPO_PUBLIC_GOOGLE_SIGNIN === '1',
  /** EXPO_PUBLIC_EDITION=self: a copy somebody runs themselves (docs/self-hosting.md). What only the hosted version has
   *  is not shown: plans, the public website and its inbox, the Claude connector and API, our support chat, analytics. */
  self: process.env.EXPO_PUBLIC_EDITION === 'self',
  /** Where a person gets the extension that fills in forms (docs/applying.md). Its page in the Chrome Web Store once it is there. */
  extension: process.env.EXPO_PUBLIC_EXTENSION_URL || 'https://flexmywork.com/extension',
  /** The public site: privacy, terms and help live there. */
  site: 'https://flexmywork.com',
} as const;
