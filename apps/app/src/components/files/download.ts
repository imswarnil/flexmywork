// Saves a file under the document's own name. The five-minute address is used once and let go.
import { Linking, Platform } from 'react-native';

export async function download(url: string, name: string): Promise<void> {
  if (Platform.OS !== 'web') { await Linking.openURL(url); return; }
  const res = await fetch(url).catch(() => null);
  if (!res?.ok) throw new Error('That file could not be downloaded. Check your connection and try again.');
  const here = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = here; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(here), 30000);
}
