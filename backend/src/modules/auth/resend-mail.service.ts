import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type OtpEmailPurpose = 'email_verification' | 'login_otp' | 'password_reset';

@Injectable()
export class ResendMailService {
  private readonly logger = new Logger(ResendMailService.name);

  constructor(private readonly configService: ConfigService) {}

  private cleanEnv(value?: string): string {
    return (value || '').trim().replace(/^["']|["']$/g, '').trim();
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

    const copy = this.buildCopy(params.purpose, params.otp, params.recipientName, expiresMinutes);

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
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [params.to],
          subject: copy.subject,
          html: copy.html,
          text: copy.text,
        }),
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
  ) {
    const greeting = recipientName ? `Assalamu’alaikum, ${this.escapeHtml(recipientName)}` : 'Assalamu’alaikum';

    const meta: Record<OtpEmailPurpose, { subject: string; title: string; intro: string }> = {
      login_otp: {
        subject: `${otp} — Kode Masuk (OTP) Akun SIRAJ Anda`,
        title: 'Kode Masuk Sekali Pakai (OTP)',
        intro: 'Gunakan kode verifikasi berikut untuk masuk ke akun SIRAJ Anda secara aman:',
      },
      email_verification: {
        subject: `${otp} — Verifikasi Email Akun SIRAJ`,
        title: 'Verifikasi Alamat Email SIRAJ',
        intro: 'Terima kasih telah mendaftar di SIRAJ. Masukkan kode berikut untuk memverifikasi alamat email Anda:',
      },
      password_reset: {
        subject: `${otp} — Reset Kata Sandi Akun SIRAJ`,
        title: 'Pemulihan Kata Sandi SIRAJ',
        intro: 'Kami menerima permintaan pengaturan ulang kata sandi untuk akun Anda. Masukkan kode berikut:',
      },
    };

    const m = meta[purpose];
    const html = `<!DOCTYPE html>
<html lang="id">
<body style="margin:0;padding:24px;background:#F7F8F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F1F1B;">
  <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border-radius:18px;overflow:hidden;border:1px solid #E1E8E4;">
    <div style="background:linear-gradient(135deg,#064E3B,#047857,#0F766E);padding:24px 28px;color:#FFFFFF;">
      <div style="font-size:11px;font-weight:800;letter-spacing:1.2px;color:#F2D06B;">SIRAJ · SMART ISLAMIC DIGITAL ECOSYSTEM</div>
      <h1 style="margin:8px 0 0;font-size:20px;font-weight:800;">${m.title}</h1>
    </div>
    <div style="padding:26px 28px;">
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;">${greeting},</p>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#445C54;">${m.intro}</p>
      <div style="background:#E6F4EF;border:1.5px dashed #047857;border-radius:14px;padding:18px;text-align:center;margin:0 0 20px;">
        <div style="font-size:32px;font-weight:900;letter-spacing:10px;color:#064E3B;font-family:monospace;">${otp}</div>
        <div style="font-size:12px;color:#047857;margin-top:8px;font-weight:600;">Berlaku selama ${expiresMinutes} menit · Hanya untuk 1 kali penggunaan</div>
      </div>
      <p style="margin:0;font-size:12.5px;line-height:1.6;color:#738A82;">
        <strong>Peringatan Keamanan:</strong> Jangan pernah membagikan kode OTP ini kepada siapa pun, termasuk pihak yang mengaku sebagai admin SIRAJ. Jika Anda tidak merasa melakukan permintaan ini, abaikan email ini.
      </p>
    </div>
  </div>
</body>
</html>`;

    const text = `${greeting}\n\n${m.intro}\n\nKode OTP SIRAJ: ${otp}\nBerlaku ${expiresMinutes} menit.\n\nJangan bagikan kode ini kepada siapa pun.`;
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
