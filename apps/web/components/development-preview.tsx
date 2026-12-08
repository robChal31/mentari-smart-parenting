import {
  Baby, Brain, CheckCircle2, Circle, HeartHandshake, Lock, Palette, Sparkles, Speech,
} from "lucide-react";

/**
 * Pratinjau halaman Development untuk pengunjung yang belum punya profil anak.
 *
 * Kenapa ada: halaman aslinya, untuk pengguna tanpa anak, hanya berisi satu
 * kalimat dan satu tombol. Orang tidak tahu apa yang akan mereka dapat, jadi
 * tidak ada alasan untuk menambahkan profil.
 *
 * Kenapa statis, bukan ambil dari API: pratinjau ini harus SELALU ada isinya.
 * Data milestone asli tersaring per usia anak — untuk pengunjung tanpa anak
 * tidak ada usia untuk menyaring, jadi tidak ada yang bisa ditampilkan.
 *
 * Kenapa ditandai jelas: seluruh angka di sini karangan. Kalau tidak diberi
 * label "contoh", orang bisa mengira itu data mereka. Karena itu ada badge,
 * catatan, dan nilainya sengaja tidak terlihat seperti data sungguhan.
 */

const SAMPLE_ROWS = [
  { category: "LANGUAGE", label: "Bahasa & Komunikasi", title: "Menyusun kalimat tiga kata", done: true },
  { category: "SOCIAL_EMOTIONAL", label: "Sosial & Emosional", title: "Bermain bergantian dengan anak lain", done: true },
  { category: "COGNITIVE", label: "Kognitif & Pemecahan Masalah", title: "Mengelompokkan benda berdasarkan warna", done: true },
  { category: "PHYSICAL", label: "Fisik & Motorik", title: "Menendang bola tanpa jatuh", done: false },
  { category: "CREATIVE", label: "Kreativitas & Seni", title: "Menggambar lingkaran tanpa contoh", done: false },
] as const;

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  PHYSICAL: <Baby size={17} />,
  LANGUAGE: <Speech size={17} />,
  COGNITIVE: <Brain size={17} />,
  SOCIAL_EMOTIONAL: <HeartHandshake size={17} />,
  CREATIVE: <Palette size={17} />,
};

// Sama dengan CATEGORY_TINTS di halaman Development, supaya pratinjau terlihat
// seperti halaman aslinya, bukan seperti mockup dari aplikasi lain.
const CATEGORY_TINTS: Record<string, string> = {
  PHYSICAL: "bg-[#FBE7C8] text-[#7A4E00]",
  LANGUAGE: "bg-accent-soft text-accent-deep",
  COGNITIVE: "bg-[#EDE4F2] text-[#5B3D6B]",
  SOCIAL_EMOTIONAL: "bg-danger-soft text-danger",
  CREATIVE: "bg-success-soft text-success",
};

export function DevelopmentPreview({
  t,
}: {
  t: {
    kicker: string; title: string; sub: string; badge: string;
    childName: string; childAge: string; childHint: string;
    progress: string; progressValue: string; progressNote: string;
    sampleNote: string; stepsTitle: string; steps: string[];
    lockedNote: string;
  };
}) {
  return (
    <section
      aria-label={t.title}
      className="mx-auto mt-10 max-w-3xl px-4 pb-16 text-left sm:px-6"
    >
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-primary">{t.kicker}</p>
        <span className="inline-flex items-center gap-1 rounded-full border border-sand bg-white px-2.5 py-1 text-[11px] sm:text-[10px] font-extrabold uppercase tracking-[0.1em] text-muted">
          {t.badge}
        </span>
      </div>
      <h2 className="mt-2 font-heading text-xl font-extrabold text-secondary sm:text-2xl">{t.title}</h2>
      <p className="mt-1 max-w-xl text-sm leading-6 text-muted">{t.sub}</p>

      {/* Wadah pratinjau. `select-none` + aria-hidden pada isi: ini hiasan,
          bukan kontrol. Tanpa ini, pembaca layar akan membacakan tombol-tombol
          palsu yang tidak melakukan apa pun. */}
      <div className="mt-6 overflow-hidden rounded-3xl border border-sand bg-cream/50">
        {/* Label contoh di paling atas: pengunjung harus tahu ini karangan
            sebelum membaca angkanya, bukan sesudahnya. Dulu posisinya
            `absolute` di sudut dan menimpa nama anak di layar sempit. */}
        <div className="border-b border-sand bg-primary px-4 py-2 sm:px-5">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-white">{t.sampleNote}</p>
        </div>
        <div aria-hidden className="select-none p-4 opacity-80 sm:p-5">
          {/* Header anak */}
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-secondary text-white">
              <Baby size={20} aria-hidden />
            </span>
            <div>
              <p className="font-heading text-sm font-extrabold text-secondary">{t.childName}</p>
              <p className="text-[11px] font-semibold text-muted">{t.childAge}</p>
            </div>
          </div>
          {/* Dulu ini ditaruh di kanan header dengan `ml-auto`, dan label
              "contoh" yang melayang di sudut menimpanya di layar sempit.
              Sekarang jadi baris sendiri di bawah, tidak ada yang bertumpuk. */}
          <p className="mt-2 text-[11px] font-medium text-muted">{t.childHint}</p>

          {/* Kartu progres */}
          <div className="mt-4 rounded-2xl bg-secondary p-4 text-white sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[11px] sm:text-[10px] font-extrabold uppercase tracking-[0.16em] text-accent-on-dark">
                  <Sparkles size={12} aria-hidden /> {t.progress}
                </p>
                <p className="mt-1 font-heading text-lg font-extrabold sm:text-xl">{t.progressValue}</p>
              </div>
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white/10 font-heading text-lg font-extrabold text-accent-on-dark">25%</span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div className="h-full w-1/4 rounded-full bg-linear-to-r from-accent-bright to-success" />
            </div>
            <p className="mt-2 text-[11px] text-white/60">{t.progressNote}</p>
          </div>

          {/* Baris milestone contoh */}
          <div className="mt-4 overflow-hidden rounded-2xl border border-sand bg-white">
            <ul className="divide-y divide-sand/70">
              {SAMPLE_ROWS.map((row) => (
                <li key={row.title} className="flex items-start gap-3 px-4 py-3.5">
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${CATEGORY_TINTS[row.category]}`}>
                    {CATEGORY_ICONS[row.category]}
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-sm font-semibold leading-snug ${row.done ? "text-muted line-through decoration-accent/60" : "text-ink"}`}>
                      {row.title}
                    </span>
                    <span className="mt-0.5 block text-[11px] font-medium text-muted">{row.label}</span>
                  </span>
                  <span className="ml-auto mt-0.5 shrink-0">
                    {row.done ? (
                      <CheckCircle2 size={20} className="text-accent-deep" fill="var(--color-success-soft)" aria-hidden />
                    ) : (
                      <Circle size={20} className="text-sand" aria-hidden />
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <p className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted">
            <Lock size={12} aria-hidden /> {t.lockedNote}
          </p>
        </div>


      </div>

      {/* Tiga langkah: alasan menambahkan profil, ditulis sebagai hasil, bukan fitur. */}
      <div className="mt-6 rounded-2xl border border-sand bg-white p-5">
        <h3 className="font-heading text-sm font-extrabold text-secondary">{t.stepsTitle}</h3>
        <ol className="mt-3 space-y-2.5">
          {t.steps.map((step, index) => (
            <li key={step} className="flex items-start gap-3 text-sm leading-6 text-ink">
              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-secondary-soft text-[11px] font-extrabold text-secondary">
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
