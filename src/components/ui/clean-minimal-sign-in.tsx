"use client"

import { useState, type FormEvent, type ReactNode } from "react";

import { ArrowUpRight, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";

export type SignInValues = { email: string; password: string };

const field =
  "h-11 w-full rounded-lg border border-input bg-white pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground/80 transition-colors focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/15 aria-invalid:border-destructive";

export function SignIn2({
  onSubmit,
  error = "",
  busy = false,
  recover = false,
  onForgotPassword,
  onBackToSignIn,
  footer,
}: {
  onSubmit: (values: SignInValues) => void | Promise<void>;
  error?: string;
  busy?: boolean;
  recover?: boolean;
  onForgotPassword?: () => void;
  onBackToSignIn?: () => void;
  footer?: ReactNode;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [localError, setLocalError] = useState("");

  const message = localError || error;

  const validateEmail = (value: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  };

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setLocalError("Enter your email address.");
      return;
    }
    if (!validateEmail(trimmed)) {
      setLocalError("Enter a valid email address.");
      return;
    }
    if (!recover && !password) {
      setLocalError("Enter your password.");
      return;
    }
    setLocalError("");
    void onSubmit({ email: trimmed, password });
  }

  return (
    <div className="grid min-h-dvh w-full bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden overflow-hidden bg-primary p-12 text-primary-foreground lg:flex lg:flex-col">
        <div className="flex items-center gap-3 text-xl font-semibold tracking-tight">
          <span className="grid size-9 place-items-center rounded-lg bg-white/15">
            <ArrowUpRight className="size-5" strokeWidth={2.5} />
          </span>
          LeadSync
        </div>
        <div className="mt-auto max-w-md">
          <p className="text-3xl leading-tight font-semibold tracking-tight text-balance">
            Every lead, sale and appointment in one place.
          </p>
          <p className="mt-4 text-[15px] leading-6 text-white/75">
            Capture inquiries, record payments and see how your business is
            doing, even when the connection drops.
          </p>
        </div>
        <p className="mt-12 text-xs text-white/60">
          © {new Date().getFullYear()} LeadSync
        </p>
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 -right-32 size-96 rounded-full bg-white/[0.06]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-10 bottom-24 size-56 rounded-full bg-white/[0.05]"
        />
      </aside>

      <main className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-10 flex items-center gap-3 text-xl font-semibold tracking-tight lg:hidden">
            <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground">
              <ArrowUpRight className="size-5" strokeWidth={2.5} />
            </span>
            LeadSync
          </div>

          <h1 className="text-2xl leading-8 font-semibold tracking-tight">
            {recover ? "Reset your password" : "Welcome back"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {recover
              ? "Enter your account email and we will send you a link to choose a new password."
              : "Sign in with the email and password your administrator set up for you."}
          </p>

          <form
            className="mt-8 flex flex-col gap-4"
            onSubmit={handleSubmit}
            noValidate
          >
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Email
              <span className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  placeholder="you@business.com"
                  type="email"
                  autoComplete="email"
                  value={email}
                  aria-invalid={!!message && !email.trim() ? true : undefined}
                  className={field}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setLocalError("");
                  }}
                />
              </span>
            </label>

            {!recover && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="sign-in-password" className="text-sm font-medium">
                    Password
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setLocalError("");
                      onForgotPassword?.();
                    }}
                    className="rounded text-xs font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    Forgot password?
                  </button>
                </div>
                <span className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="sign-in-password"
                    placeholder="Enter your password"
                    type={visible ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    className={`${field} pr-11`}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setLocalError("");
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setVisible((value) => !value)}
                    aria-label={visible ? "Hide password" : "Show password"}
                    aria-pressed={visible}
                    className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </span>
              </div>
            )}

            {message && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              >
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-primary/30 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy && <Loader2 className="size-4 animate-spin" />}
              {busy ? "Please wait…" : recover ? "Send reset link" : "Sign in"}
            </button>

            {recover && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setLocalError("");
                  onBackToSignIn?.();
                }}
                className="text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                ← Back to sign in
              </button>
            )}
          </form>

          {footer}

          <p className="mt-10 text-xs leading-5 text-muted-foreground">
            Need an account? Ask your business administrator to invite you.
          </p>
        </div>
      </main>
    </div>
  );
}
