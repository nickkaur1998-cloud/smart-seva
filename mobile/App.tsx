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
  type SevaOpportunity,
  type StoredSession,
} from './src/api';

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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [starting, setStarting] = useState(true);
  const [error, setError] = useState('');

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
    setSession(result.session);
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
    setError('');
  }

  if (starting) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#16664f" />
        <Text style={styles.loadingText}>Loading Smart Seva…</Text>
      </View>
    );
  }

  if (!session) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="dark" />
        <KeyboardAvoidingView
          style={styles.loginPage}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.brandMark}>
            <Text style={styles.brandMarkText}>S</Text>
          </View>
          <Text style={styles.eyebrow}>SEVA, TOGETHER</Text>
          <Text style={styles.title}>Welcome back</Text>
          <Text style={styles.subtitle}>
            Sign in to find ways to serve your community.
          </Text>

          <View style={styles.form}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              keyboardType="email-address"
              onChangeText={setEmail}
              placeholder="you@example.org"
              placeholderTextColor="#84928c"
              style={styles.input}
              value={email}
            />
            <Text style={styles.label}>Password</Text>
            <TextInput
              autoCapitalize="none"
              autoComplete="password"
              onChangeText={setPassword}
              onSubmitEditing={() => void handleSignIn()}
              placeholder="Your password"
              placeholderTextColor="#84928c"
              secureTextEntry
              style={styles.input}
              value={password}
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Pressable
              accessibilityRole="button"
              disabled={busy || !email.trim() || !password}
              onPress={() => void handleSignIn()}
              style={({ pressed }) => [
                styles.primaryButton,
                (busy || !email.trim() || !password) && styles.buttonDisabled,
                pressed && styles.buttonPressed,
              ]}
            >
              {busy ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.primaryButtonText}>Sign in</Text>
              )}
            </Pressable>
          </View>
          <Text style={styles.footer}>A little time can make a big difference.</Text>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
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

        <FlatList
          contentContainerStyle={styles.listContent}
          data={opportunities}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl
              colors={['#16664f']}
              onRefresh={() => void handleRefresh()}
              refreshing={refreshing}
              tintColor="#16664f"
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
          renderItem={({ item }) => <SevaCard opportunity={item} />}
        />
      </View>
    </SafeAreaView>
  );
}

function SevaCard({ opportunity }: { opportunity: SevaOpportunity }) {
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
        {opportunity.signed_up ? (
          <Text style={styles.joinedBadge}>JOINED</Text>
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
      <Text style={styles.volunteerText}>{volunteerLabel}</Text>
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
    backgroundColor: '#f5f7f2',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f5f7f2',
  },
  loadingText: {
    color: '#52625a',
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
    backgroundColor: '#16664f',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },
  brandMarkText: {
    color: '#ffffff',
    fontSize: 26,
    fontWeight: '700',
  },
  eyebrow: {
    color: '#39765f',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.8,
    marginBottom: 8,
  },
  title: {
    color: '#173d30',
    fontSize: 31,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  subtitle: {
    color: '#637169',
    fontSize: 15,
    lineHeight: 22,
    marginTop: 7,
  },
  form: {
    marginTop: 34,
  },
  label: {
    color: '#30463b',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#ffffff',
    borderColor: '#dce4dd',
    borderWidth: 1,
    borderRadius: 13,
    color: '#183b2f',
    fontSize: 16,
    paddingHorizontal: 15,
    paddingVertical: 14,
    marginBottom: 19,
  },
  primaryButton: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#16664f',
    borderRadius: 13,
    marginTop: 4,
  },
  primaryButtonText: {
    color: '#ffffff',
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
    color: '#78857d',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 38,
  },
  error: {
    color: '#a43832',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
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
    color: '#16664f',
    fontSize: 14,
    fontWeight: '600',
    padding: 8,
  },
  errorBanner: {
    backgroundColor: '#fbe9e5',
    borderRadius: 10,
    color: '#923932',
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
    backgroundColor: '#ffffff',
    borderColor: '#e5ebe5',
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
    color: '#39765f',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  joinedBadge: {
    backgroundColor: '#e7f2eb',
    borderRadius: 10,
    color: '#226548',
    fontSize: 10,
    fontWeight: '700',
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  cardTitle: {
    color: '#173d30',
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 24,
  },
  cardDescription: {
    color: '#637169',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 7,
  },
  cardDetails: {
    borderTopColor: '#edf0ed',
    borderTopWidth: 1,
    marginTop: 14,
    paddingTop: 12,
  },
  detailText: {
    color: '#46584e',
    fontSize: 13,
    marginBottom: 4,
  },
  volunteerText: {
    color: '#78857d',
    fontSize: 12,
    marginTop: 7,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    paddingHorizontal: 22,
  },
  emptyTitle: {
    color: '#173d30',
    fontSize: 18,
    fontWeight: '700',
  },
  emptyText: {
    color: '#637169',
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 7,
  },
});
