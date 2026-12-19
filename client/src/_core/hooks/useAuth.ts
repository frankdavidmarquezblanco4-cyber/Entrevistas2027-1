import { trpc } from "@/lib/trpc";
import { useCallback, useMemo } from "react";

export function useAuth() {
  const utils = trpc.useUtils();
  const meQuery = trpc.admin.me.useQuery(undefined, { retry: false, refetchOnWindowFocus: true });
  const logout = useCallback(async () => {
    await fetch("/api/auth/sign-out", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
    utils.admin.me.setData(undefined, undefined);
    await utils.admin.me.invalidate();
  }, [utils]);
  return useMemo(() => ({
    user: meQuery.data ?? null,
    loading: meQuery.isLoading,
    error: meQuery.error ?? null,
    isAuthenticated: Boolean(meQuery.data),
    refresh: () => meQuery.refetch(),
    logout,
  }), [meQuery.data, meQuery.isLoading, meQuery.error, logout]);
}
