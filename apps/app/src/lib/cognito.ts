// Signing in to the user pool from our own form: email and password, then the code the pool emails. The password never leaves this device:
// the two sides prove to each other that they know it (SRP, as the pool asks for it). It is held in memory until the code is accepted, because
// the pool has no "send the code again": a new code means doing the first step again.
// No imports, so that it is tested as it is (test/cognito.test.mjs). Never log anything from here.

const N_HEX = 'FFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD129024E088A67CC74020BBEA63B139B22514A08798E3404DDEF9519B3CD3A431B302B0A6DF25F14374FE1356D6D51C245E485B576625E7EC6F44C42E9A637ED6B0BFF5CB6F406B7EDEE386BFB5A899FA5AE9F24117C4B1FE649286651ECE45B3DC2007CB8A163BF0598DA48361C55D39A69163FA8FD24CF5F83655D23DCA3AD961C62F356208552BB9ED529077096966D670C354E4ABC9804F1746C08CA18217C32905E462E36CE3BE39E772C180E86039B2783A2EC07A28FB5C55DF06F4C52C9DE2BCBF6955817183995497CEA956AE515D2261898FA051015728E5A8AAAC42DAD33170D04507A33A85521ABDF1CBA64ECFB850458DBEF0A8AEA71575D060C7DB3970F85A6E1E4C7ABF5AE8CDB0933D71E8C94E04A25619DCEE3D2261AD2EE6BF12FFA06D98A0864D87602733EC86A64521F2B18177B200CBBE117577A615D6C770988C0BAD946E208E24FA074E5AB3143DB5BFCE0FD108E4B82D120A93AD2CAFFFFFFFFFFFFFFFF';
const big = (hex: string) => BigInt(`0x${hex || '0'}`);
const N = big(N_HEX), G = BigInt(2), ZERO = BigInt(0), ONE = BigInt(1);
const mod = (a: bigint) => ((a % N) + N) % N;
function pow(base: bigint, exp: bigint) { let r = ONE, b = mod(base), e = exp; while (e > ZERO) { if (e & ONE) r = (r * b) % N; b = (b * b) % N; e >>= ONE; } return r; }

type Bytes = Uint8Array<ArrayBuffer>;
const utf8 = (s: string) => new TextEncoder().encode(s) as Bytes;
const hexOf = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const bytesOf = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (x) => parseInt(x, 16)) as Bytes;
/** A number as the pool writes it: whole bytes, with a zero in front when it would read as negative. */
const padded = (n: bigint) => { let h = n.toString(16); if (h.length % 2) h = `0${h}`; return /^[89a-f]/i.test(h) ? `00${h}` : h; };
const join = (...parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out as Bytes; };
const sha = async (b: Bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', b)) as Bytes;
const hmac = async (key: Bytes, data: Bytes) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), data)) as Bytes;
const from64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) as Bytes;
const to64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));

/** "Tue Mar 2 09:05:07 UTC 2027": the one way the pool reads a time here. */
export function stamp(d = new Date()) {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} ${d.getUTCDate()} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())} UTC ${d.getUTCFullYear()}`;
}

/** What went wrong, in our words. `kind` is for the form: `expired` means the first step has to be done again. */
export class SignInError extends Error {
  kind: 'password' | 'code' | 'expired' | 'wait' | 'taken' | 'weak' | 'closed' | 'other';
  constructor(kind: SignInError['kind'], message: string) { super(message); this.kind = kind; }
}
function told(type: string, message: string, at: string) {
  if (type === 'CodeMismatchException') return new SignInError('code', 'That is not the code. Use the newest email: an older code no longer works.');
  if (type === 'ExpiredCodeException' || (type === 'NotAuthorizedException' && (at !== 'password' || /session/i.test(message)))) return new SignInError('expired', 'That code has run out. Send a new one.');
  if (type === 'NotAuthorizedException' && /attempts/i.test(message)) return new SignInError('wait', 'Too many tries. Wait a few minutes, then try again.');
  if (type === 'NotAuthorizedException' || type === 'UserNotFoundException') return new SignInError('password', 'That email and password do not go together.');
  if (type === 'TooManyRequestsException' || type === 'LimitExceededException' || type === 'TooManyFailedAttemptsException') return new SignInError('wait', 'Too many tries. Wait a few minutes, then try again.');
  if (type === 'UsernameExistsException') return new SignInError('taken', 'There is an account with this email already. Sign in instead.');
  if (type === 'InvalidPasswordException') return new SignInError('weak', 'The password needs 12 characters or more, with a capital letter, a small letter and a number.');
  if (/FMW_USE_GOOGLE/.test(message)) return new SignInError('taken', 'Your account was made with Google. Press Continue with Google.');
  if (type === 'UserLambdaValidationException' || /sign ?up is not (permitted|allowed)/i.test(message)) return new SignInError('closed', 'Accounts open one by one. Leave your email on our list and we write when yours is ready.');
  if (type === 'CodeDeliveryFailureException') return new SignInError('other', 'The email could not be sent. Check the address, or try again in a minute.');
  if (type === 'PasswordResetRequiredException') return new SignInError('other', 'This password was reset. Write to us and we send you a new one.');
  return new SignInError('other', 'Sign-in did not work just now. Try again in a minute.');
}

export type Tokens = { id: string; refresh: string };
export type Pool = { region: string; /** "ap-south-1_…" */ poolId: string; clientId: string; /** Tests put their own here. */ send?: typeof fetch };
/** Where a sign-in stands: the code is asked, a first password has to be chosen, or it is done. */
export type Step = { at: 'code'; to: string; enter: (code: string) => Promise<Step> } | { at: 'new-password'; choose: (password: string) => Promise<Step> } | { at: 'done'; tokens: Tokens } | { at: 'elsewhere' };
type Answer = { ChallengeName?: string; ChallengeParameters?: Record<string, string>; Session?: string; AuthenticationResult?: { IdToken: string; RefreshToken?: string } };

export function pool({ region, poolId, clientId, send = (...a) => fetch(...a) }: Pool) {
  const call = async (what: string, body: object, at = ''): Promise<Answer> => {
    let res: Response;
    try { res = await send(`https://cognito-idp.${region}.amazonaws.com/`, { method: 'POST', headers: { 'Content-Type': 'application/x-amz-json-1.1', 'X-Amz-Target': `AWSCognitoIdentityProviderService.${what}` }, body: JSON.stringify({ ClientId: clientId, ...body }) }); }
    catch { throw new SignInError('other', 'We could not reach the sign-in. Check your connection and try again.'); }
    const out = (await res.json().catch(() => ({}))) as Answer & { __type?: string; message?: string; Message?: string };
    if (!res.ok) throw told(String(out.__type ?? '').split('#').pop() ?? '', String(out.message ?? out.Message ?? ''), at);
    return out;
  };
  const answer = (name: string, session: string | undefined, responses: Record<string, string>, at: string) => call('RespondToAuthChallenge', { ChallengeName: name, Session: session, ChallengeResponses: responses }, at);

  const next = (a: Answer, user: string): Step => {
    if (a.AuthenticationResult) return { at: 'done', tokens: { id: a.AuthenticationResult.IdToken, refresh: a.AuthenticationResult.RefreshToken ?? '' } };
    if (a.ChallengeName === 'EMAIL_OTP') {
      let session = a.Session;
      return { at: 'code', to: a.ChallengeParameters?.CODE_DELIVERY_DESTINATION ?? '', enter: async (code) => { const got = await answer('EMAIL_OTP', session, { USERNAME: user, EMAIL_OTP_CODE: code.replace(/\D/g, '') }, 'code'); session = got.Session ?? session; return next(got, user); } };
    }
    if (a.ChallengeName === 'NEW_PASSWORD_REQUIRED') return { at: 'new-password', choose: async (password) => next(await answer('NEW_PASSWORD_REQUIRED', a.Session, { USERNAME: user, NEW_PASSWORD: password }, 'new'), user) };
    return { at: 'elsewhere' };   // a step this form does not know: the pool's own page does
  };

  /** Email and password. Also how a code is sent again: every call makes a new one. */
  async function begin(email: string, password: string): Promise<Step> {
    const a = big(hexOf(crypto.getRandomValues(new Uint8Array(32)))), A = pow(G, a);
    const c = await call('InitiateAuth', { AuthFlow: 'USER_SRP_AUTH', AuthParameters: { USERNAME: email.trim().toLowerCase(), SRP_A: A.toString(16) } }, 'password');
    if (c.ChallengeName !== 'PASSWORD_VERIFIER') return next(c, email);
    const p = c.ChallengeParameters ?? {}, user = p.USER_ID_FOR_SRP, B = big(p.SRP_B), name = poolId.split('_')[1];
    const u = big(hexOf(await sha(bytesOf(padded(A) + padded(B)))));
    if (mod(B) === ZERO || u === ZERO) throw new SignInError('other', 'Sign-in did not work just now. Try again in a minute.');
    const k = big(hexOf(await sha(bytesOf(padded(N) + padded(G))))), inner = await sha(utf8(`${name}${user}:${password}`));
    const x = big(hexOf(await sha(join(bytesOf(padded(big(p.SALT))), inner)))), S = pow(mod(B - k * pow(G, x)), a + u * x);
    const key = (await hmac(await hmac(bytesOf(padded(u)), bytesOf(padded(S))), join(utf8('Caldera Derived Key'), Uint8Array.of(1)))).slice(0, 16) as Bytes, when = stamp();
    const proof = to64(await hmac(key, join(utf8(name), utf8(user), from64(p.SECRET_BLOCK), utf8(when))));
    return next(await answer('PASSWORD_VERIFIER', c.Session, { USERNAME: user, PASSWORD_CLAIM_SECRET_BLOCK: p.SECRET_BLOCK, TIMESTAMP: when, PASSWORD_CLAIM_SIGNATURE: proof }, 'password'), user);
  }
  return {
    begin,
    /** A new account. The pool emails a code to confirm the address; `again` sends another. */
    async join(email: string, password: string) { await call('SignUp', { Username: email.trim().toLowerCase(), Password: password, UserAttributes: [{ Name: 'email', Value: email.trim().toLowerCase() }] }, 'new'); },
    async confirm(email: string, code: string) { await call('ConfirmSignUp', { Username: email.trim().toLowerCase(), ConfirmationCode: code.replace(/\D/g, '') }, 'code'); },
    async again(email: string) { await call('ResendConfirmationCode', { Username: email.trim().toLowerCase() }, 'code'); },
    /** A new id token while the sign-in lasts, or null when it is over. Throws when we could not ask. */
    async renew(refresh: string): Promise<string | null> {
      try { return (await call('InitiateAuth', { AuthFlow: 'REFRESH_TOKEN_AUTH', AuthParameters: { REFRESH_TOKEN: refresh } }, 'renew')).AuthenticationResult?.IdToken ?? null; }
      catch (e) { if (e instanceof SignInError && e.kind === 'expired') return null; throw e; }
    },
    /** Ends the sign-in on the pool's side too. */
    async end(refresh: string) { await call('RevokeToken', { Token: refresh }).catch(() => {}); },
  };
}
/** What a new password still needs, in a word each; empty when it is good. The pool's own rule. */
export const passwordNeeds = (p: string) => [p.length < 12 && '12 characters', !/[A-Z]/.test(p) && 'a capital letter', !/[a-z]/.test(p) && 'a small letter', !/\d/.test(p) && 'a number'].filter((x): x is string => !!x);
