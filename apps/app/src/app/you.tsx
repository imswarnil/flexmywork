// You: the profile, the resume you already have, and the account page (which mode you are in, sign
// out, export my data, delete my account, privacy and terms).
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { IndustriesField } from '@/components/industry';
import { PlaceField } from '@/components/place-field';
import { AvatarCrop } from '@/components/avatar-crop';
import { CompletionCard } from '@/components/completion';
import { FileButton, canPickFiles } from '@/components/file-button';
import { formStyles } from '@/components/forms';
import { Button, Card, Check, Divider, Field, Label, Notice, Outside, Pill, Row, Screen, Segmented, Split, T, Toggle, Warn, liveOr, useView } from '@/components/ui';
import { Improve } from '@/components/writer/improve';
import { Brand, Fonts, Spacing } from '@/constants/theme';
import { UploadRows, useUploads } from '@/components/upload';
import { live as api } from '@/data/live';
import { FILE_RULES, fileProblem, useNext } from '@/data/next';
import { useLoad } from '@/data/use-load';
import { BASE_RESUME, IDEAS, PERSON, PROFILE } from '@/data/sample';
import type { Education } from '@/data/repo';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';
import { analyticsOn, choice, decide, track } from '@/lib/analytics';
import { messageOf } from '@/lib/api';
import { config } from '@/lib/config';
import { useLive, useSession } from '@/lib/session';

const TABS = ['Profile', 'Your resume', 'Account'] as const;

const YEAR = /^\d{4}(-(0[1-9]|1[0-2]))?$/;
/** Opens the page at one field: `/you?view=account&field=about` scrolls to it and puts the cursor in it. */
function useFieldFromAddress(ready: boolean) {
  const { field } = useLocalSearchParams<{ field?: string }>();
  useEffect(() => {
    if (!field || !ready || Platform.OS !== 'web') return;
    const timer = setTimeout(() => { const el = document.getElementById(`field-${field}`); el?.scrollIntoView({ block: 'center' }); (el as HTMLElement | null)?.focus?.(); }, 150);
    return () => clearTimeout(timer);
  }, [field, ready]);
}

/** The picture: choose one, cut it to a square here in the browser, or take it away. */
function AvatarRow() {
  const live = useLive();
  const next = useNext();
  const { user } = useSession();
  const { profile, saveProfile, error, loading } = useStore();
  const files = useLoad(() => next.files('avatar'));
  const [picked, setPicked] = useState<Blob | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const uploads = useUploads('avatar', async (row) => {
    // A signed-in person gets the picture's address back from the API; a guest's stays in this tab.
    const shown = live ? undefined : (await next.fileUrl(row.id)).url;
    if (await saveProfile({ avatar: row.id, ...(shown ? { avatarUrl: shown } : {}) })) track('avatar_changed', { on: true });
    else throw new Error('The picture was sent, but your profile did not take it. Try again.');
  });
  const pick = (chosen: File[]) => { const said = fileProblem('avatar', chosen[0]); setProblem(said && !/largest/.test(said) ? said : null); if (!said || /largest/.test(said)) setPicked(chosen[0]); };
  const remove = async () => {
    const old = profile.avatar;
    setProblem(null);
    if (!(await saveProfile({ avatar: '', ...(live ? {} : { avatarUrl: '' }) }))) return setProblem(error ?? 'That did not save. Try again.');
    if (old && !live) next.removeFile(old).catch(() => {});
    track('avatar_changed', { on: false });
  };
  const on = files.data?.on !== false && !files.error;
  return (
    <View style={styles.avatarBox}>
      <Row gap={Spacing.three} style={styles.nowrap}>
        <Avatar size={64} />
        <View style={styles.flex}>
          <T size="lg" bold>{profile.name || (loading ? 'Loading.' : 'No name yet')}</T>
          <T size="sm" tone="soft">{profile.headline || 'No headline yet'}</T>
          {live && <T size="xs" tone="soft">{user?.email}</T>}
        </View>
      </Row>
      {on ? <>
        <Row>
          <FileButton name="avatar" quiet icon="camera" accept={FILE_RULES.avatar.types} disabled={uploads.busy || !canPickFiles} onFiles={pick}>{profile.avatar ? 'Change picture' : 'Add a picture'}</FileButton>
          {!!profile.avatar && <Button quiet icon="trash-2" onPress={remove} disabled={uploads.busy}>Remove picture</Button>}
        </Row>
        <T size="xs" tone="soft">Used beside your name in the app. You cut it to a square here, and only the square is kept, in your own private folder.</T>
      </> : <T size="xs" tone="soft">Pictures are not switched on yet. Your initials are shown for now.</T>}
      {problem && <Warn>{problem}</Warn>}
      <UploadRows items={uploads.items} onRetry={uploads.retry} onDismiss={uploads.dismiss} />
      <AvatarCrop file={picked} onCancel={() => setPicked(null)} onDone={(square) => { setPicked(null); uploads.send([square], () => 'profile-picture.jpg'); }} />
    </View>
  );
}

/** Every field of the profile, each with a line that says what it is used for. */
function ProfileCard() {
  const live = useLive();
  const { profile, saveProfile, error, loading } = useStore();
  const router = useRouter();
  const blank = { name: profile.name, headline: profile.headline, place: profile.place ?? '', targetRole: profile.targetRole ?? '', industries: profile.industries ?? [], about: profile.about ?? '', links: (profile.links ?? []).join('\n'), education: (profile.education ?? []).map((e) => ({ ...e })) };
  const setEdu = (i: number, patch: Partial<Education>) => set({ education: f.education.map((e, k) => (k === i ? { ...e, ...patch } : e)) });
  const [f, setF] = useState(blank);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const [problem, setProblem] = useState<string | null>(null);
  // The profile can arrive after this card is shown (a signed-in person), so follow it.
  const key = JSON.stringify(blank);
  const [seen, setSeen] = useState(key);
  if (seen !== key) { setSeen(key); setF(blank); }
  useFieldFromAddress(!loading);
  const clean = { ...f, name: f.name.trim(), headline: f.headline.trim() };
  const changed = JSON.stringify(clean) !== key;
  const set = (patch: Partial<typeof blank>) => { setF({ ...f, ...patch }); setState('idle'); setProblem(null); };
  const save = async () => {
    if (!f.name.trim()) return setProblem('A name is needed.');
    const links = f.links.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 8);
    const education = f.education.map((e) => ({ school: e.school.trim(), degree: e.degree.trim(), start: e.start.trim(), end: e.end.trim() })).filter((e) => e.school || e.degree).slice(0, 10);
    if (education.some((e) => (e.start && !YEAR.test(e.start)) || (e.end && !YEAR.test(e.end)))) return setProblem('Write an education date as a year, like 2018, or a year and month, like 2018-06.');
    setState('saving'); setProblem(null);
    const change = { name: f.name.trim(), headline: f.headline.trim(), place: f.place.trim(), targetRole: f.targetRole.trim(), industries: f.industries, about: f.about.trim(), links, education };
    const ok = await saveProfile(change);
    if (ok) track('profile_saved', { fields: Object.values(change).filter((v) => (Array.isArray(v) ? v.length > 0 : v !== '')).length });
    setState(ok ? 'saved' : 'failed');
  };
  return (
    <Card>
      <Row style={styles.between}><Label>Your profile</Label><Button quiet icon="file-text" onPress={() => router.navigate('/import')}>Fill from a resume</Button></Row>
      <AvatarRow />
      <Divider />
      <View style={formStyles.grid}>
        <Field id="field-name" label="Name" value={f.name} onChangeText={(name) => set({ name })} maxLength={80} box={formStyles.half} hint={config.self ? 'Heads every resume.' : 'Heads every resume and your website.'} />
        <PlaceField id="field-place" remote label="Where you are" value={f.place} onChange={(place) => set({ place })} placeholder="A city, or remote" box={formStyles.half} hint={config.self ? 'Shown under your name on a resume.' : 'Shown under your name on a resume and your website.'} />
        <Field id="field-headline" label="Headline" value={f.headline} onChangeText={(headline) => set({ headline })} maxLength={160} placeholder="One line on what you do" box={formStyles.whole} hint="The line under your name: what you do, in your own words." />
        <Field id="field-targetRole" label="The role you want next" value={f.targetRole} onChangeText={(targetRole) => set({ targetRole })} maxLength={120} placeholder="Like: Staff engineer, platform" box={formStyles.whole} hint="Your plan aims at it, and it is never shown to anyone else." />
        <IndustriesField value={f.industries} onChange={(industries) => set({ industries })} />
        <Field id="field-about" label="About you" tools={<Improve task="project" text={f.about} body={{ field: 'me' }} onUse={(about) => set({ about: about.slice(0, 1000) })} />} value={f.about} onChangeText={(about) => set({ about })} maxLength={1000} tall placeholder="A few plain sentences" box={formStyles.whole} hint={config.self ? 'The summary on a resume starts from this.' : 'The summary on a resume starts from this, and it is the About on your website.'} />
        <Field id="field-links" label="Links, one per line (up to 8)" value={f.links} onChangeText={(links) => set({ links })} tall autoCapitalize="none" placeholder="https://" box={formStyles.whole} hint="A site, a profile or a project. Put on a resume and your website, where you choose to show them." />
      </View>
      <View style={styles.edu}>
        <T size="xs" tone="soft">Education</T>
        {f.education.map((e, i) => (
          <View key={i} style={formStyles.grid}>
            <Field id={i === 0 ? 'field-education' : undefined} accessibilityLabel={`Degree or course ${i + 1}`} value={e.degree} onChangeText={(degree) => setEdu(i, { degree })} maxLength={160} placeholder="Degree or course" box={formStyles.half} />
            <Field accessibilityLabel={`School ${i + 1}`} value={e.school} onChangeText={(school) => setEdu(i, { school })} maxLength={120} placeholder="School" box={formStyles.half} />
            <Field accessibilityLabel={`From year ${i + 1}`} value={e.start} onChangeText={(start) => setEdu(i, { start })} maxLength={7} placeholder="From, like 2014" box={formStyles.third} />
            <Field accessibilityLabel={`To year ${i + 1}`} value={e.end} onChangeText={(end) => setEdu(i, { end })} maxLength={7} placeholder="To, like 2018" box={formStyles.third} />
            <View style={styles.eduRemove}><Pill icon="trash-2" label={`Remove education ${i + 1}`} onPress={() => set({ education: f.education.filter((_, k) => k !== i) })}>Remove</Pill></View>
          </View>
        ))}
        {f.education.length < 10 && <Row><Pill icon="plus" onPress={() => set({ education: [...f.education, { school: '', degree: '', start: '', end: '' }] })}>Add education</Pill></Row>}
        <T size="xs" tone="soft" nativeID={f.education.length === 0 ? 'field-education' : undefined}>A degree or a course, with its school. Goes in the Education part of a resume.</T>
      </View>
      {problem && <Warn>{problem}</Warn>}
      <Row style={styles.between}>
        <T size="xs" tone="soft" style={styles.flex} accessibilityLiveRegion="polite">{state === 'failed' ? error ?? 'That did not save. Try again.' : state === 'saved' ? (live ? 'Saved.' : 'Changed, until you reload.') : state === 'saving' ? 'Saving.' : changed ? 'You have changes that are not saved.' : ''}</T>
        <Button onPress={save} disabled={state === 'saving' || !changed}>Save profile</Button>
      </Row>
    </Card>
  );
}

/** Who is signed in, which mode the app is in, and the way out. */
function SessionCard() {
  const live = useLive();
  const { user, guest, signOut, leaveGuest } = useSession();
  const router = useRouter();
  const noAccount = config.mode === 'sample';   // the sample build: no sign-in at all
  return (
    <Card>
      <Label>Account</Label>
      {!guest && !noAccount && <Row style={styles.between}><T size="sm" tone="soft">Email</T><T size="sm" numberOfLines={1} style={styles.shrink}>{user?.email}</T></Row>}
      <Row style={styles.between}><T size="sm" tone="soft">Mode</T><Pill dot={live ? Brand.teal : Brand.sun}>{guest ? 'Guest' : live ? 'Signed in' : noAccount ? 'Sample' : 'Preview'}</Pill></Row>
      <T size="xs" tone="soft">{guest ? 'You are looking around as a guest. This is a made-up person, and nothing you write is saved.' : live ? 'What you write is saved to your account, in your own locked space.' : noAccount ? 'Sample data. Nothing is saved, and there is no account to sign out of.' : 'You are signed in, on sample data. Nothing is saved yet.'}</T>
      {!config.self && <Row style={styles.between}><T size="sm" tone="soft">Plan</T><Button quiet icon="credit-card" onPress={() => router.navigate('/plan-billing')}>Plan and billing</Button></Row>}
      {guest ? <Row><Button onPress={leaveGuest}>Sign in</Button></Row>
        : !noAccount && <Row style={styles.between}><T size="xs" tone="soft" style={styles.flex}>Signing out removes your sign-in from this browser tab.</T><Button quiet onPress={signOut}>Sign out</Button></Row>}
    </Card>
  );
}

const CONFIRM = 'delete my account';
/** Take your data with you, or remove the account. Both work for a signed-in person only. */
function DataCard() {
  const live = useLive();
  const { guest, signOut } = useSession();
  const [state, setState] = useState<'idle' | 'exporting' | 'exported' | 'asking' | 'deleting'>('idle');
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const web = Platform.OS === 'web';
  const exportAll = async () => {
    setState('exporting'); setProblem(null);
    try {
      const all = await api.exportAll();
      // Made and saved in the browser: the file goes from our API to this device and nowhere else.
      const url = URL.createObjectURL(new Blob([JSON.stringify(all, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = `flexmywork-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      track('data_exported');
      setState('exported');
    } catch (e) { setProblem(messageOf(e)); setState('idle'); }
  };
  const remove = async () => {
    if (typed.trim().toLowerCase() !== CONFIRM) return;
    setState('deleting'); setProblem(null);
    try { await api.removeAccount(); track('account_deleted'); signOut(); }
    catch (e) { setProblem(e instanceof Error && e.message === 'more' ? 'Your log is large and is still being removed. Press the button again to carry on.' : messageOf(e)); setState('asking'); }
  };
  return (
    <Card>
      <Label>Your data</Label>
      <T size="sm" tone="soft">{config.self ? 'Kept on this server, in a space of your own. Take it with you or remove it at any time.' : 'Kept in your own locked space, encrypted. Take it with you or remove it at any time.'}</T>
      {!live && <Warn>{guest ? 'Guest mode: there is no account here, so there is nothing to export or delete. Sign in to use these.' : 'Sample data: there is nothing of yours here to export or delete.'}</Warn>}
      <View style={styles.action}>
        <View style={styles.grow}><T bold>Export my data</T><T size="xs" tone="soft">One file with your profile, every entry, companies, projects, skills, goals, saved jobs, resumes and the list of your files.{live && !web ? ' Works in the browser for now.' : ''}</T></View>
        <Button quiet disabled={!live || !web || state === 'exporting' || state === 'deleting'} onPress={exportAll}>{state === 'exporting' ? 'Preparing.' : 'Export my data'}</Button>
      </View>
      {state === 'exported' && <T size="xs" tone="soft" accessibilityLiveRegion="polite">Done. The file is in your downloads. Confidential company names are in it as you typed them, so keep it somewhere safe.</T>}
      <Divider />
      <View style={styles.action}>
        <View style={styles.grow}><T bold>Delete my account</T><T size="xs" tone="soft">Removes everything you have saved, for good. It cannot be undone, so export first if you want a copy.</T></View>
        {state !== 'asking' && state !== 'deleting' && <Button quiet danger disabled={!live || state === 'exporting'} onPress={() => { setTyped(''); setProblem(null); setState('asking'); }}>Delete my account</Button>}
      </View>
      {(state === 'asking' || state === 'deleting') && (
        <View style={styles.confirm}>
          <T size="sm">This removes your profile, every entry, your companies, projects, skills, goals, saved jobs, resumes and every file you uploaded. To go ahead, type <T size="sm" bold>{CONFIRM}</T> below.</T>
          <Field label={`To confirm, type: ${CONFIRM}`} value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false} editable={state !== 'deleting'} />
          <Row>
            <Button danger disabled={typed.trim().toLowerCase() !== CONFIRM || state === 'deleting'} onPress={remove}>{state === 'deleting' ? 'Deleting.' : 'Delete everything'}</Button>
            <Button quiet disabled={state === 'deleting'} onPress={() => setState('idle')}>Keep my account</Button>
          </Row>
          <T size="xs" tone="soft">Your saved data is removed straight away and you are signed out. {config.self ? 'Whoever runs this server can remove the sign-in too' : 'The sign-in itself is removed by us afterwards'}; until then signing in again would open an empty account.</T>
        </View>
      )}
      {problem && <Warn>{problem}</Warn>}
    </Card>
  );
}

const never = () => () => {};

/** Privacy and terms on the public site, and the analytics choice where analytics runs. */
function PrivacyCard() {
  // Read in the browser only, so the page built ahead of time and the browser agree.
  const on = useSyncExternalStore(never, analyticsOn, () => false);
  const kept = useSyncExternalStore(never, choice, () => null);
  const [now, setSaid] = useState<'yes' | 'no' | null>(null);
  const said = now ?? kept;
  const answer = (yes: boolean) => { decide(yes); setSaid(yes ? 'yes' : 'no'); };
  return (
    <Card>
      <Label>Privacy</Label>
      <T size="sm" tone="soft">We count which pages and features are used, when you open the app and how many entries you have. Never what you write. Turning this off deletes the steps we kept.</T>
      {on && <Toggle on={said === 'yes'} onChange={answer}>Remember this browser and keep the steps of my visits with my email address, with cookies and Google Analytics</Toggle>}
      <Row gap={Spacing.three}><Outside href={`${config.site}/privacy`}>Privacy</Outside><Outside href={`${config.site}/terms`}>Terms</Outside><Outside href={`${config.site}/contact`}>Contact us</Outside></Row>
    </Card>
  );
}

// A signed-in person: their profile and account, saved for real. The parts of this page with no
// backend yet (usage, plans, the public profile) are not shown.
function LiveYou() {
  const router = useRouter();
  const { entries, more, loading, failed, error, reload } = useStore();
  const { companies, projects, skills } = useWork();
  return (
    <Screen title="You" lede="Your profile, your account and your data.">
      <Split
        side={<>
          <SessionCard />
          <Card>
            <Label>In your account</Label>
            <Row style={styles.between}><T size="sm">Entries</T><T size="sm" bold>{loading ? '' : `${entries.length}${more ? '+' : ''}`}</T></Row>
            <Row style={styles.between}><T size="sm">Companies</T><T size="sm" bold>{companies.length}</T></Row>
            <Row style={styles.between}><T size="sm">Projects</T><T size="sm" bold>{projects.length}</T></Row>
            <Row style={styles.between}><T size="sm">Skills</T><T size="sm" bold>{skills.length}</T></Row>
            <Row><Button quiet icon="file-text" onPress={() => router.navigate('/import')}>Import a resume</Button>{!config.self && <Button quiet icon="link-2" onPress={() => router.navigate('/connect')}>Connect your AI</Button>}</Row>
          </Card>
          {!config.self && <PrivacyCard />}
        </>}>
        {!failed && <CompletionCard />}
        {failed ? <Notice error={error} onRetry={reload} /> : <ProfileCard />}
        <DataCard />
      </Split>
    </Screen>
  );
}

function SampleYou() {
  const theme = useTheme();
  const router = useRouter();
  const [tab, setTab] = useView(TABS);
  const [text, setText] = useState(BASE_RESUME);
  const { profile } = useStore();
  return (
    <Screen title="You" lede="Who you are, the resume you already have, and your account." action={<Segmented options={TABS} value={tab} onChange={setTab} />}>
      {tab === 'Profile' && (
        <Split
          side={<>
            <Card><Label>Goal</Label><T size="lg" bold>{PERSON.goal}</T><T size="sm" tone="soft">Used to pick what to learn and which jobs fit.</T><Button quiet>Change goal</Button></Card>
            <Card><Label>Set up</Label><Check done>Add your profile</Check><Check done>Paste the resume you have</Check><Check done>Write your first entry</Check><Check done={false}>Pick target companies</Check><Check done={false}>Add your documents</Check></Card>
          </>}>
          <Card>
            <Row gap={Spacing.three}>
              <Avatar size={52} />
              <View style={styles.flex}><T size="lg" bold>{profile.name}</T><T size="sm" tone="soft">{profile.headline}</T><T size="xs" tone="soft">{PROFILE.place}</T></View>
              <Button quiet onPress={() => setTab('Account')}>Edit profile</Button>
            </Row>
            <Row>{PROFILE.links.map((l) => <Pill key={l} icon="link">{l}</Pill>)}</Row>
          </Card>
          <Card>
            <Row style={styles.between}><Label>Where you have worked</Label><Button quiet>Add</Button></Row>
            {PROFILE.work.map(([role, where, when], i) => <View key={role}>{i > 0 && <Divider />}<Row style={[styles.between, i > 0 && styles.gapTop]}><View><T bold>{role}</T><T size="sm" tone="soft">{where}</T></View><T size="sm" tone="soft">{when}</T></Row></View>)}
          </Card>
          <Card>
            <Row style={styles.between}><Label>Skills</Label><T size="xs" tone="soft">orange dot: also shown in your log</T></Row>
            <Row>{PROFILE.skills.map((s, i) => <Pill key={s} dot={i < 5 ? Brand.orange : undefined}>{s}</Pill>)}</Row>
          </Card>
        </Split>
      )}

      {tab === 'Your resume' && (
        <Split
          side={<>
            <Card>
              <Label>Why plain text</Label>
              <T size="sm" tone="soft">This is your starting point: the facts that are older than your log, like past jobs and education. Keep it as simple text. Looks and layout are chosen later, in Resumes.</T>
            </Card>
            <Card>
              <Label>What happens to it</Label>
              <Check done>Saved as your &quot;General resume&quot;</Check>
              <Check done>Read together with your log when a resume is tailored</Check>
              <Check done={false}>Never changed without you seeing it</Check>
            </Card>
          </>}>
          <Card>
            <Row style={styles.between}><Label>The resume you have</Label><Row><Button quiet onPress={() => router.navigate('/import')}>Import a file</Button><Button>Save</Button></Row></Row>
            <TextInput multiline value={text} onChangeText={setText} accessibilityLabel="Your resume as text"
              style={[styles.text, { borderColor: theme.line, backgroundColor: theme.background, color: theme.text, fontFamily: Fonts?.mono }]} />
            <T size="xs" tone="soft">{text.trim().split(/\s+/).length} words · PDF and Word files are turned into text when you import them.</T>
          </Card>
        </Split>
      )}

      {tab === 'Account' && (
        <Split
          side={<>
            <SessionCard />
            {!config.self && <PrivacyCard />}
          </>}>
          <CompletionCard />
          <ProfileCard />
          <DataCard />
          <Card><Label>Emails you get</Label><Check done>Product updates: what changed and what is next</Check><Check done>Launch and early access</Check><Check done={false}>Tips and stories on keeping a work log</Check></Card>
          {!config.self && <Card>
            <Label>Connect</Label>
            <Row style={styles.between}><View style={styles.flex}><T size="sm" bold>Claude, ChatGPT and others</T><T size="xs" tone="soft">log your work and ask your log from a chat</T></View><Button quiet onPress={() => router.navigate('/connect')}>How it works</Button></Row>
            {[['Command line', 'add an entry from your terminal'], ['GitHub', 'turn merged pull requests into entries'], ['Calendar', 'suggest entries from meetings you led']].map(([name, what]) => (
              <Row key={name} style={styles.between}><View style={styles.flex}><T size="sm" bold>{name}</T><T size="xs" tone="soft">{what}</T></View><Pill>Planned</Pill></Row>
            ))}
          </Card>}
          <Card><Label>Vote on what gets built</Label>{IDEAS.map(([idea, votes, mine]) => <Row key={idea} style={styles.between}><T size="sm" style={styles.flex}>{idea}</T><Pill dot={mine ? Brand.orange : undefined} selected={mine} icon="arrow-up">{votes}</Pill></Row>)}</Card>
        </Split>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2, minWidth: 0 },
  shrink: { flexShrink: 1 },
  grow: { flex: 1, flexBasis: 220, gap: 2 },
  action: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.three },
  confirm: { gap: Spacing.two + 2 },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  edu: { gap: Spacing.two },
  eduRemove: { justifyContent: 'center' },
  gapTop: { paddingTop: Spacing.two },
  avatarBox: { gap: Spacing.two },
  nowrap: { flexWrap: 'nowrap' },
  text: { minHeight: 420, borderWidth: 1, borderRadius: 12, padding: Spacing.three, fontSize: 15, lineHeight: 23, textAlignVertical: 'top', ...({ outlineStyle: 'none' } as object) },
});

export default liveOr(LiveYou, SampleYou);
