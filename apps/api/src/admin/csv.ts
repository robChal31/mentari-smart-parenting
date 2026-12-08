/**
 * Pembuat CSV untuk ekspor laporan admin.
 *
 * Ditulis sendiri, bukan memakai pustaka: kebutuhannya sempit dan bagian yang
 * rawan justru escaping, yang lebih mudah diaudit kalau 40 baris dan bukan
 * dependensi baru.
 *
 * Tiga hal yang mudah salah dan sengaja ditangani di sini:
 *
 * 1. **Escaping.** Nilai yang memuat koma, kutip, atau baris baru harus
 *    dibungkus kutip ganda, dan kutip di dalamnya digandakan. Kalau tidak,
 *    satu judul konten berisi koma akan menggeser seluruh kolom setelahnya.
 * 2. **CSV injection.** Excel menjalankan sel yang dimulai `=`, `+`, `-`, `@`,
 *    tab, atau CR. Judul konten berasal dari admin (bisa juga dari input luar),
 *    dan file laporan biasanya dibuka di komputer orang lain. Nilai seperti itu
 *    diberi awalan `'` supaya Excel memperlakukannya sebagai teks.
 * 3. **BOM.** Excel di Windows membaca CSV sebagai ANSI kecuali ada BOM UTF-8,
 *    sehingga huruf beraksen dan emoji jadi rusak. BOM ditambahkan di sini,
 *    bukan di pemanggil, supaya tidak ada ekspor yang terlewat.
 */

/** Karakter yang membuat Excel/Sheets mengeksekusi isi sel sebagai formula. */
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return '';

  let text: string;
  if (value instanceof Date) {
    // ISO 8601: bisa diurutkan sebagai teks dan dibaca Excel sebagai tanggal.
    text = value.toISOString();
  } else if (typeof value === 'string') {
    text = value;
  } else if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    text = String(value);
  } else if (typeof value === 'object' && 'toString' in value) {
    // Decimal dari Prisma, dan objek lain yang punya representasi teks.
    text = String(value);
  } else {
    text = '';
  }

  if (FORMULA_PREFIX.test(text)) text = `'${text}`;

  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export type CsvColumn<T> = {
  /** Judul kolom di baris pertama file. */
  header: string;
  /** Ambil nilai dari satu baris data. */
  value: (row: T) => unknown;
};

/**
 * Menyusun isi file CSV lengkap (dengan BOM) dari daftar baris dan kolom.
 *
 * Header ditulis walaupun datanya kosong: file tanpa header lebih
 * membingungkan daripada file berisi header saja.
 */
export function buildCsv<T>(rows: T[], columns: Array<CsvColumn<T>>): string {
  const lines: string[] = [columns.map((c) => csvEscape(c.header)).join(',')];
  for (const row of rows) {
    lines.push(columns.map((c) => csvEscape(c.value(row))).join(','));
  }
  // CRLF: yang diharapkan Excel, dan tetap sah menurut RFC 4180.
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/**
 * Nama file yang aman: hanya huruf, angka, tanda hubung, dan garis bawah.
 * Tanpa ini, judul yang memuat `/` atau `:` akan ditolak browser atau
 * ditafsirkan sebagai path.
 */
export function csvFilename(prefix: string, from?: Date | string, to?: Date | string): string {
  // Tanggal di sini HARUS lewat toISOString(). `String(date)` menghasilkan
  // "Thu Jan 01 2026 00:00:00 GMT+0000", yang setelah dibersihkan jadi nama
  // file sepanjang 60 karakter tanpa arti. from/to boleh string karena
  // pemanggil kadang sudah memilikinya dalam bentuk YYYY-MM-DD.
  const iso = (d?: Date | string): string | undefined => {
    if (!d) return undefined;
    if (typeof d === 'string') return d.slice(0, 10);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString().slice(0, 10);
  };
  const stamp = new Date().toISOString().slice(0, 10);
  const a = iso(from);
  const b = iso(to);
  const range = a || b ? `_${a ?? 'awal'}_${b ?? 'kini'}` : '';
  const safe = `${prefix}${range}_${stamp}`.replace(/[^a-zA-Z0-9_-]/g, '-');
  return `${safe}.csv`;
}
