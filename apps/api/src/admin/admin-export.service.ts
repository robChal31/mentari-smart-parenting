import { BadRequestException, Injectable } from '@nestjs/common';
import { prisma } from '@mentari/database';
import { buildCsv, type CsvColumn } from './csv';

/**
 * Ekspor CSV untuk laporan admin.
 *
 * Semua metode menerima rentang tanggal opsional. Yang dibatasi rentang adalah
 * **aktivitas** (kunjungan dan klik), bukan datanya: laporan konten tetap
 * memuat semua konten beserta angka seumur hidup, lalu ditambah jumlah
 * kunjungan/klik di dalam rentang. Dengan begitu file tetap bisa dipakai
 * sebagai daftar lengkap, sementara kolom bertanggal menjawab "periode ini
 * bagaimana".
 *
 * Batas baris: 20.000 per ekspor. Di atas itu, satu request bisa menghabiskan
 * memori dan membuat API lambat untuk semua orang. Kalau batas tercapai,
 * pemanggil menerima penanda supaya UI bisa memberi tahu bahwa file dipotong,
 * bukan diam-diam kehilangan data.
 */

export const EXPORT_ROW_LIMIT = 20_000;

export type ExportRange = { from?: Date; to?: Date };

type CsvResult = { filename: string; body: string; truncated: boolean };

/**
 * Menerjemahkan query `from`/`to` (YYYY-MM-DD) jadi rentang Date.
 *
 * `to` digeser ke akhir hari: kalau admin memilih 9 Desember, ia mengharapkan
 * hari itu ikut terhitung, bukan berhenti di 00:00 tanggal tersebut.
 */
export function parseRange(fromRaw?: string, toRaw?: string): ExportRange {
  const parse = (raw: string, endOfDay: boolean, label: string): Date => {
    // Validasi bentuk dulu, lalu bandingkan hasil balikannya. `new Date()`
    // menerima tanggal yang tidak ada dan menggesernya (30 Februari jadi
    // 2 Maret), jadi tanpa pengecekan ini salah ketik menghasilkan laporan
    // yang datanya benar tetapi untuk periode yang salah.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      throw new BadRequestException(`Parameter ${label} harus berformat YYYY-MM-DD.`);
    }
    const iso = `${raw}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw) {
      throw new BadRequestException(`Tanggal pada parameter ${label} tidak valid.`);
    }
    return d;
  };

  const range: ExportRange = {};
  if (fromRaw) range.from = parse(fromRaw, false, 'from');
  if (toRaw) range.to = parse(toRaw, true, 'to');

  // Rentang terbalik hampir selalu salah isi kolom, bukan niat. Menolaknya
  // lebih baik daripada mengembalikan file kosong yang membingungkan.
  if (range.from && range.to && range.from > range.to) {
    throw new BadRequestException('Tanggal "from" harus sebelum "to".');
  }
  return range;
}

function activityWhere(range: ExportRange): { gte?: Date; lte?: Date } | undefined {
  if (!range.from && !range.to) return undefined;
  return {
    ...(range.from ? { gte: range.from } : {}),
    ...(range.to ? { lte: range.to } : {}),
  };
}

function stampTag(range: ExportRange): string {
  const fmt = (d?: Date) => (d ? d.toISOString().slice(0, 10) : undefined);
  return `${fmt(range.from) ?? 'awal'}_${fmt(range.to) ?? 'kini'}`;
}

function filename(prefix: string, range: ExportRange): string {
  const today = new Date().toISOString().slice(0, 10);
  return `${prefix}_${stampTag(range)}_${today}.csv`.replace(/[^a-zA-Z0-9_.-]/g, '-');
}

@Injectable()
export class AdminExportService {
  /**
   * Laporan konten.
   *
   * `viewsInRange` dihitung dari tabel content_views (aktivitas nyata),
   * sementara `viewCount` adalah penghitung denormalisasi seumur hidup. Kedua
   * angka bisa berbeda — dan perbedaan itu sendiri informatif, jadi keduanya
   * ditampilkan dengan judul kolom yang jelas.
   */
  async exportContents(range: ExportRange): Promise<CsvResult> {
    const where = activityWhere(range);

    const contents = await prisma.content.findMany({
      include: {
        author: { select: { name: true } },
        categories: { include: { category: { select: { name: true } } } },
        ageGroups: { include: { ageGroup: { select: { name: true } } } },
        // Hanya hitungan, bukan barisnya: mengambil puluhan ribu baris
        // content_views untuk sekadar menghitung akan sia-sia.
        _count: { select: { views: true } },
      },
      orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
      take: EXPORT_ROW_LIMIT + 1,
    });

    const truncated = contents.length > EXPORT_ROW_LIMIT;
    const rows = truncated ? contents.slice(0, EXPORT_ROW_LIMIT) : contents;

    // Kunjungan per konten di dalam rentang. Satu query agregat, bukan N query.
    const viewRows = rows.length
      ? await prisma.contentView.groupBy({
          by: ['contentId'],
          where: { ...(where ? { createdAt: where } : {}), contentId: { in: rows.map((r) => r.id) } },
          _count: { contentId: true },
        })
      : [];
    const viewsInRange = new Map(viewRows.map((r) => [r.contentId, r._count.contentId]));

    const columns: Array<CsvColumn<(typeof rows)[number]>> = [
      { header: 'ID', value: (r) => r.id },
      { header: 'Judul', value: (r) => r.title },
      { header: 'Slug', value: (r) => r.slug },
      { header: 'Tipe', value: (r) => r.type },
      { header: 'Status', value: (r) => r.status },
      { header: 'Khusus member', value: (r) => (r.isPremium ? 'ya' : 'tidak') },
      { header: 'Unggulan', value: (r) => (r.isFeatured ? 'ya' : 'tidak') },
      { header: 'Penulis', value: (r) => r.author?.name ?? '' },
      { header: 'Kategori', value: (r) => r.categories.map((c) => c.category.name).join(' | ') },
      { header: 'Kelompok usia', value: (r) => r.ageGroups.map((a) => a.ageGroup.name).join(' | ') },
      { header: 'Tanggal terbit', value: (r) => r.publishedAt },
      { header: 'Terakhir diubah', value: (r) => r.updatedAt },
      { header: 'Dibuat', value: (r) => r.createdAt },
      { header: 'Total dilihat (seumur hidup)', value: (r) => r.viewCount },
      { header: `Dilihat dalam periode`, value: (r) => viewsInRange.get(r.id) ?? 0 },
      { header: 'Total suka', value: (r) => r.likeCount },
      { header: 'Menit baca', value: (r) => r.readTime ?? '' },
      { header: 'URL', value: (r) => `/contents/${r.slug}` },
    ];

    return { filename: filename('laporan-konten', range), body: buildCsv(rows, columns), truncated };
  }

  /** Laporan produk: katalog plus klik di dalam rentang. */
  async exportProducts(range: ExportRange): Promise<CsvResult> {
    const where = activityWhere(range);

    const products = await prisma.product.findMany({
      where: { deletedAt: null },
      include: {
        ageGroups: { include: { ageGroup: { select: { name: true } } } },
        _count: { select: { clicks: true } },
      },
      orderBy: [{ isActive: 'desc' }, { sortOrder: 'asc' }, { name: 'asc' }],
      take: EXPORT_ROW_LIMIT + 1,
    });

    const truncated = products.length > EXPORT_ROW_LIMIT;
    const rows = truncated ? products.slice(0, EXPORT_ROW_LIMIT) : products;

    const clickRows = rows.length
      ? await prisma.productClick.groupBy({
          by: ['productId'],
          where: { ...(where ? { createdAt: where } : {}), productId: { in: rows.map((r) => r.id) } },
          _count: { productId: true },
        })
      : [];
    const clicksInRange = new Map(clickRows.map((r) => [r.productId, r._count.productId]));

    // Klik yang datang dari halaman konten mana — berguna untuk tahu konten
    // mana yang benar-benar mengantar orang ke produk.
    const fromContent = rows.length
      ? await prisma.productClick.groupBy({
          by: ['productId'],
          where: {
            ...(where ? { createdAt: where } : {}),
            productId: { in: rows.map((r) => r.id) },
            contentId: { not: null },
          },
          _count: { productId: true },
        })
      : [];
    const clicksFromContent = new Map(fromContent.map((r) => [r.productId, r._count.productId]));

    const totalInRange = [...clicksInRange.values()].reduce((sum, n) => sum + n, 0);

    const columns: Array<CsvColumn<(typeof rows)[number]>> = [
      { header: 'ID', value: (r) => r.id },
      { header: 'Nama', value: (r) => r.name },
      { header: 'Slug', value: (r) => r.slug },
      { header: 'Tipe', value: (r) => r.type },
      { header: 'Aktif', value: (r) => (r.isActive ? 'ya' : 'tidak') },
      { header: 'Unggulan', value: (r) => (r.isFeatured ? 'ya' : 'tidak') },
      { header: 'Harga', value: (r) => (r.price === null ? '' : r.price) },
      { header: 'Mata uang', value: (r) => r.currency },
      { header: 'Kelompok usia', value: (r) => r.ageGroups.map((a) => a.ageGroup.name).join(' | ') },
      { header: 'Total klik (seumur hidup)', value: (r) => r._count.clicks },
      { header: 'Klik dalam periode', value: (r) => clicksInRange.get(r.id) ?? 0 },
      { header: 'Klik dari halaman konten', value: (r) => clicksFromContent.get(r.id) ?? 0 },
      { header: `Porsi klik periode`, value: (r) => {
        const n = clicksInRange.get(r.id) ?? 0;
        return totalInRange === 0 ? 0 : `${Math.round((n / totalInRange) * 100)}%`;
      } },
      { header: 'Link eksternal', value: (r) => r.externalUrl ?? '' },
      { header: 'Dibuat', value: (r) => r.createdAt },
    ];

    return { filename: filename('laporan-produk', range), body: buildCsv(rows, columns), truncated };
  }

  /**
   * Ringkasan harian: satu baris per tanggal dalam rentang.
   *
   * Ini yang paling sering dipakai untuk laporan bulanan — tren dari hari ke
   * hari, bukan daftar konten. Hari tanpa aktivitas tetap ditulis dengan nol:
   * kalau hari kosong dihilangkan, grafiknya menipu (terlihat seperti lonjakan
   * padahal hanya hari yang sepi tidak dicatat).
   */
  async exportInsight(range: ExportRange): Promise<CsvResult> {
    const where = activityWhere(range);
    const from = range.from ?? new Date(Date.now() - 30 * 86_400_000);
    const to = range.to ?? new Date();

    const [views, clicks] = await Promise.all([
      prisma.contentView.findMany({
        where: { createdAt: { gte: from, lte: to } },
        select: { createdAt: true },
        take: EXPORT_ROW_LIMIT * 5,
      }),
      prisma.productClick.findMany({
        where: { createdAt: { gte: from, lte: to } },
        select: { createdAt: true },
        take: EXPORT_ROW_LIMIT * 5,
      }),
    ]);

    const days = new Map<string, { views: number; clicks: number }>();
    for (let d = new Date(from); d <= to; d = new Date(d.getTime() + 86_400_000)) {
      days.set(d.toISOString().slice(0, 10), { views: 0, clicks: 0 });
    }
    for (const v of views) {
      const key = v.createdAt.toISOString().slice(0, 10);
      const bucket = days.get(key);
      if (bucket) bucket.views += 1;
    }
    for (const c of clicks) {
      const key = c.createdAt.toISOString().slice(0, 10);
      const bucket = days.get(key);
      if (bucket) bucket.clicks += 1;
    }

    const rows = [...days.entries()].map(([date, v]) => ({ date, ...v }));

    const columns: Array<CsvColumn<(typeof rows)[number]>> = [
      { header: 'Tanggal', value: (r) => r.date },
      { header: 'Kunjungan konten', value: (r) => r.views },
      { header: 'Klik produk', value: (r) => r.clicks },
      { header: 'Total aksi', value: (r) => r.views + r.clicks },
    ];

    return {
      filename: filename('laporan-harian', range),
      body: buildCsv(rows, columns),
      truncated: views.length >= EXPORT_ROW_LIMIT * 5 || clicks.length >= EXPORT_ROW_LIMIT * 5,
    };
  }

  /**
   * Laporan pengguna: satu baris per akun.
   *
   * Rentang tanggal di sini berarti **tanggal pendaftaran**, bukan aktivitas.
   * Itu pilihan yang disengaja: pertanyaan yang biasa diajukan tentang daftar
   * pengguna adalah "siapa yang bergabung bulan ini", bukan "siapa yang
   * membuka halaman bulan ini" — yang kedua sudah dijawab laporan harian.
   *
   * Yang dimuat hanya ringkasan yang memang sudah ditampilkan di tab Pengguna
   * (peran, status, jumlah anak/bookmark, terakhir masuk, poin). Tidak ada
   * email pelengkap, nomor telepon, atau isi aktivitas: file ini berpindah
   * tangan lewat unduhan, jadi isinya dijaga seminimal mungkin selagi tetap
   * berguna.
   */
  async exportUsers(range: ExportRange): Promise<CsvResult> {
    const users = await prisma.user.findMany({
      where: range.from || range.to
        ? { createdAt: { ...(range.from ? { gte: range.from } : {}), ...(range.to ? { lte: range.to } : {}) } }
        : undefined,
      include: {
        _count: { select: { children: true, bookmarks: true, contentViews: true, productClicks: true } },
        gamificationProfile: { select: { totalPoints: true, level: true, currentStreak: true } },
        rating: { select: { usefulness: true, satisfaction: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: EXPORT_ROW_LIMIT + 1,
    });

    const truncated = users.length > EXPORT_ROW_LIMIT;
    const rows = truncated ? users.slice(0, EXPORT_ROW_LIMIT) : users;

    const columns: Array<CsvColumn<(typeof rows)[number]>> = [
      { header: 'ID', value: (u) => u.id },
      { header: 'Nama', value: (u) => u.fullName },
      { header: 'Email', value: (u) => u.email },
      { header: 'Peran', value: (u) => u.role },
      { header: 'Aktif', value: (u) => (u.isActive ? 'ya' : 'tidak') },
      { header: 'Terdaftar', value: (u) => u.createdAt },
      { header: 'Terakhir masuk', value: (u) => u.lastLoginAt },
      { header: 'Jumlah anak', value: (u) => u._count.children },
      { header: 'Bookmark', value: (u) => u._count.bookmarks },
      { header: 'Konten dibaca', value: (u) => u._count.contentViews },
      { header: 'Klik produk', value: (u) => u._count.productClicks },
      { header: 'Poin', value: (u) => u.gamificationProfile?.totalPoints ?? 0 },
      { header: 'Level', value: (u) => u.gamificationProfile?.level ?? 1 },
      { header: 'Streak', value: (u) => u.gamificationProfile?.currentStreak ?? 0 },
      // Rating pengalaman (pop-up rating). Kosong bila belum mengisi — jangan
      // ditulis 0, karena 0 bukan angka yang valid untuk skala 1–5.
      { header: 'Rating bermanfaat', value: (u) => u.rating?.usefulness ?? '' },
      { header: 'Rating puas', value: (u) => u.rating?.satisfaction ?? '' },
    ];

    return {
      // Daftar pengguna adalah potret "saat ini", bukan periode aktivitas, jadi
      // namanya memakai tanggal unduh — bukan rentang pendaftaran — agar tidak
      // terbaca seolah isinya hanya user yang mendaftar di rentang itu.
      // Rentangnya tetap ikut dicantumkan supaya file tidak tertukar.
      filename: filename('laporan-pengguna', range),
      body: buildCsv(rows, columns),
      truncated,
    };
  }
}
