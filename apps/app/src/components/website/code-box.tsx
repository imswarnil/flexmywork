// A text of many short lines. The web shows their numbers (code-box.web.tsx).
import { Field } from '@/components/ui';

export type CodeBoxProps = { label: string; value: string; /** Lines with something wrong. */ bad: number[]; /** Lines worth a look. */ worth: number[]; /** Go to this line; `n` changes on every press. */ go: { line: number; n: number } | null; onChange: (text: string) => void };
export function CodeBox({ label, value, onChange }: CodeBoxProps) {
  return <Field label={label} tall value={value} onChangeText={onChange} autoCapitalize="none" autoCorrect={false} spellCheck={false} />;
}
