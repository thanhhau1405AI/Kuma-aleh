import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// Standard Firebase Google Sign-In only (basic profile + email — zero Google Workspace scopes)
function createGoogleProvider(forceAccountSelect = false): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  if (forceAccountSelect) {
    provider.setCustomParameters({ prompt: 'select_account' });
  }
  return provider;
}

export const googleProvider = createGoogleProvider(false);

export function isRunningInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export async function applyAuthPersistence(rememberMe: boolean): Promise<void> {
  try {
    localStorage.setItem('kumo_remember_me', rememberMe ? '1' : '0');
    await setPersistence(
      auth,
      rememberMe ? browserLocalPersistence : browserSessionPersistence
    );
  } catch {
    // Ignore storage restriction errors in private browsing
  }
}

// Configure persistence eagerly on load so clicking Sign-In invokes popup synchronously (fixes iOS Safari popup blocking)
const initialRememberMe =
  typeof window !== 'undefined' ? localStorage.getItem('kumo_remember_me') !== '0' : true;
void setPersistence(
  auth,
  initialRememberMe ? browserLocalPersistence : browserSessionPersistence
).catch(() => {});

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

export async function signInWithGoogle(
  rememberMe: boolean,
  options?: { forceAccountSelect?: boolean }
) {
  // Store preference without awaiting before signInWithPopup so iOS Safari keeps the user gesture intact
  localStorage.setItem('kumo_remember_me', rememberMe ? '1' : '0');
  const provider = createGoogleProvider(Boolean(options?.forceAccountSelect));

  try {
    return await signInWithPopup(auth, provider);
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    // On standalone mobile / iPhone Safari (outside iframe), gracefully fall back to full-page redirect if popup is blocked
    if (
      !isRunningInIframe() &&
      (code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment')
    ) {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  }
}

export async function signInWithGoogleRedirect(
  rememberMe: boolean,
  options?: { forceAccountSelect?: boolean }
) {
  await applyAuthPersistence(rememberMe);
  const provider = createGoogleProvider(Boolean(options?.forceAccountSelect));
  return signInWithRedirect(auth, provider);
}

export async function checkGoogleRedirectResult() {
  return getRedirectResult(auth);
}

export async function registerWithEmailPassword(
  displayName: string,
  email: string,
  password: string,
  rememberMe: boolean
) {
  const cleanName = displayName.trim().slice(0, 80);
  const cleanEmail = email.trim();
  await applyAuthPersistence(rememberMe);
  try {
    if (cleanName) {
      sessionStorage.setItem('kumo_pending_display_name', cleanName);
    }
  } catch {
    // Ignore storage errors
  }

  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  if (cleanName) {
    await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
  }
  return cred;
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
  rememberMe: boolean
) {
  await applyAuthPersistence(rememberMe);
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function resetPasswordByEmail(email: string) {
  return sendPasswordResetEmail(auth, email.trim());
}

export async function signOutUser() {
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
