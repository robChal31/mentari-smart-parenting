"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Baby, Brain, CheckCircle2, Circle, HeartHandshake, Loader2,
  Palette, Sparkles, Speech, TriangleAlert,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { DevelopmentPageSkeleton } from "@/components/page-skeleton";
import { DevelopmentPreview } from "@/components/development-preview";
import { useDictionary } from "@/components/i18n-provider";
import { apiData } from "@/lib/client-api";
import { Combobox } from "@/components/combobox";
import { format } from "@/lib/i18n/format";
import type { ChildDto } from "@mentari/shared";

interface MilestoneRow {
  id: string;
  title: string;
  description: string | null;
  category: string;
  ageGroupSlug: string;
  ageGroupName: string;
  sortOrder: number;
  isCompleted: boolean;
  completedAt: string | null;
  notes: string | null;
}

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  PHYSICAL: <Baby size={17} />,
  LANGUAGE: <Speech size={17} />,
  COGNITIVE: <Brain size={17} />,
  SOCIAL_EMOTIONAL: <HeartHandshake size={17} />,
  CREATIVE: <Palette size={17} />,
};
// Warna per domain perkembangan. Tiap domain tetap punya identitas sendiri,
// tapi semuanya diambil dari palet — versi sebelumnya memakai orange/sky/
// violet/rose yang tidak ada di palet dan terlihat asing di atas krem.
// Semua pasangan teks-latar di bawah diukur lulus AA.
const CATEGORY_TINTS: Record<string, string> = {
  PHYSICAL: "bg-[#FBE7C8] text-[#7A4E00]",          // oranye fase Bayi
  LANGUAGE: "bg-accent-soft text-accent-deep",        // biru
  COGNITIVE: "bg-[#EDE4F2] text-[#5B3D6B]",          // ungu redup
  SOCIAL_EMOTIONAL: "bg-danger-soft text-danger",     // merah muda hangat
  CREATIVE: "bg-success-soft text-success",           // hijau
};

export default function DevelopmentPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const dict = useDictionary();
  const [children, setChildren] = useState<ChildDto[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [milestones, setMilestones] = useState<MilestoneRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!isLoading && !user) router.replace("/login?next=/development");
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    setLoadError(false);
    apiData<ChildDto[]>("/children")
      .then((rows) => {
        setChildren(rows);
        if (rows[0]) setSelectedId(rows[0].id);
        else setLoading(false);
      })
      .catch(() => {
        setLoadError(true);
        setLoading(false);
      });
  }, [user, reloadKey]);

  useEffect(() => {
    if (!selectedId) return;
    setLoading(true);
    setLoadError(false);
    apiData<MilestoneRow[]>(`/milestones?childId=${encodeURIComponent(selectedId)}`)
      .then(setMilestones)
      .catch(() => {
        setMilestones([]);
        setLoadError(true);
      })
      .finally(() => setLoading(false));
  }, [selectedId, reloadKey]);

  const toggle = useCallback(async (milestone: MilestoneRow) => {
    setToggling(milestone.id);
    const next = !milestone.isCompleted;
    setMilestones((rows) => rows.map((m) => (m.id === milestone.id ? { ...m, isCompleted: next, completedAt: next ? new Date().toISOString() : null } : m)));
    try {
      await apiData(`/milestones/${milestone.id}/toggle?childId=${encodeURIComponent(selectedId)}`, {
        method: "PUT",
        body: { isCompleted: next },
      });
    } catch {
      setMilestones((rows) => rows.map((m) => (m.id === milestone.id ? { ...m, isCompleted: !next } : m)));
    } finally {
      setToggling(null);
    }
  }, [selectedId]);

  const groups = useMemo(() => {
    const map = new Map<string, MilestoneRow[]>();
    for (const milestone of milestones) {
      const list = map.get(milestone.category) ?? [];
      list.push(milestone);
      map.set(milestone.category, list);
    }
    return [...map.entries()];
  }, [milestones]);

  const done = milestones.filter((m) => m.isCompleted).length;
  const pct = milestones.length ? Math.round((done / milestones.length) * 100) : 0;
  const selectedChild = children.find((c) => c.id === selectedId);

  if (isLoading || !user) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6" aria-busy="true" aria-label={dict.errors.loadingAria}>
        <DevelopmentPageSkeleton />
      </div>
    );
  }

  if (!loading && loadError) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-primary-soft text-primary">
          <TriangleAlert size={30} aria-hidden />
        </span>
        <h1 className="mt-6 font-heading text-2xl font-extrabold text-secondary">{dict.common.loadError}</h1>
        <p className="mt-2 text-sm text-muted">{dict.errors.errorSub}</p>
        <button
          onClick={() => { setLoading(true); setLoadError(false); setReloadKey((key) => key + 1); }}
          className="mt-6 rounded-2xl bg-primary px-6 py-3 text-sm font-bold text-white transition hover:bg-primary-deep"
        >
          {dict.common.retry}
        </button>
      </div>
    );
  }

  if (!loading && children.length === 0) {
    return (
      <div className="pt-12">
        {/*
          Pengunjung tanpa profil anak dulu hanya melihat satu kalimat dan satu
          tombol, tanpa gambaran apa pun tentang isi halaman ini. Sekarang
          pratinjaunya ikut ditampilkan, ditandai jelas sebagai contoh.
        */}
        <div className="mx-auto max-w-lg px-4 text-center">
          <Baby size={44} className="mx-auto text-secondary/40" aria-hidden />
          <h1 className="mt-4 font-heading text-2xl font-extrabold text-secondary">{dict.development.noChildrenTitle}</h1>
          <p className="mt-2 text-sm leading-6 text-muted">{dict.development.noChildrenSub}</p>
          <Link href="/profile" className="mt-6 inline-block rounded-2xl bg-primary px-6 py-3 text-sm font-bold text-white transition hover:bg-primary-deep">{dict.development.addChildCta}</Link>
        </div>
        <DevelopmentPreview
          t={{
            kicker: dict.development.previewKicker,
            title: dict.development.previewTitle,
            sub: dict.development.previewSub,
            badge: dict.development.previewBadge,
            childName: dict.development.previewChildName,
            childAge: dict.development.previewChildAge,
            childHint: dict.development.previewChildHint,
            progress: dict.development.previewProgress,
            progressValue: dict.development.previewProgressValue,
            progressNote: dict.development.previewProgressNote,
            sampleNote: dict.development.previewSampleNote,
            stepsTitle: dict.development.previewStepsTitle,
            steps: [
              dict.development.previewStep1,
              dict.development.previewStep2,
              dict.development.previewStep3,
            ],
            lockedNote: dict.development.previewLockedNote,
          }}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-primary">{dict.development.kicker}</p>
          <h1 className="mt-1 font-heading text-3xl font-extrabold text-secondary">{dict.development.title}</h1>
          {selectedChild && <p className="mt-1 text-sm text-muted">{selectedChild.name} · {selectedChild.ageLabel}</p>}
        </div>
        {children.length > 1 && (
          <Combobox
            ariaLabel={dict.development.selectChild}
            options={children.map((child) => ({ value: child.id, label: child.name }))}
            value={selectedId}
            onChange={setSelectedId}
            className="w-48"
            panelClassName="min-w-[12rem]"
          />
        )}
      </header>

      {/* Overall progress */}
      <div className="mt-6 rounded-3xl bg-secondary p-6 text-white">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] sm:text-[10px] font-extrabold uppercase tracking-[0.16em] text-accent-on-dark"><Sparkles size={12} aria-hidden /> {dict.development.overallTitle}</p>
            <p className="mt-1 font-heading text-2xl font-extrabold">{format(dict.development.milestonesDone, { done, total: milestones.length })}</p>
          </div>
          <span className="grid h-16 w-16 place-items-center rounded-2xl bg-white/10 font-heading text-xl font-extrabold text-accent-on-dark">{pct}%</span>
        </div>
        <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full bg-linear-to-r from-accent-bright to-success transition-all duration-500" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {/* Milestones grouped by category */}
      {loading ? (
        <div className="mt-6 space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="surface p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div className="skeleton-on-card h-7 w-7 rounded-xl" />
                  <div className="skeleton-on-card h-4 w-40" />
                </div>
                <div className="skeleton-on-card h-5 w-16 rounded-full" />
              </div>
              <div className="mt-4 space-y-3">
                {[0, 1, 2].map((j) => (
                  <div key={j} className="flex items-center gap-3">
                    <div className="skeleton-on-card h-5 w-5 shrink-0 rounded-full" />
                    <div className="skeleton-on-card h-3 flex-1" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        groups.map(([category, rows]) => {
          const meta = {
            label: (dict.development.categories as Record<string, string>)[category] ?? category,
            icon: CATEGORY_ICONS[category] ?? <Brain size={17} />,
            tint: CATEGORY_TINTS[category] ?? "bg-sand text-ink",
          };
          const completed = rows.filter((r) => r.isCompleted).length;
          return (
            <section key={category} className="mt-6 overflow-hidden surface" aria-labelledby={`kat-${category}`}>
              <div className="flex items-center gap-3 border-b border-sand bg-cream/40 px-5 py-4">
                <span className={`grid h-10 w-10 place-items-center rounded-2xl ${meta.tint}`}>{meta.icon}</span>
                <div>
                  <h2 id={`kat-${category}`} className="font-heading text-sm font-extrabold text-secondary">{meta.label}</h2>
                  <p className="text-[11px] sm:text-[10px] font-semibold text-muted">{format(dict.development.achievedOf, { done: completed, total: rows.length })}</p>
                </div>
              </div>
              <ul className="divide-y divide-sand/70">
                {rows.map((milestone) => {
                  const checked = milestone.isCompleted;
                  const busy = toggling === milestone.id;
                  return (
                    <li key={milestone.id}>
                      <button
                        onClick={() => toggle(milestone)}
                        disabled={busy}
                        aria-pressed={checked}
                        className="flex w-full items-start gap-3 px-5 py-4 text-left transition hover:bg-cream/60 disabled:opacity-70"
                      >
                        {busy ? (
                          <Loader2 size={20} className="mt-0.5 shrink-0 animate-spin text-primary" aria-hidden />
                        ) : checked ? (
                          <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-accent-deep" fill="var(--color-success-soft)" aria-hidden />
                        ) : (
                          <Circle size={20} className="mt-0.5 shrink-0 text-sand" aria-hidden />
                        )}
                        <span>
                          <span className={`block text-sm font-semibold leading-snug ${checked ? "text-muted line-through decoration-accent/60" : "text-ink"}`}>{milestone.title}</span>
                          <span className="mt-0.5 block text-[11px] sm:text-[10px] font-medium text-muted">{milestone.ageGroupName}</span>
                          {milestone.description && <span className="mt-1 block text-[11px] leading-5 text-muted">{milestone.description}</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}
