// The colours for the scheme in use (light or dark). The scheme comes from `lib/appearance`: the
// device's setting, unless the person picked one.
import { Colors } from '@/constants/theme';
import { useAppearance } from '@/lib/appearance';

export function useTheme() {
  return Colors[useAppearance().scheme];
}
