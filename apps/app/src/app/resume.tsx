// Resumes. First the gallery: four ways in, the ones a person has, and every template (components/resume/home).
// With `?open=` one of them is open: on a wide window as a page to write on (editor), on a phone as a form
// with the page a press away (form). With `?new=` it is one step of starting a new
// one (journey). `?panel=tailor` opens it with the job it is for beside it. A resume is made of the person's own words: typed, brought in from the one they have, or
// pulled from their log entry by entry. Nothing is written for them.
//
// Where resumes are kept: see the note in data/resume-doc.ts (the person's account, with a copy in this
// browser for when it cannot be reached; a guest's only in memory).
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { CanvasEditor, Home, Journey, stepOf } from '@/components/resume';
import { FormEditor } from '@/components/resume/form';
import { newPlace } from '@/components/resume/history';
import { useResumes } from '@/components/resume/use-resumes';
import { Button, Card, Notice, Row, Screen, T } from '@/components/ui';
import { blankDoc, docFromLog } from '@/data/resume-doc';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';

const LEDE = 'Made from your own work, in your own words.';

export default function Resume() {
  const r = useResumes(), router = useRouter(), { open: want, new: fresh, panel } = useLocalSearchParams<{ open?: string; new?: string; panel?: string }>();
  const { loading, failed, error, reload } = useStore(), work = useWork();
  const wide = useWindowDimensions().width >= 900 && Platform.OS === 'web';
  const { store, state } = r, here = !!want && state.list.some((d) => d.id === want);
  useEffect(() => { if (here && want) store.open(want); }, [here, want, store]);

  // A signed-in person's resume is filled from their saved data: wait for it.
  if (r.live && (loading || work.loading)) return <Screen title="Resumes" lede={LEDE}><Notice loading shape="cards">Loading your log.</Notice></Screen>;
  if (r.live && failed) return <Screen title="Resumes" lede={LEDE}><Notice error={error ?? 'Something went wrong. Try again.'} onRetry={reload} /></Screen>;
  // Nothing in this browser yet: the account may hold some, so wait for it before offering a first one.
  if (r.live && !state.list.length && state.sync === 'loading') return <Screen title="Resumes" lede={LEDE}><Notice loading shape="cards">Loading your resumes.</Notice></Screen>;

  // From one open resume to another the page stays, with the panel that was open.
  const open = (id: string) => { if (here) { store.open(id); router.setParams({ open: id }); } else { newPlace(); router.navigate({ pathname: '/resume', params: { open: id } }); } };
  const home = () => router.navigate('/resume');
  const importOne = () => router.navigate('/import');
  // Each step of a new resume has its own address, so the browser's Back goes one question back.
  const step = here ? null : stepOf(fresh), journey = (to: string, back?: boolean) => { if (!back) newPlace(); router.navigate({ pathname: '/resume', params: { new: to } }); };
  if (here && r.doc) return wide ? <View style={styles.fill}><CanvasEditor r={r} home={home} open={open} tailor={panel === 'tailor'} /></View> : <FormEditor key={want} r={r} home={home} open={open} />;
  if (Journey && step) return <View style={styles.fill}><Journey r={r} step={step} go={journey} home={home} open={open} importOne={importOne} /></View>;
  if (Home) return <ScrollView style={styles.fill}><Home r={r} open={open} importOne={importOne} journey={journey} /></ScrollView>;
  // The iOS and Android apps, until they can draw a page.
  const start = (fresh: boolean) => { const doc = fresh ? blankDoc(r.source, 'wove', 'My resume') : docFromLog(r.source, undefined, 'My resume'); store.add(doc); open(doc.id); };
  return (
    <Screen title="Resumes" lede={LEDE}>
      <Row><Button icon="edit-3" onPress={() => start(false)}>From my log</Button><Button quiet icon="upload" onPress={() => router.navigate('/import')}>Import</Button><Button quiet icon="file-plus" onPress={() => start(true)}>Start fresh</Button></Row>
      {state.list.map((d) => <Card key={d.id}><Row style={styles.between}><T bold>{d.name}</T><Button quiet onPress={() => open(d.id)}>Open</Button></Row></Card>)}
    </Screen>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1, minHeight: 0 }, between: { justifyContent: 'space-between' } });
