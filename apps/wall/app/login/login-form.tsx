"use client";
import { useActionState, useCallback, useState } from "react";
import { unlockWall } from "./actions";
export function LoginForm() {
  const [error, action, pending] = useActionState(unlockWall, "");
  const [edited, setEdited] = useState(false);
  const invalid = Boolean(error) && !pending && !edited;
  const markSubmitted = useCallback(() => setEdited(false), []);
  const markEdited = useCallback(() => setEdited(true), []);
  return (
    <form action={action} className="unlock-form" onSubmit={markSubmitted}>
      <label htmlFor="password">Password</label>
      <input
        aria-describedby={invalid ? "password-error" : undefined}
        aria-invalid={invalid}
        autoComplete="current-password"
        autoFocus
        id="password"
        maxLength={200}
        name="password"
        onInput={markEdited}
        required
        type="password"
      />
      <button disabled={pending} type="submit">
        {pending ? "…" : "Continue"}
      </button>
      <span
        aria-atomic="true"
        className="sr-only"
        id="password-error"
        role="status"
      >
        {invalid ? error : ""}
      </span>
    </form>
  );
}
