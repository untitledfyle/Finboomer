import { useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useApp } from '@/context/AppContext';
import { colors } from '@/theme/colors';

/**
 * Fallback route for zest://auth/callback redirects dispatched directly to Expo Router.
 * The primary OAuth result is captured by WebBrowser.openAuthSessionAsync in sign-in.tsx.
 */
export default function AuthCallbackScreen() {
  const router = useRouter();
  const { ready, session, hasCachedData } = useApp();

  useEffect(() => {
    if (!ready) return;
    if (session || hasCachedData) {
      router.replace('/(tabs)');
    } else {
      router.replace('/sign-in');
    }
  }, [hasCachedData, ready, router, session]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="small" color={colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
