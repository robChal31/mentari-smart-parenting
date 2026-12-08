"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarRange, Download, Loader2, TriangleAlert } from "lucide-react";
import { getToken } from "@/lib/client-api";
import { useDictionary } from "@/components/i18n-provider";

/**
 * Tombol unduh CSV dengan pemilih rentang tanggal.
 *
 * Kenapa memakai `fetch` + blob, bukan `<a href="/api/v1/admin/export/...">`:
 * endpoint ekspor butuh header Authorization (Bearer), dan tautan biasa tidak
 * bisa membawa header. Akibatnya file harus diambil lewat fetch, lalu disimpan
 * sebagai blob.
 *
 * Kenapa tanggal opsional: laporan "semua waktu" tetap berguna, jadi kedua
 * kolom boleh kosong. Yang divalidasi hanya urutannya — `from` setelah `to`
 * hampir selalu salah ketik, bukan niat.
 */

export type ExportKind = "contents" | "products" | "insight" | "users";

export function ExportButton({ kind }: { kind: ExportKind }) {
  const dict = useDictionary();
  const t = dict.admin;
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  /**
   * Panel diposisikan `fixed` dan dijepit ke dalam viewport.
   *
   * `absolute right-0` tidak cukup: di layar sempit tombol turun ke sisi kiri
   * kartu karena flex-wrap, sehingga panel melebar keluar layar dan kolom
   * tanggalnya tidak bisa dijangkau. Hitung posisi dari tombol setiap kali
   * dibuka, lalu geser ke kiri sebanyak yang diperlukan agar tetap terlihat.
   */
  function openPanel() {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(320, window.innerWidth - 24);
    const left = Math.min(Math.max(12, rect.right - width), window.innerWidth - width - 12);
    setPos({ top: rect.bottom + 8, left });
    setOpen(true);
  }

  // Panel yang menempel pada tombol akan tertinggal saat halaman digulir.
  // Menutupnya saat gulir lebih jujur daripada membiarkannya mengambang.
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const invalidRange = Boolean(from && to && from > to);

  async function download() {
    if (invalidRange) return;
    setBusy(true);
    setError(null);
    setTruncated(false);
    try {
      const params = new URLSearchParams();
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const qs = params.toString();

      const token = getToken();
      const res = await fetch(`/api/v1/admin/export/${kind}${qs ? `?${qs}` : ""}`, {
        headers: token ? { authorization: `Bearer ${token}` } : {},
      });

      if (!res.ok) {
        setError(t.exportFailed);
        return;
      }

      // Batas baris ditandai server lewat header, supaya orang tahu filenya
      // tidak memuat semuanya — bukan mengira itu seluruh data.
      const isTruncated = res.headers.get("X-Export-Truncated") === "true";
      setTruncated(isTruncated);

      const blob = await res.blob();
      const stamp = new Date().toISOString().slice(0, 10);
      const name = `${kind}_${from || "awal"}_${to || "kini"}_${stamp}.csv`;

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Objek URL ditahan sampai browser selesai membaca blob; melepasnya
      // langsung bisa membatalkan unduhan di beberapa browser.
      setTimeout(() => URL.revokeObjectURL(url), 10_000);

      // Panel ditutup setelah berhasil. Kalau tetap terbuka, klik berikutnya
      // pada tombol "Unduh CSV" justru menutupnya — terasa seperti aksi gagal.
      // Pengecualian: file terpotong, karena peringatannya harus tetap terbaca.
      if (!isTruncated) setOpen(false);
    } catch {
      setError(t.exportFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => (open ? setOpen(false) : openPanel())}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-2xl border border-sand bg-white px-3.5 py-2 text-xs font-bold text-ink/80 transition hover:border-secondary/35 hover:text-secondary"
      >
        <Download size={14} aria-hidden /> {t.exportCsv}
      </button>

      {open && pos && (
        <div
          style={{ top: pos.top, left: pos.left }}
          className="fixed z-50 w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl border border-sand bg-white p-4 shadow-lg"
        >
          <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-muted">
            <CalendarRange size={12} aria-hidden /> {t.exportRange}
          </p>
          <p className="mt-1 text-[11px] leading-5 text-muted">
            {kind === "users" ? t.exportUsersHint : t.exportRangeHint}
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="text-[11px] font-bold text-muted">
              {t.exportFrom}
              <input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(e) => setFrom(e.target.value)}
                className="mt-1 w-full rounded-xl border border-sand px-2.5 py-2 text-xs text-ink outline-none focus:border-primary"
              />
            </label>
            <label className="text-[11px] font-bold text-muted">
              {t.exportTo}
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => setTo(e.target.value)}
                className="mt-1 w-full rounded-xl border border-sand px-2.5 py-2 text-xs text-ink outline-none focus:border-primary"
              />
            </label>
          </div>

          {invalidRange && (
            <p role="alert" className="mt-2 text-[11px] font-semibold text-danger">
              {t.exportInvalidRange}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-2 inline-flex items-start gap-1 text-[11px] font-semibold text-danger">
              <TriangleAlert size={12} className="mt-0.5 shrink-0" aria-hidden /> {error}
            </p>
          )}
          {truncated && (
            <p role="status" className="mt-2 text-[11px] font-semibold text-primary">
              {t.exportTruncated}
            </p>
          )}

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={download}
              disabled={busy || invalidRange}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-white transition hover:bg-primary-deep disabled:opacity-60"
            >
              {busy ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Download size={13} aria-hidden />}
              {busy ? t.exportBusy : t.exportNow}
            </button>
            <button
              type="button"
              onClick={() => { setFrom(""); setTo(""); setError(null); setTruncated(false); }}
              className="rounded-xl border border-sand px-3 py-2 text-xs font-bold text-ink/70 transition hover:border-secondary/35"
            >
              {t.exportAll}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
