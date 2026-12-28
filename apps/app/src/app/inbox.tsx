// Inbox: the messages people write from the person's public page. The list on the left and the talk
// beside it; on a phone, one at a time. `?talk=` opens one, which is where its notification leads.
// A signed-in person's talks come from the app API; a guest's are made up and answering sends nothing.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ago } from '@/components/shell';
import { STATE_NAME, TalkView } from '@/components/website/talk';
import { Button, Card, Notice, Pill, Row, Screen, Segmented, T, Warn, useWide } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { useInbox } from '@/data/inbox';
import { lineOf, useLoad } from '@/data/use-load';
import { useWebsiteChat, WHO_NAME, type Talk, type TalkHead } from '@/data/website-chat';
import { useTheme } from '@/hooks/use-theme';
import { useLive } from '@/lib/session';

const SHOW = ['Open', 'Closed', 'Blocked'] as const;
const LEDE = 'What people write to you from your public page. Your email address is never shown to them.';

export default function Inbox() {
  const theme = useTheme();
  const router = useRouter();
  const wide = useWide(960);
  const live = useLive();
  const api = useWebsiteChat();
  const top = useInbox();
  const { talk: id } = useLocalSearchParams<{ talk?: string }>();
  const { data, setData, loading, error, reload } = useLoad(() => api.talks(), live ? 'live' : 'sample');
  const [talk, setTalk] = useState<Talk | null>(null);
  const [problem, setProblem] = useState<{ id: string; says: string } | null>(null);
  const [show, setShow] = useState<(typeof SHOW)[number]>('Open');

  const head = (t: Talk): TalkHead => ({ id: t.id, name: t.name, email: t.email, company: t.company, as: t.as, state: t.state, unread: t.unread, lastAt: t.lastAt, createdAt: t.createdAt, answered: t.answered, count: t.messages.length, last: t.messages[t.messages.length - 1] ?? t.last });
  const took = (t: Talk) => {
    setTalk(t);
    setData((now) => (now ? { ...now, talks: now.talks.map((x) => (x.id === t.id ? head(t) : x)).sort((a, b) => b.lastAt.localeCompare(a.lastAt)) } : now));
  };
  const { notes, markRead } = top;
  // opening one reads it, here and in the notifications
  useEffect(() => {
    if (!id) return;
    let gone = false;
    api.talk(id).then((t) => {
      if (gone) return;
      setTalk({ ...t, unread: false }); setProblem(null);
      setData((now) => (now ? { ...now, talks: now.talks.some((x) => x.id === id) ? now.talks.map((x) => (x.id === id ? { ...x, unread: false } : x)) : [{ ...t, unread: false }, ...now.talks] } : now));
      if (t.unread) api.markRead(id).catch(() => {});
    }, (e) => { if (!gone) { setTalk(null); setProblem({ id, says: lineOf(e) }); } });
    return () => { gone = true; };
  }, [id, api, setData]);
  useEffect(() => {
    const seen = notes.filter((n) => n.kind === 'talk' && !n.read && !!id && n.link?.endsWith(`=${id}`)).map((n) => n.id);
    if (seen.length) markRead(seen);
  }, [notes, id, markRead]);

  const open = (to?: string) => router.setParams({ talk: to });
  if (loading && !data) return <Screen title="Inbox" lede={LEDE}><Notice loading>Loading your messages.</Notice></Screen>;
  if (error && !data) return <Screen title="Inbox" lede={LEDE}><Notice error={error} onRetry={reload} /></Screen>;
  if (!data?.on) return <Screen title="Inbox" lede={LEDE}><Notice icon="inbox" title="Not switched on yet">Messages from public pages are not switched on yet. Your page works without them.</Notice></Screen>;

  const group = (t: TalkHead) => (t.state === 'open' ? 'Open' : t.state === 'closed' ? 'Closed' : 'Blocked');
  const rows = data.talks.filter((t) => group(t) === show), here = talk && talk.id === id ? talk : null;
  const list = (
    <View style={styles.list}>
      <Row style={styles.between}><Segmented options={SHOW} value={show} onChange={setShow} />{live && <Button quiet icon="refresh-cw" label="Look for new messages" onPress={reload} />}</Row>
      {error && <Warn>{error}</Warn>}
      {rows.length === 0 && <Card><T size="sm" tone="soft">{show === 'Open' ? (data.talks.length ? 'No open talks.' : 'Nobody has written yet. On the Website page, switch on "Visitors can write to you".') : `Nothing ${show.toLowerCase()}.`}</T>{data.talks.length === 0 && <Row><Button quiet onPress={() => router.navigate('/website?view=chat')}>Open Website</Button></Row>}</Card>}
      {rows.length > 0 && (
        <Card pad={false} style={styles.rows}>
          {rows.map((t, i) => (
            <Pressable key={t.id} onPress={() => open(t.id)} accessibilityRole="button" accessibilityLabel={`${t.unread ? 'New. ' : ''}${t.name}${t.company ? `, ${t.company}` : ''}`} accessibilityState={{ selected: id === t.id }}
              style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [styles.row, i > 0 && { borderTopWidth: 1, borderColor: theme.line }, (id === t.id || hovered || pressed) && { backgroundColor: theme.backgroundSelected }]}>
              <View style={[styles.dot, t.unread && { backgroundColor: Brand.orange }]} />
              <View style={styles.flex}>
                <Row style={styles.nameRow}><T size="sm" bold={t.unread} numberOfLines={1} style={styles.flex}>{t.name}{t.company ? `, ${t.company}` : ''}</T><T size="xs" tone="soft">{ago(t.lastAt)}</T></Row>
                <T size="xs" tone="soft" numberOfLines={2}>{t.last.from === 'person' ? 'You: ' : ''}{t.last.text}</T>
                {(t.state === 'reported' || !!t.as) && <Row>{t.state === 'reported' && <Pill>{STATE_NAME.reported}</Pill>}{!!t.as && <Pill>{WHO_NAME[t.as]}</Pill>}</Row>}
              </View>
            </Pressable>
          ))}
        </Card>
      )}
      <T size="xs" tone="soft">A talk removes itself after a year with nothing new in it.</T>
    </View>
  );
  const beside = !id ? <Notice icon="message-square" title="Choose a talk to read it">The newest are at the top.</Notice>
    : problem?.id === id ? <><Warn>{problem.says}</Warn><Row><Button quiet onPress={() => open()}>Back to the list</Button></Row></>
      : here ? <TalkView key={here.id} talk={here} live={live} mail={data.mail} onTalk={took} onBack={wide ? undefined : () => open()} onGone={() => { setData({ ...data, talks: data.talks.filter((t) => t.id !== here.id) }); open(); }} />
        : <Notice loading shape="chat">Opening the talk.</Notice>;
  return (
    <Screen title="Inbox" lede={LEDE}>
      {!wide ? (id ? beside : list) : <View style={styles.two}><View style={styles.left}>{list}</View><View style={styles.flex}>{beside}</View></View>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  two: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  left: { width: 380 },
  list: { gap: Spacing.three },
  between: { justifyContent: 'space-between' },
  rows: { overflow: 'hidden' },
  row: { flexDirection: 'row', gap: Spacing.two, paddingVertical: Spacing.two + 4, paddingHorizontal: Spacing.two + 4 },
  nameRow: { flexWrap: 'nowrap' },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
});
