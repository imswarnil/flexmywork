// Keyboard: Enter on a row that is a link. On the web a pressable marked as a link is drawn as a
// plain element, and the browser only turns Enter into a click on a real `<a href>`, so without this
// the menu, the cards and the "open" rows could be reached with Tab but not opened. Shown nowhere.
import { useEffect } from 'react';
import { Platform } from 'react-native';

export function LinkKeys() {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      const el = e.target as HTMLElement | null;
      if (!el || el.getAttribute?.('role') !== 'link') return;
      if (el.tagName === 'A' && el.hasAttribute('href')) return;   // the browser clicks a real link itself
      e.preventDefault();
      el.click();
    };
    // On the way down: the press handling in the page stops the key before it gets back up here.
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);
  return null;
}
