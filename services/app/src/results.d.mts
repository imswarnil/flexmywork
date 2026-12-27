// What results.mjs gives, for the app, which uses the same file.
export type ProjectResult = { label: string; value: string; before: string; after: string; how: string; entryId: string };
export function resultLine(r: Pick<ProjectResult, 'label' | 'value' | 'before' | 'after'>): string;
export function holdsFigure(text: string): boolean;
