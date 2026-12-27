// The small picture that stands for a company or a project, the same one everywhere it shows: in lists,
// dropdowns, on an entry and in search. A company has the icon of its own site, else its first letter on a
// colour that stays the same. A project has the icon or picture its person chose, else a drawing that fits.
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Fonts } from '@/constants/theme';
import { years, type Company, type Project } from '@/data/live';
import { KIND_NAME, kindOf } from '@/data/project';
import { PROJECT_ICONS, iconOfProject, safeIcon, shadeOf } from '@/data/project-icons';
import { useAppearance } from '@/lib/appearance';

import type { Option } from './picker';

// Deep enough for white letters on them, in light and dark alike.
const INK = ['#8a3a12', '#0f655d', '#2a4e8f', '#6b3a8f', '#8a2f4f', '#4d5b1e', '#7a5200', '#3b4657'];
// A soft ground with a strong drawing on it, for projects: light, then dark.
const SOFT = [['#ffe8dc', '#9b3306', '#3a2116', '#ffab87'], ['#dcf2ee', '#0c5f57', '#14302d', '#6cd3c6'], ['#e4ecfa', '#2a4e8f', '#1b2741', '#a3c0f7'], ['#f0e6f8', '#6b3a8f', '#2d1f3b', '#d3b0ee'], ['#fcefc6', '#6a4b00', '#332a12', '#eec868'], ['#ebe8e1', '#393c44', '#2a2c32', '#d3d4d8']];
const round = (size: number) => ({ width: size, height: size, borderRadius: Math.max(4, Math.round(size * 0.26)) });

export function CompanyMark({ name, icon, size = 20 }: { name: string; icon?: string; size?: number }) {
  const [broken, setBroken] = useState('');
  const src = safeIcon(icon);
  if (src && broken !== src) return <View aria-hidden style={[styles.box, styles.white, round(size)]}><Image source={{ uri: src }} onError={() => setBroken(src)} style={{ width: Math.round(size * 0.76), height: Math.round(size * 0.76) }} contentFit="contain" alt="" /></View>;
  return <View aria-hidden style={[styles.box, round(size), { backgroundColor: INK[shadeOf(name, INK.length)] }]}><Text style={[styles.letter, { fontSize: Math.round(size * 0.52), lineHeight: Math.round(size * 0.66), fontFamily: Fonts?.display }]}>{name.trim()[0]?.toUpperCase() ?? '?'}</Text></View>;
}

export type Marked = Pick<Project, 'name' | 'summary' | 'tech' | 'icon' | 'kind' | 'companyId' | 'iconUrl'>;
export function ProjectMark({ project, size = 20 }: { project: Marked; size?: number }) {
  const dark = useAppearance().scheme === 'dark';
  const [broken, setBroken] = useState('');
  if (project.iconUrl && broken !== project.iconUrl) return <View aria-hidden style={[styles.box, round(size)]}><Image source={{ uri: project.iconUrl }} onError={() => setBroken(project.iconUrl!)} style={styles.fill} contentFit="cover" alt="" /></View>;
  const [back, ink, backDark, inkDark] = SOFT[shadeOf(project.name, SOFT.length)];
  return <View aria-hidden style={[styles.box, round(size), { backgroundColor: dark ? backDark : back }]}><MaterialCommunityIcons name={PROJECT_ICONS[iconOfProject(project)]} size={Math.round(size * 0.6)} color={dark ? inkDark : ink} /></View>;
}

/** A wide soft ground with the project's drawing on it, for a card whose project has no picture yet. */
export function ProjectBand({ project, height }: { project: Marked; height: number }) {
  const dark = useAppearance().scheme === 'dark';
  const [back, ink, backDark, inkDark] = SOFT[shadeOf(project.name, SOFT.length)];
  return <View aria-hidden style={[styles.band, { height, backgroundColor: dark ? backDark : back }]}><MaterialCommunityIcons name={PROJECT_ICONS[iconOfProject(project)]} size={Math.round(height * 0.4)} color={dark ? inkDark : ink} /></View>;
}

// ---- As rows of a dropdown ----
export const companyOptions = (all: Company[]): Option[] => all.map((c) => ({ id: c.id, label: c.name, note: [c.role, years(c), c.confidential ? 'confidential' : ''].filter(Boolean).join(' · '), mark: <CompanyMark name={c.name} icon={c.icon} size={24} /> }));
export const projectOptions = (all: Project[], companies: Company[]): Option[] => all.map((p) => ({ id: p.id, label: p.name, note: companies.find((c) => c.id === p.companyId)?.name ?? KIND_NAME[kindOf(p)], mark: <ProjectMark project={p} size={24} /> }));

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 },
  white: { backgroundColor: '#fff', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(128,128,128,0.35)' },
  band: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  letter: { color: '#fff', fontWeight: 700, textAlign: 'center' },
  fill: { width: '100%', height: '100%' },
});
