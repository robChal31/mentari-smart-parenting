import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';

/**
 * Pengiriman email lewat SMTP Sumopod.
 *
 * Konfigurasi dibaca dari env, bukan dari kode — kredensial tidak pernah masuk
 * repo. Variabel yang dipakai:
 *
 *   SMTP_HOST      default smtp.sumopod.com
 *   SMTP_PORT      default 465
 *   SMTP_SECURE    "true" untuk TLS langsung di port 465, "false" untuk STARTTLS
 *   SMTP_USER      username mailbox
 *   SMTP_PASS      password mailbox
 *   MAIL_FROM      alamat pengirim, mis. "Mentari <no-reply@domain.com>"
 *
 * Kalau SMTP_USER / SMTP_PASS kosong, service masuk mode "belum dikonfigurasi":
 * email tidak dikirim dan hanya dicatat di log, TAPI alur reset password tetap
 * berjalan. Ini disengaja — kalau konfigurasi salah jangan sampai seluruh
 * endpoint login (yang memanggil reset) ikut gagal di produksi.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;
  private readonly from: string;

  constructor() {
    const host = process.env.SMTP_HOST ?? 'smtp.sumopod.com';
    const port = Number(process.env.SMTP_PORT ?? 465);
    // Port 465 memakai TLS sejak awal. Port 587/2525 memakai STARTTLS,
    // jadi `secure` harus false di sana — kalau tidak, koneksinya menggantung
    // sampai timeout karena server menunggu sapaan plaintext.
    // Default mengikuti port: 465 TLS langsung, selain itu STARTTLS. Nilai
    // SMTP_SECURE eksplisit selalu menang, supaya bisa dipaksa bila perlu.
    const secure = (process.env.SMTP_SECURE ?? String(port === 465)).toLowerCase() === 'true';
    const user = process.env.SMTP_USER ?? '';
    const pass = process.env.SMTP_PASS ?? '';
    this.from = process.env.MAIL_FROM ?? 'Mentari Smart Parent <no-reply@mentarismartparent.com>';

    if (!user || !pass) {
      this.logger.warn(
        'SMTP belum dikonfigurasi (SMTP_USER / SMTP_PASS kosong) — email tidak akan dikirim, hanya dicatat di log.',
      );
      return;
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
      // Batas waktu eksplisit: tanpa ini, SMTP yang tidak merespons akan
      // menggantung request forgot-password sampai gateway timeout.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });

    this.logger.log(`SMTP siap: ${host}:${port} (secure=${secure})`);
  }

  get configured(): boolean {
    return this.transporter !== null;
  }

  async send(to: string, subject: string, html: string, text: string): Promise<boolean> {
    if (!this.transporter) {
      this.logger.log(`[mail tidak terkirim — SMTP belum dikonfigurasi] ke=${to} subjek="${subject}"`);
      return false;
    }
    try {
      await this.transporter.sendMail({ from: this.from, to, subject, html, text });
      return true;
    } catch (error) {
      // Jangan lempar ke pemanggil: kegagalan kirim email tidak boleh
      // mengubah respons endpoint, karena respons yang berbeda-beda untuk
      // email terdaftar/tidak terdaftar bisa membocorkan akun mana yang ada.
      this.logger.error(`Gagal mengirim email ke ${to}: ${String((error as Error)?.message ?? error)}`);
      return false;
    }
  }
}
