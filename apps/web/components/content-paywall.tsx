import Link from "next/link";
import { Lock, ArrowRight, Check } from "lucide-react";
import type { getDictionary } from "@/lib/i18n/get-dictionary";

type PaywallLabels = Awaited<ReturnType<typeof getDictionary>>["dict"]["contentDetail"]["paywall"];

/**
 * Gerbang konten premium untuk pengunjung yang belum login.
 *
 * Server Component: status login sudah diketahui saat render (token dibaca
 * dari cookie di lib/session.ts), jadi tidak ada `useAuth`, tidak ada efek
 * hidrasi, dan tombol "Masuk" tidak pernah salah muncul ke anggota.
 *
 * Soal tampilan — versi sebelumnya berupa kartu putih melayang dengan sudut
 * membulat besar di tengah aliran teks, dan itu terbaca seperti iklan yang
 * menyusup. Sekarang bentuknya mengikuti blok isi artikel:
 *
 *   - panel sand selebar kolom baca, sudut kecil seperti kutipan (rounded-2xl),
 *     bukan kartu melayang dengan bayangan jauh;
 *   - garis aksen terracotta tipis di kiri sebagai penanda "ini batasnya",
 *     sama bahasa visualnya dengan blockquote di prose;
 *   - satu tombol utama saja. Tombol "Masuk" jadi tautan teks di baris bawah,
 *     karena mendaftar adalah aksi utama, bukan salah satu dari dua pilihan
 *     setara seperti pada versi lama.
 *
 * Isi artikel premium TIDAK ada di komponen ini: API mengirim `body: null`
 * untuk pengunjung, jadi tidak ada teks yang bisa dibaca dari HTML.
 */
export function ContentPaywall({
  slug,
  labels,
}: {
  slug: string;
  labels: PaywallLabels;
}) {
  const t = labels;
  const next = encodeURIComponent(`/contents/${slug}`);

  return (
    <section
      aria-labelledby="paywall-title"
      className="mt-6 overflow-hidden rounded-2xl border border-sand bg-sand/45"
    >
      <div className="flex flex-col gap-4 border-l-4 border-primary p-5 sm:flex-row sm:items-center sm:gap-6 sm:p-6">
        <div className="min-w-0 flex-1">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-primary-deep">
            <Lock size={11} aria-hidden /> {t.kicker}
          </p>
          <h2
            id="paywall-title"
            className="mt-1.5 font-heading text-lg font-extrabold leading-snug text-secondary sm:text-xl"
          >
            {t.title}
          </h2>
          <p className="mt-1.5 text-sm leading-6 text-ink/75">{t.body}</p>
        </div>

        <div className="shrink-0 sm:w-52">
          <Link
            href={`/register?next=${next}`}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 font-heading text-sm font-bold text-white transition hover:bg-primary-deep"
          >
            {t.ctaRegister} <ArrowRight size={15} aria-hidden />
          </Link>
          <p className="mt-2 text-center text-[11px] leading-4 text-muted">
            <Link
              href={`/login?next=${next}`}
              className="font-semibold text-secondary underline decoration-sand decoration-2 underline-offset-2 transition hover:text-primary"
            >
              {t.ctaLogin}
            </Link>
          </p>
        </div>
      </div>

      {/* Satu baris penguat, bukan daftar fitur: kartu ini letaknya di tengah
          artikel, bukan di landing page. */}
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-sand bg-cream/60 px-5 py-2.5 text-[11px] font-semibold text-muted sm:px-6">
        {[t.benefitA, t.benefitB].map((item) => (
          <li key={item} className="inline-flex items-center gap-1.5">
            <Check size={12} className="text-primary" aria-hidden /> {item}
          </li>
        ))}
      </ul>
    </section>
  );
}
