// On iOS and Android there is no page picture and no printing yet: the form (form.tsx) works without them.
// The web has the real ones (`index.web.tsx`).
import type { ComponentType } from 'react';

import type { Doc, Sel } from '@/data/resume-doc';

import type { Step } from './fresh';
import type { Resumes } from './use-resumes';

export const HAS_PAGE = false;
export function CanvasEditor(_props: { r: Resumes; home: () => void; open: (id: string) => void }) { return null; }
export const Home: ComponentType<{ r: Resumes; open: (id: string) => void; importOne: () => void; journey: (step: Step) => void }> | null = null;
export const Journey: ComponentType<{ r: Resumes; step: Step; go: (step: Step, back?: boolean) => void; home: () => void; open: (id: string) => void; importOne: () => void }> | null = null;
export const stepOf = (_v: unknown): Step | null => null;
export function Preview(_props: { doc: Doc }) { return null; }
export function PrintLayer(_props: { doc: Doc }) { return null; }
export function printNow(_doc: Doc) {}
export function saveText(_doc: Doc) {}
export async function saveWord(_doc: Doc) {}
export const PhonePanel: ComponentType<{ r: Resumes; which: 'design' | 'tailor' | 'check'; pages: number; open: (id: string) => void; goTo: (sel: Sel) => void }> | null = null;
export const PhonePrint: ComponentType<{ doc: Doc; onPages: (n: number) => void }> | null = null;
export const WholePage: ComponentType<{ doc: Doc }> | null = null;
