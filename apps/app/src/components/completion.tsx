// How complete a profile is: a meter and the list of what is still missing, each a link to where it
// is filled in. Counted from what the person has saved (their profile, companies, projects, skills
// and log); on sample data, from the made-up person. Nothing is weighted or guessed: each part is
// there or it is not.
import { Link, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { PROFILE, PROJECT_INFO, WORK } from '@/data/sample';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';
import { useLive } from '@/lib/session';

import { Icon } from './icon';
import { Button, Card, Label, Meter, Row, T } from './ui';

type Part = { what: string; done: boolean; href: Href; why: string };
/** The profile form, opened at one field. */
const at = (field: string): Href => ({ pathname: '/you', params: { view: 'account', field } });

export function useCompletion() {
  const live = useLive();
  const { profile, entries, loading } = useStore();
  const work = useWork();
  const counts = live ? { companies: work.companies.length, projects: work.projects.length, skills: work.skills.length } : { companies: WORK.filter((w) => w.role).length, projects: PROJECT_INFO.length, skills: PROFILE.skills.length };
  const parts: Part[] = [
    { what: 'Your name', done: !!profile.name?.trim(), href: at('name'), why: 'It heads every resume.' },
    { what: 'A headline', done: !!profile.headline?.trim(), href: at('headline'), why: 'One line on what you do.' },
    { what: 'Where you are', done: !!profile.place?.trim(), href: at('place'), why: 'A city, or remote.' },
    { what: 'A few lines about you', done: !!profile.about?.trim(), href: at('about'), why: 'The summary on a resume starts here.' },
    { what: 'The role you want next', done: !!profile.targetRole?.trim(), href: at('targetRole'), why: 'Your plan aims at it.' },
    { what: 'A link to your work', done: (profile.links ?? []).length > 0, href: at('links'), why: 'A site, a profile or a project.' },
    { what: 'Your education', done: (profile.education ?? []).length > 0, href: at('education'), why: 'A degree or a course.' },
    { what: 'A company you worked at', done: counts.companies > 0, href: '/companies', why: 'Entries are filed under it.' },
    { what: 'A project', done: counts.projects > 0, href: { pathname: '/projects', params: { add: '1' } }, why: 'What the work was part of.' },
    { what: 'Three skills', done: counts.skills >= 3, href: '/skills', why: 'They are matched against jobs.' },
    { what: 'Your first log entry', done: entries.length > 0, href: '/log', why: 'Everything else is built from the log.' },
  ];
  const done = parts.filter((p) => p.done).length;
  return { parts, done, value: done / parts.length, missing: parts.filter((p) => !p.done), loading: loading || (live && work.loading) };
}

/** `compact` leaves out the parts that are done. */
export function CompletionCard({ compact }: { compact?: boolean }) {
  const theme = useTheme();
  const { parts, done, value, missing, loading } = useCompletion();
  if (loading) return null;
  const list = compact ? missing.slice(0, 4) : parts;
  return (
    <Card>
      <Row gap={Spacing.three} style={styles.head}>
        <Meter value={value} label={`Profile ${Math.round(value * 100)} percent complete`} />
        <View style={styles.flex}>
          <Label>Your profile</Label>
          <T size="lg" bold>{missing.length === 0 ? 'Complete.' : `${done} of ${parts.length} parts filled in`}</T>
          <T size="sm" tone="soft">{missing.length === 0 ? 'Everything a resume and your plan need is here.' : `${missing.length} to go. Each one makes resumes and your plan better.`}</T>
        </View>
      </Row>
      {list.length > 0 && (
        <View>
          {list.map((p) => (
            <Link key={p.what} href={p.href} asChild>
              <Pressable accessibilityRole="link" accessibilityLabel={`${p.what}: ${p.done ? 'done' : 'missing'}`} style={styles.part}>
                <Icon name={p.done ? 'check-circle' : 'circle'} size={16} color={p.done ? '#1fa59c' : theme.textSecondary} />
                <View style={styles.flex}><T size="sm" tone={p.done ? 'soft' : 'text'} bold={!p.done}>{p.what}</T>{!p.done && <T size="xs" tone="soft">{p.why}</T>}</View>
                {!p.done && <Icon name="chevron-right" size={15} tone="soft" />}
              </Pressable>
            </Link>
          ))}
        </View>
      )}
      {compact && missing.length > 4 && <T size="xs" tone="soft">and {missing.length - 4} more</T>}
      {missing.length > 0 && <Row><Link href="/import" asChild><Button quiet icon="file-text">Fill from a resume</Button></Link></Row>}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 1 },
  head: { flexWrap: 'nowrap' },
  part: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2, paddingVertical: 7, paddingHorizontal: Spacing.two, borderRadius: 10 },
});
