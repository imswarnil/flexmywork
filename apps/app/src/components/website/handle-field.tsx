// The page's address: a box that says, while the person types, whether it is free, and offers others when it is not.
// We ask only for what could be an address, a moment after the last key.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Field, Pill, Row, T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';

import { HOST, RESERVED_SAYS, checkHandle, type HandleAnswer } from './site';
import type { SiteDesk } from './use-site';

export function HandleField({ desk, act, onSaved, big }: { desk: SiteDesk; /** The words on the button. */ act: string; onSaved?: () => void; /** An unchanged address can be kept: the button then goes on. */ big?: boolean }) {
  const theme = useTheme();
  const { site, busy, look } = desk;
  const [typed, setTyped] = useState<string | null>(null);
  const [said, setSaid] = useState<(HandleAnswer & { failed?: boolean }) | null>(null);
  const text = typed ?? site.handle, { handle, problem } = checkHandle(text), same = !!handle && handle === site.handle;
  // asked once with nothing typed too, for a few ideas made from their name
  // and for a name nobody can have, for others like it
  const kept = !!problem && RESERVED_SAYS === problem, ask = same || (problem && !kept) ? null : handle;
  useEffect(() => {
    if (ask === null) return;
    let gone = false;
    const wait = setTimeout(() => { look(ask).then((a) => { if (!gone) setSaid(a ?? { handle: ask, free: true, ideas: [], failed: true }); }); }, ask ? 400 : 0);
    return () => { gone = true; clearTimeout(wait); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `look` is made anew on every draw and always does the same
  }, [ask]);
  const answer = said && said.handle === ask ? said : null, taken = !!handle && !!answer && !answer.free;
  const ready = !!handle && !problem && !taken;
  const go = async () => { if (same || (await desk.setHandle(handle))) { setTyped(null); onSaved?.(); } };
  const [icon, color, words] = problem ? ['alert-circle', theme.danger, problem] as const
    : taken ? ['x-circle', theme.danger, 'That address is not free.'] as const
      : same ? ['check-circle', theme.okText, 'This is your address now.'] as const
        : !handle ? ['link', theme.textSecondary, 'Three letters or more. Your name works well.'] as const
          : !answer ? ['loader', theme.textSecondary, 'Looking.'] as const
            : answer.failed ? ['info', theme.textSecondary, 'We could not look right now. Save it and we will tell you.'] as const : ['check-circle', theme.okText, `${HOST}${handle} is free.`] as const;
  return (
    <View style={styles.box}>
      <Row style={styles.row}>
        <Field label={`Your address, after ${HOST}`} value={text} autoCapitalize="none" autoCorrect={false} maxLength={40} placeholder="your-name" onChangeText={setTyped} onSubmitEditing={() => { if (ready && !busy) void go(); }} box={styles.field} />
        <Button disabled={busy || !ready || (same && !big)} onPress={() => { void go(); }}>{busy ? 'One moment' : act}</Button>
      </Row>
      <View style={styles.says} accessibilityLiveRegion="polite"><Icon name={icon} size={14} color={color} /><T size="sm" style={[styles.flex, { color }]}>{words}</T></View>
      {!!answer?.ideas.length && <Row><T size="sm" tone="soft">{taken || kept ? 'These are free:' : 'For example:'}</T>{answer.ideas.map((h) => <Pill key={h} onPress={() => setTyped(h)}>{h}</Pill>)}</Row>}
      {site.published && !same && ready && !!site.handle && <T size="sm" tone="soft">Your old address stops working when you save this one, and somebody else can take it.</T>}
    </View>
  );
}
const styles = StyleSheet.create({ box: { gap: 10 }, flex: { flex: 1, minWidth: 0 }, row: { alignItems: 'flex-end', flexWrap: 'nowrap' }, field: { flex: 1, minWidth: 0 }, says: { flexDirection: 'row', alignItems: 'center', gap: 7 } });
