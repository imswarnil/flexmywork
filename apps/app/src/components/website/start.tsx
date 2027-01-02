// The first time on the Website page: four short steps, one at a time, and the page is up. Each only asks for what is needed
// now; everything else waits in the editor. What is ticked at the start comes from the person's own profile, companies,
// projects and skills. Never ticked for them: entries of the log, their picture, a resume, being open to work, the chat, search.
import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Done, Label, Row, Screen, T, Tick, Warn } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { wear } from './design';
import { HandleField } from './handle-field';
import { SitePreview } from './index';
import { PageShot } from './page-shot';
import type { Parts } from './parts';
import { HOST, PART_NAME, SITE_ORDER, SITE_THEMES, THEME_INFO, flip, isOn, picked, type SitePart, type SiteTheme } from './site';
import type { SiteDesk } from './use-site';

const STEPS = ['Address', 'Look', 'What to show', 'Publish'] as const;
/** Six that are as different as they come. The rest are one press away. */
const FIRST: SiteTheme[] = ['paper', 'swiss', 'bento', 'serif', 'ink', 'card'];
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function SiteStart({ desk, parts, onDone }: { desk: SiteDesk; parts: Parts; onDone: () => void }) {
  const theme = useTheme(), width = useWindowDimensions().width;
  const { site, page, live, busy } = desk;
  const [at, setAt] = useState(0), [all, setAll] = useState(false);
  const go = (n: number) => setAt(Math.max(0, Math.min(STEPS.length - 1, n)));
  const jobs = picked(site.sections.experience, parts.companies.map((c) => c.id)).length, schools = parts.profile.education?.length ?? 0;
  const secret = parts.companies.some((c) => c.confidential);
  /** What each part would put on the page. Null: the person has nothing for it yet. */
  const has: Record<SitePart, string | null> = {
    about: parts.profile.about?.trim() ? 'The text from your profile' : null, experience: parts.companies.length ? `${count(jobs, 'company', 'companies')}${secret ? '. A confidential one is shown by its description, never by name' : ''}` : null,
    projects: parts.projects.length ? count(picked(site.sections.projects, parts.projects.map((p) => p.id)).length, 'project') : null, skills: parts.skills.length ? count(picked(site.sections.skills, parts.skills.map((k) => k.id)).length, 'skill') : null,
    log: parts.entries.length ? (site.sections.log.items.length ? `${count(site.sections.log.items.length, 'entry', 'entries')} you ticked` : 'You tick each entry yourself, in the editor') : null,
    education: schools ? count(schools, 'school') : null, contact: 'A plain way to write to you',
  };
  const publish = async () => { if (await desk.publish(true)) onDone(); };
  const shown = page && { ...page, font: 'theme' as const, accent: 'theme' as const };
  const three = width >= 860, chat = desk.can.chat ? site.chat : null;
  return (
    <Screen title="Your website" lede="One page that shows your work, for a message, a form or a resume. Four short steps. Nothing is public until the last one.">
      <View style={styles.steps} accessibilityRole="tablist">
        {STEPS.map((name, i) => {
          const reach = i <= at || !!site.handle;
          return (
            <Pressable key={name} disabled={!reach} onPress={() => go(i)} accessibilityRole="tab" accessibilityLabel={`Step ${i + 1}: ${name}`} accessibilityState={{ selected: i === at, disabled: !reach }} style={styles.step}>
              <View style={[styles.line, { backgroundColor: i <= at ? Brand.orange : theme.backgroundSelected }]} />
              {(width >= 560 || i === at) && <T size="sm" bold={i === at} tone={i === at ? 'text' : 'soft'} numberOfLines={1}>{i + 1}. {name}</T>}
            </Pressable>
          );
        })}
      </View>
      {desk.error && <Warn>{desk.error}</Warn>}

      {at === 0 && (
        <Card style={styles.narrow}>
          <Label>Claim your address</Label>
          <T size="sm" tone="soft">Short is best: people will type it. You can change it later.</T>
          <HandleField desk={desk} act="Continue" big onSaved={() => go(1)} />
        </Card>
      )}

      {at === 1 && (
        <>
          <View style={styles.gap}><Label>Pick a look</Label><T size="sm" tone="soft">This is your own page in each. Colours, letters and layout can all be changed later.</T></View>
          <View style={styles.gallery} accessibilityRole="radiogroup" accessibilityLabel="Theme">
            {(all ? SITE_THEMES : [...(FIRST.includes(site.theme) ? [] : [site.theme]), ...FIRST].slice(0, 6)).map((id) => {
              const on = site.theme === id;
              return (
                <Pressable key={id} onPress={() => { if (!on) desk.change((s) => ({ ...s, theme: id, font: 'theme', accent: 'theme', design: wear(s.design) })); }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${THEME_INFO[id].name}. ${THEME_INFO[id].says}`} style={{ width: three ? '31.5%' : '47%', gap: 6 }}>
                  <View style={[styles.shot, { borderColor: on ? Brand.orange : theme.line }]}>{shown && <PageShot page={{ ...shown, theme: id, design: on ? site.design : wear(site.design) }} />}</View>
                  <Row gap={6}><T size="sm" bold>{THEME_INFO[id].name}</T>{on && <Icon name="check" size={14} />}</Row>
                  {three && <T size="xs" tone="soft">{THEME_INFO[id].says}</T>}
                </Pressable>
              );
            })}
          </View>
          {!all && <Row><Button quiet icon="grid" onPress={() => setAll(true)}>{`See all ${SITE_THEMES.length} looks`}</Button></Row>}
        </>
      )}

      {at === 2 && (
        <View style={three ? styles.two : undefined}>
        <Card style={three ? styles.half : styles.narrow}>
          <Label>What goes on it</Label>
          <T size="sm" tone="soft">Your name, what you do and where you are always show. Personal entries never can.</T>
          {SITE_ORDER.map((part) => (
            <Tick key={part} on={!!has[part] && isOn(site, part)} disabled={!has[part]} label={PART_NAME[part]} onChange={(on) => desk.change((s) => flip(s, part, on))}>
              <T size="sm" bold tone={has[part] ? 'text' : 'soft'}>{PART_NAME[part]}</T><T size="sm" tone="soft">{has[part] ?? 'You have nothing for this yet.'}</T>
            </Tick>
          ))}
          <T size="sm" tone="soft">One project or company at a time, pictures, a resume and the chat: all in the editor, after this.</T>
        </Card>
        {three && page && <View style={styles.half}><SitePreview page={page} device="desktop" address={`${HOST}${site.handle}`} chat={chat} /></View>}
        </View>
      )}

      {at === 3 && (
        <>
          <Card>
            <Row style={styles.between}>
              <View style={styles.words}><Label>Read it once as a stranger would</Label><T size="sm" tone="soft">{live ? `Anyone with ${HOST}${site.handle} can read it once it is up. You can take it down at any time.` : 'This is the made-up person: publishing here is only pretended, and nothing goes public.'}</T></View>
              <Row><Button icon="globe" disabled={busy || !site.handle || desk.saving} onPress={() => { void publish(); }}>{busy ? 'One moment' : 'Publish my page'}</Button><Button quiet onPress={onDone}>Not yet, open the editor</Button></Row>
            </Row>
            {!site.handle && <Done>Choose an address first, in step one.</Done>}
          </Card>
          {page && <SitePreview page={page} device={width >= 860 ? 'desktop' : 'phone'} address={`${HOST}${site.handle}`} chat={chat} />}
        </>
      )}

      <Row style={styles.between}>
        {at > 0 ? <Button quiet icon="arrow-left" onPress={() => go(at - 1)}>Back</Button> : <View />}
        {(at === 1 || at === 2) && <Button iconAfter="arrow-right" onPress={() => go(at + 1)}>Continue</Button>}
        {at === 0 && !!site.handle && <Button quiet onPress={onDone}>Go to the editor</Button>}
      </Row>
    </Screen>
  );
}
const styles = StyleSheet.create({
  two: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  half: { flex: 1, minWidth: 0 },
  narrow: { width: '100%', maxWidth: 640 },
  gap: { gap: 4 },
  steps: { flexDirection: 'row', gap: Spacing.two },
  step: { flex: 1, gap: 7, minWidth: 0 },
  line: { height: 4, borderRadius: 2 },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  shot: { borderWidth: 2, borderRadius: 12, overflow: 'hidden' },
  between: { justifyContent: 'space-between' },
  words: { flex: 1, minWidth: 240, gap: 4 },
});
