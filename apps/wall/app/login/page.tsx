import { redirect } from "next/navigation";
import { hasSession } from "@/server/auth/session";
import { LoginForm } from "./login-form";
export default async function Login() {
  if (await hasSession()) {
    redirect("/");
  }
  return (
    <main className="unlock-page">
      <LoginForm />
    </main>
  );
}
