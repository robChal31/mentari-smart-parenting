"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, KeyRound, Loader2, TriangleAlert } from "lucide-react";
import { apiData, ApiError } from "@/lib/client-api";
import { useDictionary } from "@/components/i18n-provider";

/**
 * Halaman tujuan tautan di email reset.
 *
 * Token diambil dari query string (`?token=…`) lalu ditukar dengan password
 * baru. Token tidak pernah ditampilkan; setelah berhasil, halaman hanya
 * menawarkan jalan ke halaman masuk.
 */
export default function ResetPasswordPage() {
  const dict = useDictionary();
  const params = useSearchParams();
  const token = params.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Token yang salah ketik saat menyalin tautan adalah kasus paling sering,
  // jadi dibedakan dari token kedaluwarsa di sisi pesan.
  useEffect(() => {
    setError(null);
  }, [token]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError(dict.auth.resetMismatch);
      return;
    }
    setBusy(true);
    try {
      await apiData("/auth/reset-password", { body: { token, password }, auth: false });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : dict.auth.resetFailed);
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <Shell icon={<TriangleAlert size={26} aria-hidden />} tone="danger">
        <h1 className="font-heading text-xl font-extrabold text-secondary">{dict.auth.resetInvalidTitle}</h1>
        <p className="mt-2 text-sm leading-6 text-muted">{dict.auth.resetTokenMissing}</p>
        <Link href="/forgot-password" className={primaryLink}>
          {dict.auth.resetRequestNew}
        </Link>
      </Shell>
    );
  }

  if (done) {
    return (
      <Shell icon={<CheckCircle2 size={26} aria-hidden />} tone="success">
        <h1 className="font-heading text-xl font-extrabold text-secondary">{dict.auth.resetSuccessTitle}</h1>
        <p className="mt-2 text-sm leading-6 text-muted">{dict.auth.resetSuccessBody}</p>
        <Link href="/login" className={primaryLink}>
          {dict.auth.backToLogin}
        </Link>
      </Shell>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-secondary-soft text-secondary">
        <KeyRound size={26} aria-hidden />
      </span>
      <h1 className="mt-5 font-heading text-2xl font-extrabold text-secondary">{dict.auth.resetTitle}</h1>
      <p className="mt-1 text-sm text-muted">{dict.auth.resetSub}</p>

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        {error && (
          <p role="alert" className="status-danger rounded-2xl px-4 py-3 text-sm font-medium">
            {error}
          </p>
        )}
        <div>
          <label htmlFor="password" className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-muted">
            {dict.auth.resetPasswordLabel}
          </label>
          <input
            id="password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            className="mt-1.5 w-full rounded-2xl border border-sand bg-white px-4 py-3 text-sm outline-none focus:border-primary"
          />
        </div>
        <div>
          <label htmlFor="confirm" className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-muted">
            {dict.auth.resetConfirmLabel}
          </label>
          <input
            id="confirm"
            type="password"
            required
            minLength={8}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            className="mt-1.5 w-full rounded-2xl border border-sand bg-white px-4 py-3 text-sm outline-none focus:border-primary"
          />
        </div>
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? <Loader2 size={17} className="animate-spin" /> : null}
          {busy ? dict.auth.resetBusy : dict.auth.resetSubmit}
        </button>
        <p className="text-center text-xs text-muted">
          <Link href="/forgot-password" className="font-bold text-secondary hover:underline">
            {dict.auth.resetRequestNew}
          </Link>
        </p>
      </form>
    </div>
  );
}

const primaryButton =
  "inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-6 py-3.5 text-sm font-bold text-white transition hover:bg-primary-deep disabled:opacity-60";
const primaryLink =
  "mt-6 inline-block rounded-2xl bg-secondary px-6 py-3 text-sm font-bold text-white transition hover:bg-secondary-deep";

function Shell({
  icon,
  tone,
  children,
}: {
  icon: React.ReactNode;
  tone: "success" | "danger";
  children: React.ReactNode;
}) {
  const box =
    tone === "success" ? "border-accent/30 bg-accent-soft/50" : "border-primary/25 bg-primary-soft/40";
  return (
    <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
      <div className={`rounded-3xl border p-8 text-center ${box}`}>
        <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-white/70 text-secondary">
          {icon}
        </span>
        {children}
      </div>
    </div>
  );
}
