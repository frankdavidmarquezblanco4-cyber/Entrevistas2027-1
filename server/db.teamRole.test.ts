import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import fs from "node:fs";

const query = vi.hoisted(() => ({
  values: vi.fn(),
  conflict: vi.fn(),
  insertDirect: vi.fn(),
  set: vi.fn(),
  where: vi.fn(),
}));
vi.mock("@neondatabase/serverless", () => ({ neon: () => ({}) }));
vi.mock("drizzle-orm/neon-http", () => ({ drizzle: () => ({
  insert: () => ({
    values: (value: any) => {
      query.values(value);
      return {
        onConflictDoUpdate: (arg: any) => query.conflict(arg),
        then: (resolve: any, reject: any) => Promise.resolve().then(() => query.insertDirect(value)).then(resolve, reject),
      };
    },
  }),
  update: () => ({ set: (value: any) => { query.set(value); return { where: query.where }; } }),
}) }));

let db: typeof import("./db");
beforeEach(async () => {
  vi.resetModules(); vi.clearAllMocks();
  // Mock driver never opens a socket; this is not a database migration test.
  vi.stubEnv("DATABASE_URL", "postgresql://mock:mock@mock.invalid/mock");
  vi.stubEnv("OWNER_OPEN_ID", "site-owner");
  query.where.mockResolvedValue({ rowCount: 1 });
  db = await import("./db");
});
afterEach(() => vi.unstubAllEnvs());

describe("nullable team role persistence", () => {
  it.each([undefined, null, "member", "admin", "owner"])("upsert role %s obeys undefined-preserve/null-clear", async teamRole => {
    await db.upsertUser({ openId: "test-user", teamRole });
    const values = query.values.mock.calls[0][0];
    const update = query.conflict.mock.calls[0][0].set;
    if (teamRole === undefined) {
      expect(values).not.toHaveProperty("teamRole");
      expect(update).not.toHaveProperty("teamRole");
    } else {
      expect(values.teamRole).toBe(teamRole);
      expect(update.teamRole).toBe(teamRole);
    }
  });

  it("retains site-admin and lastSignedIn semantics independent of teamRole", async () => {
    const date = new Date("2026-01-01T00:00:00Z");
    await db.upsertUser({ openId: "site-owner", teamRole: "member", lastSignedIn: date });
    expect(query.conflict.mock.calls[0][0].set).toMatchObject({ role: "admin", teamRole: "member", lastSignedIn: date });
  });

  it("createUserIfAbsent inserts without onConflictDoUpdate, handles 23505 cleanly, and rethrows other errors", async () => {
    const created = await db.createUserIfAbsent({ openId: "site-owner", teamRole: "owner", name: "Alice" });
    expect(created).toEqual({ inserted: true });
    expect(query.conflict).not.toHaveBeenCalled();
    expect(query.insertDirect).toHaveBeenCalledWith(expect.objectContaining({
      openId: "site-owner",
      role: "admin",
      teamRole: "owner",
    }));

    query.insertDirect.mockRejectedValueOnce({ code: "23505" });
    expect(await db.createUserIfAbsent({ openId: "site-owner", teamRole: "member" })).toEqual({ inserted: false });

    query.insertDirect.mockRejectedValueOnce({ message: "Failed query", cause: { code: "23505" } });
    expect(await db.createUserIfAbsent({ openId: "site-owner", teamRole: "member" })).toEqual({ inserted: false });

    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    query.insertDirect.mockRejectedValueOnce({ message: "Failed query", cause: { code: "22P02" } });
    await expect(db.createUserIfAbsent({ openId: "site-owner", teamRole: "member" })).rejects.toMatchObject({ cause: { code: "22P02" } });
    log.mockRestore();
  });

  it("write failure logs emit whitelisted driver codes without leaking SQL params or email", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const leakedEmail = "sensitive-user@example.test";

    query.conflict.mockRejectedValueOnce(Object.assign(
      new Error(`Failed query: insert into users (email) values (?)\nparams: ${leakedEmail}`),
      { params: [leakedEmail], cause: { code: "40001" } },
    ));
    await expect(db.upsertUser({ openId: "u1", teamRole: "admin", email: leakedEmail })).rejects.toThrow();

    query.insertDirect.mockRejectedValueOnce(Object.assign(
      new Error(`Failed query: insert into users (email) values (?)\nparams: ${leakedEmail}`),
      { params: [leakedEmail], cause: { code: "22P02" } },
    ));
    await expect(db.createUserIfAbsent({ openId: "u2", teamRole: "member", email: leakedEmail })).rejects.toThrow();

    const output = JSON.stringify(log.mock.calls);
    expect(output).toContain("40001");
    expect(output).toContain("22P02");
    expect(output).not.toContain(leakedEmail);
    log.mockRestore();
  });

  it.each([null, "admin"])("conditions a refresh on openId and observed role %s and checks rowCount", async previous => {
    const date = new Date("2026-01-01T00:00:00Z");
    expect(await db.updateUserTeamRole("test-user", previous, "member", date)).toEqual({ updated: true });
    expect(query.set).toHaveBeenCalledWith({ teamRole: "member", lastSignedIn: date });
    const sql = new PgDialect().sqlToQuery(query.where.mock.calls[0][0]);
    expect(sql.sql).toContain('"users"."openId" = $1');
    expect(sql.params).toContain("test-user");
    expect(sql.sql).toContain(previous === null ? '"users"."teamRole" is null' : '"users"."teamRole" = $2');
    if (previous !== null) expect(sql.params).toContain(previous);

    query.where.mockResolvedValueOnce({ rowCount: 0 });
    expect(await db.updateUserTeamRole("test-user", previous, null, date)).toEqual({ updated: false });
  });

  it("keeps the PostgreSQL migration and ORM columns aligned", async () => {
    const { users } = await import("../drizzle/schema");
    const sql = fs.readFileSync(new URL("../netlify/database/migrations/0000_safe_supreme_intelligence.sql", import.meta.url), "utf8");
    expect(users.teamRole.getSQLType()).toBe("varchar(64)");
    expect(users.teamRole.notNull).toBe(false);
    expect(users.teamRole.hasDefault).toBe(false);
    expect(sql).toContain('"teamRole" varchar(64)');
    expect(sql).not.toContain("teamRoleRevision");
  });
});
