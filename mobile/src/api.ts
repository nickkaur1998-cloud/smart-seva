import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const SESSION_KEY = 'smart-seva-session';

export type UserProfile = {
  id: string;
  name: string;
  email: string;
  role: string;
};

export type AuthSession = {
  access_token: string;
  refresh_token: string;
  expires_in: number | null;
  token_type: string | null;
};

export type StoredSession = {
  session: AuthSession;
  user: UserProfile;
};

export type SignUpResult = {
  session: AuthSession | null;
  user: UserProfile;
  confirmation_required: boolean;
};

export type SevaOpportunity = {
  id: number;
  title: string;
  description: string | null;
  location: string | null;
  date: string;
  start_time: string;
  end_time: string;
  signed_up: boolean;
  signup_count: number;
  max_volunteers: number;
};

export type SevaSignup = {
  id: number;
  seva_id: number;
  status: 'pending' | 'waiting';
};

export type MobileMarkupNode = string | {
  tag: string;
  attrs: Record<string, string>;
  children: MobileMarkupNode[];
};

export type MobilePage = {
  path: string;
  title: string;
  content?: MobileMarkupNode[];
  image_base64?: string;
  redirect?: string;
  external_url?: string;
};

export type MobileActionResult = {
  ok?: boolean;
  redirect?: string;
  external_url?: string;
  result?: unknown;
};

type ApiResponse<T> = {
  data: T;
  status: number;
};

function apiUrl(path: string) {
  const baseUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    throw new Error('Set EXPO_PUBLIC_API_URL in mobile/.env before starting the app.');
  }
  return `${baseUrl}${path}`;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<ApiResponse<T>> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new Error('Could not reach the Smart Seva API. Check the API URL and connection.');
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      typeof body === 'object' &&
      body !== null &&
      'error' in body &&
      typeof body.error === 'string'
        ? body.error
        : `The API request failed (${response.status}).`;
    const error = new Error(message);
    Object.assign(error, { status: response.status });
    throw error;
  }
  if (typeof body !== 'object' || body === null) {
    throw new Error(
      'Smart Seva received a non-JSON response. Check that Render is running the mobile API with Start Command: gunicorn backend.app:app, then redeploy.',
    );
  }
  return { data: body as T, status: response.status };
}

function isAuthSession(value: unknown): value is AuthSession {
  if (typeof value !== 'object' || value === null) return false;
  const session = value as Partial<AuthSession>;
  return (
    typeof session.access_token === 'string' &&
    typeof session.refresh_token === 'string' &&
    session.access_token.length > 0 &&
    session.refresh_token.length > 0 &&
    (session.expires_in === null || typeof session.expires_in === 'number') &&
    (session.token_type === null || typeof session.token_type === 'string')
  );
}

function isUserProfile(value: unknown): value is UserProfile {
  if (typeof value !== 'object' || value === null) return false;
  const user = value as Partial<UserProfile>;
  return (
    typeof user.id === 'string' &&
    typeof user.name === 'string' &&
    typeof user.email === 'string' &&
    typeof user.role === 'string'
  );
}

export async function signIn(email: string, password: string): Promise<StoredSession> {
  const { data } = await request<{
    session: AuthSession;
    user: UserProfile;
  }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim(), password }),
  });
  if (!isAuthSession(data?.session)) {
    throw new Error(
      'The login API did not return a valid session. Check the Render API deployment and Supabase Auth settings.',
    );
  }
  if (!isUserProfile(data?.user)) {
    throw new Error(
      'The login API returned a session but no Smart Seva user profile. Check that the Supabase users table contains this account.',
    );
  }
  return { session: data.session, user: data.user };
}

export async function signUp(
  name: string,
  email: string,
  password: string,
  goalHours = 40,
): Promise<SignUpResult> {
  const { data } = await request<SignUpResult>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({
      name: name.trim(),
      email: email.trim(),
      password,
      goal_hours: goalHours,
    }),
  });
  if (
    !data ||
    !(data.session === null || isAuthSession(data.session)) ||
    !isUserProfile(data.user) ||
    typeof data.confirmation_required !== 'boolean'
  ) {
    throw new Error(
      'The signup API did not return a complete user profile. Check that Render is running gunicorn backend.app:app and that the Supabase users table is available.',
    );
  }
  return data;
}

async function getSessionValue(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(SESSION_KEY);
  }
  return SecureStore.getItemAsync(SESSION_KEY);
}

async function setSessionValue(value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.localStorage.setItem(SESSION_KEY, value);
    return;
  }
  await SecureStore.setItemAsync(SESSION_KEY, value);
}

async function removeSessionValue(): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.localStorage.removeItem(SESSION_KEY);
    return;
  }
  await SecureStore.deleteItemAsync(SESSION_KEY);
}

export async function saveSession(session: StoredSession) {
  await setSessionValue(JSON.stringify(session));
}

export async function readStoredSession(): Promise<StoredSession | null> {
  const saved = await getSessionValue();
  if (!saved) return null;
  try {
    const parsed: unknown = JSON.parse(saved);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'session' in parsed &&
      'user' in parsed &&
      isAuthSession(parsed.session) &&
      isUserProfile(parsed.user)
    ) {
      return { session: parsed.session, user: parsed.user };
    }
  } catch {
    await removeSessionValue();
    throw new Error('Saved sign-in data was invalid. Please sign in again.');
  }
  await removeSessionValue();
  return null;
}

export async function clearStoredSession() {
  await removeSessionValue();
}

async function refreshSession(current: StoredSession): Promise<StoredSession> {
  const { data } = await request<{ session: AuthSession }>('/api/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refresh_token: current.session.refresh_token }),
  });
  if (!isAuthSession(data?.session)) {
    throw new Error('The API returned an invalid refreshed session.');
  }
  return { ...current, session: data.session };
}

async function authenticatedRequest<T>(
  current: StoredSession,
  path: string,
  options: RequestInit = {},
): Promise<{ data: T; session: StoredSession }> {
  let activeSession = current;
  const send = () =>
    request<T>(path, {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${activeSession.session.access_token}`,
      },
    });
  let response: ApiResponse<T>;
  try {
    response = await send();
  } catch (reason) {
    if (!(reason instanceof Error) || !('status' in reason) || reason.status !== 401) {
      throw reason;
    }
    activeSession = await refreshSession(current);
    await saveSession(activeSession);
    response = await send();
  }
  await saveSession(activeSession);
  return { data: response.data, session: activeSession };
}

export async function loadSeva(
  current: StoredSession,
): Promise<{ opportunities: SevaOpportunity[]; session: StoredSession }> {
  const { data, session } = await authenticatedRequest<SevaOpportunity[]>(
    current,
    '/api/mobile/seva',
  );
  if (!Array.isArray(data)) {
    throw new Error('The API returned an invalid seva list.');
  }
  return { opportunities: data, session };
}

export async function submitSevaSignup(
  current: StoredSession,
  sevaId: number,
): Promise<{ signup: SevaSignup; session: StoredSession }> {
  const { data, session } = await authenticatedRequest<{ signup: SevaSignup }>(
    current,
    `/api/mobile/seva/${sevaId}/signup`,
    { method: 'POST' },
  );
  if (
    !data?.signup ||
    typeof data.signup.id !== 'number' ||
    data.signup.seva_id !== sevaId ||
    !['pending', 'waiting'].includes(data.signup.status)
  ) {
    throw new Error('The API returned an invalid seva signup.');
  }
  return { signup: data.signup, session };
}

export async function downloadCertificate(
  current: StoredSession,
  downloadPath: string,
): Promise<{ filename: string; content_base64: string; session: StoredSession }> {
  const match = downloadPath.match(/^\\/certificate\\/([A-Za-z0-9_-]+)\\/download$/);
  if (!match) throw new Error('This certificate download link is not valid.');
  const { data, session } = await authenticatedRequest<{
    filename: string;
    content_base64: string;
    content_type: string;
  }>(current, `/api/mobile/certificate/${encodeURIComponent(match[1])}/download`);
  if (
    data?.content_type !== 'application/pdf' ||
    typeof data.filename !== 'string' ||
    typeof data.content_base64 !== 'string' ||
    !data.content_base64.length
  ) {
    throw new Error('The certificate API returned an invalid PDF.');
  }
  return { filename: data.filename, content_base64: data.content_base64, session };
}

export async function loadLegacyPage(
  current: StoredSession,
  path: string,
  fields: Record<string, string | string[]> = {},
): Promise<{ page: MobilePage; session: StoredSession }> {
  const query = new URLSearchParams({ path });
  for (const [key, value] of Object.entries(fields)) {
    if (Array.isArray(value)) {
      for (const item of value) query.append(key, item);
    } else {
      query.set(key, value);
    }
  }
  const { data, session } = await authenticatedRequest<MobilePage>(
    current,
    `/api/mobile/page?${query.toString()}`,
  );
  if (
    !data ||
    (typeof data.path !== 'string' &&
      typeof data.redirect !== 'string' &&
      typeof data.external_url !== 'string') ||
    (!Array.isArray(data.content) &&
      typeof data.image_base64 !== 'string' &&
      typeof data.redirect !== 'string' &&
      typeof data.external_url !== 'string')
  ) {
    throw new Error('The API returned an invalid mobile page.');
  }
  return { page: data, session };
}

export async function submitLegacyAction(
  current: StoredSession,
  action: string,
  fields: Record<string, string | string[]> = {},
): Promise<{ result: MobileActionResult; session: StoredSession }> {
  const { data, session } = await authenticatedRequest<MobileActionResult>(
    current,
    '/api/mobile/action',
    {
      method: 'POST',
      body: JSON.stringify({ action, fields }),
    },
  );
  if (!data || (data.ok !== undefined && typeof data.ok !== 'boolean')) {
    throw new Error('The API returned an invalid action response.');
  }
  return { result: data, session };
}
