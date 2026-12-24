/**
 * Open EMVCo Merchant-Presented QR / Bank Indonesia QRIS Utility.
 *
 * Implements the public EMVCo TLV + CRC-16/CCITT-FALSE standard cleanly:
 * - Tag `01`: Point of Initiation Method (`11` = static -> `12` = dynamic)
 * - Tag `54`: Transaction Amount (integer IDR string)
 * - Tag `63`: 4-character uppercase hex CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF)
 */

interface TlvEntry {
  tag: string;
  value: string;
}

export function crc16CcittFalse(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function parseTopLevelTlv(qris: string): TlvEntry[] | null {
  const entries: TlvEntry[] = [];
  let cursor = 0;
  while (cursor < qris.length) {
    if (cursor + 4 > qris.length) return null;
    const tag = qris.slice(cursor, cursor + 2);
    const lenStr = qris.slice(cursor + 2, cursor + 4);
    if (!/^\d{2}$/.test(lenStr)) return null;
    const len = Number(lenStr);
    const valueStart = cursor + 4;
    const valueEnd = valueStart + len;
    if (valueEnd > qris.length) return null;
    entries.push({ tag, value: qris.slice(valueStart, valueEnd) });
    cursor = valueEnd;
  }
  return entries.length > 0 ? entries : null;
}

function encodeTlv(tag: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${tag}${len}${value}`;
}

export function isValidStaticQris(rawQris: string | null | undefined): boolean {
  if (!rawQris) return false;
  const qris = rawQris.trim();
  if (qris.length < 24 || !qris.startsWith('000201')) return false;
  const crcMarkerIdx = qris.length - 8;
  if (qris.slice(crcMarkerIdx, crcMarkerIdx + 4) !== '6304') return false;

  const expectedCrc = crc16CcittFalse(qris.slice(0, crcMarkerIdx + 4));
  const actualCrc = qris.slice(crcMarkerIdx + 4).toUpperCase();
  if (expectedCrc !== actualCrc) return false;

  return parseTopLevelTlv(qris) !== null;
}

export function extractQrisMerchantName(rawQris: string | null | undefined): string | null {
  if (!isValidStaticQris(rawQris)) return null;
  const entries = parseTopLevelTlv(rawQris!.trim());
  const merchant = entries?.find((e) => e.tag === '59');
  return merchant?.value?.trim() || null;
}

/**
 * Converts a valid static EMVCo QRIS string into a dynamic QRIS string locked
 * to the exact integer IDR amount with a freshly computed CRC-16 checksum.
 */
export function buildDynamicQris(staticQris: string, amountIdr: number): string {
  const clean = staticQris.trim();
  if (!isValidStaticQris(clean)) {
    throw new Error('Format QRIS_STATIC tidak valid (checksum CRC-16 atau struktur EMVCo gagal).');
  }
  const rounded = Math.round(amountIdr);
  if (!Number.isInteger(rounded) || rounded < 1000 || rounded > 1_000_000_000) {
    throw new Error('Nominal QRIS harus antara Rp 1.000 hingga Rp 1.000.000.000.');
  }

  const parsed = parseTopLevelTlv(clean);
  if (!parsed) {
    throw new Error('Struktur TLV QRIS_STATIC tidak dapat diurai.');
  }

  const amountStr = String(rounded);
  const filtered = parsed.filter((e) => e.tag !== '63' && e.tag !== '54');

  const updated: TlvEntry[] = [];
  let amountInserted = false;
  for (const entry of filtered) {
    if (entry.tag === '01') {
      updated.push({ tag: '01', value: '12' }); // Dynamic QR
      continue;
    }
    if (!amountInserted && entry.tag === '58') {
      updated.push({ tag: '54', value: amountStr });
      amountInserted = true;
    }
    updated.push(entry);
  }
  if (!amountInserted) {
    updated.push({ tag: '54', value: amountStr });
  }

  const withoutCrc = `${updated.map((e) => encodeTlv(e.tag, e.value)).join('')}6304`;
  return `${withoutCrc}${crc16CcittFalse(withoutCrc)}`;
}
