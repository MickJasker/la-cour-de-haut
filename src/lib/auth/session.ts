import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAuth } from "@/lib/auth/auth";

export const verifySession = cache(async () => {
  // Defer to the real request. `headers()` alone is not enough: with Partial
  // Prefetching it also resolves in runtime prerenders, which then abort the
  // session query and every database query after it. This also keeps getAuth()
  // from running at build time, where its env vars are absent.
  await connection();
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) redirect("/admin/login");
  return session;
});
