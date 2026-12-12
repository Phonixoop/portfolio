import { PrismaAdapter } from "@auth/prisma-adapter";
import { createHash, timingSafeEqual } from "node:crypto";
import { type DefaultSession, type NextAuthConfig } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import DiscordProvider from "next-auth/providers/discord";

import { db } from "~/server/db";

/**
 * Module augmentation for `next-auth` types. Allows us to add custom properties to the `session`
 * object and keep type safety.
 *
 * @see https://next-auth.js.org/getting-started/typescript#module-augmentation
 */
declare module "next-auth" {
  interface Session extends DefaultSession {
    user: {
      id: string;
      // ...other properties
      // role: UserRole;
    } & DefaultSession["user"];
  }

  // interface User {
  //   // ...other properties
  //   // role: UserRole;
  // }
}

/**
 * Options for NextAuth.js used to configure adapters, providers, callbacks, etc.
 *
 * @see https://next-auth.js.org/configuration/options
 */
/** Stable id for the single env-configured account (it is not a Prisma row). */
export const LOCAL_USER_ID = "local-owner";

/**
 * Constant-time string compare. Hashing both sides first means the comparison
 * always runs over the same number of bytes, so neither content nor length
 * leaks through timing.
 */
function safeEqual(a: string, b: string) {
  const left = createHash("sha256").update(a).digest();
  const right = createHash("sha256").update(b).digest();
  return timingSafeEqual(left, right);
}

/**
 * The credentials account comes from the environment so the password is never
 * committed. Both variables must be set; missing either disables the provider
 * rather than falling back to a default password.
 */
function checkCredentials(username: unknown, password: unknown) {
  const expectedUser = process.env.AUTH_USERNAME;
  const expectedPass = process.env.AUTH_PASSWORD;
  if (!expectedUser || !expectedPass) return null;
  if (typeof username !== "string" || typeof password !== "string") return null;

  // Evaluate both comparisons before branching, so a wrong username takes the
  // same path (and roughly the same time) as a wrong password.
  const userOk = safeEqual(username, expectedUser);
  const passOk = safeEqual(password, expectedPass);
  if (!userOk || !passOk) return null;

  return {
    id: LOCAL_USER_ID,
    name: expectedUser,
    email: null,
    image: null,
  };
}

export const authConfig = {
  providers: [
    CredentialsProvider({
      name: "Password",
      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      authorize: (credentials) =>
        checkCredentials(credentials?.username, credentials?.password),
    }),
    DiscordProvider,
    /**
     * ...add more providers here.
     *
     * Most other providers require a bit more work than the Discord provider. For example, the
     * GitHub provider requires you to add the `refresh_token_expires_in` field to the Account
     * model. Refer to the NextAuth.js docs for the provider you want to use. Example:
     *
     * @see https://next-auth.js.org/providers/github
     */
  ],
  adapter: PrismaAdapter(db),
  // Credentials sign-in only works with JWT sessions: there is no persisted
  // user row to hang a database session off. The adapter stays for OAuth.
  session: { strategy: "jwt" },
  callbacks: {
    // With JWT sessions there is no `user` argument, so carry the id on the
    // token and copy it onto the session. OAuth sign-ins arrive with `user`
    // on the first pass, which seeds the token.
    jwt: ({ token, user }) => {
      if (user?.id) token.id = user.id;
      return token;
    },
    session: ({ session, token }) => ({
      ...session,
      user: {
        ...session.user,
        id: (token.id as string | undefined) ?? token.sub ?? LOCAL_USER_ID,
      },
    }),
  },
} satisfies NextAuthConfig;
