"use client";
import { useActionState, useState } from "react";
import { unlockWall } from "./actions";
export function LoginForm() {
  const [error, action, pending] = useActionState(unlockWall, "");
  const [edited, setEdited] = useState(false);
  const invalid = Boolean(error) && !pending && !edited;
  return <form action={action} onSubmit={() => setEdited(false)} className="unlock-form">
    <label htmlFor="password">Password</label>
    <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={200} autoFocus
      aria-invalid={invalid} aria-describedby={invalid ? "password-error" : undefined} onInput={() => setEdited(true)} />
    <button disabled={pending} type="submit">{pending ? "…" : "Continue"}</button>
    <span id="password-error" className="sr-only" role="status" aria-atomic="true">{invalid ? error : ""}</span>
  </form>;
}
