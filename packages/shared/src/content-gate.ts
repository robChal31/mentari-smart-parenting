/**
 * Aturan pemotongan konten untuk pengunjung yang belum login.
 *
 * Ditaruh di packages/shared supaya API (yang memotong) dan web (yang
 * menampilkan ajakan) memakai angka dan aturan yang sama. Kalau keduanya
 * punya salinan sendiri, cepat atau lambat keduanya berbeda dan pengunjung
 * melihat "baca 32%" padahal yang terkirim 60%.
 */

/** Porsi body yang boleh dibaca pengunjung. */
export const LOCKED_BODY_RATIO = 0.35;

/** Minimal 2 blok, supaya artikel pendek tetap terasa bisa dibaca. */
export const MIN_VISIBLE_BLOCKS = 2;

/** Maksimal 6 blok, supaya artikel panjang tidak membanjiri layar pertama. */
export const MAX_VISIBLE_BLOCKS = 6;

/** Detik video yang boleh ditonton sebelum dijeda. */
export const VIDEO_PREVIEW_SECONDS = 45;

/**
 * Potong body untuk pengunjung.
 *
 * Mengembalikan `truncated: false` bila body terlalu pendek untuk dipotong —
 * memotong artikel 2 blok menyisakan satu paragraf dan justru terasa rusak.
 */
export function truncateBodyForGuest(body: string | null | undefined): {
  body: string | null;
  truncated: boolean;
  visiblePercent: number;
} {
  const blocks = (body ?? "").split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  if (!body || blocks.length <= MIN_VISIBLE_BLOCKS) {
    return { body: body ?? null, truncated: false, visiblePercent: 100 };
  }

  const count = Math.min(
    MAX_VISIBLE_BLOCKS,
    Math.max(MIN_VISIBLE_BLOCKS, Math.round(blocks.length * LOCKED_BODY_RATIO)),
  );

  return {
    body: blocks.slice(0, count).join("\n\n"),
    truncated: true,
    visiblePercent: Math.round((count / blocks.length) * 100),
  };
}
