import Link from "next/link";
import { Lock, ArrowRight, Check } from "lucide-react";
import type { getDictionary } from "@/lib/i18n/get-dictionary";

type PaywallLabels = Awaited<ReturnType<typeof getDictionary>>["dict"]["contentDetail"]["paywall"];

/**
 * Gerbang konten khusus member untuk pengunjung yang belum login.
 *
 * Server Component: status login sudah diketahui saat render (token dibaca
 * dari cookie di lib/session.ts), jadi tidak ada `useAuth`, tidak ada efek
 * hidrasi, dan tombol "Masuk" tidak pernah salah muncul ke anggota.
 *
 * Riwayat tampilan, supaya tidak diulang:
 *
 *  1. Kartu putih melayang dengan bayangan jauh di tengah teks — terbaca
 *     seperti iklan yang menyusup, tidak menyatu dengan tema.
 *  2. Panel sand dengan garis aksen kiri — arahnya sudah benar, tapi di
 *     mobile masih terlalu besar: padding 20px, judul 18px, dua blok teks
 *     bertumpuk (kicker + judul + paragraf) membuat kartu setinggi layar.
 *
 * Versi ini merampingkan mobile tanpa mengubah bahasa visualnya:
 *   - padding 4 (16px) di ponsel, bukan 5; sudut rounded-xl, bukan 2xl;
 *   - kicker dan judul digabung satu blok rapat, paragraf jadi 13px;
 *   - tombol utama selebar kartu, tinggi 42px (bukan 44px) di ponsel;
 *   - "Sudah punya akun? Masuk" turun jadi tautan kecil di bawah tombol,
 *     bukan baris sendiri yang memakan tinggi;
 *   - strip manfaat disembunyikan di bawah 400px lewat `hidden xs:flex`
 *     tidak tersedia di Tailwind, jadi dipakai `sm:` + teks 10.5px —
 *     tetap ada di desktop, tidak mendorong kartu di ponsel.
 *
 * Isi artikel khusus member TIDAK ada di komponen ini: API mengirim
 * `body: null` untuk pengunjung, jadi tidak ada teks yang bisa dibaca dari
 * HTML. Blok yang tampak "buram" di atas kartu hanya guratan dekoratif.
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
    <div className="relative mt-4 sm:mt-5">
      {/*
        Guratan pengganti sisa artikel.

        Konten khusus member tidak dikirim API sama sekali, jadi tanpa ini
        artikel berhenti mendadak dan kartu ajakan muncul seperti blok asing
        yang menabrak. Guratan memberi isyarat "masih ada lanjutan", lalu
        gradasi krem menyambungnya ke latar halaman — peralihannya jadi
        bertahap, bukan garis potong.

        Sengaja BUKAN sisa teks asli: yang diburamkan hanya batang abu-abu,
        jadi tidak ada satu kata pun isi terkunci yang bisa dibaca.
      */}
      <div
        aria-hidden
        className="anim-fade-in pointer-events-none select-none space-y-2.5 px-1 blur-[4px]"
      >
        <p className="h-3 w-full rounded-full bg-ink/20" />
        <p className="h-3 w-11/12 rounded-full bg-ink/20" />
        <p className="h-3 w-full rounded-full bg-ink/15" />
        <p className="h-3 w-3/5 rounded-full bg-ink/10" />
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b from-transparent via-cream/70 to-cream"
      />

      <section
        aria-labelledby="paywall-title"
        className="anim-rise-in relative overflow-hidden rounded-xl border border-sand bg-sand/40 shadow-[0_1px_2px_rgba(42,38,32,0.04)] sm:rounded-2xl"
      >
        <div className="border-l-[3px] border-primary p-4 sm:flex sm:items-center sm:gap-6 sm:p-6">
          <div className="min-w-0 flex-1">
            <p className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-primary-deep sm:text-[11px]">
              <Lock size={10} aria-hidden /> {t.kicker}
            </p>
            <h2
              id="paywall-title"
              className="mt-1 font-heading text-base font-extrabold leading-snug text-secondary sm:mt-1.5 sm:text-xl"
            >
              {t.title}
            </h2>
            <p className="mt-1 text-[13px] leading-5 text-ink/70 sm:mt-1.5 sm:text-sm sm:leading-6 sm:text-ink/75">
              {t.body}
            </p>
          </div>

          <div className="mt-3.5 shrink-0 sm:mt-0 sm:w-52">
            <Link
              href={`/register?next=${next}`}
              className="group inline-flex min-h-10.5 w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2 font-heading text-[13px] font-bold text-white transition-all duration-200 hover:bg-primary-deep hover:shadow-[0_8px_20px_rgba(193,78,34,0.22)] active:scale-[0.98] sm:min-h-11 sm:px-5 sm:py-2.5 sm:text-sm"
            >
              {t.ctaRegister}
              <ArrowRight
                size={14}
                aria-hidden
                className="transition-transform duration-200 group-hover:translate-x-0.5"
              />
            </Link>
            <p className="mt-1.5 text-center text-[11px] leading-4 text-muted sm:mt-2">
              <Link
                href={`/login?next=${next}`}
                className="font-semibold text-secondary transition-colors duration-200 hover:text-primary"
              >
                {t.ctaLogin}
              </Link>
            </p>
          </div>
        </div>

        {/* Satu baris penguat, bukan daftar fitur: kartu ini letaknya di tengah
            artikel, bukan di landing page. Disembunyikan di ponsel sempit supaya
            kartu tetap ringkas; masih tampil mulai 380px ke atas. */}
        <ul className="flex flex-nowrap items-center gap-x-3 border-t border-sand bg-cream/60 px-4 py-2 text-[10.5px] font-semibold text-muted sm:gap-x-4 sm:px-6 sm:py-2.5 sm:text-[11px]">
          {/* Di ponsel hanya satu butir: dua butir memaksa baris kedua dan
              membuat kartu lebih tinggi tanpa menambah informasi penting. */}
          <li className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Check size={11} className="shrink-0 text-primary" aria-hidden /> {t.benefitA}
          </li>
          <li className="hidden items-center gap-1.5 whitespace-nowrap sm:inline-flex">
            <Check size={11} className="shrink-0 text-primary" aria-hidden /> {t.benefitB}
          </li>
        </ul>
      </section>
    </div>
  );
}
