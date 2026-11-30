"use client";

import { useState } from "react";
import Link from "next/link";
import { Play, ExternalLink, MonitorPlay, Music2, Camera, Lock } from "lucide-react";
import type { VideoSource } from "@/lib/video";

/**
 * Pemutar video untuk konten: YouTube, TikTok, Instagram, atau berkas langsung.
 *
 * Kenapa pakai "klik dulu baru load" (facade), bukan iframe langsung:
 *  - TikTok memuat sekitar 4,5 MB dalam 12 detik pertama, Instagram juga berat.
 *    Kalau iframe dipasang langsung, setiap pengunjung halaman artikel ikut
 *    menanggung beban itu walau tidak menonton.
 *  - Embed ketiga platform menaruh cookie pihak ketiga. Dengan facade, cookie
 *    baru muncul setelah pengunjung menyatakan mau menonton.
 *  - Tidak perlu `<script>` platform sama sekali; ketiganya punya bentuk iframe
 *    langsung, jadi tidak ada embed.js yang harus disuntik dan di-sync.
 *
 * Yang dirender setelah klik SELALU `embedUrl` hasil susunan `lib/video.ts`,
 * bukan string mentah dari admin.
 */

const ASPECT_CLASS: Record<VideoSource["aspect"], string> = {
  "16/9": "aspect-video",
  "9/16": "aspect-[9/16]",
  "4/5": "aspect-[4/5]",
};

const PROVIDER_STYLE: Record<
  VideoSource["provider"],
  { icon: React.ReactNode; tint: string; ring: string }
> = {
  youtube: {
    // lucide v1.70 menghapus ikon brand, jadi dipakai ikon generik + warna platform.
    icon: <MonitorPlay size={26} strokeWidth={1.8} aria-hidden />,
    tint: "bg-[#FF0000]",
    ring: "ring-[#FF0000]/25",
  },
  tiktok: {
    icon: <Music2 size={26} strokeWidth={1.8} aria-hidden />,
    tint: "bg-[#010101]",
    ring: "ring-black/25",
  },
  instagram: {
    icon: <Camera size={26} strokeWidth={1.8} aria-hidden />,
    tint: "bg-linear-to-br from-[#F58529] via-[#DD2A7B] to-[#8134AF]",
    ring: "ring-[#DD2A7B]/25",
  },
  file: {
    icon: <Play size={26} strokeWidth={1.8} aria-hidden />,
    tint: "bg-primary",
    ring: "ring-primary/25",
  },
};

/**
 * `gate` mengunci video untuk pengunjung yang belum login. Bentuknya berbeda
 * per platform, karena hanya YouTube yang bisa dibatasi durasinya:
 *
 *  - YouTube: pakai parameter `end` di embed, jadi video benar-benar berhenti
 *    di detik yang ditentukan lalu menampilkan layar akhir YouTube.
 *  - TikTok/Instagram: tidak ada API pembatas durasi untuk embed. Karena itu
 *    yang dibatasi adalah AKSESNYA — pemutar tidak dirender sama sekali,
 *    hanya kartu "daftar untuk menonton".
 *  - Berkas langsung: elemen <video> dipasangi onTimeUpdate yang menjeda
 *    pemutaran saat melewati batas, lalu menampilkan lapisan kunci.
 */
export function VideoEmbed({
  source,
  title,
  playLabel,
  externalLabel,
  gate,
}: {
  source: VideoSource;
  title: string;
  playLabel: string;
  externalLabel: string;
  gate?: {
    locked: boolean;
    /** Detik pemutaran yang boleh ditonton sebelum dijeda. */
    previewSeconds: number;
    slug: string;
    /** YouTube: benar-benar dibatasi durasinya (bisa pratinjau). */
    allowPreview: boolean;
    labels: { title: string; body: string; cta: string; hint: string };
  };
}) {
  const [active, setActive] = useState(false);
  const [blocked, setBlocked] = useState(false);
  // Cuplikan YouTube sudah habis: pemutar diganti kartu terkunci. Parameter
  // `end` saja tidak cukup — pengunjung bisa menekan putar ulang atau menggeser
  // progres, dan embed akan memutar terus.
  const [previewEnded, setPreviewEnded] = useState(false);
  const gateLocked = Boolean(gate?.locked);

  // ===== Kartu terkunci: tidak ada pemutar sama sekali =====
  if (gateLocked && gate && !gate.allowPreview) {
    return (
      <LockedVideoCard
        labels={gate.labels}
        slug={gate.slug}
        title={title}
        aspect={ASPECT_CLASS[source.aspect]}
        vertical={source.aspect !== "16/9"}
        providerIcon={PROVIDER_STYLE[source.provider].icon}
      />
    );
  }

  // YouTube terkunci: embed dibatasi dengan parameter `end`.
  const embedUrl =
    gateLocked && gate
      ? `${source.embedUrl}${source.embedUrl.includes("?") ? "&" : "?"}end=${gate.previewSeconds}`
      : source.embedUrl;

  // Berkas video langsung: pakai <video> native, tanpa facade (ringan).
  if (source.provider === "file") {
    return (
      <figure className="relative mt-6 overflow-hidden rounded-3xl border border-sand bg-black shadow-sm">
        <video
          controls
          preload="metadata"
          playsInline
          className={`${ASPECT_CLASS[source.aspect]} w-full`}
          aria-label={title}
          onTimeUpdate={(event) => {
            if (!gateLocked || !gate) return;
            const el = event.currentTarget;
            if (el.currentTime >= gate.previewSeconds) {
              el.pause();
              el.currentTime = gate.previewSeconds;
              setBlocked(true);
            }
          }}
        >
          <source src={embedUrl} />
        </video>
        {blocked && gate && (
          <div className="absolute inset-0 grid place-items-center bg-secondary-deep/85 p-4 text-center backdrop-blur-sm">
            <div>
              <Lock size={22} className="mx-auto text-cream/80" aria-hidden />
              <p className="mt-2 font-heading text-sm font-extrabold text-white">{gate.labels.title}</p>
              <Link
                href={`/register?next=${encodeURIComponent(`/contents/${gate.slug}`)}`}
                className="mt-3 inline-flex min-h-10 items-center rounded-full bg-primary px-4 py-2 text-xs font-bold text-white transition hover:bg-primary-deep"
              >
                {gate.labels.cta}
              </Link>
            </div>
          </div>
        )}
      </figure>
    );
  }

  const style = PROVIDER_STYLE[source.provider];
  // TikTok dan Instagram butuh lebar terbatas; kalau dipaksa selebar kolom
  // artikel, player vertikalnya jadi terlalu besar dan terpotong.
  const vertical = source.aspect !== "16/9";

  if (active) {
    // Batas keras untuk pengunjung: setelah cuplikan habis, iframe dibuang dan
    // diganti kartu terkunci. Tanpa ini, `?end=10` hanya memindahkan titik
    // berhenti — menekan putar ulang memutar lagi dari awal, berkali-kali.
    if (gateLocked && gate && previewEnded) {
      return (
        <LockedVideoCard
          labels={gate.labels}
          slug={gate.slug}
          title={title}
          aspect={ASPECT_CLASS[source.aspect]}
          vertical={vertical}
          providerIcon={style.icon}
        />
      );
    }

    return (
      <figure className="mt-6">
        <div
          className={
            vertical
              ? "mx-auto w-full max-w-[420px] overflow-hidden rounded-3xl border border-sand bg-black shadow-sm"
              : "overflow-hidden rounded-3xl border border-sand bg-black shadow-sm"
          }
        >
          <iframe
            src={embedUrl}
            title={`${source.label}: ${title}`}
            className={`${ASPECT_CLASS[source.aspect]} w-full`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            loading="lazy"
            onLoad={
              gateLocked && gate
                ? () => {
                    // Embed tidak memberi tahu posisi waktunya, jadi durasi
                    // cuplikan dijadikan batas atas: begitu 10 detik lewat,
                    // pemutar dilepas. Kalau pengunjung menjeda, hitungannya
                    // tetap jalan — sedikit longgar, tapi tidak bisa diakali.
                    window.setTimeout(() => setPreviewEnded(true), gate.previewSeconds * 1000);
                  }
                : undefined
            }
          />
        </div>
        {/* Tautan "buka di platform" hanya untuk konten yang terbuka. Untuk
            konten terkunci, tautan itu sama saja dengan membuka videonya utuh
            di tab baru — pintu belakang yang membatalkan seluruh gerbang. */}
        {!(gateLocked && gate) && (
          <figcaption className="mt-2 flex items-center justify-end gap-1.5 text-[11px] text-muted">
            <ExternalLink size={11} aria-hidden />
            <a
              href={source.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold transition hover:text-primary hover:underline"
            >
              {externalLabel}
            </a>
          </figcaption>
        )}
      </figure>
    );
  }

  // ===== Facade: menampilkan platform + tombol putar, belum memuat apa pun =====
  return (
    <figure className="mt-6">
      <button
        type="button"
        onClick={() => setActive(true)}
        className={
          vertical
            ? "group mx-auto flex w-full max-w-[420px] flex-col overflow-hidden rounded-3xl border border-sand bg-secondary text-left shadow-sm transition hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            : "group flex w-full flex-col overflow-hidden rounded-3xl border border-sand bg-secondary text-left shadow-sm transition hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        }
        aria-label={`${playLabel} — ${source.label}: ${title}`}
      >
        <div
          className={`${ASPECT_CLASS[source.aspect]} relative grid w-full place-items-center bg-linear-to-br from-secondary-deep via-secondary to-[#0B3E68]`}
        >
          {/* pola titik halus, senada dengan hero */}
          <span aria-hidden className="dot-grid absolute inset-0 opacity-40" />
          <span
            className={`relative grid h-16 w-16 place-items-center rounded-full ${style.tint} text-white shadow-lg ring-4 ${style.ring} transition-transform group-hover:scale-105`}
          >
            {style.icon}
          </span>
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] sm:text-[10px] font-extrabold uppercase tracking-[0.14em] text-white/90 backdrop-blur">
            {source.label}
          </span>
        </div>
        <span className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="inline-flex items-center gap-2 text-xs font-bold text-white">
            <Play size={13} aria-hidden className="fill-current" />
            {playLabel}
          </span>
          {gateLocked && gate ? (
            // Pengunjung perlu tahu bahwa yang diputar hanya cuplikan —
            // kalau tidak, video yang berhenti mendadak terasa rusak.
            <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-1 text-[10px] font-extrabold text-white">
              <Lock size={9} aria-hidden /> {gate.labels.hint}
            </span>
          ) : (
            <span className="text-[11px] sm:text-[10px] font-semibold text-white/55">{externalLabel}</span>
          )}
        </span>
      </button>
    </figure>
  );
}

/**
 * Kartu pengganti pemutar untuk platform yang tidak punya pembatas durasi
 * (TikTok, Instagram, dan YouTube saat pratinjau tidak diizinkan).
 *
 * Sengaja TIDAK memuat iframe sama sekali: kalau pemutarnya dirender, isinya
 * bisa ditonton penuh lewat tautan "buka di platform" atau dengan menyunting
 * parameter URL. Yang ditampilkan hanya identitas platform + ajakan daftar.
 */
function LockedVideoCard({
  labels,
  slug,
  title,
  aspect,
  vertical,
  providerIcon,
}: {
  labels: { title: string; body: string; cta: string; hint: string };
  slug: string;
  title: string;
  aspect: string;
  vertical: boolean;
  providerIcon: React.ReactNode;
}) {
  return (
    <figure className="anim-rise-in mt-6">
      <div
        className={
          vertical
            ? `relative mx-auto grid w-full max-w-[420px] place-items-center overflow-hidden rounded-2xl border border-sand bg-secondary-soft/40 sm:rounded-3xl ${aspect}`
            : `relative grid w-full place-items-center overflow-hidden rounded-2xl border border-sand bg-secondary-soft/40 sm:rounded-3xl ${aspect}`
        }
      >
        <div aria-hidden className="absolute inset-0 bg-linear-to-br from-sand/50 to-cream/30" />
        <div className="relative px-4 text-center sm:px-6">
          <span className="mx-auto grid h-10 w-10 place-items-center rounded-xl bg-secondary text-cream sm:h-12 sm:w-12 sm:rounded-2xl">
            {providerIcon}
          </span>
          <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-cream sm:mt-3">
            <Lock size={10} aria-hidden /> {labels.title}
          </p>
          <p className="mt-1.5 line-clamp-1 text-[13px] font-semibold text-secondary sm:mt-2 sm:text-sm">
            {title}
          </p>
          <p className="mx-auto mt-1 max-w-[30ch] text-[11.5px] leading-4.5 text-ink/65 sm:max-w-none sm:text-xs sm:leading-5">
            {labels.body}
          </p>
          <Link
            href={`/login?next=${encodeURIComponent(`/contents/${slug}`)}`}
            className="mt-2.5 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-[11.5px] font-bold text-white transition-all duration-200 hover:bg-primary-deep hover:shadow-[0_8px_20px_rgba(193,78,34,0.22)] active:scale-[0.98] sm:mt-3 sm:min-h-10 sm:text-xs"
          >
            {labels.cta}
          </Link>
        </div>
      </div>
    </figure>
  );
}
