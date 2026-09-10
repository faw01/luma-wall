import { redirect } from "next/navigation";
import { hasSession } from "@/server/session";
import { LoginForm } from "./LoginForm";
export default async function Login() {
  if (await hasSession()) redirect("/");
  return <main className="unlock-page"><LoginForm /></main>;
}
