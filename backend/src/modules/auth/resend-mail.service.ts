import * as fs from 'fs';
import * as path from 'path';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type OtpEmailPurpose = 'email_verification' | 'login_otp' | 'password_reset';

@Injectable()
export class ResendMailService {
  private readonly logger = new Logger(ResendMailService.name);
  private readonly logoBase64: string | null;

  constructor(private readonly configService: ConfigService) {
    this.logoBase64 = this.loadLogoBase64();
  }

  private cleanEnv(value?: string): string {
    return (value || '').trim().replace(/^["']|["']$/g, '').trim();
  }

  private loadLogoBase64(): string | null {
    const candidates = [
      path.resolve(process.cwd(), 'assets', 'siraj-logo.png'),
      path.resolve(__dirname, '..', '..', '..', 'assets', 'siraj-logo.png'),
    ];
    for (const filePath of candidates) {
      try {
        if (fs.existsSync(filePath)) {
          return fs.readFileSync(filePath).toString('base64');
        }
      } catch {
        // try next path
      }
    }
    this.logger.warn('File logo email assets/siraj-logo.png tidak ditemukan; email dikirim tanpa gambar inline.');
    return null;
  }

  isConfigured(): boolean {
    const key = this.cleanEnv(this.configService.get<string>('mail.resendApiKey'));
    return Boolean(key && key.startsWith('re_'));
  }

  async sendOtpEmail(params: {
    to: string;
    otp: string;
    purpose: OtpEmailPurpose;
    recipientName?: string;
    expiresMinutes?: number;
  }): Promise<{ delivered: boolean; provider: 'resend' | 'dev_log'; messageId?: string }> {
    const apiKey = this.cleanEnv(this.configService.get<string>('mail.resendApiKey'));
    const fromEmail =
      this.cleanEnv(this.configService.get<string>('mail.resendFrom')) ||
      'SIRAJ <onboarding@resend.dev>';
    const expiresMinutes = params.expiresMinutes ?? 10;
    const hasInlineLogo = Boolean(this.logoBase64);

    const copy = this.buildCopy(
      params.purpose,
      params.otp,
      params.recipientName,
      expiresMinutes,
      hasInlineLogo,
    );

    if (!apiKey) {
      if (this.configService.get<string>('nodeEnv') !== 'production') {
        this.logger.log(
          `[DEV ONLY - Resend belum diset] OTP (${params.purpose}) untuk ${params.to}: ${params.otp}`,
        );
      } else {
        this.logger.warn(
          `RESEND_API_KEY belum dikonfigurasi di environment produksi; email OTP ke ${params.to} tidak terkirim.`,
        );
      }
      return { delivered: false, provider: 'dev_log' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);

    try {
      const emailPayload: Record<string, unknown> = {
        from: fromEmail,
        to: [params.to],
        subject: copy.subject,
        html: copy.html,
        text: copy.text,
      };

      if (this.logoBase64) {
        emailPayload.attachments = [
          {
            filename: 'siraj-logo.png',
            content: this.logoBase64,
            content_id: 'siraj-logo',
          },
        ];
      }

      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(emailPayload),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        this.logger.error(
          `Resend API error (${response.status}) saat mengirim OTP ke ${params.to}: ${errBody.slice(0, 300)}`,
        );
        return { delivered: false, provider: 'resend' };
      }

      const json = (await response.json()) as { id?: string };
      return { delivered: true, provider: 'resend', messageId: json.id };
    } catch (err) {
      this.logger.error(
        `Gagal menghubungi Resend API untuk ${params.to}: ${(err as Error).message}`,
      );
      return { delivered: false, provider: 'resend' };
    } finally {
      clearTimeout(timer);
    }
  }

  private buildCopy(
    purpose: OtpEmailPurpose,
    otp: string,
    recipientName?: string,
    expiresMinutes = 10,
    hasInlineLogo = false,
  ) {
    const safeName = recipientName ? this.escapeHtml(recipientName) : '';
    const greeting = safeName
      ? `Assalamu’alaikum, <strong style="color:#064E3B;">${safeName}</strong>`
      : 'Assalamu’alaikum Warahmatullahi Wabarakatuh';

    const meta: Record<
      OtpEmailPurpose,
      { badge: string; subject: string; title: string; intro: string }
    > = {
      login_otp: {
        badge: 'LOGIN OTP AMAN',
        subject: `${otp} — Kode Masuk (OTP) Akun SIRAJ Anda`,
        title: 'Kode Masuk Sekali Pakai',
        intro: 'Gunakan 6 digit kode verifikasi berikut untuk masuk ke akun SIRAJ Anda secara aman:',
      },
      email_verification: {
        badge: 'VERIFIKASI AKUN BARU',
        subject: `${otp} — Verifikasi Email Akun SIRAJ`,
        title: 'Selamat Datang di SIRAJ!',
        intro: 'Terima kasih telah bergabung bersama ekosistem digital Islami SIRAJ. Masukkan 6 digit kode berikut untuk mengaktifkan akun Anda:',
      },
      password_reset: {
        badge: 'PEMULIHAN KATA SANDI',
        subject: `${otp} — Reset Kata Sandi Akun SIRAJ`,
        title: 'Atur Ulang Kata Sandi',
        intro: 'Kami menerima permintaan pengaturan ulang kata sandi untuk akun Anda. Masukkan 6 digit kode verifikasi berikut:',
      },
    };

    const m = meta[purpose];
    const digitCells = otp
      .split('')
      .map(
        (d) =>
          `<td style="padding:0 4px;"><div style="width:42px;height:52px;line-height:52px;text-align:center;font-size:26px;font-weight:900;color:#064E3B;background:#FFFFFF;border:2px solid #047857;border-radius:12px;font-family:'Courier New',Courier,monospace;box-shadow:0 3px 10px rgba(4,120,87,0.12);">${this.escapeHtml(d)}</div></td>`,
      )
      .join('');

    const logoBlock = hasInlineLogo
      ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 auto 14px;">
          <tr>
            <td style="background:#F7F7F5;border:2px solid rgba(242,208,107,0.85);border-radius:20px;padding:6px;box-shadow:0 8px 20px rgba(0,0,0,0.22);">
              <img src="cid:siraj-logo" alt="SIRAJ Logo" width="76" height="76" style="display:block;width:76px;height:76px;border-radius:14px;border:0;" />
            </td>
          </tr>
        </table>`
      : '';

    const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${m.subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#EEF4F0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0D201A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#EEF4F0;padding:32px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:540px;background:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #D5E4DC;box-shadow:0 14px 40px rgba(6,78,59,0.12);">
          <!-- Header Emerald & Gold -->
          <tr>
            <td align="center" style="background:linear-gradient(135deg,#064E3B 0%,#047857 55%,#0F766E 100%);padding:30px 28px 26px;text-align:center;">
              ${logoBlock}
              <div style="display:inline-block;padding:4px 12px;border-radius:999px;background:rgba(242,208,107,0.18);border:1px solid rgba(242,208,107,0.55);color:#F7E3A3;font-size:10.5px;font-weight:800;letter-spacing:1.2px;">
                ${m.badge}
              </div>
              <h1 style="margin:12px 0 6px;font-size:23px;line-height:1.25;font-weight:900;color:#FFFFFF;">
                ${m.title}
              </h1>
              <div style="font-size:12px;color:rgba(255,255,255,0.82);font-weight:600;letter-spacing:0.4px;">
                SIRAJ · Smart Islamic Digital Ecosystem
              </div>
            </td>
          </tr>

          <!-- Gold Accent Line -->
          <tr>
            <td style="height:4px;background:linear-gradient(90deg,#C9A227 0%,#F2D06B 50%,#C9A227 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:28px 30px 24px;">
              <p style="margin:0 0 10px;text-align:right;font-size:18px;color:#047857;font-family:Georgia,'Times New Roman',serif;direction:rtl;">
                اَلسَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللّٰهِ وَبَرَكَاتُهُ
              </p>
              <p style="margin:0 0 12px;font-size:15px;line-height:1.6;">
                ${greeting},
              </p>
              <p style="margin:0 0 22px;font-size:14px;line-height:1.65;color:#435D54;">
                ${m.intro}
              </p>

              <!-- 6-Digit OTP Card -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:linear-gradient(135deg,#F1F9F5 0%,#E6F4EF 100%);border:1.5px solid #B7DEC9;border-radius:18px;">
                <tr>
                  <td align="center" style="padding:22px 12px;">
                    <div style="font-size:10.5px;font-weight:800;letter-spacing:1.1px;color:#047857;margin-bottom:12px;">
                      KODE VERIFIKASI ANDA
                    </div>
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center">
                      <tr>${digitCells}</tr>
                    </table>
                    <div style="margin-top:14px;font-size:12px;color:#435D54;">
                      Salin cepat: <strong style="font-family:'Courier New',monospace;color:#064E3B;font-size:13.5px;letter-spacing:2px;">${this.escapeHtml(otp)}</strong>
                    </div>
                    <div style="display:inline-block;margin-top:12px;padding:5px 12px;border-radius:999px;background:#FFFFFF;border:1px solid #C8E2D4;font-size:11.5px;font-weight:700;color:#047857;">
                      &#9201; Berlaku ${expiresMinutes} menit &middot; Hanya 1 kali pakai
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Security Warning -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:20px;background:#FFFBEB;border-left:4px solid #D97706;border-radius:10px;">
                <tr>
                  <td style="padding:12px 14px;font-size:12.5px;line-height:1.55;color:#78350F;">
                    <strong>Peringatan Keamanan:</strong> Jangan pernah membagikan kode OTP ini kepada siapa pun, termasuk pihak yang mengaku sebagai admin SIRAJ. Abaikan email ini jika Anda tidak merasa melakukan permintaan.
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td align="center" style="background:#F7FAF8;border-top:1px solid #E3ECE7;padding:18px 24px;text-align:center;">
              <div style="font-size:12px;font-weight:800;color:#064E3B;">
                SIRAJ · Smart Islamic Digital Ecosystem
              </div>
              <div style="font-size:11.5px;color:#6C857C;margin-top:4px;line-height:1.5;">
                Dikembangkan oleh <strong style="color:#047857;">Ibrahim Abdullah</strong><br />
                Email ini dikirim otomatis demi keamanan akun Anda.
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const text = `Assalamu’alaikum${recipientName ? `, ${recipientName}` : ''}\n\n${m.intro}\n\nKode OTP SIRAJ: ${otp}\nBerlaku ${expiresMinutes} menit (1 kali pakai).\n\nJangan bagikan kode ini kepada siapa pun.\n— SIRAJ (Smart Islamic Digital Ecosystem) · Dikembangkan oleh Ibrahim Abdullah`;
    return { subject: m.subject, html, text };
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
