"use client"

import { useState, type FormEvent, type ReactNode } from "react";

import { Eye, EyeOff, LogIn, Lock, Mail } from "lucide-react";

export type SignInValues = { email: string; password: string };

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
    <div className="min-h-screen w-full flex items-center justify-center bg-white rounded-xl z-1">
      <div className="w-full max-w-sm bg-gradient-to-b from-sky-50/50 to-white rounded-3xl shadow-xl p-8 flex flex-col items-center border border-blue-100 text-black">
        <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-white mb-6 shadow-lg">
          <LogIn className="w-7 h-7 text-black" />
        </div>
        <h2 className="text-2xl font-semibold mb-2 text-center">
          {recover ? "Reset your password" : "Sign in with email"}
        </h2>
        <p className="text-gray-500 text-sm mb-6 text-center">
          {recover
            ? "We will email you a link to choose a new password."
            : "Sign in to your LeadSync workspace."}
        </p>
        <form className="w-full flex flex-col gap-3" onSubmit={handleSubmit} noValidate>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
              <Mail className="w-4 h-4" />
            </span>
            <input
              placeholder="Email"
              type="email"
              autoComplete="email"
              value={email}
              aria-label="Email address"
              className="w-full pl-10 pr-3 py-2 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-200 bg-gray-50 text-black text-sm"
              onChange={(e) => {
                setEmail(e.target.value);
                setLocalError("");
              }}
            />
          </div>
          {!recover && (
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                <Lock className="w-4 h-4" />
              </span>
              <input
                placeholder="Password"
                type={visible ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                aria-label="Password"
                className="w-full pl-10 pr-10 py-2 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-200 bg-gray-50 text-black text-sm"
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
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-200 rounded"
              >
                {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          )}
          <div className="w-full flex items-start justify-between gap-2 min-h-5">
            {message ? (
              <p role="alert" className="text-sm text-red-500 text-left">
                {message}
              </p>
            ) : (
              <span />
            )}
            {recover ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setLocalError("");
                  onBackToSignIn?.();
                }}
                className="text-xs hover:underline font-medium shrink-0"
              >
                Back to sign in
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setLocalError("");
                  onForgotPassword?.();
                }}
                className="text-xs hover:underline font-medium shrink-0"
              >
                Forgot password?
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full bg-gradient-to-b from-gray-700 to-gray-900 text-white font-medium py-2 rounded-xl shadow hover:brightness-105 cursor-pointer transition disabled:opacity-60 disabled:cursor-not-allowed mt-1"
          >
            {busy ? "Please wait…" : recover ? "Send recovery email" : "Sign in"}
          </button>
        </form>
        {footer}
      </div>
    </div>
  );
}
