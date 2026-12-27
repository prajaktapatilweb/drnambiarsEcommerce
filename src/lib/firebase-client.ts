"use client";

import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
  signOut,
  type Auth,
  type User as FirebaseUser,
  type UserCredential,
} from "firebase/auth";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
};

/**
 * Returns true when public Firebase client env vars are configured.
 * These keys are non-secret identifiers restricted to allowed origins in Firebase Console.
 */
export function isFirebaseClientConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId
  );
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;

/**
 * Lazily returns the initialized Firebase Auth client instance.
 * Only supports Google Sign-In and Email + Password (no phone OTP or email-link login).
 */
export function getFirebaseAuthClient(): Auth {
  if (!isFirebaseClientConfigured()) {
    throw new Error(
      "Firebase client authentication is not configured. Set NEXT_PUBLIC_FIREBASE_API_KEY, NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, and NEXT_PUBLIC_FIREBASE_PROJECT_ID."
    );
  }

  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }

  if (!cachedAuth) {
    cachedAuth = getAuth(cachedApp);
  }

  return cachedAuth;
}

export async function signInWithGoogle(): Promise<UserCredential> {
  const auth = getFirebaseAuthClient();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return signInWithPopup(auth, provider);
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<UserCredential> {
  const auth = getFirebaseAuthClient();
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<UserCredential> {
  const auth = getFirebaseAuthClient();
  const credential = await createUserWithEmailAndPassword(
    auth,
    email.trim(),
    password
  );

  const trimmedName = displayName.trim();
  if (trimmedName.length > 0) {
    await updateProfile(credential.user, { displayName: trimmedName });
  }

  await sendEmailVerification(credential.user);
  return credential;
}

export async function resendVerificationEmail(
  user?: FirebaseUser | null
): Promise<void> {
  const auth = getFirebaseAuthClient();
  const target = user ?? auth.currentUser;
  if (!target) {
    throw new Error("No signed-in user available to send verification email.");
  }
  await sendEmailVerification(target);
}

export async function signOutFirebaseClient(): Promise<void> {
  if (!isFirebaseClientConfigured()) {
    return;
  }
  const auth = getFirebaseAuthClient();
  await signOut(auth);
}
