import { NextResponse } from 'next/server';
import { getServerSession, type NextAuthOptions } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';

export interface AuthenticatedUser {
  email: string;
  name: string;
}

export type AuthCheckResult =
  | { status: 'authenticated'; user: AuthenticatedUser }
  | { status: 'unauthenticated' }
  | { status: 'forbidden'; email: string };

export function parseAllowedEmails(raw: string | undefined = process.env.ALLOWED_EMAILS): Set<string> {
  if (!raw) return new Set();
  const emails = raw
    .split(/[,;\n\r]+/)
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0 && entry.includes('@'));
  return new Set(emails);
}

export function isEmailAllowed(
  email: string | null | undefined,
  allowedRaw: string | undefined = process.env.ALLOWED_EMAILS
): boolean {
  if (!email) return false;
  const allowed = parseAllowedEmails(allowedRaw);
  if (allowed.size === 0) return false;
  return allowed.has(email.trim().toLowerCase());
}

/**
 * Local development bypass so UI and automated checks can exercise signed-in flows
 * without real Google credentials. Never active in production builds.
 */
export function getDevBypassUser(
  env: Record<string, string | undefined> = process.env
): AuthenticatedUser | null {
  if (env.NODE_ENV === 'production') {
    return null;
  }
  const email = env.DEV_AUTH_BYPASS_EMAIL?.trim().toLowerCase();
  if (!email) {
    return null;
  }
  return {
    email,
    name: env.DEV_AUTH_BYPASS_NAME?.trim() || email.split('@')[0] || 'Dev User',
  };
}

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
    }),
  ],
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  pages: {
    signIn: '/',
    error: '/',
  },
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider !== 'google') return false;
      const googleProfile = profile as { email?: string; email_verified?: boolean } | undefined;
      if (!googleProfile?.email_verified || !googleProfile.email) {
        return false;
      }
      return isEmailAllowed(googleProfile.email);
    },
    async jwt({ token, profile }) {
      if (profile?.email) {
        token.email = profile.email.trim().toLowerCase();
      }
      if (profile?.name) {
        token.name = profile.name;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        if (typeof token.email === 'string') {
          session.user.email = token.email;
        }
        if (typeof token.name === 'string') {
          session.user.name = token.name;
        }
      }
      return session;
    },
  },
};

export async function getAuthenticatedUser(): Promise<AuthCheckResult> {
  const devUser = getDevBypassUser();
  if (devUser) {
    return { status: 'authenticated', user: devUser };
  }

  const session = await getServerSession(authOptions);
  const email = session?.user?.email?.trim().toLowerCase();
  if (!email) {
    return { status: 'unauthenticated' };
  }

  // Re-check allow-list on every request so removing a Gmail takes effect immediately on redeploy
  if (!isEmailAllowed(email)) {
    return { status: 'forbidden', email };
  }

  return {
    status: 'authenticated',
    user: {
      email,
      name: session?.user?.name?.trim() || email,
    },
  };
}

export async function requireAllowedUser(): Promise<
  { ok: true; user: AuthenticatedUser } | { ok: false; response: NextResponse }
> {
  const result = await getAuthenticatedUser();
  if (result.status === 'authenticated') {
    return { ok: true, user: result.user };
  }
  if (result.status === 'forbidden') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Your Google account is not on the household allow-list.', code: 'FORBIDDEN' },
        { status: 403 }
      ),
    };
  }
  return {
    ok: false,
    response: NextResponse.json(
      { error: 'Please sign in to use FridgeKeeper.', code: 'UNAUTHORIZED' },
      { status: 401 }
    ),
  };
}
