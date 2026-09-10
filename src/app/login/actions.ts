"use server";
import { createSession, verifyPassword } from "@/server/session";
import { permitLoginAttempt } from "@/server/loginLimit";
import { redirect } from "next/navigation";
export async function unlockWall(_state: string, form: FormData): Promise<string> {
  const password = form.get("password");
  if (typeof password !== "string" || password.length < 20 || password.length > 200) return "That password did not work.";
  if (!(await permitLoginAttempt())) return "Too many attempts. Try again in a minute.";
  if (!verifyPassword(password)) return "That password did not work.";
  await createSession();
  redirect("/");
}
