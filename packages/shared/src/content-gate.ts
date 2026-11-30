/**
 * Aturan akses konten.
 *
 * Modelnya sederhana dan disengaja: hanya konten premium yang butuh login.
 * Konten non-premium dibaca/ditonton utuh oleh siapa pun — membatasi semua
 * konten (versi sebelumnya) membuat pengunjung tidak pernah tahu kualitas
 * isinya, dan itu justru menurunkan keinginan mendaftar.
 *
 * `isPremium` sudah ada di tabel contents dan bisa diatur dari panel admin,
 * jadi tidak perlu kolom baru.
 */

/** Detik video premium yang boleh ditonton pengunjung sebelum dijeda. */
export const VIDEO_PREVIEW_SECONDS = 10;

/**
 * Apakah konten ini terkunci untuk orang yang belum login?
 *
 * Satu tempat for the whole app: API memakai ini untuk memutuskan apakah
 * body dikirim utuh, web memakai ini untuk memutuskan paywall dan kunci video.
 * Kalau keduanya punya salinan logika sendiri, cepat atau lambat badge
 * "premium" di kartu dan isi yang benar-benar terkirim akan berbeda.
 */
export function isLockedForGuest(isPremium: boolean, isMember: boolean): boolean {
  return isPremium && !isMember;
}
