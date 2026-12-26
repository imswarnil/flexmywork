// Resumes. On a wide window: a page you write on, with what is on it to the left and how it looks to
// the right (components/resume/editor). On a phone or a narrow window: the same resume as a list
// (components/resume/list-editor). A resume is made of the person's own words: typed, or pulled from
// their log entry by entry. Nothing is written for them.
//
// Where resumes are kept: see the note in data/resume-doc.ts (the person's account, with a copy in this
// browser for when it cannot be reached; a guest's only in memory).
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';

import { CanvasEditor } from '@/components/resume';
import { ListEditor } from '@/components/resume/list-editor';
import { useResumes } from '@/components/resume/use-resumes';
import { Notice, Screen } from '@/components/ui';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';

export default function Resume() {
  const r = useResumes();
  const { loading, failed, error, reload } = useStore();
  const work = useWork();
  const wide = useWindowDimensions().width >= 900 && Platform.OS === 'web';
  // A signed-in person's resume is filled from their saved data: wait for it.
  if (r.live && (loading || work.loading)) return <Screen title="Resumes" lede="Made from your own log, in your own words."><Notice loading>Loading your log.</Notice></Screen>;
  if (r.live && failed) return <Screen title="Resumes" lede="Made from your own log, in your own words."><Notice error={error ?? 'Something went wrong. Try again.'} onRetry={reload} /></Screen>;
  // Nothing in this browser yet: the account may hold some, so wait for it before offering a first one.
  if (r.live && !r.doc && r.state.sync === 'loading') return <Screen title="Resumes" lede="Made from your own log, in your own words."><Notice loading>Loading your resumes.</Notice></Screen>;
  if (!wide) return <ListEditor r={r} />;
  return <View style={styles.fill}><CanvasEditor r={r} /></View>;
}

const styles = StyleSheet.create({ fill: { flex: 1, minHeight: 0 } });
