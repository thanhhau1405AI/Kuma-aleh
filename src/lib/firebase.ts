import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const GOOGLE_DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope(GOOGLE_DRIVE_FILE_SCOPE);
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Strict in-memory-only Google Drive OAuth access token cache (never persisted to storage)
let cachedDriveAccessToken: string | null = null;
let cachedDriveTokenExpiresAt = 0;
const driveConnectionListeners = new Set<(connected: boolean) => void>();

function notifyDriveConnectionListeners() {
  const connected = isDriveConnected();
  driveConnectionListeners.forEach((listener) => {
    try {
      listener(connected);
    } catch {
      // Ignore individual subscriber errors
    }
  });
}

export function setDriveAccessToken(token: string | null) {
  if (token) {
    cachedDriveAccessToken = token;
    // Google OAuth access tokens typically last 60 minutes; refresh proactively after 50 minutes
    cachedDriveTokenExpiresAt = Date.now() + 50 * 60 * 1000;
  } else {
    cachedDriveAccessToken = null;
    cachedDriveTokenExpiresAt = 0;
  }
  notifyDriveConnectionListeners();
}

export function clearDriveAccessToken() {
  setDriveAccessToken(null);
}

export function getDriveAccessToken(): string | null {
  if (!cachedDriveAccessToken) return null;
  if (Date.now() >= cachedDriveTokenExpiresAt) {
    cachedDriveAccessToken = null;
    cachedDriveTokenExpiresAt = 0;
    notifyDriveConnectionListeners();
    return null;
  }
  return cachedDriveAccessToken;
}

export function isDriveConnected(): boolean {
  return Boolean(cachedDriveAccessToken && Date.now() < cachedDriveTokenExpiresAt);
}

export function subscribeDriveConnection(listener: (connected: boolean) => void): () => void {
  driveConnectionListeners.add(listener);
  return () => {
    driveConnectionListeners.delete(listener);
  };
}

onAuthStateChanged(auth, (user) => {
  if (!user) {
    clearDriveAccessToken();
  }
});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function signInWithGoogle(rememberMe: boolean) {
  await setPersistence(
    auth,
    rememberMe ? browserLocalPersistence : browserSessionPersistence
  );
  localStorage.setItem('kumo_remember_me', rememberMe ? '1' : '0');
  const result = await signInWithPopup(auth, googleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken) {
    setDriveAccessToken(credential.accessToken);
  }
  return result;
}

/**
 * User-triggered reconnection to grant/refresh the in-memory Google Drive access token
 * (used after page reload or token expiry while Firebase Auth remains signed in).
 */
export async function connectGoogleDrive(): Promise<string> {
  const existing = getDriveAccessToken();
  if (existing) return existing;

  const driveProvider = new GoogleAuthProvider();
  driveProvider.addScope(GOOGLE_DRIVE_FILE_SCOPE);
  const params: Record<string, string> = {
    prompt: 'consent',
  };
  if (auth.currentUser?.email) {
    params.login_hint = auth.currentUser.email;
  }
  driveProvider.setCustomParameters(params);

  const result = await signInWithPopup(auth, driveProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken;
  if (!token) {
    throw new Error('Chưa nhận được quyền truy cập Google Drive. Vui lòng thử lại và chấp nhận quyền lưu tệp.');
  }
  setDriveAccessToken(token);
  return token;
}

export async function signOutUser() {
  clearDriveAccessToken();
  return signOut(auth);
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
