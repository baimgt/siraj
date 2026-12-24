import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, QrCode } from 'lucide-react';

interface Props {
  qrisUrl?: string | null;
  qrisPayload?: string | null;
  merchantName?: string | null;
  size?: number;
  label?: string;
}

/**
 * Renders a crisp scannable QRIS image:
 * 1) Prefers locally generated PNG from the EMVCo `qrisPayload` string (zero external QR server leaks).
 * 2) Falls back to `qrisUrl` when supplied by an external HTTPS ShopeePay gateway.
 */
export const QrisDisplayCard: React.FC<Props> = ({
  qrisUrl,
  qrisPayload,
  merchantName,
  size = 220,
  label = 'Scan dari ShopeePay, GoPay, OVO, DANA, LinkAja, atau m-Banking',
}) => {
  const [localQrDataUrl, setLocalQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    if (!qrisPayload) {
      setLocalQrDataUrl(null);
      return;
    }
    QRCode.toDataURL(qrisPayload, {
      width: size * 2,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#064e3b', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setLocalQrDataUrl(url);
      })
      .catch(() => {
        if (active) setLocalQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [qrisPayload, size]);

  const imgSrc = localQrDataUrl || (qrisUrl && /^https?:\/\//i.test(qrisUrl) ? qrisUrl : null);
  const safeExternalUrl = qrisUrl && /^https?:\/\//i.test(qrisUrl) ? qrisUrl : null;

  if (!imgSrc && !safeExternalUrl) return null;

  const copyPayload = async () => {
    if (!qrisPayload) return;
    try {
      await navigator.clipboard.writeText(qrisPayload);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div
      style={{
        textAlign: 'center',
        background: '#ffffff',
        padding: 14,
        borderRadius: 18,
        border: '1px solid var(--border)',
      }}
    >
      {merchantName ? (
        <div style={{ fontSize: 12, fontWeight: 800, color: '#064e3b', marginBottom: 6 }}>
          {merchantName}
        </div>
      ) : null}
      {imgSrc ? (
        <img
          src={imgSrc}
          alt="QRIS Dinamis SIRAJ"
          style={{
            width: size,
            height: size,
            objectFit: 'contain',
            display: 'block',
            margin: '0 auto',
            borderRadius: 8,
          }}
        />
      ) : null}
      <div style={{ fontSize: 11.5, color: '#064e3b', fontWeight: 700, marginTop: 6 }}>{label}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
        {safeExternalUrl ? (
          <a
            href={safeExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-gold btn-sm"
            style={{ width: '100%' }}
          >
            <QrCode size={14} /> Buka Halaman QRIS ShopeePay ↗
          </a>
        ) : null}
        {qrisPayload ? (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            style={{ width: '100%', color: '#064e3b', borderColor: 'rgba(6,78,59,0.22)', background: '#f0fdf4' }}
            onClick={() => void copyPayload()}
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
            {copied ? 'String QRIS Disalin!' : 'Salin String QRIS'}
          </button>
        ) : null}
      </div>
    </div>
  );
};
