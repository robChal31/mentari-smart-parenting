import Link from "next/link";
import { Lock, ArrowRight, Sparkles } from "lucide-react";
import { format } from "@/lib/i18n/format";
import type { getDictionary } from "@/lib/i18n/get-dictionary";

type PaywallLabels = Awaited<ReturnType<typeof getDictionary>>["dict"]["contentDetail"]["paywall"];

/**
 * Penutup isi artikel untuk pengunjung yang belum login.
 *
 * Ini Server Component, bukan komponen klien: status login sudah diketahui
 * saat render (token dibaca dari cookie di lib/session.ts), jadi tidak ada
 * `useEffect`, tidak ada kedipan, dan tidak ada isi yang perlu dikirim ke
 * browser untuk "disambung nanti". Kalau komponen ini muncul, berarti
 * pengunjung memang belum login — tombol Masuk selalu tepat.
 *
 * Sisa artikel TIDAK ada di sini. API sudah memotongnya sebelum dikirim
 * (truncateBodyForGuest di packages/shared), jadi yang tampil di bawah teks
 * terakhir hanyalah guratan abu-abu sebagai isyarat "masih ada lanjutannya".
 */
export function ContentPaywall({
  slug,
  percent,
  labels,
}: {
  slug: string;
  /** Persen isi yang terbaca, dihitung API atas body asli. */
  percent: number;
  labels: PaywallLabels;
}) {
  const t = labels;
  const next = encodeURIComponent(`/contents/${slug}`);

  return (
    <div className="relative mt-2">
      {/* Guratan pengganti sisa teks. Sengaja tanpa isi asli — diburamkan
          supaya terbaca sebagai "ada lanjutan", bukan sebagai artikel. */}
      <div
        aria-hidden
        className="pointer-events-none select-none space-y-3 blur-[4px]"
      >
        <p className="h-3.5 w-full rounded-full bg-ink/25" />
        <p className="h-3.5 w-11/12 rounded-full bg-ink/25" />
        <p className="h-3.5 w-full rounded-full bg-ink/25" />
        <p className="h-3.5 w-3/4 rounded-full bg-ink/20" />
        <p className="h-3.5 w-full rounded-full bg-ink/20" />
        <p className="h-3.5 w-2/3 rounded-full bg-ink/20" />
      </div>
      {/* Hanya menutup tepi atas supaya guratan tidak berhenti mendadak. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-1 h-14 bg-linear-to-b from-cream/90 to-transparent"
      />

      <div className="relative -mt-10 rounded-3xl border border-primary/15 bg-white/95 p-5 shadow-[0_18px_44px_rgba(42,38,32,0.14)] backdrop-blur-sm sm:-mt-14 sm:p-7">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-primary-deep">
          <Lock size={11} aria-hidden /> {t.kicker}
        </span>
        <h2 className="mt-3 flex items-center gap-2 font-heading text-xl font-extrabold leading-tight text-secondary sm:text-2xl">
          {t.title}
          <Sparkles
            size={18}
            className="shrink-0 text-primary"
            fill="currentColor"
            aria-hidden
          />
        </h2>
        <p className="mt-2 text-sm leading-6 text-ink/70">
          {format(t.body, { percent })}
        </p>
        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <Link
            href={`/register?next=${next}`}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 font-heading text-sm font-bold text-white shadow-[0_10px_24px_rgba(193,78,34,0.28)] transition hover:bg-primary-deep"
          >
            {t.ctaRegister} <ArrowRight size={16} aria-hidden />
          </Link>
          <Link
            href={`/login?next=${next}`}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-sand px-5 py-2.5 text-sm font-bold text-secondary transition hover:border-primary/40 hover:text-primary"
          >
            {t.ctaLogin}
          </Link>
        </div>
        <p className="mt-2.5 text-[11px] text-muted">{t.note}</p>
      </div>
    </div>
  );
}
