import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import { getAdminFromRequest, type AdminIdentity } from "../adminAuth";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: AdminIdentity | null;
};

export async function createContext(opts: CreateExpressContextOptions): Promise<TrpcContext> {
  let user: AdminIdentity | null = null;
  try {
    user = await getAdminFromRequest(opts.req);
  } catch {
    user = null;
  }
  return { req: opts.req, res: opts.res, user };
}
