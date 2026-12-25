import { NativeTabs } from 'expo-router/native-tabs';
import { TABS } from '@/constants/tabs';
import { useTheme } from '@/hooks/use-theme';

// Placeholder icons: the template's two pictures, until the app has its own set.
const ICONS = [require('@/assets/images/tabIcons/home.png'), require('@/assets/images/tabIcons/explore.png')];

export default function AppTabs() {
  const colors = useTheme();

  return (
    <NativeTabs
      backgroundColor={colors.background}
      indicatorColor={colors.backgroundSelected}
      labelStyle={{ selected: { color: colors.text } }}>
      {TABS.filter((tab) => tab.phone).map((tab, i) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name}>
          <NativeTabs.Trigger.Label>{tab.label}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon src={ICONS[i === 0 ? 0 : 1]} renderingMode="template" />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
