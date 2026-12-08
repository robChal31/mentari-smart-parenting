/**
 * Template email reset password.
 *
 * Ditulis dengan tabel + inline style, bukan flexbox/grid: Gmail, Outlook, dan
 * klien email lain membuang sebagian besar CSS modern. Versi teks biasa juga
 * disertakan karena sebagian orang mematikan HTML dan sebagian filter spam
 * menilai email yang punya keduanya lebih baik.
 */

const TONE = {
  primary: '#C14E22',
  secondary: '#273D30',
  cream: '#FDF8F2',
  sand: '#F2E1CD',
  ink: '#2A2620',
  muted: '#6B6459',
};

export function resetPasswordEmail(input: {
  fullName: string;
  resetUrl: string;
  expiresMinutes: number;
}): { subject: string; html: string; text: string } {
  const { fullName, resetUrl, expiresMinutes } = input;

  return {
    subject: 'Atur ulang password Mentari Smart Parent',
    html: `<!doctype html>
<html lang="id">
  <body style="margin:0;padding:0;background:${TONE.cream};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${TONE.cream};padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid ${TONE.sand};border-radius:20px;overflow:hidden;">
            <tr>
              <td style="background:${TONE.secondary};padding:20px 28px;">
                <span style="font-family:Georgia,serif;font-size:18px;font-weight:bold;color:#ffffff;letter-spacing:0.02em;">Mentari Smart Parent</span>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:22px;line-height:1.3;color:${TONE.secondary};">Atur ulang password</h1>
                <p style="margin:0 0 16px;font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:${TONE.ink};">
                  Halo ${escapeHtml(fullName)},
                </p>
                <p style="margin:0 0 24px;font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:${TONE.ink};">
                  Kami menerima permintaan untuk mengatur ulang password akun Mentari Smart Parent Anda.
                  Klik tombol di bawah untuk membuat password baru.
                </p>
                <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
                  <tr>
                    <td style="background:${TONE.primary};border-radius:14px;">
                      <a href="${resetUrl}" style="display:inline-block;padding:14px 28px;font-family:Arial,sans-serif;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;">Buat password baru</a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 8px;font-family:Arial,sans-serif;font-size:13px;line-height:1.6;color:${TONE.muted};">
                  Tautan ini berlaku ${expiresMinutes} menit dan hanya bisa dipakai satu kali.
                </p>
                <p style="margin:0 0 24px;font-family:Arial,sans-serif;font-size:13px;line-height:1.6;color:${TONE.muted};">
                  Kalau tombolnya tidak berfungsi, salin dan tempel alamat ini di browser:<br />
                  <a href="${resetUrl}" style="color:${TONE.primary};word-break:break-all;">${resetUrl}</a>
                </p>
                <hr style="border:none;border-top:1px solid ${TONE.sand};margin:0 0 20px;" />
                <p style="margin:0;font-family:Arial,sans-serif;font-size:13px;line-height:1.6;color:${TONE.muted};">
                  Tidak merasa meminta ini? Abaikan saja email ini — password Anda tidak akan berubah.
                  Kalau permintaan seperti ini terus berulang, hubungi kami.
                </p>
              </td>
            </tr>
            <tr>
              <td style="background:${TONE.cream};padding:16px 28px;">
                <p style="margin:0;font-family:Arial,sans-serif;font-size:12px;line-height:1.5;color:${TONE.muted};">
                  Email otomatis dari Mentari Smart Parent. Mohon jangan dibalas.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`,
    text: [
      `Halo ${fullName},`,
      '',
      'Kami menerima permintaan untuk mengatur ulang password akun Mentari Smart Parent Anda.',
      'Buka tautan berikut untuk membuat password baru:',
      '',
      resetUrl,
      '',
      `Tautan ini berlaku ${expiresMinutes} menit dan hanya bisa dipakai satu kali.`,
      '',
      'Tidak merasa meminta ini? Abaikan saja email ini — password Anda tidak akan berubah.',
      '',
      'Email otomatis dari Mentari Smart Parent. Mohon jangan dibalas.',
    ].join('\n'),
  };
}

/** Nama pengguna masuk ke HTML email, jadi karakter khusus harus di-escape. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
