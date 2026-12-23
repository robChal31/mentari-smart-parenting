"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminErrorBanner } from "@/components/admin/admin-error";
import {
  BookOpenText, Boxes, CheckCircle2, Eye, MousePointerClick, Star, Users,
} from "lucide-react";
import { useDictionary, useLocale } from "@/components/i18n-provider";
import { ExportButton } from "@/components/admin/export-button";
import { apiData } from "@/lib/client-api";
import { formatViews, formatDate } from "@/lib/format";
import { format } from "@/lib/i18n/format";
import type { ContentSummaryDto } from "@mentari/shared";

interface Overview {
  stats: {
    totalUsers: number; totalContents: number; publishedContents: number;
    totalProducts: number; activeProducts: number; totalChildren: number;
    views30d: number; clicks30d: number;
  };
  viewsByDay: Array<{ date: string; views: number }>;
  topContents: ContentSummaryDto[];
  topProducts: Array<{ productId: string; name: string; slug: string; clicks: number }>;
  // Rata-rata rating pengalaman (pop-up rating). null = belum ada responden.
  ratings: {
    respondents: number;
    avgUsefulness: number | null;
    avgSatisfaction: number | null;
  };
}

export function OverviewTab() {
  const dict = useDictionary();
  const locale = useLocale();
  const [data, setData] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    apiData<Overview>("/admin/overview").then(setData).catch(() => setFailed(true));
  }, []);

  useEffect(() => { load(); }, [load]);

  if (failed) return <AdminErrorBanner onRetry={load} />;
  if (!data) {
    /* Ditiru dari grid kartu asli (2/3/6 kolom, tiap kartu: ikon 9x9, angka, label),
       lalu dua panel grafik/tabel di bawahnya. Versi lama hanya 8 kotak h-24 datar. */
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="surface p-4">
              <div className="skeleton-on-card h-9 w-9 rounded-2xl" />
              <div className="skeleton-on-card mt-2 h-6 w-12" />
              <div className="skeleton-on-card mt-1.5 h-2.5 w-20" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="surface p-5">
              <div className="skeleton-on-card h-4 w-32" />
              <div className="mt-4 flex items-end gap-2">
                {[40, 68, 52, 80, 60, 90, 72].map((h, j) => (
                  <div key={j} className="skeleton-on-card flex-1 rounded-t-lg" style={{ height: h }} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const { stats, viewsByDay, topContents, topProducts, ratings } = data;
  const maxViews = Math.max(...viewsByDay.map((d) => d.views), 1);
  // Ringkasan 14 hari terakhir dari data yang sudah ada — tidak perlu
  // endpoint baru, cukup dijumlahkan di klien.
  const totals = {
    views: viewsByDay.reduce((sum, d) => sum + d.views, 0),
    clicks: stats.clicks30d,
    avgPerDay: viewsByDay.length
      ? Math.round(viewsByDay.reduce((sum, d) => sum + d.views, 0) / viewsByDay.length)
      : 0,
  };
  const cards = [
    { label: dict.admin.stats.users, value: stats.totalUsers, icon: <Users size={17} /> },
    { label: dict.admin.stats.publishedContents, value: `${stats.publishedContents}/${stats.totalContents}`, icon: <BookOpenText size={17} /> },
    { label: dict.admin.stats.activeProducts, value: `${stats.activeProducts}/${stats.totalProducts}`, icon: <Boxes size={17} /> },
    { label: dict.admin.stats.childrenProfiles, value: stats.totalChildren, icon: <CheckCircle2 size={17} /> },
    { label: dict.admin.stats.views30d, value: stats.views30d, icon: <Eye size={17} /> },
    { label: dict.admin.stats.clicks30d, value: stats.clicks30d, icon: <MousePointerClick size={17} /> },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {cards.map((card) => (
          <div key={card.label} className="surface p-4">
            <span className="grid h-9 w-9 place-items-center rounded-2xl bg-primary-soft text-primary-deep">{card.icon}</span>
            <p className="mt-2 font-heading text-xl font-extrabold text-secondary">{card.value}</p>
            <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-muted">{card.label}</p>
          </div>
        ))}
      </div>

      {/* Ringkasan harian: satu baris per tanggal, bisa diunduh sebagai CSV.
          Ditaruh di sini karena inilah yang dipakai untuk laporan bulanan —
          tren dari hari ke hari, bukan daftar konten. */}
      <section className="surface p-6" aria-label={dict.admin.insightTitle}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-sm font-extrabold text-secondary">{dict.admin.insightTitle}</h2>
            <p className="mt-1 text-xs text-muted">{dict.admin.insightSub}</p>
          </div>
          <ExportButton kind="insight" />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            { label: dict.admin.insightViews, value: totals.views, tone: "text-secondary" },
            { label: dict.admin.insightClicks, value: totals.clicks, tone: "text-accent-deep" },
            { label: dict.admin.insightAvg, value: totals.avgPerDay, tone: "text-primary" },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-sand bg-cream/40 px-4 py-3">
              <p className={`font-heading text-xl font-extrabold ${item.tone}`}>{item.value}</p>
              <p className="mt-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted">{item.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Rating pengalaman dari pop-up rating: dua pertanyaan, skala 1–5.
          Angka rata-rata dibulatkan 1 desimal di server; "—" berarti belum
          ada responden (jangan tampilkan 0 — 0 bukan skor yang valid). */}
      <section className="surface p-6" aria-label={dict.admin.ratingTitle}>
        <h2 className="font-heading text-sm font-extrabold text-secondary">{dict.admin.ratingTitle}</h2>
        <p className="mt-1 text-xs text-muted">
          {ratings.respondents > 0
            ? format(dict.admin.ratingSub, { count: ratings.respondents })
            : dict.admin.ratingEmpty}
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            { label: dict.admin.ratingUsefulness, value: ratings.avgUsefulness, tone: "text-primary" },
            { label: dict.admin.ratingSatisfaction, value: ratings.avgSatisfaction, tone: "text-secondary" },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-sand bg-cream/40 px-4 py-3">
              <p className={`inline-flex items-center gap-1.5 font-heading text-xl font-extrabold ${item.tone}`}>
                <Star size={15} className="fill-current" aria-hidden />
                {item.value != null
                  ? new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(item.value)
                  : "—"}
              </p>
              <p className="mt-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted">{item.label}</p>
            </div>
          ))}
          <div className="rounded-2xl border border-sand bg-cream/40 px-4 py-3">
            <p className="font-heading text-xl font-extrabold text-accent-deep">{ratings.respondents}</p>
            <p className="mt-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted">{dict.admin.ratingRespondents}</p>
          </div>
        </div>
      </section>

      <section className="surface p-6" aria-label={dict.admin.views14Aria}>
        <h2 className="font-heading text-sm font-extrabold text-secondary">{dict.admin.views14}</h2>
        {/* 14 kolom berlabel "dd/mm" selebar 25px tidak muat di 390px: kolom
            dipaksa melebar dan seluruh halaman ikut bergeser ke samping. Di
            layar kecil tanggal diringkas jadi "d" saja (tanggal penuh tetap
            ada di tooltip & CSV), dan gap dirapatkan. */}
        <div className="mt-4 flex h-36 items-end gap-1 sm:gap-2.5">
          {viewsByDay.map((day) => (
            <div key={day.date} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[9px] font-bold text-secondary opacity-0 transition group-hover:opacity-100">{day.views}</span>
              <div
                className="w-full rounded-t-lg bg-linear-to-t from-primary to-primary-bright transition-all duration-300"
                style={{ height: `${Math.max(4, (day.views / maxViews) * 100)}%` }}
                title={`${formatDate(day.date, locale)}: ${day.views}`}
              />
              <span className="text-[8px] font-semibold text-muted">
                <span className="hidden sm:inline">{day.date.slice(8, 10)}/{day.date.slice(5, 7)}</span>
                <span className="sm:hidden">{Number(day.date.slice(8, 10))}</span>
              </span>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="surface p-6" aria-label={dict.admin.topContents}>
          <h2 className="font-heading text-sm font-extrabold text-secondary">{dict.admin.topContents}</h2>
          <ol className="mt-3 divide-y divide-sand/70">
            {topContents.map((content, index) => (
              <li key={content.id} className="flex items-center gap-3 py-2.5">
                <span className="font-heading text-sm font-extrabold text-sand">0{index + 1}</span>
                <a href={`/contents/${content.slug}`} className="line-clamp-1 flex-1 text-xs font-semibold text-ink hover:text-secondary">{content.title}</a>
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] sm:text-[10px] font-bold text-muted"><Eye size={11} />{formatViews(content.viewCount, dict.time)}</span>
              </li>
            ))}
          </ol>
        </section>
        <section className="surface p-6" aria-label={dict.admin.topProductsClicked}>
          <h2 className="font-heading text-sm font-extrabold text-secondary">{dict.admin.topProductsClicked}</h2>
          <ol className="mt-3 divide-y divide-sand/70">
            {topProducts.map((product, index) => (
              <li key={product.productId} className="flex items-center gap-3 py-2.5">
                <span className="font-heading text-sm font-extrabold text-sand">0{index + 1}</span>
                <span className="line-clamp-1 flex-1 text-xs font-semibold text-ink">{product.name}</span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] sm:text-[10px] font-bold text-accent-deep"><MousePointerClick size={11} />{product.clicks}</span>
              </li>
            ))}
            {topProducts.length === 0 && <li className="py-4 text-xs text-muted">{dict.admin.noClicks}</li>}
          </ol>
        </section>
      </div>
    </div>
  );
}
