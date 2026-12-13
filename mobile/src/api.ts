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
  return { data: body as T, status: response.status };
}

function isAuthSession(value: unknown): value is AuthSession {
  if (typeof value !== 'object' || value === null) return false;
  const session = value as Partial<AuthSession>;
  return (
    typeof session.access_token === 'string' &&
    typeof session.refresh_token === 'string' &&
    session.access_token.length > 0 &&
    session.refresh_token.length > 0
  );
}

export async function signIn(email: string, password: string): Promise<StoredSession> {
  const { data } = await request<{ session: AuthSession; user: UserProfile }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ email: email.trim(), password }),
    },
  );
  if (!isAuthSession(data.session) || !data.user?.id) {
    throw new Error('The API returned an invalid sign-in response.');
  }
  return { session: data.session, user: data.user };
}

export async function saveSession(session: StoredSession) {
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
}

export async function readStoredSession(): Promise<StoredSession | null> {
  const saved = await SecureStore.getItemAsync(SESSION_KEY);
  if (!saved) return null;
  try {
    const parsed: unknown = JSON.parse(saved);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'session' in parsed &&
      'user' in parsed &&
      isAuthSession(parsed.session) &&
      typeof parsed.user === 'object' &&
      parsed.user !== null &&
      'id' in parsed.user &&
      typeof parsed.user.id === 'string'
    ) {
      return parsed as StoredSession;
    }
  } catch {
    await SecureStore.deleteItemAsync(SESSION_KEY);
    throw new Error('Saved sign-in data was invalid. Please sign in again.');
  }
  await SecureStore.deleteItemAsync(SESSION_KEY);
  return null;
}

export async function clearStoredSession() {
  await SecureStore.deleteItemAsync(SESSION_KEY);
}

async function refreshSession(current: StoredSession): Promise<StoredSession> {
  const { data } = await request<{ session: AuthSession }>('/api/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refresh_token: current.session.refresh_token }),
  });
  if (!isAuthSession(data.session)) {
    throw new Error('The API returned an invalid refreshed session.');
  }
  return { ...current, session: data.session };
}

export async function loadSeva(
  current: StoredSession,
): Promise<{ opportunities: SevaOpportunity[]; session: StoredSession }> {
  let activeSession = current;
  let response: ApiResponse<SevaOpportunity[]>;
  try {
    response = await request<SevaOpportunity[]>('/api/seva', {
      headers: { Authorization: `Bearer ${activeSession.session.access_token}` },
    });
  } catch (reason) {
    if (!(reason instanceof Error) || !('status' in reason) || reason.status !== 401) {
      throw reason;
    }
    activeSession = await refreshSession(current);
    await saveSession(activeSession);
    response = await request<SevaOpportunity[]>('/api/seva', {
      headers: { Authorization: `Bearer ${activeSession.session.access_token}` },
    });
  }
  if (!Array.isArray(response.data)) {
    throw new Error('The API returned an invalid seva list.');
  }
  await saveSession(activeSession);
  return { opportunities: response.data, session: activeSession };
}
