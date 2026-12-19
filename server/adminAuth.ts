import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { fromNodeHeaders } from "better-auth/node";
import { username } from "better-auth/plugins";
import { timingSafeEqual } from "node:crypto";
import type { Request } from "express";
import { authAccounts, authSessions, authUsers, authVerifications } from "../drizzle/schema";
import { getDb } from "./db";

const PREVIEW_URL = "https://8328-ilu7oglpxwc2s938ezlol-87691772.us5.manus.computer";
const ADMIN_NAMES = [
  { username: "frank", name: "Frank Marquez", email: "frank@turnos.invalid" },
  { username: "carolina", name: "Carolina", email: "carolina@turnos.invalid" },
] as const;

function buildAuth(db: NonNullable<Awaited<ReturnType<typeof getDb>>>) {
  const baseUrl = process.env.BETTER_AUTH_URL || PREVIEW_URL;
  const baseHost = new URL(baseUrl).host;
  return betterAuth({
    appName: "Registro de turnos",
    baseURL: {
      allowedHosts: [baseHost, "localhost:3000"],
      fallback: baseUrl,
      protocol: "https",
    },
    basePath: "/api/auth",
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, {
      provider: "mysql",
      schema: {
        user: authUsers,
        session: authSessions,
        account: authAccounts,
        verification: authVerifications,
      },
    }),
    emailAndPassword: {
      enabled: true,
      autoSignIn: false,
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    plugins: [username({ minUsernameLength: 4, maxUsernameLength: 32 })],
    advanced: {
      trustedProxyHeaders: true,
      defaultCookieAttributes: { sameSite: "none", secure: true },
    },
    trustedOrigins: [baseUrl],
  });
}

type AuthInstance = ReturnType<typeof buildAuth>;
let authPromise: Promise<AuthInstance> | undefined;

export async function getAuth(): Promise<AuthInstance> {
  if (!authPromise) {
    authPromise = (async () => {
      if (!process.env.BETTER_AUTH_SECRET || process.env.BETTER_AUTH_SECRET.length < 32) {
        throw new Error("BETTER_AUTH_SECRET is not configured");
      }
      const db = await getDb();
      if (!db) throw new Error("Database is not available");
      return buildAuth(db);
    })();
  }
  return await authPromise;
}

export type AdminIdentity = { id: string; name: string; username: "frank" | "carolina"; email: null; role: "admin" };

export async function getAdminFromRequest(req: Request): Promise<AdminIdentity | null> {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!session) return null;
  const usernameValue = (session.user as typeof session.user & { username?: string }).username;
  if (usernameValue !== "frank" && usernameValue !== "carolina") return null;
  return { id: session.user.id, name: session.user.name, username: usernameValue, email: null, role: "admin" };
}

export async function getAdminSetupStatus(): Promise<{ configured: boolean }> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select({ username: authUsers.username }).from(authUsers);
  return { configured: ADMIN_NAMES.every(admin => rows.some(row => row.username === admin.username)) };
}

function safeSecretMatch(candidate: string, expected: string): boolean {
  const provided = Buffer.from(candidate, "utf8");
  const stored = Buffer.from(expected, "utf8");
  return provided.length === stored.length && timingSafeEqual(provided, stored);
}

export async function initializeAdminAccounts(input: { setupKey: string; frankPassword: string; carolinaPassword: string }): Promise<{ configured: true }> {
  const expectedKey = process.env.TURNOS_ADMIN_SETUP_KEY;
  if (!expectedKey || !safeSecretMatch(input.setupKey, expectedKey)) throw new Error("La clave de activación no es correcta.");
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const existing = await db.select({ username: authUsers.username }).from(authUsers);
  const unexpected = existing.some(row => !row.username || !ADMIN_NAMES.some(admin => admin.username === row.username));
  if (unexpected) throw new Error("Hay cuentas no autorizadas en la configuración inicial.");
  const auth = await getAuth();
  const passwords = { frank: input.frankPassword, carolina: input.carolinaPassword };
  for (const admin of ADMIN_NAMES) {
    if (existing.some(row => row.username === admin.username)) continue;
    await auth.api.signUpEmail({
      body: { name: admin.name, email: admin.email, username: admin.username, password: passwords[admin.username] },
    });
  }
  const result = await getAdminSetupStatus();
  if (!result.configured) throw new Error("No se pudieron activar ambas cuentas. Conserva la clave de activación y vuelve a intentarlo.");
  return { configured: true };
}

export function isPublicAuthSignup(method: string, path: string): boolean {
  return method.toUpperCase() === "POST" && (path === "/sign-up" || path.startsWith("/sign-up/"));
}
