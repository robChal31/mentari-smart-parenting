/**
 * Nama cookie yang memuat salinan token sesi.
 *
 * File terpisah tanpa import apa pun supaya aman dipakai dari kode browser
 * maupun Server Component — `lib/session.ts` mengimpor `next/headers`, jadi
 * menariknya ke bundel klien akan gagal.
 */
export const SESSION_COOKIE = "mentari.session_token";
