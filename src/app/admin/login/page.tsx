import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAuth } from "@/lib/auth/auth";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  // Defer to the real request before touching auth; see verifySession().
  await connection();
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (session) redirect("/admin");
  return <LoginForm />;
}
