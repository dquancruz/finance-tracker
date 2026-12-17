import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { headers } from "next/headers";
import { isApiAuthResponse } from "./api-auth-response";
import { assertProductionAuthSecret } from "./auth-secret";
import { forwardedClientHeaders } from "./forwarded-client";
import { exchangeGoogleToken, googleSignInFailure } from "./google-exchange";

assertProductionAuthSecret(
  process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET,
  process.env.NODE_ENV,
);

// Extend next-auth types to carry the API access token.
// JWT augmentation lives here because next-auth/jwt sub-path is not
// resolvable in NextAuth v5 beta without a custom module resolver.
declare module "next-auth" {
  interface Session {
    accessToken?: string;
  }
  interface User {
    accessToken?: string;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        if (!credentials?.email || !credentials?.password) return null;

        try {
          const res = await fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/auth/login`,
            {
              method: "POST",
              headers: {
                ...forwardedClientHeaders(request.headers),
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                email: credentials.email,
                password: credentials.password,
              }),
              cache: "no-store",
            },
          );

          if (!res.ok) return null;

          const data: unknown = await res.json();
          return isApiAuthResponse(data) ? data.user : null;
        } catch {
          return null;
        }
      },
    }),
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? [
          Google({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          }),
        ]
      : []),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider !== "google") return true;
      if (!account.id_token) return false;

      try {
        const data = await exchangeGoogleToken(
          account.id_token,
          forwardedClientHeaders(await headers()),
        );
        if (!isApiAuthResponse(data)) return false;
        user.id = data.user.id;
        user.accessToken = data.user.accessToken;
        return true;
      } catch (error) {
        return googleSignInFailure(error);
      }
    },
    async jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      if (typeof user?.accessToken === "string") {
        token["accessToken"] = user.accessToken;
      }
      return token;
    },
    async session({ session, token }) {
      if (typeof token.sub === "string" && token.sub.length > 0) {
        session.user.id = token.sub;
      }
      const accessToken = token["accessToken"];
      if (typeof accessToken === "string") {
        // Client-readable until a BFF can proxy API/WebSocket calls.
        // Nonce CSP shrinks XSS blast radius; it does not remove this token.
        session.accessToken = accessToken;
      }
      return session;
    },
  },
  pages: { signIn: "/login" },
});
