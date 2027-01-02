// Signing in with email and password, then the code we email, on our own page: so the code can be sent again, a first password is chosen in
// the same place, and a person never leaves the app. The talking to the user pool is in lib/cognito.ts.
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Field, Outside, T, Tick } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { SignInError, passwordNeeds, type Step } from '@/lib/cognito';
import { config } from '@/lib/config';
import { cognito, useSession } from '@/lib/session';

import { Big } from './big';

/** Where the person is: who they are, a code, their first own password, or confirming a new account's address. The page around it says so too. */
export type At = 'who' | 'code' | 'first' | 'confirm';
/** Seconds before another code can be asked for: mail takes a moment, and each new code ends the one before. */
const WAIT = 30;

export function EmailForm({ at, setAt, making, setMaking }: { at: At; setAt: (at: At) => void; making: boolean; setMaking: (on: boolean) => void }) {
  const theme = useTheme(), { enter, signIn } = useSession();
  const [step, setStep] = useState<Step | null>(null);
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [fresh, setFresh] = useState(''), [code, setCode] = useState(''), [shown, setShown] = useState(false), [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(''), [failed, setFailed] = useState<{ why: string; kind: string } | null>(null), [news, setNews] = useState('');
  const [sentAt, setSentAt] = useState(0), left = useLeft(sentAt), codeBox = useRef<ComponentRef<typeof TextInput>>(null);
  const mail = email.trim(), okMail = /^\S+@\S+\.\S+$/.test(mail), needs = passwordNeeds(at === 'first' ? fresh : password);

  const run = async (saying: string, what: () => Promise<void>) => {
    if (busy) return;
    setBusy(saying); setFailed(null); setNews('');
    try { await what(); } catch (e) { setFailed(e instanceof SignInError ? { why: e.message, kind: e.kind } : { why: 'Sign-in did not work just now. Try again in a minute.', kind: 'other' }); }
    setBusy('');
  };
  const go = (next: Step) => {
    setStep(next); setCode('');
    if (next.at === 'done') { enter(next.tokens, keep); return; }
    if (next.at === 'elsewhere') { signIn(); return; }
    setAt(next.at === 'code' ? 'code' : 'first');
    if (next.at === 'code') setSentAt(Date.now());
  };
  const first = () => run(making ? 'Making your account' : 'Checking', async () => {
    if (making) { await cognito.join(mail, password); track('signed_up'); setAt('confirm'); setSentAt(Date.now()); setCode(''); return; }
    go(await cognito.begin(mail, password));
  });
  // The pool has no "send it again" for this code, so the first step is done again with what was typed a moment ago.
  const again = () => run('Sending a new code', async () => {
    if (at === 'confirm') { await cognito.again(mail); setSentAt(Date.now()); setCode(''); } else go(await cognito.begin(mail, at === 'code' && fresh ? fresh : password));
    setNews('A new code is on its way. Only the newest one works.'); codeBox.current?.focus();
  });
  const enterCode = () => run('Checking', async () => {
    if (at === 'confirm') { await cognito.confirm(mail, code); go(await cognito.begin(mail, password)); setNews('Your address is confirmed. One more code, to sign in: it is on its way.'); return; }
    if (step?.at === 'code') go(await step.enter(code));
  });
  const choose = () => run('Saving it', async () => { if (step?.at === 'new-password') go(await step.choose(fresh)); });
  const back = () => { setAt('who'); setStep(null); setCode(''); setFailed(null); setNews(''); setFresh(''); };

  const note = failed ? <View accessibilityRole="alert" style={[styles.note, { backgroundColor: theme.warnBg }]}><T size="sm" style={{ color: theme.warnText }}>{failed.why}</T>{failed.kind === 'closed' && <Outside href={config.site}>Join the list</Outside>}</View>
    : news ? <View accessibilityLiveRegion="polite" style={[styles.note, { backgroundColor: theme.accentBg }]}><T size="sm">{news}</T></View> : null;

  if (at === 'code' || at === 'confirm') return (
    <View style={styles.form}>
      <T tone="soft">We sent a code to <T bold>{(step?.at === 'code' && step.to) || mail}</T>. It can take a minute, and it may sit in your spam folder.</T>
      <Field label="Code" ref={codeBox} autoFocus value={code} onChangeText={(v: string) => setCode(v.replace(/[^\d ]/g, '').slice(0, 11))} inputMode="numeric" autoComplete="one-time-code" textContentType="oneTimeCode" onSubmitEditing={enterCode} style={styles.code} />
      {note}
      <Big main busy={!!busy} off={code.replace(/\D/g, '').length < 6} onPress={enterCode}>{busy || (at === 'confirm' ? 'Confirm my address' : 'Sign in')}</Big>
      <View style={styles.between}>
        <Small onPress={again} off={!!busy || (left > 0 && failed?.kind !== 'expired')}>{left > 0 && failed?.kind !== 'expired' ? `Send the code again in ${left} s` : 'Send the code again'}</Small>
        <Small onPress={back}>Use another email</Small>
      </View>
    </View>
  );
  if (at === 'first') return (
    <View style={styles.form}>
      <T tone="soft">Welcome. Choose a password of your own, in place of the one we sent you.</T>
      <Secret label="New password" value={fresh} onChange={setFresh} shown={shown} setShown={setShown} auto="new-password" onEnter={choose} focus />
      <Needs list={needs} typed={!!fresh} />
      {note}
      <Big main busy={!!busy} off={needs.length > 0} onPress={choose}>{busy || 'Save it and go on'}</Big>
      <View style={styles.between}><Small onPress={back}>Back</Small></View>
    </View>
  );
  return (
    <View style={styles.form}>
      <Field label="Email" value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoCorrect={false} autoComplete="email" placeholder="you@example.com" onSubmitEditing={() => okMail && password && first()} />
      <Secret label="Password" value={password} onChange={setPassword} shown={shown} setShown={setShown} auto={making ? 'new-password' : 'current-password'} onEnter={() => okMail && first()} />
      {making ? <Needs list={needs} typed={!!password} /> : <Tick on={keep} onChange={setKeep} label="Keep me signed in on this device"><T size="sm">Keep me signed in on this device</T><T size="xs" tone="soft">For 30 days. Leave it off on a computer you share.</T></Tick>}
      {note}
      <Big main busy={!!busy} off={!okMail || !password || (making && needs.length > 0)} onPress={first}>{busy || (making ? 'Make my account' : 'Continue')}</Big>
      <View style={styles.between}>
        {config.signUp ? <Small onPress={() => { setMaking(!making); setFailed(null); }}>{making ? 'I have an account' : 'Make an account'}</Small> : <T size="sm" tone="soft">Next, a code we email you.</T>}
        {!making && <Outside href={`${config.site}/contact`}>Forgot it?</Outside>}
      </View>
    </View>
  );
}

/** Seconds left until another code may be asked for. */
function useLeft(from: number) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!from) return;
    const timer = setInterval(() => { setNow(Date.now()); if (Date.now() - from > WAIT * 1000) clearInterval(timer); }, 500);
    return () => clearInterval(timer);
  }, [from]);
  return from ? Math.max(0, Math.ceil(WAIT - (Math.max(now, from) - from) / 1000)) : 0;
}
function Secret({ label, value, onChange, shown, setShown, auto, onEnter, focus }: { label: string; value: string; onChange: (v: string) => void; shown: boolean; setShown: (on: boolean) => void; auto: 'current-password' | 'new-password'; onEnter: () => void; focus?: boolean }) {
  return <Field label={label} value={value} onChangeText={onChange} secureTextEntry={!shown} autoCapitalize="none" autoCorrect={false} autoComplete={auto} autoFocus={focus} onSubmitEditing={onEnter}
    tools={<Pressable onPress={() => setShown(!shown)} accessibilityRole="button" accessibilityLabel={shown ? 'Hide the password' : 'Show the password'} style={styles.eye}><Icon name={shown ? 'eye-off' : 'eye'} size={14} tone="soft" /><T size="xs" tone="soft">{shown ? 'Hide' : 'Show'}</T></Pressable>} />;
}
const Needs = ({ list, typed }: { list: string[]; typed: boolean }) => <T size="sm" tone="soft" accessibilityLiveRegion="polite">{!typed ? 'At least 12 characters, with a capital letter, a small letter and a number.' : list.length ? `Still needs ${list.join(', ')}.` : 'That is a good one.'}</T>;
function Small({ onPress, off, children }: { onPress: () => void; off?: boolean; children: ReactNode }) {
  return <Pressable onPress={off ? undefined : onPress} disabled={off} accessibilityRole="button" accessibilityState={{ disabled: !!off }} style={styles.small}><T size="sm" bold={!off} tone={off ? 'soft' : undefined} style={!off && styles.link}>{children}</T></Pressable>;
}

const styles = StyleSheet.create({
  form: { gap: 14 },
  note: { borderRadius: Radius.control, padding: 12, gap: 4, alignItems: 'flex-start' },
  code: { fontSize: 22, letterSpacing: 6, textAlign: 'center', fontVariant: ['tabular-nums'] },
  between: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, minHeight: 32 },
  eye: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 2 },
  small: { paddingVertical: 6 },
  link: { textDecorationLine: 'underline' },
});
