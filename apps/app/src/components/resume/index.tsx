// On iOS and Android there is no page preview and no printing yet: the list editor works without
// them. The web has the real ones (`index.web.tsx`).
import type { ReactNode } from 'react';

import type { Doc } from '@/data/resume-doc';

import type { Resumes } from './use-resumes';

export const HAS_PAGE = false;
export function CanvasEditor(_props: { r: Resumes; tabs?: ReactNode }) { return null; }
export function Preview(_props: { doc: Doc }) { return null; }
export function PrintLayer(_props: { doc: Doc }) { return null; }
export const printNow = () => {};
export function saveText(_doc: Doc) {}
