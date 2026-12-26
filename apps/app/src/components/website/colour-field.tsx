// One colour: six letters or numbers after a #, typed. The web has a colour box beside it (colour-field.web.tsx).
import { Button, Field, Row, T } from '@/components/ui';

import { useHex } from './use-hex';

export type ColourFieldProps = { label: string; value: string; /** Shown when nothing is chosen. */ base: string; onChange: (hex: string) => void };
export function ColourField(props: ColourFieldProps) {
  const { typed, bad, type, done } = useHex(props);
  return (
    <>
      <Row><Field label={props.label} value={typed} placeholder={props.base} autoCapitalize="none" maxLength={7} onChangeText={type} onBlur={done} />{!!props.value && <Button quiet onPress={() => props.onChange('')}>As the theme</Button>}</Row>
      {bad && <T size="xs" tone="soft">Six letters or numbers after a #, like #1a2b3c.</T>}
    </>
  );
}
