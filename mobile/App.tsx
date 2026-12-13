import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  clearStoredSession,
  loadSeva,
  readStoredSession,
  saveSession,
  signIn,
  signUp,
  submitSevaSignup,
  type SevaOpportunity,
  type StoredSession,
} from './src/api';
import { StarryBackground } from './src/components/StarryBackground';

export default function App() {
  return (
    <SafeAreaProvider>
      <SmartSevaApp />
    </SafeAreaProvider>
  );
}

function SmartSevaApp() {
  const [session, setSession] = useState<StoredSession | null>(null);
  const [opportunities, setOpportunities] = useState<SevaOpportunity[]>([]);
  const [signupStatuses, setSignupStatuses] = useState<Record<number, 'pending' | 'waiting'>>({});
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submittingSeva, setSubmittingSeva] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [starting, setStarting] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    void restoreSession();
  }, []);

  async function restoreSession() {
    try {
      const saved = await readStoredSession();
      if (saved) {
        setSession(saved);
        await refreshOpportunities(saved);
      }
    } catch (reason) {
      if (isUnauthorized(reason)) {
        await clearStoredSession();
        setSession(null);
      }
      setError(errorMessage(reason));
    } finally {
      setStarting(false);
    }
  }

  async function refreshOpportunities(currentSession: StoredSession) {
    const result = await loadSeva(currentSession);
    setSession(result?.session);
    setOpportunities(result.opportunities);
    setError('');
  }

  async function handleSignIn() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await signIn(email, password);
      await saveSession(result);
      setSession(result);
      setSignupStatuses({});
      setPassword('');
      await refreshOpportunities(result);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  async function handleRefresh() {
    if (!session) return;
    setRefreshing(true);
    setError('');
    try {
      await refreshOpportunities(session);
    } catch (reason) {
      if (isUnauthorized(reason)) {
        await clearStoredSession();
        setSession(null);
        setOpportunities([]);
        setSignupStatuses({});
      }
      setError(errorMessage(reason));
    } finally {
      setRefreshing(false);
    }
  }

  async function handleSignOut() {
    await clearStoredSession();
    setSession(null);
    setOpportunities([]);
    setSignupStatuses({});
    setError('');
  }

  async function handleSignUp() {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await signUp(name, email, password);
      setPassword('');
      setName('');
      setIsRegistering(false);
      if (result.session) {
        const signedInSession: StoredSession = {
          session: result.session,
          user: result.user,
        };
        await saveSession(signedInSession);
        setSession(signedInSession);
        setSignupStatuses({});
        await refreshOpportunities(signedInSession);
      } else {
        setNotice('Account created. Check your email to confirm, then sign in.');
      }
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  async function handleSevaSignup(sevaId: number) {
    if (!session || submittingSeva !== null) return;
    setSubmittingSeva(sevaId);
    setError('');
    setNotice('');
    try {
      const result = await submitSevaSignup(session, sevaId);
      setSession(result.session);
      setSignupStatuses((current) => ({
        ...current,
        [sevaId]: result.signup.status,
      }));
      setNotice(
        result.signup.status === 'waiting'
          ? 'You have been added to the seva waitlist.'
          : 'Your seva signup was submitted for approval.',
      );
      await refreshOpportunities(result.session);
    } catch (reason) {
      if (isUnauthorized(reason)) {
        await clearStoredSession();
        setSession(null);
        setOpportunities([]);
        setSignupStatuses({});
      }
      setError(errorMessage(reason));
    } finally {
      setSubmittingSeva(null);
    }
  }

  if (starting) {
    return (
      <View style={styles.centered}>
        <StarryBackground />
        <ActivityIndicator size="large" color="#d7a83e" />
        <Text style={styles.loadingText}>Loading Smart Seva…</Text>
      </View>
    );
  }

  if (!session) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StarryBackground />
        <StatusBar style="light" />
        <KeyboardAvoidingView
          style={styles.loginPage}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.brandMark}>
            <Text style={styles.brandMarkText}>ੴ</Text>
          </View>
          <Text style={styles.eyebrow}>SEVA, TOGETHER</Text>
          <Text style={styles.title}>{isRegistering ? 'Create account' : 'Welcome back'}</Text>
          <Text style={styles.subtitle}>
            {isRegistering
              ? 'Join your community and find ways to serve.'
              : 'Sign in to find ways to serve your community.'}
          </Text>

          <View style={styles.form}>
            {isRegistering ? (
              <>
                <Text style={styles.label}>Full name</Text>
                <TextInput
                  autoCapitalize="words"
                  autoComplete="name"
                  onChangeText={setName}
                  placeholder="Your name"
                  placeholderTextColor="#9fa8bd"
                  style={styles.input}
                  value={name}
                />
              </>
            ) : null}
            <Text style={styles.label}>Email</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              keyboardType="email-address"
              onChangeText={setEmail}
              placeholder="you@example.org"
              placeholderTextColor="#9fa8bd"
              style={styles.input}
              value={email}
            />
            <Text style={styles.label}>Password</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete={isRegistering ? 'new-password' : 'password'}
              onChangeText={setPassword}
              onSubmitEditing={() => void (isRegistering ? handleSignUp() : handleSignIn())}
              placeholder="Your password"
              placeholderTextColor="#9fa8bd"
              secureTextEntry
              style={styles.input}
              value={password}
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}
            <Pressable
              accessibilityRole="button"
              disabled={
                busy ||
                !email.trim() ||
                !password ||
                (isRegistering && !name.trim())
              }
              onPress={() => void (isRegistering ? handleSignUp() : handleSignIn())}
              style={({ pressed }) => [
                styles.primaryButton,
                (busy || !email.trim() || !password || (isRegistering && !name.trim())) &&
                  styles.buttonDisabled,
                pressed && styles.buttonPressed,
              ]}
            >
              {busy ? (
                <ActivityIndicator color="#111827" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  {isRegistering ? 'Create account' : 'Sign in'}
                </Text>
              )}
            </Pressable>
          </View>
          <Text style={styles.footer}>A little time can make a big difference.</Text>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => {
              setIsRegistering((current) => !current);
              setError('');
              setNotice('');
            }}
            style={styles.authToggle}
          >
            <Text style={styles.authToggleText}>
              {isRegistering ? 'Already have an account? Sign in' : 'New to Smart Seva? Create an account'}
            </Text>
          </Pressable>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StarryBackground />
      <StatusBar style="light" />
      <View style={styles.listPage}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>SMART SEVA</Text>
            <Text style={styles.title}>Find your seva</Text>
            <Text style={styles.subtitle}>Hello, {session.user.name}</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => void handleSignOut()}>
            <Text style={styles.signOut}>Sign out</Text>
          </Pressable>
        </View>

        {error ? <Text style={styles.errorBanner}>{error}</Text> : null}
        {notice ? <Text style={styles.noticeBanner}>{notice}</Text> : null}

        <FlatList
          contentContainerStyle={styles.listContent}
          data={opportunities}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl
              colors={['#d7a83e']}
              onRefresh={() => void handleRefresh()}
              refreshing={refreshing}
              tintColor="#d7a83e"
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>No opportunities yet</Text>
              <Text style={styles.emptyText}>
                Pull down to check again. New ways to help will show up here.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <SevaCard
              busy={submittingSeva === item.id}
              onSignup={() => void handleSevaSignup(item.id)}
              opportunity={item}
              signupStatus={signupStatuses[item.id]}
            />
          )}
        />
      </View>
    </SafeAreaView>
  );

}

function SevaCard({
  busy,
  onSignup,
  opportunity,
  signupStatus,
}: {
  busy: boolean;
  onSignup: () => void;
  opportunity: SevaOpportunity;
  signupStatus?: 'pending' | 'waiting';
}) {
  const date = new Date(`${opportunity.date}T00:00:00`);
  const dateLabel = Number.isNaN(date.getTime())
    ? opportunity.date
    : date.toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
  const volunteerLabel = opportunity.max_volunteers > 0
    ? `${opportunity.signup_count} / ${opportunity.max_volunteers} volunteers`
    : `${opportunity.signup_count} signed up`;

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <Text style={styles.cardDate}>{dateLabel}</Text>
        {opportunity.signed_up || signupStatus ? (
          <Text style={styles.joinedBadge}>
            {signupStatus === 'waiting' ? 'WAITLIST' : 'JOINED'}
          </Text>
        ) : null}
      </View>
      <Text style={styles.cardTitle}>{opportunity.title}</Text>
      {opportunity.description ? (
        <Text style={styles.cardDescription}>{opportunity.description}</Text>
      ) : null}
      <View style={styles.cardDetails}>
        <Text style={styles.detailText}>
          {opportunity.start_time} – {opportunity.end_time}
        </Text>
        {opportunity.location ? (
          <Text style={styles.detailText}>{opportunity.location}</Text>
        ) : null}
      </View>
      <View style={styles.cardFooter}>
        <Text style={styles.volunteerText}>{volunteerLabel}</Text>
        {!opportunity.signed_up && !signupStatus ? (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={onSignup}
            style={({ pressed }) => [
              styles.signupButton,
              busy && styles.buttonDisabled,
              pressed && styles.buttonPressed,
            ]}
          >
            {busy ? (
              <ActivityIndicator color="#111827" size="small" />
            ) : (
              <Text style={styles.signupButtonText}>Sign up</Text>
            )}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function errorMessage(reason: unknown) {
  return reason instanceof Error ? reason.message : 'Something went wrong. Please try again.';
}

function isUnauthorized(reason: unknown) {
  return (
    reason instanceof Error &&
    'status' in reason &&
    reason.status === 401
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#030a1d',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#030a1d',
  },
  loadingText: {
    color: '#c8cede',
    marginTop: 12,
  },
  loginPage: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 24,
  },
  brandMark: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: '#d7a83e',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },
  brandMarkText: {
    color: '#111827',
    fontSize: 26,
    fontWeight: '700',
  },
  eyebrow: {
    color: '#ffe7a1',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.8,
    marginBottom: 8,
  },
  title: {
    color: '#f8fafc',
    fontSize: 31,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  subtitle: {
    color: '#c8cede',
    fontSize: 15,
    lineHeight: 22,
    marginTop: 7,
  },
  form: {
    marginTop: 34,
  },
  label: {
    color: '#e2e8f0',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    backgroundColor: 'rgba(17,26,49,0.9)',
    borderColor: 'rgba(215,168,62,0.28)',
    borderWidth: 1,
    borderRadius: 13,
    color: '#f8fafc',
    fontSize: 16,
    paddingHorizontal: 15,
    paddingVertical: 14,
    marginBottom: 19,
  },
  primaryButton: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#d7a83e',
    borderRadius: 13,
    marginTop: 4,
  },
  primaryButtonText: {
    color: '#111827',
    fontSize: 16,
    fontWeight: '700',
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  buttonPressed: {
    opacity: 0.8,
  },
  footer: {
    color: '#9fa8bd',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 38,
  },
  error: {
    color: '#ffb4a9',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  notice: {
    color: '#ffe7a1',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  authToggle: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  authToggleText: {
    color: '#ffe7a1',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  listPage: {
    flex: 1,
    paddingHorizontal: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 18,
    paddingBottom: 20,
  },
  signOut: {
    color: '#ffe7a1',
    fontSize: 14,
    fontWeight: '600',
    padding: 8,
  },
  errorBanner: {
    backgroundColor: 'rgba(125,49,64,0.92)',
    borderRadius: 10,
    color: '#fff1f2',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
    padding: 12,
  },
  noticeBanner: {
    backgroundColor: 'rgba(215,168,62,0.16)',
    borderColor: 'rgba(215,168,62,0.32)',
    borderWidth: 1,
    borderRadius: 10,
    color: '#ffe7a1',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
    padding: 12,
  },
  listContent: {
    paddingBottom: 28,
    flexGrow: 1,
  },
  card: {
    backgroundColor: 'rgba(11,16,32,0.86)',
    borderColor: 'rgba(190,204,229,0.16)',
    borderWidth: 1,
    borderRadius: 17,
    marginBottom: 13,
    padding: 17,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 9,
  },
  cardDate: {
    color: '#ffe7a1',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  joinedBadge: {
    backgroundColor: 'rgba(215,168,62,0.14)',
    borderRadius: 10,
    color: '#ffe7a1',
    fontSize: 10,
    fontWeight: '700',
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  cardTitle: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 24,
  },
  cardDescription: {
    color: '#c8cede',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 7,
  },
  cardDetails: {
    borderTopColor: 'rgba(255,255,255,0.1)',
    borderTopWidth: 1,
    marginTop: 14,
    paddingTop: 12,
  },
  detailText: {
    color: '#c8cede',
    fontSize: 13,
    marginBottom: 4,
  },
  volunteerText: {
    color: '#9fa8bd',
    fontSize: 12,
    marginTop: 7,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 7,
  },
  signupButton: {
    minWidth: 76,
    minHeight: 36,
    paddingHorizontal: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#d7a83e',
  },
  signupButtonText: {
    color: '#111827',
    fontSize: 12,
    fontWeight: '700',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    paddingHorizontal: 22,
  },
  emptyTitle: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: '700',
  },
  emptyText: {
    color: '#c8cede',
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 7,
  },
});
