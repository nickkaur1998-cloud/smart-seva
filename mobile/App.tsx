import { StatusBar } from 'expo-status-bar';
import { useFonts, Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  clearStoredSession,
  loadLegacyPage,
  readStoredSession,
  saveSession,
  signIn,
  signUp,
  submitLegacyAction,
  type MobilePage,
  type StoredSession,
} from './src/api';
import { LegacyPage } from './src/components/LegacyPage';
import { StarryBackground } from './src/components/StarryBackground';

type NavigationItem = { label: string; path: string };
type FormFields = Record<string, string | string[]>;

const studentNavigation: NavigationItem[] = [
  { label: 'Dashboard', path: '/dashboard' },
  { label: 'Seva', path: '/seva' },
  { label: 'Paath', path: '/paath' },
  { label: 'Food Pantry', path: '/pantry' },
  { label: 'Events', path: '/events' },
  { label: 'My Calendar', path: '/my-calendar' },
  { label: 'Community Impact', path: '/impact' },
  { label: 'Profile', path: '/profile' },
  { label: 'Notifications', path: '/notifications' },
  { label: 'Seva Bot', path: '/seva-bot' },
  { label: 'QR Code', path: '/qr-code' },
];

function navigationForRole(role: string): NavigationItem[] {
  if (role === 'admin') {
    return [
      { label: 'Dashboard', path: '/admin' },
      { label: 'Manage Seva', path: '/admin/seva' },
      { label: 'Manage Paath', path: '/admin/paath' },
      { label: 'Manage Pantry', path: '/admin/pantry' },
      { label: 'Manage Events', path: '/admin/events' },
      { label: 'Activity Log', path: '/admin/activity-log' },
      { label: 'Community Impact', path: '/impact' },
      { label: 'Notifications', path: '/notifications' },
      { label: 'QR Code', path: '/qr-code' },
    ];
  }
  if (role === 'seva_admin') {
    return [
      { label: 'Manage Seva', path: '/admin/seva' },
      { label: 'Community Impact', path: '/impact' },
      { label: 'Notifications', path: '/notifications' },
      { label: 'QR Code', path: '/qr-code' },
    ];
  }
  if (role === 'paath_admin') {
    return [
      { label: 'Manage Paath', path: '/admin/paath' },
      { label: 'Community Impact', path: '/impact' },
      { label: 'Notifications', path: '/notifications' },
      { label: 'QR Code', path: '/qr-code' },
    ];
  }
  if (role === 'pantry_admin') {
    return [
      { label: 'Manage Pantry', path: '/admin/pantry' },
      { label: 'Community Impact', path: '/impact' },
      { label: 'Notifications', path: '/notifications' },
      { label: 'QR Code', path: '/qr-code' },
    ];
  }
  if (role === 'events_admin') {
    return [
      { label: 'Manage Events', path: '/admin/events' },
      { label: 'Community Impact', path: '/impact' },
      { label: 'Notifications', path: '/notifications' },
      { label: 'QR Code', path: '/qr-code' },
    ];
  }
  return studentNavigation;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SmartSevaApp />
    </SafeAreaProvider>
  );
}

function SmartSevaApp() {
  const [fontsLoaded] = useFonts({ Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold });
  const { width: viewportWidth, height: viewportHeight } = useWindowDimensions();
  const compact = viewportWidth < 680;
  const shortScreen = viewportHeight < 760;
  const [session, setSession] = useState<StoredSession | null>(null);
  const [page, setPage] = useState<MobilePage | null>(null);
  const [path, setPath] = useState('/dashboard');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [showAuthPage, setShowAuthPage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const [translated, setTranslated] = useState(false);
  const [starting, setStarting] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    void restoreSession();
  }, []);

  async function restoreSession() {
    try {
      const saved = await readStoredSession();
      if (saved) {
        setSession(saved);
        const startPath = saved.user.role === 'student' ? '/dashboard' : navigationForRole(saved.user.role)[0]?.path || '/impact';
        await openPage(saved, startPath);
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

  async function openPage(current: StoredSession, nextPath: string, fields: FormFields = {}) {
    const response = await loadLegacyPage(current, nextPath, fields);
    setSession(response.session);
    if (response.page.external_url) {
      if (!response.page.external_url.startsWith('https://')) {
        throw new Error('The requested page returned an invalid secure URL.');
      }
      await Linking.openURL(response.page.external_url);
      return;
    }
    if (response.page.redirect) {
      if (response.page.redirect !== nextPath) {
        await openPage(response.session, response.page.redirect);
      }
      return;
    }
    setPath(response.page.path);
    setPage(response.page);
    setError('');
  }

  async function navigate(nextPath: string) {
    if (!session || busy) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await openPage(session, nextPath);
    } catch (reason) {
      await handleApiFailure(reason);
    } finally {
      setBusy(false);
    }
  }

  async function submitForm(action: string, method: string, fields: FormFields) {
    if (!session || busy) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      if (method.toLowerCase() === 'get') {
        await openPage(session, action || path, fields);
        return;
      }
      const response = await submitLegacyAction(session, action || path, fields);
      setSession(response.session);
      if (response.result.external_url) {
        if (!response.result.external_url.startsWith('https://')) {
          throw new Error('The payment provider returned an invalid secure URL.');
        }
        await Linking.openURL(response.result.external_url);
        return;
      }
      const botResult = response.result.result;
      if (
        typeof botResult === 'object' &&
        botResult !== null &&
        'reply' in botResult &&
        typeof botResult.reply === 'string'
      ) {
        setNotice(botResult.reply);
      }
      await openPage(response.session, response.result.redirect || path);
    } catch (reason) {
      await handleApiFailure(reason);
    } finally {
      setBusy(false);
    }
  }

  async function openExternal(url: string) {
    if (!url.startsWith('https://')) {
      setError('Only secure HTTPS links can be opened.');
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      setError('Could not open that link on this device.');
    }
  }

  async function handleApiFailure(reason: unknown) {
    if (isUnauthorized(reason)) {
      await clearStoredSession();
      setSession(null);
      setPage(null);
    }
    setError(errorMessage(reason));
  }

  async function handleSignIn() {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await signIn(email, password);
      await saveSession(result);
      setSession(result);
      setPassword('');
      const startPath = result.user.role === 'student' ? '/dashboard' : navigationForRole(result.user.role)[0]?.path || '/impact';
      await openPage(result, startPath);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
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
        const signedIn: StoredSession = { session: result.session, user: result.user };
        await saveSession(signedIn);
        setSession(signedIn);
        const startPath = result.user.role === 'student' ? '/dashboard' : navigationForRole(result.user.role)[0]?.path || '/impact';
        await openPage(signedIn, startPath);
      } else {
        setNotice('Account created. Check your email to confirm, then sign in.');
      }
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    await clearStoredSession();
    setSession(null);
    setPage(null);
    setError('');
    setNotice('');
  }

  if (starting || !fontsLoaded) {
    return (
      <View style={styles.centered}>
        <StarryBackground templeBackdrop />
        <ActivityIndicator size="large" color="#d7a83e" />
        <Text style={styles.loadingText}>Loading Smart Seva…</Text>
      </View>
    );
  }

  if (!session && !showAuthPage) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StarryBackground templeBackdrop />
        <StatusBar style="light" />
        <ScrollView contentContainerStyle={[styles.landingScroll, compact && styles.landingScrollCompact, shortScreen && compact && styles.landingScrollShort]} showsVerticalScrollIndicator={false}>
          <View style={[styles.landingHero, compact && styles.landingHeroCompact, shortScreen && compact && styles.landingHeroShort]}>
            <View style={[styles.landingEmblem, compact && styles.landingEmblemCompact]}><Text style={[styles.landingEmblemText, compact && styles.landingEmblemTextCompact]}>ੴ</Text></View>
            <Text style={styles.landingEyebrow}>SEVA  •  SANGAT  •  COMMUNITY</Text>
            <Text style={[styles.landingTitle, compact && styles.landingTitleCompact]}>Serve. <Text style={styles.landingTitleGold}>Track.</Text>{'\n'}Achieve.</Text>
            <Text style={[styles.landingSubtitle, compact && styles.landingSubtitleCompact]}>Smart Seva helps students participate in community service, track verified hours, and earn certificates.</Text>
            <View style={[styles.landingActions, compact && styles.landingActionsCompact]}>
              <Pressable accessibilityRole="button" onPress={() => { setIsRegistering(true); setShowAuthPage(true); setError(''); setNotice(''); }} style={styles.landingPrimaryButton}>
                <Text style={styles.landingPrimaryButtonText}>Create Account  →</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => { setIsRegistering(false); setShowAuthPage(true); setError(''); setNotice(''); }} style={styles.landingSecondaryButton}>
                <Text style={styles.landingSecondaryButtonText}>Login</Text>
              </Pressable>
            </View>
          </View>
          <View style={[styles.landingFeatures, compact && styles.landingFeaturesCompact]}>
            {
              [
                { symbol: '🙏', title: 'Discover Seva', detail: 'Find community service opportunities.' },
                { symbol: '⏱', title: 'Track Hours', detail: 'Check in and check out of seva.' },
                { symbol: '🏆', title: 'Earn Certificates', detail: 'Reach your goal and receive a certificate.' },
              ].map((feature) => (
                <View key={feature.title} style={[styles.landingFeatureCard, compact && styles.landingFeatureCardCompact]}>
                  <Text style={[styles.landingFeatureSymbol, compact && styles.landingFeatureSymbolCompact]}>{feature.symbol}</Text>
                  <Text style={[styles.landingFeatureTitle, compact && styles.landingFeatureTitleCompact]}>{feature.title}</Text>
                  <Text style={[styles.landingFeatureDetail, compact && styles.landingFeatureDetailCompact]}>{feature.detail}</Text>
                </View>
              ))
            }
          </View>
          <Text style={[styles.landingFooter, compact && styles.landingFooterCompact]}>A little time can make a big difference.</Text>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!session) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StarryBackground templeBackdrop />
        <StatusBar style="light" />
        <KeyboardAvoidingView
          style={styles.loginPage}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.loginScrollContent} keyboardShouldPersistTaps="handled">
          <Pressable accessibilityRole="button" onPress={() => { setShowAuthPage(false); setError(''); setNotice(''); }} style={styles.authBack}><Text style={styles.authBackText}>← Back to home</Text></Pressable>
          <View style={styles.brandMark}>
            <Text style={styles.brandMarkText}>ੴ</Text>
          </View>
          <Text style={styles.eyebrow}>SEVA, TOGETHER</Text>
          <Text style={styles.title}>{isRegistering ? 'Create Account' : 'Login'}</Text>
          <Text style={styles.subtitle}>
            {isRegistering
              ? 'Join your community and find ways to serve.'
              : 'Sign in to your Smart Seva account.'}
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
              disabled={busy || !email.trim() || !password || (isRegistering && !name.trim())}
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
          <Text style={styles.footer}>{isRegistering ? 'Already a member?' : 'Student?'}</Text>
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
              {isRegistering ? 'Login' : 'Create an account'}
            </Text>
          </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  const navigation = navigationForRole(session.user.role);
  return (
    <SafeAreaView style={styles.safeArea}>
      <StarryBackground templeBackdrop />
      <StatusBar style="light" />
      <View style={[styles.appHeader, compact && styles.appHeaderCompact, compact && path === '/admin' && styles.adminHeader]}>
        {compact ? (
          path === '/admin' ? (
            <View style={styles.adminMobileHeader}>
              <Pressable
                accessibilityLabel="Open navigation menu"
                accessibilityRole="button"
                onPress={() => setMenuOpen(true)}
                style={styles.hamburgerButton}
              >
                <View style={styles.hamburgerLine} />
                <View style={styles.hamburgerLine} />
                <View style={styles.hamburgerLine} />
              </Pressable>
              <View style={styles.adminHeaderBrand}>
                <Text style={styles.adminHeaderKhanda}>☬</Text>
                <Text style={styles.adminHeaderTitle}>Smart Seva</Text>
                <Text style={styles.adminHeaderSubtitle}>{translated ? 'ਕੇਂਦਰੀ ਪ੍ਰਬੰਧਕ' : 'Central Admin'}</Text>
              </View>
              <Pressable
                accessibilityLabel="Open profile"
                accessibilityRole="button"
                onPress={() => void navigate('/profile')}
                style={styles.adminProfile}
              >
                <View style={styles.profileHead} />
                <View style={styles.profileShoulders} />
                <View style={styles.profileOnline} />
              </Pressable>
            </View>
          ) : (
            <View style={styles.mobileHeaderRow}>
              <Pressable
                accessibilityLabel="Open navigation menu"
                accessibilityRole="button"
                onPress={() => setMenuOpen(true)}
                style={styles.hamburgerButton}
              >
                <View style={styles.hamburgerLine} />
                <View style={styles.hamburgerLine} />
                <View style={styles.hamburgerLine} />
              </Pressable>
              <View style={[styles.brandLine, styles.mobileBrandCentered]}>
                <View style={styles.headerBrandMark}>
                  <Text style={styles.headerBrandSymbol}>ੴ</Text>
                </View>
                <View style={styles.mobileBrandText}>
                  <Text style={styles.mobileBrandTitle}>Smart Seva</Text>
                  <Text numberOfLines={1} style={styles.welcome}>{session.user.name}</Text>
                </View>
              </View>
              <View style={styles.mobileHeaderTools}>
                <Pressable
                  accessibilityLabel={translated ? 'Show English' : 'Translate to Punjabi'}
                  accessibilityRole="button"
                  onPress={() => setTranslated((current) => !current)}
                  style={styles.mobileTranslateButton}
                >
                  <Text style={styles.mobileTranslateText}>{translated ? 'EN' : 'ਪੰਜਾਬੀ'}</Text>
                </Pressable>
                <Pressable
                  accessibilityLabel="Open notifications"
                  accessibilityRole="button"
                  onPress={() => void navigate('/notifications')}
                  style={styles.mobileProfile}
                >
                  <View style={styles.notificationBell} />
                  <View style={styles.notificationBellBase} />
                </Pressable>
              </View>
            </View>
          )
        ) : (
          <>
            <View style={styles.brandLine}>
              <View style={styles.headerBrandMark}>
                <Text style={styles.headerBrandSymbol}>ੴ</Text>
              </View>
              <View>
                <Text style={styles.eyebrow}>SMART SEVA</Text>
                <Text style={styles.welcome}>{session.user.name}</Text>
              </View>
            </View>
            <View style={styles.headerActions}>
              <Pressable accessibilityLabel={largeText ? 'Use standard text size' : 'Use larger text'} accessibilityRole="button" onPress={() => setLargeText((current) => !current)} style={styles.headerActionButton}>
                <Text style={styles.headerAction}>{largeText ? 'A−' : 'A+'}</Text>
              </Pressable>
              <Pressable accessibilityLabel={translated ? 'Show English' : 'Translate to Punjabi'} accessibilityRole="button" onPress={() => setTranslated((current) => !current)} style={styles.headerActionButton}>
                <Text style={styles.headerAction}>{translated ? 'English' : 'ਪੰਜਾਬੀ'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => void navigate(path)} style={styles.headerActionButton}>
                <Text style={styles.headerAction}>Refresh</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => void handleSignOut()} style={styles.headerActionButton}>
                <Text style={styles.headerAction}>Sign out</Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
      {!compact ? (
        <ScrollView horizontal contentContainerStyle={styles.navigation} showsHorizontalScrollIndicator={false}>
          {navigation.map((item) => (
            <Pressable accessibilityRole="button" key={item.path} onPress={() => void navigate(item.path)} style={[styles.navigationItem, path === item.path && styles.navigationItemActive]}>
              <Text style={[styles.navigationText, path === item.path && styles.navigationTextActive]}>
                {translated ? navigationTranslations[item.label] || item.label : item.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {compact && menuOpen ? (
        <View style={styles.drawerLayer}>
          <Pressable accessibilityLabel="Close navigation menu" style={styles.drawerBackdrop} onPress={() => setMenuOpen(false)} />
          <View style={styles.drawerPanel}>
            <View style={styles.drawerTop}>
              <View>
                <Text style={styles.drawerTitle}>SMART SEVA</Text>
                <Text style={styles.drawerUser}>{session.user.name}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={() => setMenuOpen(false)} style={styles.drawerClose}>
                <Text style={styles.drawerCloseText}>×</Text>
              </Pressable>
            </View>
            <ScrollView style={styles.drawerNavigation} contentContainerStyle={styles.drawerNavigationContent}>
              {navigation.map((item) => (
                <Pressable
                  accessibilityRole="button"
                  key={item.path}
                  onPress={() => { setMenuOpen(false); void navigate(item.path); }}
                  style={[styles.drawerNavItem, path === item.path && styles.drawerNavItemActive]}
                >
                  <Text style={[styles.drawerNavText, path === item.path && styles.drawerNavTextActive]}>
                    {translated ? navigationTranslations[item.label] || item.label : item.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.drawerTools}>
              <Pressable accessibilityRole="button" onPress={() => setLargeText((current) => !current)} style={styles.drawerToolButton}>
                <Text style={styles.drawerToolText}>{largeText ? 'A−  Standard text' : 'A+  Larger text'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => setTranslated((current) => !current)} style={styles.drawerToolButton}>
                <Text style={styles.drawerToolText}>{translated ? 'English' : 'ਪੰਜਾਬੀ'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setMenuOpen(false); void navigate(path); }} style={styles.drawerToolButton}>
                <Text style={styles.drawerToolText}>Refresh page</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => { setMenuOpen(false); void handleSignOut(); }} style={styles.drawerToolButton}>
                <Text style={styles.drawerSignOut}>Sign out</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
      {error ? <Text style={styles.errorBanner}>{error}</Text> : null}
      {notice ? <Text style={styles.noticeBanner}>{notice}</Text> : null}
      {busy && !page ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#d7a83e" />
        </View>
      ) : page ? (
        <View style={styles.pageContainer}>
          {page.image_base64 ? (
            <View style={styles.qrCard}>
              <Image
                accessibilityLabel="Smart Seva website QR code"
                resizeMode="contain"
                source={{ uri: `data:image/png;base64,${page.image_base64}` }}
                style={styles.qrImage}
              />
            </View>
          ) : null}
          <LegacyPage
            content={page.content || []}
            fontScale={largeText ? 1.16 : 1}
            key={page.path}
            onNavigate={(nextPath) => void navigate(nextPath)}
            onOpenExternal={(url) => void openExternal(url)}
            onSubmit={submitForm}
            path={page.path}
            translated={translated}
          />
        </View>
      ) : (
        <View style={styles.emptyState}>
          <Text style={styles.subtitle}>Choose a section to get started.</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

function errorMessage(reason: unknown) {
  return reason instanceof Error ? reason.message : 'Something went wrong. Please try again.';
}

function isUnauthorized(reason: unknown) {
  return reason instanceof Error && 'status' in reason && reason.status === 401;
}

const navigationTranslations: Record<string, string> = {
  Dashboard: 'ਡੈਸ਼ਬੋਰਡ',
  'Manage Seva': 'ਸੇਵਾ ਪ੍ਰਬੰਧਨ',
  'Manage Paath': 'ਪਾਠ ਪ੍ਰਬੰਧਨ',
  'Manage Pantry': 'ਪੈਂਟਰੀ ਪ੍ਰਬੰਧਨ',
  'Manage Events': 'ਸਮਾਗਮ ਪ੍ਰਬੰਧਨ',
  'Activity Log': 'ਗਤੀਵਿਧੀ ਲੌਗ',
  'My Calendar': 'ਮੇਰਾ ਕੈਲੰਡਰ',
  'Community Impact': "ਭਾਈਚਾਰੇ 'ਤੇ ਪ੍ਰਭਾਵ",
  'Food Pantry': 'ਭੋਜਨ ਪੈਂਟਰੀ',
  'QR Code': 'QR ਕੋਡ',
  'Seva Bot': 'ਸੇਵਾ ਬੋਟ',
  'Central Admin': 'ਕੇਂਦਰੀ ਪ੍ਰਬੰਧਕ',
  'Sign out': 'ਲਾਗ ਆਉਟ',
  Seva: 'ਸੇਵਾ',
  Paath: 'ਪਾਠ',
  Events: 'ਸਮਾਗਮ',
  Profile: 'ਪ੍ਰੋਫ਼ਾਈਲ',
  Notifications: 'ਸੂਚਨਾਵਾਂ',
};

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
    fontFamily: 'Manrope_400Regular',
    color: '#c8cede',
    marginTop: 12,
  },
  loginPage: {
    flex: 1,
    paddingHorizontal: 20,
    paddingVertical: 30,
    justifyContent: 'center',
  },
  loginScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 20,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  landingScroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 46, paddingBottom: 30 },
  landingScrollCompact: { justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, gap: 8 },
  landingScrollShort: { paddingTop: 3, paddingBottom: 4, gap: 4 },
  landingHero: { width: '100%', alignSelf: 'center', alignItems: 'center', paddingTop: 24, paddingBottom: 78, position: 'relative' },
  landingHeroCompact: { paddingTop: 2, paddingBottom: 4 },
  landingHeroShort: { paddingTop: 0, paddingBottom: 0 },
  landingEmblem: { width: 106, height: 106, borderRadius: 53, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(215,168,62,0.035)', borderWidth: 1, borderColor: 'rgba(215,168,62,0.68)', marginBottom: 10, shadowColor: '#d7a83e', shadowOpacity: 0.28, shadowRadius: 25, shadowOffset: { width: 0, height: 0 }, elevation: 8 },
  landingEmblemText: { color: '#ffe7a1', fontFamily: 'Manrope_400Regular',
    fontSize: 60, fontWeight: '400', fontFamily: 'Manrope_700Bold' },
  landingEmblemCompact: { width: 56, height: 56, borderRadius: 28, marginBottom: 5 },
  landingEmblemTextCompact: { fontSize: 34 },
  landingEyebrow: { color: '#9b9eb3', fontFamily: 'Manrope_400Regular',
    fontSize: 13, fontWeight: '500', letterSpacing: 1, textAlign: 'center', fontFamily: 'Manrope_400Regular' },
  landingTitleCompact: { fontSize: 39, lineHeight: 43, marginTop: 4 },
  landingTitle: { color: '#ffffff', fontFamily: 'Manrope_800ExtraBold',
    fontSize: 64, lineHeight: 74, fontWeight: '700', letterSpacing: 0, textAlign: 'center', marginTop: 15, fontFamily: 'Manrope_400Regular' },
  landingTitleGold: { color: '#ffe7a1', textShadowColor: 'rgba(215,168,62,0.26)', textShadowRadius: 18 },
  landingSubtitleCompact: { fontSize: 12, lineHeight: 17, marginTop: 8, paddingHorizontal: 5 },
  landingSubtitle: { color: '#aeb4c8', fontFamily: 'Manrope_400Regular',
    fontSize: 19, lineHeight: 30, textAlign: 'center', maxWidth: 700, marginTop: 25, fontFamily: 'Manrope_400Regular' },
  landingActionsCompact: { marginTop: 12, maxWidth: 390 },
  landingActions: { width: '100%', maxWidth: 430, flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: 25 },
  landingPrimaryButton: { flex: 1, minHeight: 48, borderRadius: 10, backgroundColor: '#d7a83e', borderWidth: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  landingPrimaryButtonText: { color: '#061a2b', fontFamily: 'Manrope_400Regular',
    fontSize: 15, fontWeight: '700', fontFamily: 'Manrope_400Regular' },
  landingSecondaryButton: { flex: 1, minHeight: 48, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  landingSecondaryButtonText: { color: '#ffffff', fontFamily: 'Manrope_400Regular',
    fontSize: 15, fontWeight: '700', fontFamily: 'Manrope_400Regular' },
  landingFeaturesCompact: { flexWrap: 'nowrap', gap: 7, marginTop: 0 },
  landingFeatures: { width: '100%', maxWidth: 1150, alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 20, marginTop: 0 },
  landingFeatureCardCompact: { flexGrow: 1, flexBasis: 0, minWidth: 0, minHeight: 106, paddingHorizontal: 7, paddingVertical: 9, borderRadius: 12 },
  landingFeatureCard: { flexGrow: 1, flexBasis: 240, maxWidth: 370, minHeight: 175, padding: 28, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.055)', borderWidth: 1, borderColor: 'rgba(215,168,62,0.22)', alignItems: 'center', justifyContent: 'center', shadowColor: '#000000', shadowOpacity: 0.16, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 4 },
  landingFeatureSymbolCompact: { fontSize: 22, marginBottom: 4 },
  landingFeatureSymbol: { color: '#ffe7a1', fontFamily: 'Manrope_400Regular',
    fontSize: 36, fontWeight: '700', marginBottom: 9 },
  landingFeatureTitleCompact: { fontSize: 11, lineHeight: 14 },
  landingFeatureTitle: { color: '#ffffff', fontFamily: 'Manrope_700Bold',
    fontSize: 20, fontWeight: '700', textAlign: 'center', fontFamily: 'Manrope_400Regular' },
  landingFeatureDetailCompact: { fontSize: 9, lineHeight: 12, marginTop: 4 },
  landingFeatureDetail: { color: '#aeb4c8', fontFamily: 'Manrope_400Regular',
    fontSize: 15, lineHeight: 24, textAlign: 'center', marginTop: 7, fontFamily: 'Manrope_400Regular' },
  landingFooterCompact: { fontSize: 10, marginTop: 4 },
  landingFooter: { color: '#9fa8bd', fontFamily: 'Manrope_400Regular',
    fontSize: 13, textAlign: 'center', marginTop: 28, fontFamily: 'Manrope_400Regular' },
  authBack: { alignSelf: 'flex-start', paddingVertical: 10, marginBottom: 12 },
  authBackText: { color: '#ffe7a1', fontFamily: 'Manrope_400Regular',
    fontSize: 13, fontWeight: '700', fontFamily: 'Manrope_400Regular' },
  brandMark: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: '#d7a83e',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
    borderWidth: 1,
    borderColor: '#fff0bd',
    shadowColor: '#f3c65e',
    shadowOpacity: 0.62,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
  },
  brandMarkText: {
    fontFamily: 'Manrope_400Regular',
    color: '#111827',
    fontSize: 26,
    fontWeight: '700',
  },
  eyebrow: {
    fontFamily: 'Manrope_400Regular',
    color: '#ffe7a1',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.8,
  },
  title: {
    fontFamily: 'Manrope_800ExtraBold',
    color: '#ffffff',
    fontSize: 42,
    fontWeight: '700',
    letterSpacing: -0.8,
    marginTop: 8,
    textShadowColor: 'rgba(244,190,75,0.30)',
    textShadowRadius: 18,
  },
  subtitle: {
    fontFamily: 'Manrope_400Regular',
    color: '#aeb4c8',
    fontSize: 15,
    lineHeight: 24,
    marginTop: 7,
  },
  form: {
    marginTop: 20,
    padding: 28,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.055)',
    borderWidth: 1,
    borderColor: 'rgba(215,168,62,0.22)',
    shadowColor: '#000000',
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
  },
  label: {
    fontFamily: 'Manrope_400Regular',
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 0,
    fontFamily: 'Manrope_400Regular',
  },
  input: {
    fontFamily: 'Manrope_400Regular',
    backgroundColor: '#080d1b',
    borderColor: 'rgba(255,255,255,0.15)',
    borderWidth: 1,
    borderRadius: 10,
    color: '#f8fafc',
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginBottom: 17,
    fontFamily: 'Manrope_400Regular',
  },
  primaryButton: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#d7a83e',
    borderRadius: 14,
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#ffe7a1',
    shadowColor: '#f3c65e',
    shadowOpacity: 0.42,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 3 },
    elevation: 7,
  },
  primaryButtonText: {
    fontFamily: 'Manrope_400Regular',
    color: '#111827',
    fontSize: 16,
    fontWeight: '800',
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  buttonPressed: {
    opacity: 0.8,
  },
  footer: {
    fontFamily: 'Manrope_400Regular',
    color: '#9fa8bd',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 38,
  },
  authToggle: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  authToggleText: {
    fontFamily: 'Manrope_400Regular',
    color: '#ffe7a1',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  error: {
    fontFamily: 'Manrope_400Regular',
    color: '#ffb4a9',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  notice: {
    fontFamily: 'Manrope_400Regular',
    color: '#ffe7a1',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  appHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 14,
    paddingHorizontal: 22,
    paddingTop: 13,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(215,168,62,0.18)',
    backgroundColor: 'rgba(8,19,39,0.78)',
    shadowColor: '#d7a83e',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  appHeaderCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 8,
    minHeight: 58,
  },
  adminHeader: {
    minHeight: 168,
    paddingTop: 6,
    paddingBottom: 0,
    backgroundColor: 'transparent',
    borderBottomWidth: 0,
    shadowOpacity: 0,
    elevation: 0,
  },
  adminMobileHeader: {
    width: '100%',
    minHeight: 148,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingTop: 7,
  },
  adminHeaderBrand: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -2,
  },
  adminHeaderKhanda: {
    fontFamily: 'Manrope_400Regular',
    color: '#f8d47e',
    fontSize: 58,
    lineHeight: 64,
    fontWeight: '700',
  },
  adminHeaderTitle: {
    fontFamily: 'Manrope_400Regular',
    color: '#f8d17b',
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '800',
    letterSpacing: 0.35,
    textShadowColor: 'rgba(244,190,75,0.18)',
    textShadowRadius: 5,
  },
  adminHeaderSubtitle: {
    fontFamily: 'Manrope_400Regular',
    color: '#f6d99a',
    fontSize: 17,
    fontWeight: '500',
    letterSpacing: 0.25,
    marginTop: 2,
  },
  adminProfile: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(20,34,58,0.76)',
    borderWidth: 1,
    borderColor: 'rgba(238,205,137,0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
    marginTop: 0,
    shadowColor: '#e9bd68',
    shadowOpacity: 0.12,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 0 },
    elevation: 2,
  },
  notificationBell: {
    width: 16,
    height: 15,
    borderWidth: 2,
    borderColor: '#f5c66b',
    borderBottomWidth: 0,
    borderTopLeftRadius: 9,
    borderTopRightRadius: 9,
    marginTop: 2,
  },
  notificationBellBase: {
    width: 22,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#f5c66b',
    marginTop: 2,
  },
  profileHead: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#eec66e',
    marginTop: 4,
  },
  profileShoulders: {
    width: 24,
    height: 12,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    backgroundColor: '#eec66e',
    marginTop: 3,
  },
  profileOnline: {
    position: 'absolute',
    width: 9,
    height: 9,
    borderRadius: 5,
    right: 0,
    bottom: 1,
    backgroundColor: '#48c78e',
    borderWidth: 1,
    borderColor: '#071329',
  },
  hamburgerLine: {
    width: 20,
    height: 2,
    borderRadius: 2,
    backgroundColor: '#f5d78d',
    marginVertical: 2,
  },
  mobileHeaderRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minWidth: 0,
  },
  mobileBrandText: {
    flexShrink: 1,
    minWidth: 0,
  },
  mobileBrandCentered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  mobileBrandTitle: {
    fontFamily: 'Manrope_400Regular',
    color: '#f5c66b',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  mobileHeaderTools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  mobileTranslateButton: {
    minWidth: 58,
    height: 40,
    paddingHorizontal: 8,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(215,168,62,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255,231,161,0.42)',
  },
  mobileTranslateText: {
    fontFamily: 'Manrope_400Regular',
    color: '#ffe7a1',
    fontSize: 12,
    fontWeight: '800',
  },
  mobileProfile: {
    width: 42,
    height: 42,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,231,161,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,231,161,0.35)',
  },
  mobileProfileIcon: {
    fontFamily: 'Manrope_400Regular',
    color: '#f5c66b',
    fontSize: 18,
  },
  hamburgerButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    backgroundColor: 'rgba(215,168,62,0.13)',
    borderWidth: 1,
    borderColor: 'rgba(215,168,62,0.32)',
  },
  drawerLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 100,
    elevation: 20,
    flexDirection: 'row',
  },
  drawerBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.62)',
  },
  drawerPanel: {
    width: '84%',
    maxWidth: 340,
    height: '100%',
    backgroundColor: 'rgba(7,18,38,0.98)',
    borderRightWidth: 1,
    borderRightColor: 'rgba(232,190,103,0.42)',
    paddingTop: 18,
    paddingHorizontal: 17,
    paddingBottom: 14,
  },
  drawerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(215,168,62,0.2)',
  },
  drawerTitle: {
    fontFamily: 'Manrope_400Regular',
    color: '#ffe7a1',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  drawerUser: {
    fontFamily: 'Manrope_400Regular',
    color: '#c8cede',
    fontSize: 12,
    marginTop: 4,
  },
  drawerClose: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  drawerCloseText: {
    fontFamily: 'Manrope_400Regular',
    color: '#ffffff',
    fontSize: 26,
    lineHeight: 29,
  },
  drawerNavigation: {
    flex: 1,
    minHeight: 0,
    marginTop: 12,
  },
  drawerNavigationContent: {
    paddingBottom: 12,
  },
  drawerNavItem: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginBottom: 6,
    backgroundColor: 'rgba(255,255,255,0.035)',
    borderWidth: 1,
    borderColor: 'rgba(220,231,250,0.06)',
  },
  drawerNavItemActive: {
    backgroundColor: 'rgba(215,168,62,0.13)',
    borderWidth: 1,
    borderLeftWidth: 3,
    borderColor: 'rgba(232,190,103,0.68)',
  },
  drawerNavText: {
    fontFamily: 'Manrope_400Regular',
    color: '#d8e0ef',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.15,
  },
  drawerNavTextActive: {
    fontFamily: 'Manrope_400Regular',
    color: '#ffe7a1',
  },
  drawerTools: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(215,168,62,0.2)',
    paddingTop: 10,
    gap: 6,
  },
  drawerToolButton: {
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(220,231,250,0.08)',
    backgroundColor: 'rgba(255,255,255,0.035)',
  },
  drawerToolText: {
    fontFamily: 'Manrope_400Regular',
    color: '#e7edf8',
    fontSize: 13,
    fontWeight: '600',
  },
  drawerSignOut: {
    fontFamily: 'Manrope_400Regular',
    color: '#ffb4a9',
    fontSize: 13,
    fontWeight: '700',
  },
  brandLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  headerBrandMark: {
    width: 48,
    height: 48,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(215,168,62,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,231,161,0.38)',
  },
  headerBrandSymbol: {
    fontFamily: 'Manrope_400Regular',
    color: '#ffe7a1',
    fontSize: 29,
    fontWeight: '700',
  },
  welcome: {
    fontFamily: 'Manrope_400Regular',
    color: '#c8cede',
    fontSize: 12,
  },
  headerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  headerActionsCompact: {
    width: '100%',
    justifyContent: 'space-between',
    gap: 6,
  },
  headerActionButton: {
    borderWidth: 1,
    borderColor: 'rgba(215,168,62,0.24)',
    backgroundColor: 'rgba(37,54,82,0.58)',
    borderRadius: 10,
  },
  headerActionButtonCompact: {
    flexGrow: 1,
    alignItems: 'center',
  },
  headerAction: {
    fontFamily: 'Manrope_400Regular',
    color: '#ffe7a1',
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 9,
    paddingVertical: 8,
    textAlign: 'center',
  },
  navigation: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: 'center',
  },
  navigationItem: {
    backgroundColor: 'rgba(12,27,51,0.78)',
    borderColor: 'rgba(226,235,255,0.15)',
    borderWidth: 1,
    borderRadius: 12,
    marginHorizontal: 4,
    paddingHorizontal: 15,
    paddingVertical: 10,
  },
  navigationItemActive: {
    backgroundColor: 'rgba(215,168,62,0.14)',
    borderColor: 'rgba(244,202,116,0.82)',
  },
  navigationText: {
    fontFamily: 'Manrope_400Regular',
    color: '#c8cede',
    fontSize: 12,
    fontWeight: '600',
  },
  navigationTextActive: {
    fontFamily: 'Manrope_400Regular',
    color: '#ffe7a1',
  },
  errorBanner: {
    fontFamily: 'Manrope_400Regular',
    backgroundColor: 'rgba(105,38,53,0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255,174,174,0.24)',
    borderRadius: 12,
    color: '#fff1f2',
    fontSize: 13,
    lineHeight: 19,
    marginHorizontal: 16,
    marginTop: 8,
    padding: 12,
  },
  noticeBanner: {
    fontFamily: 'Manrope_400Regular',
    backgroundColor: 'rgba(215,168,62,0.11)',
    borderColor: 'rgba(232,190,103,0.34)',
    borderWidth: 1,
    borderRadius: 12,
    color: '#ffe7a1',
    fontSize: 13,
    lineHeight: 19,
    marginHorizontal: 16,
    marginTop: 8,
    padding: 12,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  pageContainer: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
  },
  qrCard: {
    alignSelf: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    margin: 18,
    padding: 14,
  },
  qrImage: {
    width: 220,
    height: 220,
  },
});
