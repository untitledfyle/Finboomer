import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useApp } from '@/context/AppContext';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { colors, spacing } from '@/theme/colors';

const REDIRECT_URI = 'zest://auth/callback';

function parseOAuthParams(url: string): Record<string, string> {
  const params: Record<string, string> = {};
  const extract = (segment?: string) => {
    if (!segment) return;
    for (const pair of segment.split('&')) {
      if (!pair) continue;
      const idx = pair.indexOf('=');
      if (idx === -1) continue;
      const key = decodeURIComponent(pair.slice(0, idx));
      const val = decodeURIComponent(pair.slice(idx + 1).replace(/\+/g, ' '));
      params[key] = val;
    }
  };

  const hashIdx = url.indexOf('#');
  const withoutHash = hashIdx >= 0 ? url.slice(0, hashIdx) : url;
  const hashPart = hashIdx >= 0 ? url.slice(hashIdx + 1) : undefined;
  const queryIdx = withoutHash.indexOf('?');
  const queryPart = queryIdx >= 0 ? withoutHash.slice(queryIdx + 1) : undefined;

  extract(queryPart);
  extract(hashPart);

  const parsed = Linking.parse(url);
  if (parsed.queryParams) {
    for (const [k, v] of Object.entries(parsed.queryParams)) {
      if (typeof v === 'string' && !params[k]) {
        params[k] = v;
      }
    }
  }

  return params;
}

function GoogleGlyph() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.2-1.5 3.6-5.5 3.6-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 2.9 14.6 2 12 2 6.5 2 2 6.5 2 12s4.5 10 10 10c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.2-.2-1.8H12z"
      />
      <Path
        fill="#34A853"
        d="M3.2 7.4l3.2 2.4C7.3 7.8 9.5 6.3 12 6.3c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 2.9 14.6 2 12 2 8.1 2 4.8 4.2 3.2 7.4z"
      />
      <Path
        fill="#FBBC05"
        d="M12 22c2.5 0 4.7-.8 6.3-2.3l-2.9-2.4c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.5C4.8 19.8 8.1 22 12 22z"
      />
      <Path
        fill="#4285F4"
        d="M21.6 12.2c0-.7-.1-1.2-.2-1.8H12v3.9h5.5c-.3 1.3-1 2.4-2.1 3.1l2.9 2.4c1.7-1.6 3.3-4.1 3.3-7.6z"
      />
    </Svg>
  );
}

export default function SignInScreen() {
  const router = useRouter();
  const { syncNow } = useApp();
  const linkingUrl = Linking.useLinkingURL();
  const handledUrlRef = useRef<string | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const configured = isSupabaseConfigured();
  const isBusy = busyMessage !== null;

  const completeSignInAndSync = useCallback(
    async (userId: string) => {
      setBusyMessage('Syncing your data...');
      const syncResult = await syncNow(userId);
      if (syncResult && !syncResult.ok && syncResult.error) {
        setBusyMessage(null);
        setError(`Signed in, but sync failed: ${syncResult.error}`);
        return;
      }
      setBusyMessage(null);
      router.replace('/(tabs)');
    },
    [router, syncNow]
  );

  const handleOAuthRedirectUrl = useCallback(
    async (url: string) => {
      if (!url || !url.startsWith(REDIRECT_URI)) return;
      if (handledUrlRef.current === url) return;
      handledUrlRef.current = url;

      setError(null);
      setBusyMessage('Completing sign-in...');

      try {
        const params = parseOAuthParams(url);
        if (params.error_description || params.error) {
          throw new Error(params.error_description || params.error);
        }

        let signedInUserId: string | undefined;

        if (params.code) {
          const { data: sessionData, error: exchangeErr } =
            await supabase.auth.exchangeCodeForSession(params.code);
          if (exchangeErr) throw exchangeErr;
          signedInUserId = sessionData.session?.user?.id;
        } else if (params.access_token && params.refresh_token) {
          const { data: sessionData, error: sessionErr } =
            await supabase.auth.setSession({
              access_token: params.access_token,
              refresh_token: params.refresh_token,
            });
          if (sessionErr) throw sessionErr;
          signedInUserId = sessionData.session?.user?.id;
        } else {
          throw new Error('No authentication token returned from Google.');
        }

        if (!signedInUserId) {
          const { data: userData } = await supabase.auth.getUser();
          signedInUserId = userData.user?.id;
        }

        if (!signedInUserId) {
          throw new Error('Could not resolve authenticated user.');
        }

        await completeSignInAndSync(signedInUserId);
      } catch (err) {
        setBusyMessage(null);
        setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
      }
    },
    [completeSignInAndSync]
  );

  useEffect(() => {
    const subscription = Linking.addEventListener('url', ({ url }) => {
      void handleOAuthRedirectUrl(url);
    });
    return () => subscription.remove();
  }, [handleOAuthRedirectUrl]);

  useEffect(() => {
    if (linkingUrl) {
      void handleOAuthRedirectUrl(linkingUrl);
    }
  }, [handleOAuthRedirectUrl, linkingUrl]);

  const handleGoogleSignIn = async () => {
    if (!configured) {
      setError(
        'Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY in .env.'
      );
      return;
    }

    setError(null);
    setBusyMessage('Opening Google Sign-In...');

    try {
      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: REDIRECT_URI,
          skipBrowserRedirect: true,
        },
      });

      if (oauthError) throw oauthError;
      if (!data?.url) {
        throw new Error('Supabase did not return an OAuth URL.');
      }

      handledUrlRef.current = null;
      await Linking.openURL(data.url);
      setBusyMessage(null);
    } catch (err) {
      setBusyMessage(null);
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  };

  const handleEmailSignIn = async () => {
    if (!configured) {
      setError(
        'Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY in .env.'
      );
      return;
    }
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }

    setError(null);
    setBusyMessage('Signing in...');
    try {
      const { data, error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr) throw authErr;
      const userId = data.session?.user?.id;
      if (!userId) throw new Error('Could not resolve authenticated user.');
      await completeSignInAndSync(userId);
    } catch (err) {
      setBusyMessage(null);
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.container}>
          <View style={styles.brandBlock}>
            <Text style={styles.brand}>Zest</Text>
            <Text style={styles.tagline}>
              Track income and expenses offline. Sync effortlessly on Wi-Fi.
            </Text>
          </View>

          <View style={styles.card}>
            {isBusy ? (
              <View style={styles.loadingState}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.loadingText}>{busyMessage}</Text>
              </View>
            ) : (
              <>
                <Pressable
                  onPress={handleGoogleSignIn}
                  style={({ pressed }) => [
                    styles.googleBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <GoogleGlyph />
                  <Text style={styles.googleBtnText}>Continue with Google</Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setError(null);
                    setShowEmailForm((prev) => !prev);
                  }}
                  style={styles.emailToggle}
                  hitSlop={8}
                >
                  <Text style={styles.emailToggleText}>
                    {showEmailForm ? 'Hide email sign-in' : 'Use email instead'}
                  </Text>
                </Pressable>

                {showEmailForm ? (
                  <View style={styles.emailFields}>
                    <TextInput
                      value={email}
                      onChangeText={setEmail}
                      placeholder="Email"
                      placeholderTextColor={colors.textSubtle}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={styles.input}
                    />
                    <TextInput
                      value={password}
                      onChangeText={setPassword}
                      placeholder="Password"
                      placeholderTextColor={colors.textSubtle}
                      secureTextEntry
                      style={styles.input}
                    />
                    <Pressable
                      onPress={handleEmailSignIn}
                      style={({ pressed }) => [
                        styles.primaryBtn,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.primaryBtnText}>Sign in</Text>
                    </Pressable>
                  </View>
                ) : null}
              </>
            )}

            {error ? <Text style={styles.error}>{error}</Text> : null}

            {!configured && !error ? (
              <Text style={styles.error}>
                Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY
                in .env.
              </Text>
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingHorizontal: spacing.screenX,
    justifyContent: 'center',
    gap: 32,
  },
  brandBlock: {
    gap: 10,
    alignItems: 'center',
  },
  brand: {
    fontSize: 38,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: -0.9,
  },
  tagline: {
    fontSize: 15,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 280,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: spacing.radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    gap: 16,
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: colors.primary,
    borderRadius: spacing.radiusSm,
    paddingVertical: 15,
    paddingHorizontal: 18,
  },
  googleBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.primaryForeground,
  },
  emailToggle: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  emailToggleText: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.textMuted,
  },
  emailFields: {
    gap: 12,
    paddingTop: 4,
  },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: spacing.radiusSm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.text,
  },
  primaryBtn: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: spacing.radiusSm,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 2,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  loadingState: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 18,
  },
  loadingText: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.text,
  },
  error: {
    fontSize: 13,
    color: colors.expense,
    lineHeight: 19,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.88,
  },
});
