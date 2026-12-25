// Where you work and have worked: each company with its industry and its projects. An entry in the
// log belongs to one project, so this is what the log is filed under.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormBar, RemoveAsk, formStyles } from '@/components/forms';
import { Icon } from '@/components/icon';
import { DateField } from '@/components/date-field';
import { Button, Card, Check, Field, Label, Notice, Pill, Row, Screen, Split, T, Toggle, liveOr } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { publicName, years, type Company } from '@/data/live';
import { INDUSTRIES, WORK } from '@/data/sample';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';

const BLANK = { name: '', role: '', industry: '', place: '', start: '', end: '', confidential: false, alias: '' };
const MONTH = /^\d{4}(-(0[1-9]|1[0-2]))?$/;

function CompanyForm({ company, onDone }: { company?: Company; onDone: () => void }) {
  const { saveCompany } = useWork();
  const [f, setF] = useState(company ? { ...BLANK, ...company } : BLANK);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (patch: Partial<typeof BLANK>) => setF({ ...f, ...patch });
  const save = async () => {
    const start = f.start.trim(), end = f.end.trim();
    if (!f.name.trim()) return setProblem('The company needs a name.');
    if ((start && !MONTH.test(start)) || (end && !MONTH.test(end))) return setProblem('Write a date as a year and month, like 2026-05, or only the year.');
    setSaving(true);
    const said = await saveCompany({ id: company?.id, name: f.name.trim(), role: f.role.trim(), industry: f.industry.trim(), place: f.place.trim(), start, end, confidential: f.confidential, alias: f.alias.trim() });
    setSaving(false);
    if (said) setProblem(said); else onDone();
  };
  return (
    <Card>
      <Label>{company ? 'Change this company' : 'Add a company'}</Label>
      <View style={formStyles.grid}>
        <Field label="Company" value={f.name} onChangeText={(name) => set({ name })} maxLength={100} box={formStyles.half} autoFocus />
        <Field label="Your role there" value={f.role} onChangeText={(role) => set({ role })} maxLength={100} box={formStyles.half} placeholder="Like: Software Engineer" />
        <Field label="Industry" value={f.industry} onChangeText={(industry) => set({ industry })} maxLength={80} box={formStyles.third} placeholder="Like: Health" />
        <Field label="Place" value={f.place} onChangeText={(place) => set({ place })} maxLength={80} box={formStyles.third} />
        <DateField mode="month" label="From" value={f.start} onChange={(start) => set({ start })} box={formStyles.third} />
        <DateField mode="month" label="To" value={f.end} onChange={(end) => set({ end })} box={formStyles.third} placeholder="Still there" emptyLabel="Still there" />
      </View>
      <Toggle icon="lock" on={f.confidential} onChange={(confidential) => set({ confidential })}>Confidential: never name this company outside my log</Toggle>
      {f.confidential && <Field label="What to call it instead" value={f.alias} onChangeText={(alias) => set({ alias })} maxLength={120} placeholder="Like: a global IT services firm" />}
      <FormBar onSave={save} onCancel={onDone} saving={saving} problem={problem} saveLabel={company ? 'Save' : 'Add company'} />
    </Card>
  );
}

// A signed-in person's own companies, saved to their account.
function LiveCompanies() {
  const router = useRouter();
  const { companies, projects, loading, failed, reload, removeCompany } = useWork();
  const [editing, setEditing] = useState<string | null>(null);   // an id, or 'new'
  return (
    <Screen title="Companies" lede="Set up where you work once. Projects belong to a company, and entries to a project." action={<Button onPress={() => setEditing(editing === 'new' ? null : 'new')}>{editing === 'new' ? 'Close' : 'Add a company'}</Button>}>
      <Split
        side={<>
          <Card>
            <Label>Keeping work confidential</Label>
            <Check done>Private entries are never read by us and never put on a resume</Check>
            <Check done>A confidential company is written as a description, not by name</Check>
            <Check done>Text that looks like a key or a password is refused</Check>
            <T size="xs" tone="soft">Write what you did and what changed. Leave out customer names, figures under agreement and anything from a private system.</T>
          </Card>
          <Card><Label>Removing a company</Label><T size="sm" tone="soft">No entry is deleted. The company&apos;s projects are kept and become side projects.</T></Card>
        </>}>
        {editing === 'new' && <CompanyForm onDone={() => setEditing(null)} />}
        {loading ? <Notice loading>Loading your companies.</Notice>
          : failed ? <Notice error={failed} onRetry={reload} />
          : companies.length === 0 && editing !== 'new' ? <Notice title="No companies yet." action={<Button onPress={() => setEditing('new')}>Add your first company</Button>}>Add where you work now. Past jobs can come from your resume: Import a resume fills them in.</Notice>
          : companies.map((c) => {
            if (editing === c.id) return <CompanyForm key={c.id} company={c} onDone={() => setEditing(null)} />;
            const mine = projects.filter((p) => p.companyId === c.id);
            return (
              <Card key={c.id}>
                <Row style={styles.between}>
                  <Row gap={Spacing.three} style={styles.who}>
                    <View style={styles.logo}><T size="lg" bold style={styles.white}>{c.name[0]?.toUpperCase()}</T></View>
                    <View style={styles.who}><Row gap={6}><T size="lg" bold>{c.name}</T>{c.confidential && <Icon name="lock" size={14} tone="soft" />}</Row><T size="sm" tone="soft">{[c.role, years(c), c.place].filter(Boolean).join(' · ') || 'No role or dates yet'}</T></View>
                  </Row>
                  {c.industry !== '' && <Pill dot={Brand.teal}>{c.industry}</Pill>}
                </Row>
                {c.confidential && <T size="xs" tone="soft">Outside your log it is written as &quot;{publicName(c)}&quot;.</T>}
                <Label>Projects</Label>
                <View style={styles.projects}>
                  {mine.map((p) => <Pressable key={p.id} onPress={() => router.navigate('/projects')} accessibilityRole="link" style={styles.project}><T bold>{p.name}</T><Icon name="arrow-right" size={13} tone="soft" /></Pressable>)}
                  <Pressable onPress={() => router.navigate('/projects')} accessibilityRole="link" style={[styles.project, styles.add]}><T size="sm" tone="soft">+ Add a project</T></Pressable>
                </View>
                <Row><Button quiet label={`Edit ${c.name}`} onPress={() => setEditing(c.id)}>Edit</Button><RemoveAsk what={c.name} note={mine.length ? 'Its projects are kept as side projects.' : undefined} onRemove={() => removeCompany(c.id)} /></Row>
              </Card>
            );
          })}
      </Split>
    </Screen>
  );
}

function Companies() {
  const { entries } = useStore();
  const router = useRouter();
  const [hidden, setHidden] = useState<Record<string, boolean>>(Object.fromEntries(WORK.map((w) => [w.name, w.confidential])));
  return (
    <Screen title="Companies" lede="Set up where you work once. Every entry is then filed under a company and one of its projects." action={<Button>Add a company</Button>}>
      <Split
        side={<>
          <Card>
            <Label>Keeping work confidential</Label>
            <Check done>Private entries are never read by us and never put on a resume</Check>
            <Check done>A confidential company is written as a description, not by name</Check>
            <Check done>You are warned before saving something that looks like a secret</Check>
            <Check done>Your log is stored encrypted, in a space only you can open</Check>
            <T size="xs" tone="soft">Write what you did and what changed. Leave out customer names, figures under agreement and anything from a private system.</T>
          </Card>
          <Card><Label>Industries</Label><Row>{INDUSTRIES.map((i) => <Pill key={i}>{i}</Pill>)}</Row><T size="xs" tone="soft">The industry helps match your log to jobs in the same field.</T></Card>
        </>}>
        {WORK.map((w) => {
          const count = (p: string) => entries.filter((e) => e.project === p).length;
          return (
            <Card key={w.name}>
              <Row style={styles.between}>
                <Row gap={Spacing.three}>
                  <View style={styles.logo}><T size="lg" bold style={styles.white}>{w.name[0]}</T></View>
                  <View><T size="lg" bold>{w.name}</T><T size="sm" tone="soft">{[w.role, w.years].filter(Boolean).join(' · ') || 'Not a job'}</T></View>
                </Row>
                <Row><Pill dot={Brand.teal}>{w.industry}</Pill><Button quiet>Edit</Button></Row>
              </Row>
              <Label>Projects</Label>
              <View style={styles.projects}>
                {w.projects.map((p) => (
                  <Pressable key={p} onPress={() => router.navigate({ pathname: '/projects', params: { project: p } })} accessibilityRole="link" style={styles.project}><T bold>{p}</T><T size="xs" tone="soft">{count(p)} {count(p) === 1 ? 'entry' : 'entries'}</T></Pressable>
                ))}
                <Pressable onPress={() => router.navigate('/projects')} accessibilityRole="link" style={[styles.project, styles.add]}><T size="sm" tone="soft">+ Add a project</T></Pressable>
              </View>
              {w.role !== '' && <>
                <Toggle icon="lock" on={hidden[w.name]} onChange={(on) => setHidden({ ...hidden, [w.name]: on })}>Confidential: never name this company outside my log</Toggle>
                {hidden[w.name] && <T size="xs" tone="soft">On resumes and in answers it is written as &quot;{w.alias}&quot;, and its projects by what they were, not what they were called.</T>}
              </>}
            </Card>
          );
        })}
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between', gap: Spacing.three, flexWrap: 'wrap' },
  white: { color: '#fff' },
  who: { flexShrink: 1 },
  logo: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#14161a', borderWidth: 1, borderColor: '#343943', alignItems: 'center', justifyContent: 'center' },
  projects: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  project: { borderWidth: 1, borderColor: '#dedad0', borderRadius: 12, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, gap: 2, minWidth: 150 },
  add: { borderStyle: 'dashed', justifyContent: 'center' },
});

export default liveOr(LiveCompanies, Companies);
