import { createSign } from "node:crypto";
import {
  getApps,
  initializeApp,
  type App,
  type Credential,
  type GoogleOAuthAccessToken,
} from "firebase-admin/app";
import { getAuth, type DecodedIdToken } from "firebase-admin/auth";
import { getServerAuthEnv } from "./env";
import type { AuthProvider } from "@/models/User";

const FIREBASE_ADMIN_APP_NAME = "dr-nambiar-admin";
const GOOGLE_OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";
const FIREBASE_ADMIN_SCOPES = [
  "https://www.googleapis.com/auth/cloud-platform",
  "https://www.googleapis.com/auth/identitytoolkit",
  "https://www.googleapis.com/auth/userinfo.email",
].join(" ");
const TOKEN_EXPIRY_BUFFER_MS = 60_000;
const TOKEN_FETCH_TIMEOUT_MS = 5_000;

interface CachedAccessToken {
  token: GoogleOAuthAccessToken;
  expiresAtMs: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

/**
 * Minimal Credential implementation using Node.js built-in crypto (RS256 JWT assertion)
 * so we avoid firebase-admin `cert()` triggering google-auth-library's deprecated `fromJSON()`.
 */
class ServiceAccountJwtCredential implements Credential {
  private readonly clientEmail: string;
  private readonly privateKey: string;
  private cached: CachedAccessToken | null = null;
  private inFlight: Promise<GoogleOAuthAccessToken> | null = null;

  constructor(clientEmail: string, privateKey: string) {
    this.clientEmail = clientEmail;
    this.privateKey = privateKey;
  }

  async getAccessToken(): Promise<GoogleOAuthAccessToken> {
    if (this.cached && Date.now() < this.cached.expiresAtMs) {
      return this.cached.token;
    }

    if (this.inFlight) {
      return this.inFlight;
    }

    this.inFlight = this.fetchAccessToken().finally(() => {
      this.inFlight = null;
    });

    return this.inFlight;
  }

  private async fetchAccessToken(): Promise<GoogleOAuthAccessToken> {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const payload = base64UrlEncode(
      JSON.stringify({
        iss: this.clientEmail,
        scope: FIREBASE_ADMIN_SCOPES,
        aud: GOOGLE_OAUTH_TOKEN_URL,
        iat: nowSeconds,
        exp: nowSeconds + 3600,
      })
    );
    const signingInput = `${header}.${payload}`;
    const signer = createSign("RSA-SHA256");
    signer.update(signingInput);
    signer.end();
    const signature = base64UrlEncode(signer.sign(this.privateKey));
    const assertion = `${signingInput}.${signature}`;

    const response = await fetch(GOOGLE_OAUTH_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
      signal: AbortSignal.timeout(TOKEN_FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(
        `Failed to fetch Google OAuth2 access token (status ${response.status}).`
      );
    }

    const data = (await response.json()) as {
      access_token?: unknown;
      expires_in?: unknown;
    };

    if (
      typeof data.access_token !== "string" ||
      typeof data.expires_in !== "number"
    ) {
      throw new Error("Invalid Google OAuth2 token response payload.");
    }

    const token: GoogleOAuthAccessToken = {
      access_token: data.access_token,
      expires_in: data.expires_in,
    };

    this.cached = {
      token,
      expiresAtMs: Date.now() + data.expires_in * 1000 - TOKEN_EXPIRY_BUFFER_MS,
    };

    return token;
  }
}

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
      credential: new ServiceAccountJwtCredential(
        env.FIREBASE_CLIENT_EMAIL,
        privateKey
      ),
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
