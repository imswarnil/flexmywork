// The person's round picture, or the first letters of their name when there is none (or it will not load).
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Brand } from '@/constants/theme';
import { useStore } from '@/data/store';

import { T, initials } from './ui';

export function Avatar({ size = 32 }: { size?: number }) {
  const { profile } = useStore();
  const [broken, setBroken] = useState<string | null>(null);
  const url = profile.avatarUrl && broken !== profile.avatarUrl ? profile.avatarUrl : '';
  return (
    <View style={[styles.round, { width: size, height: size, borderRadius: size / 2 }]} aria-hidden>
      {url ? <Image source={{ uri: url }} style={{ width: size, height: size }} contentFit="cover" onError={() => setBroken(url)} /> : <T size={size >= 48 ? 'lg' : 'sm'} bold style={styles.white}>{initials(profile.name)}</T>}
    </View>
  );
}

const styles = StyleSheet.create({
  round: { backgroundColor: Brand.teal, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  white: { color: '#fff' },
});
