// Text you edit where it stands. It looks like plain text on the page; click it and type. An unseen
// copy of the text gives the box its size, and the input lies exactly on top of it, so the page
// never jumps while you write. With `readOnly` it is only text (used for printing).
import { StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

/** Extra HTML attributes on the web (used by global.css for hover and print rules). */
export const data = (set: Record<string, string>) => ({ dataSet: set }) as object;

type Props = {
  value: string; onChange: (text: string) => void; placeholder?: string; label?: string;
  /** How the text looks: font, size, colour, alignment. */
  style?: StyleProp<TextStyle>;
  /** How the box sits in its row, like `{ flex: 1 }`. Without it the box is as wide as its text. */
  box?: StyleProp<ViewStyle>;
  multiline?: boolean; readOnly?: boolean; autoFocus?: boolean; onDark?: boolean;
  onFocus?: () => void; onEnter?: () => void; onEmptyBack?: () => void;
};

export function Editable({ value, onChange, placeholder = '', label, style, box, multiline = true, readOnly, autoFocus, onDark, onFocus, onEnter, onEmptyBack }: Props) {
  if (readOnly) return value.trim() ? <View style={box}><Text style={style}>{value}</Text></View> : null;
  return (
    <View style={[styles.wrap, box]} {...data({ edit: onDark ? 'dark' : 'light' })}>
      <Text style={[style, styles.ghost]} aria-hidden>{value || placeholder}{'​'}</Text>
      <TextInput value={value} onChangeText={onChange} multiline={multiline} placeholder={placeholder} accessibilityLabel={label ?? placeholder} autoFocus={autoFocus} onFocus={onFocus}
        placeholderTextColor={onDark ? 'rgba(255,255,255,0.55)' : '#a9a69c'}
        onKeyPress={(e) => {
          const key = e.nativeEvent.key;
          if (key === 'Enter' && onEnter && !(e.nativeEvent as { shiftKey?: boolean }).shiftKey) { e.preventDefault(); onEnter(); }
          else if (key === 'Backspace' && value === '' && onEmptyBack) { e.preventDefault(); onEmptyBack(); }
        }}
        style={[style, styles.input]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { minWidth: 12 },
  ghost: { opacity: 0 },
  input: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', padding: 0, margin: 0, borderWidth: 0, backgroundColor: 'transparent', overflow: 'hidden', ...({ outlineStyle: 'none', resize: 'none' } as object) },
});
