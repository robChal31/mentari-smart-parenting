import { Body, Controller, Get, Post } from '@nestjs/common';
import { prisma } from '@mentari/database';
import { ratingSchema, type RatingInput } from '@mentari/shared';
import { RequireUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/auth-user';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ok } from '../common/interceptors/response.interceptor';

/**
 * Rating pengalaman pengguna (pop-up "Bagaimana Pengalaman Anda?").
 *
 * Dua endpoint kecil:
 * - GET  /ratings/me — apakah akun ini sudah mengisi, beserta isinya.
 * - POST /ratings    — simpan (upsert) rating 1–5 untuk dua pertanyaan.
 *
 * Satu baris per user. Pop-up di web memakai GET ini untuk memutuskan perlu
 * muncul atau tidak: begitu ada barisnya, pop-up tidak ditampilkan lagi.
 * Batas peran (hanya USER yang melihat pop-up) ditegakkan di sisi web; API ini
 * sengaja tidak membatasi peran supaya hasil survei dari akun mana pun tetap
 * tersimpan bila suatu saat dikirim lewat jalur lain.
 */
@Controller('ratings')
export class RatingsController {
  @Get('me')
  async mine(@RequireUser() user: AuthUser) {
    const rating = await prisma.userRating.findUnique({ where: { userId: user.id } });
    return ok({
      submitted: Boolean(rating),
      usefulness: rating?.usefulness ?? null,
      satisfaction: rating?.satisfaction ?? null,
    });
  }

  @Post()
  async submit(
    @RequireUser() user: AuthUser,
    @Body(new ZodValidationPipe(ratingSchema)) body: RatingInput,
  ) {
    // Upsert, bukan create: satu baris per user. Kalau user mengisi ulang
    // lewat jalur lain, nilainya diperbarui — tidak ada baris ganda.
    const rating = await prisma.userRating.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        usefulness: body.usefulness,
        satisfaction: body.satisfaction,
      },
      update: {
        usefulness: body.usefulness,
        satisfaction: body.satisfaction,
      },
    });
    return ok({ submitted: true, usefulness: rating.usefulness, satisfaction: rating.satisfaction });
  }
}
