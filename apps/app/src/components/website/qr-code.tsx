// The QR code of an address, drawn from squares. The web draws it as one picture (qr-code.web.tsx).
import { StyleSheet, View } from 'react-native';

import { qrOf } from './qr';

export function QrCode({ text, size = 200 }: { text: string; size?: number }) {
  const rows = qrOf(text);
  if (!rows) return null;
  const one = Math.floor(size / (rows.length + 8));
  return (
    <View accessibilityRole="image" accessibilityLabel={`A QR code that leads to ${text}`} style={[styles.box, { padding: one * 4 }]}>
      {rows.map((row, r) => <View key={r} style={styles.row}>{row.map((on, c) => <View key={c} style={{ width: one, height: one, backgroundColor: on ? '#000000' : '#ffffff' }} />)}</View>)}
    </View>
  );
}
const styles = StyleSheet.create({ box: { backgroundColor: '#ffffff', alignSelf: 'center', borderRadius: 10 }, row: { flexDirection: 'row' } });
