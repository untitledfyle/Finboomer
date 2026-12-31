import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '@/context/AppContext';
import { colors, useTheme } from '@/theme/colors';

/** Sign-in and the boot screen always use the light palette, so they need dark icons too. */
function ThemedStatusBar() {
  const { isDark } = useTheme();
  const { ready } = useApp();
  const onSignIn = useSegments()[0] === 'sign-in';
  return <StatusBar style={isDark && ready && !onSignIn ? 'light' : 'dark'} />;
}

function NavigationGate() {
  const { ready, session, hasCachedData } = useApp();
  const segments = useSegments();
  const router = useRouter();

  const onSignIn = segments[0] === 'sign-in';
  const onAuthCallback = segments[0] === 'auth';
  const needsAuth = ready && !session && !hasCachedData;

  useEffect(() => {
    if (!needsAuth) return;
    if (!onSignIn && !onAuthCallback) {
      router.replace('/sign-in');
    }
  }, [needsAuth, onAuthCallback, onSignIn, router]);

  if (!ready) {
    return (
      <View style={styles.bootScreen}>
        <ActivityIndicator size="small" color={colors.primary} />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'fade',
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen
        name="sign-in"
        options={{
          gestureEnabled: false,
          animation: 'fade',
        }}
      />
      <Stack.Screen
        name="auth/callback"
        options={{
          animation: 'none',
        }}
      />
      <Stack.Screen
        name="add-income"
        options={{
          presentation: 'modal',
          animation: 'slide_from_bottom',
        }}
      />
      <Stack.Screen
        name="add-expense"
        options={{
          presentation: 'modal',
          animation: 'slide_from_bottom',
        }}
      />
      <Stack.Screen name="goals" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="calculators" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="categories" options={{ animation: 'slide_from_right' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <ThemedStatusBar />
        <NavigationGate />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  bootScreen: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
