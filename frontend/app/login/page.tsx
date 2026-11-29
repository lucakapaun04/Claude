"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, ErrorNote, Field, Input } from "@/components/ui";
import { api } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [setup, setSetup] = useState<boolean | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ setup_required: boolean }>("/api/auth/status")
      .then((s) => setSetup(s.setup_required))
      .catch((e) => setError(e));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(setup ? "/api/auth/setup" : "/api/auth/login", { method: "POST", json: { email, password } });
      router.replace("/");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <div className="enter w-full max-w-[380px]">
        <div className="mb-8 flex items-center gap-2.5">
          <span className="grid size-7 place-items-center rounded-md bg-ink text-[12px] font-bold text-bg">GF</span>
          <span className="text-[15px] font-semibold tracking-tight">Game Factory</span>
        </div>
        <h1 className="text-[22px] font-semibold tracking-tight">{setup ? "Create the owner account" : "Sign in"}</h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
          {setup
            ? "This is the only account with authority over budgets, publishing and credentials. It can only be created once."
            : "Administer your autonomous Roblox studio."}
        </p>
        <form onSubmit={submit} className="card mt-6 space-y-4 p-5">
          <Field label="E-mail">
            <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Password" hint={setup ? "At least 12 characters." : undefined}>
            <Input
              type="password"
              autoComplete={setup ? "new-password" : "current-password"}
              required
              minLength={setup ? 12 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <ErrorNote error={error} />
          <Button variant="primary" type="submit" loading={busy} className="w-full" disabled={setup === null}>
            {setup ? "Create owner" : "Sign in"}
          </Button>
        </form>
      </div>
    </div>
  );
}
