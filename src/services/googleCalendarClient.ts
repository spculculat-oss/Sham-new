import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
] as const;

let firebaseApp: FirebaseApp | null = null;

function getFirebaseApp(): FirebaseApp {
  if (firebaseApp) return firebaseApp;
  firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  return firebaseApp;
}

const app = getFirebaseApp();
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

// In-memory token cache only (never persisted to browser storage).
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export interface GoogleCalendarEventResult {
  id: string;
  htmlLink?: string;
  summary: string;
  status?: string;
}

export class GoogleCalendarAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GoogleCalendarAuthError';
  }
}

export const initGoogleCalendarAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void,
): (() => void) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.(null);
    }
  });
};

export const googleCalendarSignIn = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new GoogleCalendarAuthError('No Google Calendar access token returned.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const googleCalendarSignOut = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};

export const getGoogleCalendarAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const getCurrentGoogleCalendarUser = (): User | null => {
  return auth.currentUser;
};

export const createGoogleCalendarMacerationEvent = async (params: {
  summary: string;
  description: string;
  completionDateIso: string;
  startHourLocal?: string;
  popupReminderMinutes?: number;
  emailReminderMinutes?: number;
}): Promise<GoogleCalendarEventResult> => {
  const token = cachedAccessToken;
  if (!token) {
    throw new GoogleCalendarAuthError('Google Calendar sign-in required.');
  }

  const timeZone =
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const startTime = params.startHourLocal || '09:00:00';
  const [hh, mm] = startTime.split(':').map((n) => parseInt(n, 10) || 0);
  const endHour = String((hh + 1) % 24).padStart(2, '0');
  const endMin = String(mm).padStart(2, '0');

  const eventPayload = {
    summary: params.summary,
    description: params.description,
    start: {
      dateTime: `${params.completionDateIso}T${startTime}`,
      timeZone,
    },
    end: {
      dateTime: `${params.completionDateIso}T${endHour}:${endMin}:00`,
      timeZone,
    },
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'popup', minutes: params.popupReminderMinutes ?? 30 },
        { method: 'email', minutes: params.emailReminderMinutes ?? 720 },
      ],
    },
  };

  const response = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(eventPayload),
    },
  );

  if (response.status === 401 || response.status === 403) {
    cachedAccessToken = null;
    throw new GoogleCalendarAuthError(
      'Google Calendar authorization expired or insufficient permissions.',
    );
  }

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    const msg =
      typeof errBody?.error?.message === 'string'
        ? errBody.error.message
        : `Google Calendar API error (${response.status})`;
    throw new Error(msg);
  }

  const data = (await response.json()) as GoogleCalendarEventResult;
  return data;
};
