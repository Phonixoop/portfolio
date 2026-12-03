"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { loginAction } from "./actions";

export default function PasswordGate() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await loginAction(password);
      if (result.ok) {
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <main className="bg-zinc-950 text-zinc-100 flex min-h-screen items-center justify-center px-4">
      <form
        onSubmit={handleSubmit}
        className="border-zinc-800 bg-zinc-900 w-full max-w-sm rounded-2xl border p-8 shadow-xl"
      >
        <h1 className="text-xl font-semibold tracking-tight">Worklog</h1>
        <p className="text-zinc-400 mt-2 text-sm">
          This page is private. Enter the password to continue.
        </p>
        <input
          type="password"
          required
          autoFocus
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Password"
          className="border-zinc-700 bg-zinc-800 placeholder:text-zinc-500 focus:border-emerald-500 mt-6 w-full rounded-lg border px-4 py-2.5 text-sm outline-none"
        />
        {error ? (
          <p className="mt-3 text-sm text-rose-400">{error}</p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 mt-6 w-full rounded-lg px-4 py-2.5 text-sm font-medium transition-colors"
        >
          {pending ? "Checking..." : "Unlock"}
        </button>
      </form>
    </main>
  );
}
