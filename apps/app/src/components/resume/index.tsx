// On iOS and Android there is no page picture and no printing yet: the form (form.tsx) works without them.
// The web has the real ones (`index.web.tsx`).
import type { ComponentType } from 'react';

import type { Doc } from '@/data/resume-doc';
import type { Widget } from '@/data/resume-widgets';

import type { Step } from './fresh';
import type { PhoneProps } from './phone';
import type { Resumes } from './use-resumes';

export const HAS_PAGE = false;
export function CanvasEditor(_props: { r: Resumes; home: () => void; open: (id: string) => void; tailor?: boolean }) { return null; }
export const Home: ComponentType<{ r: Resumes; open: (id: string) => void; importOne: () => void; journey: (step: Step) => void }> | null = null;
export const Journey: ComponentType<{ r: Resumes; step: Step; go: (step: Step, back?: boolean) => void; home: () => void; open: (id: string) => void; importOne: () => void }> | null = null;
export const stepOf = (_v: unknown): Step | null => null;
export function PrintLayer(_props: { doc: Doc }) { return null; }
export function printNow(_doc: Doc) {}
export function saveText(_doc: Doc) {}
export async function saveWord(_doc: Doc) {}
export const PhonePanel: ComponentType<PhoneProps> | null = null;
export const PhoneAdd: ComponentType<{ r: Resumes; add: (w: Widget) => void }> | null = null;
export const PhoneLook: ComponentType<{ onPress: () => void; pages: number }> | null = null;
export const PhonePrint: ComponentType<{ doc: Doc; onPages: (m: { pages: number; over: number }) => void }> | null = null;
export const WholePage: ComponentType<{ doc: Doc }> | null = null;
