"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { ArrowRight, Star, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { useDictionary } from "@/components/i18n-provider";
import { Logo } from "@/components/logo";
import { apiData } from "@/lib/client-api";
import { format } from "@/lib/i18n/format";

/**
 * Pop-up rating pengalaman ("Bagaimana Pengalaman Anda?").
 *
 * Aturan main:
 * - Hanya untuk akun peran USER yang login — admin/editor tidak pernah
 *   melihatnya. Ditegakkan di sini karena API ratings sengaja tidak membatasi
 *   peran (lihat ratings.controller.ts).
 * - Muncul ±1 MENIT setelah user terdeteksi login, bukan langsung — kasih
 *   kesempatan user melihat isi situs dulu sebelum dimintai rating.
 * - Sekali diisi, tidak pernah muncul lagi (server punya barisnya; localStorage
 *   jadi jalan pintas supaya tidak cek server terus).
 * - DITUTUP HANYA LEWAT TOMBOL X. Klik di luar pop-up tidak menutup — dulu
 *   bisa, dan user mengeluh tidak sengaja menutup rating. Escape juga tidak
 *   menutup, sesuai permintaan ("hanya lewat button close/x"); keyboard user
 *   bisa mencapai tombol X lewat Tab (fokus dijaga di dalam dialog).
 * - Tutup tanpa mengisi → snooze 3 hari, lalu coba lagi.
 * - Tombol kecil "Beri Rating" di footer (RatingTrigger) membuka dialog yang
 *   sama kapan pun — hanya tampil untuk USER yang belum mengisi rating.
 */

/** Pop-up otomatis muncul ±1 menit setelah login terdeteksi. */
const SHOW_DELAY_MS = 60_000;
/** Ditutup tanpa mengisi → diam 3 hari sebelum mencoba lagi. */
const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;
/** Lama ucapan terima kasih sebelum pop-up menutup sendiri. */
const THANKS_MS = 1_800;

const doneKey = (userId: string) => `mentari.rating.done.${userId}`;
const snoozeKey = (userId: string) => `mentari.rating.snooze.${userId}`;

type Phase = "closed" | "open" | "thanks";

interface RatingPopupContextValue {
  /** Tampil di footer: USER yang login dan belum mengisi rating. */
  showTrigger: boolean;
  /** Buka dialog rating kapan pun, tanpa menunggu 1 menit. */
  open: () => void;
}

const RatingPopupContext = createContext<RatingPopupContextValue | null>(null);

/** Aman dipakai di luar provider — tidak menampilkan apa pun. */
export function useRatingPopup(): RatingPopupContextValue {
  return useContext(RatingPopupContext) ?? { showTrigger: false, open: () => {} };
}

export function RatingPopupProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const dict = useDictionary();
  const [phase, setPhase] = useState<Phase>("closed");
  const [submitted, setSubmitted] = useState<boolean | null>(null);
  const [usefulness, setUsefulness] = useState<number | null>(null);
  const [satisfaction, setSatisfaction] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const timerRef = useRef<number | undefined>(undefined);

  const clearTimer = useCallback(() => {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
  }, []);

  /** Tutup tanpa mengisi → snooze 3 hari (pop-up OTOMATIS diam; tombol footer tetap ada). */
  const dismiss = useCallback(() => {
    clearTimer();
    if (user) localStorage.setItem(snoozeKey(user.id), String(Date.now() + SNOOZE_MS));
    setPhase("closed");
  }, [user, clearTimer]);

  /** Buka lewat tombol footer — batalkan pop-up otomatis yang mungkin sedang menunggu. */
  const open = useCallback(() => {
    clearTimer();
    setPhase("open");
  }, [clearTimer]);

  // ---- Kapan pop-up OTOMATIS layak muncul (tombol footer tidak peduli timer) ----
  useEffect(() => {
    if (!user || user.role !== "USER") return;
    let cancelled = false;
    (async () => {
      // Sengaja menunggu satu tick dulu: seluruh sisi efek ini asinkron.
      await Promise.resolve();
      try {
        if (localStorage.getItem(doneKey(user.id)) !== null) {
          if (!cancelled) setSubmitted(true);
          return;
        }
        const me = await apiData<{ submitted: boolean }>("/ratings/me");
        if (cancelled) return;
        setSubmitted(me.submitted);
        if (me.submitted) {
          localStorage.setItem(doneKey(user.id), "1");
          return;
        }
      } catch {
        // Server lagi bermasalah: lewati pop-up otomatis untuk kunjungan ini.
        return;
      }
      const snoozeUntil = Number(localStorage.getItem(snoozeKey(user.id)) ?? 0);
      if (snoozeUntil > Date.now()) return;
      timerRef.current = window.setTimeout(() => {
        if (!cancelled) setPhase("open");
      }, SHOW_DELAY_MS);
    })();
    return () => {
      cancelled = true;
      clearTimer();
    };
  }, [user, clearTimer]);

  // ---- Saat dialog terbuka: scroll lock, fokus masuk, jaga Tab tetap di dalam ----
  useEffect(() => {
    if (phase === "closed") return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    // Escape TIDAK menutup (permintaan: tutup hanya lewat tombol X). Yang
    // dijaga di sini hanya agar fokus keyboard tidak keluar dari dialog —
    // supaya tombol X selalu terjangkau dengan Tab.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const root = dialogRef.current;
      if (!root) return;
      const focusables = [...root.querySelectorAll<HTMLElement>("button:not([disabled])")];
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (!root.contains(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
      restoreFocusRef.current?.focus?.();
    };
  }, [phase]);

  const submit = useCallback(async () => {
    if (!user || usefulness == null || satisfaction == null || submitting) return;
    setSubmitting(true);
    try {
      await apiData("/ratings", {
        method: "POST",
        body: { usefulness, satisfaction },
      });
      clearTimer();
      // Begitu server menyimpan, pop-up tidak akan pernah muncul lagi
      // dan tombol footer ikut hilang.
      localStorage.setItem(doneKey(user.id), "1");
      setSubmitted(true);
      setPhase("thanks");
      window.setTimeout(() => setPhase("closed"), THANKS_MS);
    } catch {
      // Gagal kirim: biarkan pop-up terbuka supaya user bisa coba lagi.
    } finally {
      setSubmitting(false);
    }
  }, [user, usefulness, satisfaction, submitting, clearTimer]);

  const r = dict.rating;
  const ready = usefulness != null && satisfaction != null;
  const showTrigger = Boolean(user && user.role === "USER" && submitted === false);

  return (
    <RatingPopupContext.Provider value={{ showTrigger, open }}>
      {children}
      {phase !== "closed" && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-secondary/50 p-3 backdrop-blur-sm sm:p-6">
          {/* Klik di luar dialog TIDAK menutup apa pun — hanya latar gelap. */}
          <div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="rating-popup-title"
            className="relative w-full max-w-3xl overflow-hidden rounded-[1.75rem] bg-cream shadow-[var(--shadow-pop)] outline-none"
          >
            {/* Bukit hijau dekoratif di tepi bawah + tunas-tunas kecil. */}
            <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0">
              <svg viewBox="0 0 800 120" className="block h-16 w-full sm:h-24">
                <path d="M0 78 Q 200 30 420 62 T 800 44 L 800 120 L 0 120 Z" fill="var(--color-secondary-soft)" />
                <path d="M0 96 Q 260 66 520 88 T 800 80 L 800 120 L 0 120 Z" fill="var(--color-success-soft)" />
              </svg>
              <svg viewBox="0 0 40 48" className="absolute bottom-6 left-[22%] h-8 w-7 rotate-[-8deg] sm:left-[12%]">
                <path d="M20 44 V 18" stroke="var(--color-success)" strokeWidth="3" strokeLinecap="round" fill="none" />
                <path d="M20 26 C 8 24 6 12 6 12 C 18 12 20 22 20 26 Z" fill="var(--color-success-soft)" stroke="var(--color-success)" strokeWidth="2" />
                <path d="M20 22 C 32 20 34 8 34 8 C 22 8 20 18 20 22 Z" fill="var(--color-success-soft)" stroke="var(--color-success)" strokeWidth="2" />
              </svg>
              <svg viewBox="0 0 40 48" className="absolute bottom-4 right-[24%] h-7 w-6 rotate-[6deg] sm:right-[10%]">
                <path d="M20 44 V 20" stroke="var(--color-success)" strokeWidth="3" strokeLinecap="round" fill="none" />
                <path d="M20 28 C 10 26 8 14 8 14 C 18 14 20 24 20 28 Z" fill="var(--color-success-soft)" stroke="var(--color-success)" strokeWidth="2" />
              </svg>
            </div>

            <div className="relative px-5 pt-5 pb-24 sm:px-10 sm:pt-8 sm:pb-28">
              <div className="flex items-start justify-between gap-4">
                <div className="shrink-0 scale-90 origin-top-left sm:scale-100">
                  <Logo />
                </div>
                {/* Satu-satunya cara menutup pop-up. */}
                <button
                  type="button"
                  onClick={dismiss}
                  aria-label={r.closeAria}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-sand bg-white text-secondary shadow-sm transition hover:bg-cream"
                >
                  <X size={18} aria-hidden />
                </button>
              </div>

              <div className="mt-3 grid items-center gap-4 sm:mt-1 sm:grid-cols-[1.1fr_1fr]">
                <div>
                  <h2 id="rating-popup-title" className="font-heading text-[26px] leading-[1.12] font-extrabold text-secondary sm:text-4xl">
                    {r.title}
                  </h2>
                  {/* Coretan peach di bawah judul, meniru desain referensi. */}
                  <svg viewBox="0 0 120 12" aria-hidden className="mt-1.5 h-2.5 w-28">
                    <path d="M2 8 Q 40 2 76 6 T 118 4" stroke="var(--color-primary-bright)" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.75" />
                  </svg>
                  <p className="mt-3 max-w-md text-[13px] leading-relaxed text-muted sm:text-sm">{r.subtitle}</p>
                </div>
                <Image
                  src="/rating-family.webp"
                  alt=""
                  width={520}
                  height={360}
                  priority
                  className="hidden w-full rounded-2xl object-cover sm:block"
                />
              </div>

              <div className="mt-5 space-y-3">
                <StarRow
                  number={1}
                  pre={r.q1pre}
                  hi={r.q1hi}
                  post={r.q1post}
                  value={usefulness}
                  onChange={setUsefulness}
                  starAria={r.starAria}
                  groupName={`${r.q1pre}${r.q1hi}${r.q1post}`}
                />
                <StarRow
                  number={2}
                  pre={r.q2pre}
                  hi={r.q2hi}
                  post={r.q2post}
                  value={satisfaction}
                  onChange={setSatisfaction}
                  starAria={r.starAria}
                  groupName={`${r.q2pre}${r.q2hi}${r.q2post}`}
                />
              </div>

              <div className="mt-6 flex justify-center">
                <button
                  type="button"
                  onClick={submit}
                  disabled={!ready || submitting}
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-8 py-3.5 font-heading text-base font-extrabold text-white shadow-[0_8px_22px_rgba(193,78,34,0.35)] transition hover:bg-primary-deep disabled:cursor-not-allowed disabled:opacity-55 sm:text-lg"
                >
                  {submitting ? r.submitting : r.submit}
                  <ArrowRight size={20} aria-hidden />
                </button>
              </div>
            </div>

            {phase === "thanks" && (
              <div className="absolute inset-0 z-10 grid place-items-center bg-cream/95 px-6 text-center">
                <div>
                  <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-success-soft">
                    <Star size={30} className="fill-success text-success" aria-hidden />
                  </div>
                  <h3 className="mt-4 font-heading text-2xl font-extrabold text-secondary">{r.thanksTitle}</h3>
                  <p className="mt-2 text-sm text-muted">{r.thanksBody}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </RatingPopupContext.Provider>
  );
}

/**
 * Tombol kecil "Beri Rating" untuk footer. Tidak mencolok, dan hanya tampil
 * untuk USER yang belum mengisi rating — yang sudah mengisi tidak melihatnya.
 */
export function RatingTrigger({ className }: { className?: string }) {
  const { showTrigger, open } = useRatingPopup();
  const dict = useDictionary();
  if (!showTrigger) return null;
  return (
    <button
      type="button"
      onClick={open}
      className={
        className ??
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-white/70 transition hover:bg-white/10 hover:text-white"
      }
    >
      <Star size={12} className="fill-current" aria-hidden />
      {dict.rating.trigger}
    </button>
  );
}

function StarRow({
  number, pre, hi, post, value, onChange, starAria, groupName,
}: {
  number: number;
  pre: string; hi: string; post: string;
  value: number | null;
  onChange: (n: number) => void;
  starAria: string;
  groupName: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-2xl border border-sand bg-white px-4 py-3.5 shadow-sm sm:flex-nowrap">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-secondary-soft font-heading text-sm font-extrabold text-secondary">
        {number}
      </span>
      <span aria-hidden className="hidden h-9 w-px shrink-0 bg-sand sm:block" />
      <p className="min-w-0 flex-1 text-[13px] leading-snug font-semibold text-ink sm:text-[15px]">
        {pre}
        <span className="text-primary">{hi}</span>
        {post}
      </p>
      {/* Bintang: kelompok radio 1–5, bisa diklik, di-hover, atau lewat panah
          keyboard. Teks pertanyaan dipakai sebagai nama grup untuk pembaca layar. */}
      <div
        role="radiogroup"
        aria-label={groupName}
        className="flex shrink-0 items-center gap-1"
        onMouseLeave={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowUp") {
            e.preventDefault();
            onChange(Math.min(5, (value ?? 0) + 1));
          } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
            e.preventDefault();
            onChange(Math.max(1, (value ?? 5) - 1));
          } else if (e.key === "Home") {
            e.preventDefault();
            onChange(1);
          } else if (e.key === "End") {
            e.preventDefault();
            onChange(5);
          }
        }}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={format(starAria, { n })}
            // Roving tabindex: hanya bintang terpilih (atau bintang pertama
            // bila belum memilih) yang menjadi titik tab grup ini.
            tabIndex={value === n || (value == null && n === 1) ? 0 : -1}
            onMouseEnter={() => setHover(n)}
            onClick={() => onChange(n)}
            className="rounded-md p-0.5 transition-transform hover:scale-110"
          >
            <Star
              size={26}
              aria-hidden
              className={n <= shown ? "fill-primary text-primary" : "fill-sand text-sand"}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
