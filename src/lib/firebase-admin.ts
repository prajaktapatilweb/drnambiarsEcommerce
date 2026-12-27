import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type DecodedIdToken } from "firebase-admin/auth";
import { getServerAuthEnv } from "./env";
import type { AuthProvider } from "@/models/User";

const FIREBASE_ADMIN_APP_NAME = "dr-nambiar-admin";

let cachedAdminApp: App | null = null;

function getFirebaseAdminApp(): App {
  if (cachedAdminApp) {
    return cachedAdminApp;
  }

  const existing = getApps().find((app) => app.name === FIREBASE_ADMIN_APP_NAME);
  if (existing) {
    cachedAdminApp = existing;
    return existing;
  }

  const env = getServerAuthEnv();
  const privateKey = env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n");

  cachedAdminApp = initializeApp(
    {
      credential: cert({
        projectId: env.FIREBASE_PROJECT_ID,
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
        privateKey,
      }),
      projectId: env.FIREBASE_PROJECT_ID,
    },
    FIREBASE_ADMIN_APP_NAME
  );

  return cachedAdminApp;
}

export interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  provider: AuthProvider;
  rawToken: DecodedIdToken;
}

export class UnsupportedAuthProviderError extends Error {
  constructor(provider: string) {
    super(`Unsupported sign-in provider: ${provider}`);
    this.name = "UnsupportedAuthProviderError";
  }
}

function mapSignInProvider(signInProvider: string | undefined): AuthProvider {
  if (signInProvider === "google.com") {
    return "google";
  }
  if (signInProvider === "password") {
    return "password";
  }
  // Explicitly disallow phone OTP, emailLink, anonymous, and unknown providers.
  throw new UnsupportedAuthProviderError(signInProvider ?? "unknown");
}

/**
 * Verifies a Firebase ID token on the server using firebase-admin.
 * Checks token revocation status in Firebase and maps only permitted providers.
 */
export async function verifyFirebaseIdToken(
  idToken: string
): Promise<VerifiedFirebaseIdentity> {
  const auth = getAuth(getFirebaseAdminApp());
  const decoded = await auth.verifyIdToken(idToken, true);

  const provider = mapSignInProvider(decoded.firebase?.sign_in_provider);
  const email = (decoded.email ?? "").trim().toLowerCase();
  const name =
    typeof decoded.name === "string" ? decoded.name.trim().slice(0, 120) : "";

  return {
    uid: decoded.uid,
    email,
    emailVerified: Boolean(decoded.email_verified),
    name,
    provider,
    rawToken: decoded,
  };
}
