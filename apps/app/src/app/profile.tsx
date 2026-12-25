// The public profile: a one-page personal site at flexmywork.com/<handle> that the person designs.
// The live page is the main thing; beside it are the theme, the hero and the sections. The handle
// and the recruiter chat (three questions, answered only from what is public) are small parts.
// Sample data; nothing is published.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { HEROES, PortfolioSite, SITE_SECTIONS, SITE_THEMES, type Hero, type SiteSection } from '@/components/portfolio-site';
import { Button, Card, Check, Field, Label, Pill, Row, Screen, Segmented, Split, T, Toggle , soonInLive } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { HANDLE, KIND, RECRUITER_CHAT, RECRUITER_LIMIT, TAKEN, shortDay } from '@/data/sample';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

const DEVICES = ['Desktop', 'Phone'] as const;

/** A tiny wireframe of each hero, for the picker. */
function HeroThumb({ hero, color }: { hero: Hero; color: string }) {
  const bar = (w: number, h = 4, c = color) => <View style={{ width: w, height: h, borderRadius: 2, backgroundColor: c }} />;
  return (
    <View style={styles.heroThumb}>
      {hero === 'Big name' && <View style={styles.thumbCenter}>{bar(18, 3, Brand.orange)}{bar(56, 9)}{bar(38, 3, '#c9c5ba')}</View>}
      {hero === 'Split with picture' && <View style={styles.thumbRow}><View style={styles.thumbCol}>{bar(40, 8)}{bar(30, 3, '#c9c5ba')}{bar(16, 6, Brand.orange)}</View><View style={styles.thumbPic} /></View>}
      {hero === 'One line' && <View style={styles.thumbCol}>{bar(74, 7)}{bar(50, 7)}{bar(30, 3, '#c9c5ba')}</View>}
      {hero === 'Card with stats' && <View style={styles.thumbCol}><View style={styles.thumbCard}><View style={styles.thumbDot} />{bar(36, 6)}</View><View style={styles.thumbRow}>{[0, 1, 2, 3].map((i) => <View key={i} style={styles.thumbStat} />)}</View></View>}
    </View>
  );
}

function Profile() {
  const theme = useTheme();
  const { entries } = useStore();
  const [handle, setHandle] = useState(HANDLE);
  const [live, setLive] = useState(false);
  const [look, setLook] = useState(SITE_THEMES[0].id);
  const [hero, setHero] = useState<Hero>('Split with picture');
  const [parts, setParts] = useState<{ name: SiteSection; on: boolean }[]>(SITE_SECTIONS.map((name) => ({ name, on: true })));
  const [device, setDevice] = useState<(typeof DEVICES)[number]>('Desktop');
  const [chat, setChat] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);
  const [asked, setAsked] = useState(1);
  const [draft, setDraft] = useState('');

  const site = SITE_THEMES.find((x) => x.id === look) ?? SITE_THEMES[0];
  const phone = device === 'Phone';
  const okShape = /^[a-z0-9][a-z0-9-]{2,19}$/.test(handle);
  const taken = TAKEN.includes(handle);
  const kept = entries.filter((e) => e.sensitive).length;
  const left = RECRUITER_LIMIT - asked;
  const move = (i: number, by: number) => {
    const to = i + by;
    if (to < 0 || to >= parts.length) return;
    const next = [...parts];
    [next[i], next[to]] = [next[to], next[i]];
    setParts(next);
  };

  return (
    <Screen title="Public profile" lede="Your own one-page site, built from your log. Pick a theme and a hero, choose the sections, and share the link."
      action={<Row><Pill dot={live ? Brand.teal : Brand.sun}>{live ? 'Published' : 'Not published'}</Pill><Button onPress={() => setLive(!live)}>{live ? 'Take it down' : 'Publish page'}</Button></Row>}>
      <Split sideWidth={360}
        side={<>
          <Card>
            <Label>Theme</Label>
            <View style={styles.tiles}>
              {SITE_THEMES.map((x) => (
                <Pressable key={x.id} onPress={() => setLook(x.id)} accessibilityRole="button" accessibilityLabel={`Theme ${x.id}`} style={[styles.themeTile, { borderColor: look === x.id ? theme.text : theme.line }]}>
                  <View style={[styles.themeDemo, { backgroundColor: x.bg, borderColor: x.line }]}>
                    <T bold style={{ color: x.text, fontFamily: undefined }}>Aa</T>
                    <View style={[styles.themeCard, { backgroundColor: x.card, borderColor: x.line, borderRadius: Math.min(6, x.radius), borderWidth: x.border }]} />
                    <View style={[styles.themeDot, { backgroundColor: x.accent }]} />
                  </View>
                  <T size="sm" bold>{x.id}</T>
                  <T size="xs" tone="soft" numberOfLines={1}>{x.note}</T>
                </Pressable>
              ))}
            </View>
          </Card>
          <Card>
            <Label>Hero, the top of the page</Label>
            <View style={styles.tiles}>
              {HEROES.map((h) => (
                <Pressable key={h} onPress={() => setHero(h)} accessibilityRole="button" accessibilityLabel={`Hero ${h}`} style={[styles.heroTile, { borderColor: hero === h ? theme.text : theme.line }]}>
                  <HeroThumb hero={h} color="#14161a" />
                  <T size="sm" bold={hero === h}>{h}</T>
                </Pressable>
              ))}
            </View>
          </Card>
          <Card>
            <Row style={styles.between}><Label>Sections</Label><T size="xs" tone="soft">{parts.filter((p) => p.on).length} of {parts.length} shown</T></Row>
            {parts.map((p, i) => (
              <Row key={p.name} style={styles.nowrap}>
                <Pill onPress={() => move(i, -1)}>↑</Pill>
                <Pill onPress={() => move(i, 1)}>↓</Pill>
                <View style={styles.flex}><Toggle on={p.on} onChange={(on) => setParts(parts.map((x) => (x.name === p.name ? { ...x, on } : x)))}>{p.name}</Toggle></View>
              </Row>
            ))}
            <T size="xs" tone="soft">Arrows change the order on the page. The text comes from your profile, projects and log.</T>
          </Card>
          <Card>
            <Label>Address</Label>
            <Row style={styles.nowrap}><T size="sm" tone="soft">flexmywork.com/</T><Field accessibilityLabel="Handle" value={handle} onChangeText={(t) => setHandle(t.toLowerCase().replace(/[^a-z0-9-]/g, ''))} autoCapitalize="none" box={styles.flex} /></Row>
            <Row>
              {!okShape ? <Pill dot={Brand.sun}>3 to 20 letters, numbers or dashes</Pill> : taken ? <Pill dot={Brand.orange}>Taken</Pill> : <Pill dot={Brand.teal}>Available</Pill>}
              {okShape && taken && <Pill onPress={() => setHandle(`${handle}-dev`.slice(0, 20))}>Try {`${handle}-dev`.slice(0, 20)}</Pill>}
            </Row>
          </Card>
          <Card>
            <Toggle on={chat} onChange={(on) => { setChat(on); setChatOpen(false); }}>Recruiter chat on the page</Toggle>
            <T size="xs" tone="soft">A small button in the corner. A recruiter can ask {RECRUITER_LIMIT} questions, answered only from what is public, with the entries named.</T>
            <Label>Never shown</Label>
            <Check done>{`Entries you marked private (${kept} right now)`}</Check>
            <Check done>Confidential companies by name</Check>
            <Check done>Your documents, email and phone</Check>
          </Card>
        </>}>
        <Card pad={false} style={styles.clip}>
          <Row style={[styles.address, { borderColor: theme.line, backgroundColor: theme.backgroundSelected }]}>
            <View style={styles.lights}>{[Brand.orange, Brand.sun, Brand.teal].map((c) => <View key={c} style={[styles.light, { backgroundColor: c }]} />)}</View>
            <View style={[styles.url, { backgroundColor: theme.backgroundElement }]}><T size="xs" tone="soft" numberOfLines={1}>flexmywork.com/{handle || 'your-handle'}</T></View>
            <Segmented options={DEVICES} value={device} onChange={setDevice} />
          </Row>
          <View style={[styles.stage, { backgroundColor: theme.backgroundSelected }, phone && styles.stagePhone]}>
            <View style={[styles.device, { backgroundColor: site.bg }, phone && [styles.phone, { borderColor: theme.text }]]}>
              <ScrollView>
                <PortfolioSite theme={site} hero={hero} sections={parts.filter((p) => p.on).map((p) => p.name)} phone={phone} handle={handle} />
              </ScrollView>
              {chat && chatOpen && (
                <View style={[styles.chat, { backgroundColor: theme.backgroundElement, borderColor: theme.line }]}>
                  <Row style={styles.between}><T size="sm" bold>Ask about this person&apos;s work</T><Pill onPress={() => setChatOpen(false)}>✕</Pill></Row>
                  <T size="xs" tone="soft">{asked} of {RECRUITER_LIMIT} questions used. Answers come only from the public log.</T>
                  <ScrollView style={styles.turns} contentContainerStyle={styles.turnsIn}>
                    {RECRUITER_CHAT.slice(0, asked).map((turn) => (
                      <View key={turn.q} style={styles.turn}>
                        <View style={[styles.q, { backgroundColor: theme.text }]}><T size="xs" style={{ color: theme.background }}>{turn.q}</T></View>
                        <View style={[styles.a, { borderColor: theme.line, backgroundColor: theme.background }]}>
                          <T size="xs">{turn.a}</T>
                          <Row gap={4}>{turn.from.map((id) => { const e = entries.find((x) => x.id === id); return e ? <Pill key={id} dot={KIND[e.kind].color}>✎ {shortDay(e.daysAgo)}</Pill> : null; })}</Row>
                        </View>
                      </View>
                    ))}
                  </ScrollView>
                  {left > 0 ? (
                    <Row style={styles.nowrap}>
                      <Field accessibilityLabel="Recruiter question" value={draft} onChangeText={setDraft} placeholder={RECRUITER_CHAT[asked].q} box={styles.flex} />
                      <Button onPress={() => { setAsked(asked + 1); setDraft(''); }}>Ask</Button>
                    </Row>
                  ) : <Row style={styles.between}><T size="xs" tone="soft" style={styles.flex}>That was the last question. To learn more, write through the page.</T><Pill onPress={() => setAsked(1)}>Reset the sample</Pill></Row>}
                </View>
              )}
              {chat && (
                <Pressable onPress={() => setChatOpen(!chatOpen)} accessibilityRole="button" accessibilityLabel="Recruiter chat" style={[styles.bubble, { backgroundColor: site.accent }]}>
                  <T size="sm" bold style={{ color: site.on }}>✦ Ask about my work · {left} left</T>
                </Pressable>
              )}
            </View>
          </View>
        </Card>
        <T size="xs" tone="soft">This is a preview. The pictures are drawn for the sample: on the real page you add your own photo and project pictures.</T>
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  between: { justifyContent: 'space-between', gap: Spacing.two },
  nowrap: { flexWrap: 'nowrap' },
  clip: { overflow: 'hidden' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  themeTile: { flexGrow: 1, flexBasis: 92, borderWidth: 1.5, borderRadius: 12, padding: 6, gap: 2 },
  themeDemo: { height: 46, borderRadius: 8, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, marginBottom: 2 },
  themeCard: { flex: 1, height: 20 },
  themeDot: { width: 12, height: 12, borderRadius: 6 },
  heroTile: { flexGrow: 1, flexBasis: 140, borderWidth: 1.5, borderRadius: 12, padding: 6, gap: 4, alignItems: 'center' },
  heroThumb: { alignSelf: 'stretch', height: 58, borderRadius: 8, backgroundColor: '#f6f4ee', padding: 8, justifyContent: 'center' },
  thumbCenter: { alignItems: 'center', gap: 4 },
  thumbRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  thumbCol: { gap: 4 },
  thumbPic: { width: 34, height: 34, borderRadius: 8, backgroundColor: Brand.orange },
  thumbCard: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff', borderRadius: 5, padding: 5 },
  thumbDot: { width: 12, height: 12, borderRadius: 4, backgroundColor: Brand.orange },
  thumbStat: { flex: 1, height: 12, borderRadius: 3, backgroundColor: '#fff' },
  address: { flexWrap: 'nowrap', gap: Spacing.three, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderBottomWidth: 1 },
  lights: { flexDirection: 'row', gap: 5 },
  light: { width: 9, height: 9, borderRadius: 5 },
  url: { flex: 1, minWidth: 0, borderRadius: 999, paddingVertical: 5, paddingHorizontal: Spacing.three },
  stage: { height: 680, alignItems: 'stretch' },
  stagePhone: { alignItems: 'center', paddingVertical: Spacing.three },
  device: { flex: 1, overflow: 'hidden' },
  phone: { width: 390, maxWidth: '100%', borderWidth: 8, borderRadius: 38 },
  bubble: { position: 'absolute', right: 14, bottom: 14, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 14, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  chat: { position: 'absolute', right: 14, bottom: 62, width: 340, maxWidth: '92%', maxHeight: '78%', borderWidth: 1, borderRadius: 16, padding: Spacing.two + 4, gap: Spacing.two, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  turns: { flexShrink: 1 },
  turnsIn: { gap: Spacing.two },
  turn: { gap: 5 },
  q: { alignSelf: 'flex-end', maxWidth: '88%', borderRadius: 12, borderBottomRightRadius: 3, paddingVertical: 6, paddingHorizontal: 10 },
  a: { alignSelf: 'flex-start', maxWidth: '94%', borderWidth: 1, borderRadius: 12, borderBottomLeftRadius: 3, padding: 9, gap: 6 },
});

// No backend for this page yet: a signed-in person sees "Coming soon", never the sample person.
export default soonInLive(Profile, 'Public profile');
