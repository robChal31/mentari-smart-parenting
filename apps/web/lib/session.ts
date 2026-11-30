import { cookies } from "next/headers";

/**
 * Token sesi untuk render di server.
 *
 * Token utama hidup di localStorage (lihat client-api.ts) dan tidak terlihat
 * oleh Server Component. Salinan cookie ditulis setiap kali token berubah,
 * jadi di sini cukup membacanya dan meneruskannya ke API.
 *
 * Sengaja dipisah dari client-api.ts: file itu berisi kode browser, dan
 * mengimpornya dari Server Component menarik seluruh modul klien ikut serta.
 */
import { SESSION_COOKIE } from "./session-cookie";

export async function readSessionToken(): Promise<string | null> {
  try {
    const value = (await cookies()).get(SESSION_COOKIE)?.value;
    return value ? decodeURIComponent(value) : null;
  } catch {
    // cookies() tidak tersedia di luar request (mis. build statis).
    return null;
  }
}
