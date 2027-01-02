"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import { unlockSharedExhibitionAction } from "./actions";

/**
 * The password form a visitor sees on a password-protected exhibition link. Says
 * nothing about the exhibition (not even its name) until the password is right.
 *
 * On success the action sets the link's cookie and the page re-renders on the server,
 * now past the gate. Narrow screens: one centred column, full width on a phone.
 */
export function SharePasswordGate({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [isPending, startTransition] = useTransition();

  return (
    <main className="flex min-h-dvh items-center justify-center bg-paper px-4">
      <form
        className="w-full max-w-sm space-y-4 rounded-xl border border-line bg-paper-raised p-6"
        onSubmit={(event) => {
          event.preventDefault();
          setError(undefined);
          startTransition(async () => {
            const result = await unlockSharedExhibitionAction(token, password);
            if (!result.ok) {
              setError(result.error);
              return;
            }
            router.refresh();
          });
        }}
      >
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-widest text-brass-dark">Exhibition</p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-ink">Enter the password</h1>
          <p className="mt-1 text-sm text-muted">This exhibition was shared with a password.</p>
        </div>
        <div>
          <label htmlFor="share-password" className="mb-1 block text-sm font-medium text-ink">
            Password
          </label>
          <input
            id="share-password"
            type="password"
            autoComplete="off"
            autoFocus
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={error !== undefined}
            aria-describedby={error === undefined ? undefined : "share-password-error"}
            className="w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
          />
          {error !== undefined && (
            <p id="share-password-error" role="alert" className="mt-2 text-sm text-red-400">
              {error}
            </p>
          )}
        </div>
        <Button type="submit" disabled={isPending || password.trim() === ""} className="w-full">
          {isPending ? "Checking…" : "Enter"}
        </Button>
      </form>
    </main>
  );
}
