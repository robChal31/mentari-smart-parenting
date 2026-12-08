import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '@mentari/database';
import type { AuthPayloadDto } from '@mentari/shared';
import { MailService } from '../mail/mail.service';
import { resetPasswordEmail } from '../mail/reset-password-email';

const DAY_MS = 86_400_000;
/** Masa berlaku tautan reset. Cukup untuk membuka email, tidak berlarut-larut. */
const RESET_TTL_MINUTES = 60;
/**
 * Batas permintaan reset per akun per jam. Tanpa ini, orang bisa membanjiri
 * inbox pengguna lain (dan kuota SMTP) hanya dengan menekan tombol berulang.
 * Responsnya tetap sama seperti biasa supaya tidak membocorkan apa pun.
 */
const RESET_MAX_PER_HOUR = 3;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class AuthService {
  constructor(
    private readonly jwt: JwtService,
    private readonly mail: MailService,
  ) {}

  private sign(user: { id: string; email: string; role: string }): string {
    return this.jwt.sign(
      { userId: user.id, email: user.email, role: user.role },
      { secret: process.env.JWT_SECRET ?? 'mentari-dev-secret-change-me', expiresIn: (process.env.JWT_EXPIRES_IN ?? '7d') as never },
    );
  }

  private toPublicUser(user: {
    id: string; email: string; fullName: string; avatarUrl: string | null; role: string; createdAt: Date;
  }) {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      role: user.role as 'USER' | 'ADMIN' | 'EDITOR' | 'MODERATOR',
      createdAt: user.createdAt.toISOString(),
    };
  }

  async register(input: { fullName: string; email: string; password: string }): Promise<AuthPayloadDto> {
    const email = input.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException({ code: 'EMAIL_TAKEN', message: 'Email ini sudah terdaftar. Silakan login.' });
    }
    const passwordHash = await bcrypt.hash(input.password, 10);
    const user = await prisma.user.create({
      data: { fullName: input.fullName.trim(), email, passwordHash, role: 'USER' },
    });
    await this.ensureGamification(user.id);
    await this.awardBadge(user.id, 'langkah-pertama');

    return {
      accessToken: this.sign(user),
      user: this.toPublicUser(user),
    };
  }

  async login(input: { email: string; password: string }): Promise<AuthPayloadDto> {
    const email = input.email.toLowerCase().trim();
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Email atau password salah.' });
    }
    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Email atau password salah.' });
    }
    if (!user.isActive) {
      throw new UnauthorizedException({ code: 'ACCOUNT_DISABLED', message: 'Akun Anda dinonaktifkan. Hubungi admin.' });
    }
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.touchStreak(user.id);

    return {
      accessToken: this.sign(user),
      user: this.toPublicUser(user),
    };
  }

  async forgotPassword(emailRaw: string): Promise<{ message: string }> {
    const email = emailRaw.toLowerCase().trim();
    // Respons selalu sama, baik email terdaftar maupun tidak. Kalau berbeda,
    // siapa pun bisa memakai halaman ini untuk memeriksa email mana yang punya
    // akun di sini.
    const generic = { message: 'Jika email terdaftar, tautan reset password sudah dikirim.' };
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive) return generic;

    const since = new Date(Date.now() - 60 * 60 * 1000);
    const recent = await prisma.passwordResetToken.count({
      where: { userId: user.id, createdAt: { gte: since } },
    });
    if (recent >= RESET_MAX_PER_HOUR) {
      // Diam saja: pengguna sah yang kehabisan kuota tetap bisa menunggu,
      // sementara penyalahguna tidak mendapat umpan balik apa pun.
      return generic;
    }

    // Token asli hanya dikirim lewat email; yang masuk database hash-nya saja.
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + RESET_TTL_MINUTES * 60 * 1000);

    // Token lama dimatikan supaya tautan yang sudah beredar tidak tetap hidup
    // setelah permintaan baru dibuat.
    //
    // Dulu barisnya DIHAPUS di sini — dan itu membatalkan rate limit di atas:
    // setiap permintaan menghapus bukti permintaan sebelumnya, sehingga
    // hitungan "berapa kali dalam sejam terakhir" selalu 1 dan tidak pernah
    // mencapai batas. Sekarang token lama hanya ditandai terpakai; barisnya
    // tetap ada sebagai catatan, dan hitungan di atas jadi benar.
    await prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    await prisma.passwordResetToken.create({
      data: { tokenHash: hashToken(token), userId: user.id, expiresAt },
    });

    const baseUrl = (process.env.WEB_PUBLIC_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3400')
      .replace(/\/+$/, '');
    const resetUrl = `${baseUrl}/reset-password?token=${token}`;
    const letter = resetPasswordEmail({
      fullName: user.fullName,
      resetUrl,
      expiresMinutes: RESET_TTL_MINUTES,
    });
    const sent = await this.mail.send(user.email, letter.subject, letter.html, letter.text);
    // Di mesin lokal / staging, cetak tautannya supaya alur bisa diuji tanpa
    // kotak masuk sungguhan. DI PRODUKSI JANGAN: log yang memuat token hidup
    // sama saja dengan membagikan kunci akun ke siapa pun yang bisa membaca log.
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[forgot-password][dev] ${user.email} terkirim=${sent} → ${resetUrl}`);
    }
    return generic;
  }

  /**
   * Memakai token reset: password diganti, token ditandai terpakai, dan semua
   * token lain milik user itu dimatikan.
   */
  async resetPassword(input: { token: string; password: string }): Promise<{ message: string }> {
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(input.token.trim()) },
      include: { user: true },
    });

    // Satu pesan untuk semua kegagalan (tidak ada, sudah dipakai, kedaluwarsa).
    // Membedakannya hanya membantu orang menebak token yang masih hidup.
    const invalid = new BadRequestException({
      code: 'INVALID_RESET_TOKEN',
      message: 'Tautan reset tidak valid atau sudah kedaluwarsa. Minta tautan baru.',
    });
    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
      throw invalid;
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const usedAt = new Date();

    await prisma.$transaction([
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt } }),
      // Sesi tidak disimpan di server (JWT stateless), jadi token yang sudah
      // beredar tidak bisa dicabut dari sini. Yang bisa dilakukan: matikan
      // token reset lain agar tidak ada jalur masuk kedua.
      prisma.passwordResetToken.deleteMany({
        where: { userId: record.userId, usedAt: null, id: { not: record.id } },
      }),
    ]);

    return { message: 'Password berhasil diperbarui. Silakan masuk dengan password baru.' };
  }

  /** Membersihkan token kedaluwarsa; dipanggil oportunistik, bukan cron. */
  async purgeExpiredResetTokens(): Promise<number> {
    const { count } = await prisma.passwordResetToken.deleteMany({
      where: { expiresAt: { lt: new Date(Date.now() - DAY_MS) } },
    });
    return count;
  }

  async me(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { gamificationProfile: { include: { badges: { include: { badge: true } } } } },
    });
    if (!user) throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Sesi tidak valid.' });
    const g = user.gamificationProfile;
    return {
      ...this.toPublicUser(user),
      gamification: g
        ? {
            totalPoints: g.totalPoints,
            currentStreak: g.currentStreak,
            longestStreak: g.longestStreak,
            level: g.level,
            badges: g.badges.map((ub) => ({
              id: ub.badge.id, name: ub.badge.name, slug: ub.badge.slug,
              description: ub.badge.description, points: ub.badge.points,
              earnedAt: ub.earnedAt.toISOString(),
            })),
          }
        : null,
    };
  }

  async updateProfile(userId: string, input: { fullName?: string; phone?: string | null; avatarUrl?: string | null }) {
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
      },
    });
    return this.toPublicUser(user);
  }

  /** Create gamification profile if missing. */
  async ensureGamification(userId: string) {
    const existing = await prisma.gamificationProfile.findUnique({ where: { userId } });
    if (!existing) {
      await prisma.gamificationProfile.create({ data: { userId } });
    }
  }

  /** Award a badge by slug if not yet earned. */
  async awardBadge(userId: string, badgeSlug: string) {
    const badge = await prisma.badge.findUnique({ where: { slug: badgeSlug } });
    if (!badge) return;
    const profile = await prisma.gamificationProfile.findUnique({ where: { userId } });
    if (!profile) return;
    const already = await prisma.userBadge.findUnique({
      where: { gamificationProfileId_badgeId: { gamificationProfileId: profile.id, badgeId: badge.id } },
    });
    if (already) return;
    await prisma.userBadge.create({ data: { gamificationProfileId: profile.id, badgeId: badge.id } });
    await prisma.gamificationProfile.update({
      where: { id: profile.id },
      data: { totalPoints: { increment: badge.points } },
    });
  }

  /** Daily streak bookkeeping, called on login. */
  async touchStreak(userId: string) {
    await this.ensureGamification(userId);
    const profile = await prisma.gamificationProfile.findUnique({ where: { userId } });
    if (!profile) return;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const last = profile.lastActiveDate ? new Date(profile.lastActiveDate) : null;
    if (last) last.setHours(0, 0, 0, 0);

    let { currentStreak } = profile;
    if (!last || last.getTime() < today.getTime()) {
      if (last && today.getTime() - last.getTime() === DAY_MS) {
        currentStreak += 1;
      } else {
        currentStreak = 1;
      }
      await prisma.gamificationProfile.update({
        where: { id: profile.id },
        data: {
          currentStreak,
          longestStreak: Math.max(profile.longestStreak, currentStreak),
          lastActiveDate: new Date(),
          totalPoints: { increment: 5 },
        },
      });
      if (currentStreak === 7) await this.awardBadge(userId, 'streak-7-hari');
      if (currentStreak === 30) await this.awardBadge(userId, 'streak-30-hari');
    }
  }
}
