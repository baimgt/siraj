import { BadRequestException } from '@nestjs/common';
import { CalculateFaraidhDto } from './dto/faraidh.dto';

interface Rational {
  num: bigint;
  den: bigint;
}

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x === 0n ? 1n : x;
}

function rat(num: number | bigint, den: number | bigint = 1n): Rational {
  const n = BigInt(num);
  const d = BigInt(den);
  if (d === 0n) throw new Error('Division by zero in Faraidh rational engine');
  if (n === 0n) return { num: 0n, den: 1n };
  const sign = d < 0n ? -1n : 1n;
  const g = gcd(n, d);
  return { num: (sign * n) / g, den: (sign * d) / g };
}

const ZERO = rat(0n, 1n);
const ONE = rat(1n, 1n);

const add = (a: Rational, b: Rational): Rational => rat(a.num * b.den + b.num * a.den, a.den * b.den);
const sub = (a: Rational, b: Rational): Rational => rat(a.num * b.den - b.num * a.den, a.den * b.den);
const mul = (a: Rational, b: Rational): Rational => rat(a.num * b.num, a.den * b.den);
const div = (a: Rational, b: Rational): Rational => rat(a.num * b.den, a.den * b.num);
const cmp = (a: Rational, b: Rational): number => {
  const diff = a.num * b.den - b.num * a.den;
  return diff === 0n ? 0 : diff > 0n ? 1 : -1;
};

function toFractionString(r: Rational): string {
  return r.num === 0n ? '0' : `${r.num.toString()}/${r.den.toString()}`;
}

function toPercentage(r: Rational): number {
  if (r.num === 0n) return 0;
  return Number(((Number(r.num) / Number(r.den)) * 100).toFixed(2));
}

export interface HeirShareBreakdown {
  heirKey: string;
  label: string;
  count: number;
  status: 'fardh' | 'asabah' | 'fardh_and_asabah' | 'mahjub';
  basis: string;
  originalFraction: string;
  finalFraction: string;
  percentage: number;
  totalAmountIdr: number;
  perPersonAmountIdr: number;
}

export interface FaraidhComputationResult {
  algorithmVersion: string;
  referenceSource: string;
  estateAmountIdr: number;
  allocatedTotalIdr: number;
  roundingRemainderIdr: number;
  awlApplied: boolean;
  raddApplied: boolean;
  requiresScholarReview: boolean;
  notes: string[];
  shares: HeirShareBreakdown[];
  consistencyVerified: boolean;
  disclaimer: string;
}

interface InternalHeir {
  heirKey: string;
  label: string;
  count: number;
  status: 'fardh' | 'asabah' | 'fardh_and_asabah' | 'mahjub';
  basis: string;
  originalShare: Rational;
  finalShare: Rational;
  eligibleForRadd: boolean;
}

/**
 * Exact Rational Faraidh Calculation Engine (PRD §3.2)
 * Implements Jumhur Ulama rules: Ashabul Furudh, Hijab, Asabah (2:1), Awl, Radd, Umariyyatain.
 */
export function computeFaraidh(dto: CalculateFaraidhDto): FaraidhComputationResult {
  const h = dto.heirs;

  // Relationship validation (PRD §3.2)
  if (h.husband > 0 && h.wife > 0) {
    throw new BadRequestException('Tidak dapat memiliki suami dan istri secara bersamaan.');
  }
  if (dto.deceasedGender === 'male' && h.husband > 0) {
    throw new BadRequestException('Pewaris laki-laki tidak dapat memiliki ahli waris suami.');
  }
  if (dto.deceasedGender === 'female' && h.wife > 0) {
    throw new BadRequestException('Pewaris perempuan tidak dapat memiliki ahli waris istri.');
  }

  const totalHeirs =
    h.husband + h.wife + h.father + h.mother + h.sons + h.daughters + h.fullBrothers + h.fullSisters;
  if (totalHeirs === 0) {
    throw new BadRequestException('Minimal satu ahli waris harus dimasukkan.');
  }

  const hasDescendant = h.sons > 0 || h.daughters > 0;
  const hasMaleDescendant = h.sons > 0;
  const totalSiblings = h.fullBrothers + h.fullSisters;
  const notes: string[] = [];
  let requiresScholarReview = false;

  const entries: InternalHeir[] = [];

  // 1. Spouse
  let spouseShare = ZERO;
  if (h.husband > 0) {
    spouseShare = hasDescendant ? rat(1, 4) : rat(1, 2);
    entries.push({
      heirKey: 'husband',
      label: 'Suami',
      count: 1,
      status: 'fardh',
      basis: hasDescendant ? '1/4 karena ada anak (QS. An-Nisa: 12)' : '1/2 karena tidak ada anak (QS. An-Nisa: 12)',
      originalShare: spouseShare,
      finalShare: spouseShare,
      eligibleForRadd: false,
    });
  } else if (h.wife > 0) {
    spouseShare = hasDescendant ? rat(1, 8) : rat(1, 4);
    entries.push({
      heirKey: 'wife',
      label: h.wife > 1 ? `Istri (${h.wife} orang)` : 'Istri',
      count: h.wife,
      status: 'fardh',
      basis: hasDescendant
        ? '1/8 dibagi rata karena ada anak (QS. An-Nisa: 12)'
        : '1/4 dibagi rata karena tidak ada anak (QS. An-Nisa: 12)',
      originalShare: spouseShare,
      finalShare: spouseShare,
      eligibleForRadd: false,
    });
  }

  // 2. Mother (including Umariyyatain rule check)
  const isUmariyyatain =
    (h.husband > 0 || h.wife > 0) &&
    h.father === 1 &&
    h.mother === 1 &&
    !hasDescendant &&
    totalSiblings === 0;

  if (h.mother > 0) {
    let motherShare: Rational;
    let basis: string;
    if (isUmariyyatain) {
      // Jumhur: Mother gets 1/3 of remainder after spouse
      motherShare = mul(rat(1, 3), sub(ONE, spouseShare));
      basis = 'Kasus Umariyyatain (Jumhur): 1/3 dari sisa setelah pasangan';
      notes.push(
        'Kasus khusus Umariyyatain terdeteksi (Pasangan + Ayah + Ibu tanpa anak/saudara). Digunakan pendapat Jumhur Ulama (Ibu 1/3 sisa).',
      );
      requiresScholarReview = true;
    } else if (hasDescendant || totalSiblings >= 2) {
      motherShare = rat(1, 6);
      basis = '1/6 karena ada anak atau >= 2 saudara (QS. An-Nisa: 11)';
    } else {
      motherShare = rat(1, 3);
      basis = '1/3 karena tidak ada anak dan saudara < 2 (QS. An-Nisa: 11)';
    }
    entries.push({
      heirKey: 'mother',
      label: 'Ibu',
      count: 1,
      status: 'fardh',
      basis,
      originalShare: motherShare,
      finalShare: motherShare,
      eligibleForRadd: true,
    });
  }

  // 3. Father
  if (h.father > 0) {
    if (hasMaleDescendant) {
      entries.push({
        heirKey: 'father',
        label: 'Ayah',
        count: 1,
        status: 'fardh',
        basis: '1/6 karena ada anak laki-laki (QS. An-Nisa: 11)',
        originalShare: rat(1, 6),
        finalShare: rat(1, 6),
        eligibleForRadd: false,
      });
    } else if (h.daughters > 0) {
      entries.push({
        heirKey: 'father',
        label: 'Ayah',
        count: 1,
        status: 'fardh_and_asabah',
        basis: '1/6 fardh + sisa asabah karena hanya ada anak perempuan',
        originalShare: rat(1, 6),
        finalShare: rat(1, 6),
        eligibleForRadd: false,
      });
    } else {
      entries.push({
        heirKey: 'father',
        label: 'Ayah',
        count: 1,
        status: 'asabah',
        basis: 'Asabah bin nafs (mengambil seluruh sisa harta)',
        originalShare: ZERO,
        finalShare: ZERO,
        eligibleForRadd: false,
      });
    }
  }

  // 4. Children
  if (h.sons > 0) {
    entries.push({
      heirKey: 'sons',
      label: h.sons > 1 ? `Anak Laki-laki (${h.sons})` : 'Anak Laki-laki',
      count: h.sons,
      status: 'asabah',
      basis:
        h.daughters > 0
          ? 'Asabah bersama anak perempuan dengan rasio 2:1 (QS. An-Nisa: 11)'
          : 'Asabah bin nafs (mengambil seluruh sisa harta)',
      originalShare: ZERO,
      finalShare: ZERO,
      eligibleForRadd: false,
    });
    if (h.daughters > 0) {
      entries.push({
        heirKey: 'daughters',
        label: h.daughters > 1 ? `Anak Perempuan (${h.daughters})` : 'Anak Perempuan',
        count: h.daughters,
        status: 'asabah',
        basis: 'Asabah bil ghair bersama anak laki-laki dengan rasio 1:2 (QS. An-Nisa: 11)',
        originalShare: ZERO,
        finalShare: ZERO,
        eligibleForRadd: false,
      });
    }
  } else if (h.daughters > 0) {
    const share = h.daughters === 1 ? rat(1, 2) : rat(2, 3);
    entries.push({
      heirKey: 'daughters',
      label: h.daughters > 1 ? `Anak Perempuan (${h.daughters})` : 'Anak Perempuan',
      count: h.daughters,
      status: 'fardh',
      basis:
        h.daughters === 1
          ? '1/2 karena anak perempuan tunggal tanpa anak laki-laki (QS. An-Nisa: 11)'
          : '2/3 dibagi rata karena >= 2 anak perempuan tanpa anak laki-laki (QS. An-Nisa: 11)',
      originalShare: share,
      finalShare: share,
      eligibleForRadd: true,
    });
  }

  // 5. Full Siblings (Hijab check: blocked by son or father!)
  const siblingsBlocked = h.sons > 0 || h.father > 0;
  if (siblingsBlocked) {
    if (h.fullBrothers > 0) {
      entries.push({
        heirKey: 'fullBrothers',
        label: `Saudara Laki-laki Kandung (${h.fullBrothers})`,
        count: h.fullBrothers,
        status: 'mahjub',
        basis: `Terhijab (terhalang) oleh ${h.sons > 0 ? 'anak laki-laki' : 'ayah'}`,
        originalShare: ZERO,
        finalShare: ZERO,
        eligibleForRadd: false,
      });
    }
    if (h.fullSisters > 0) {
      entries.push({
        heirKey: 'fullSisters',
        label: `Saudara Perempuan Kandung (${h.fullSisters})`,
        count: h.fullSisters,
        status: 'mahjub',
        basis: `Terhijab (terhalang) oleh ${h.sons > 0 ? 'anak laki-laki' : 'ayah'}`,
        originalShare: ZERO,
        finalShare: ZERO,
        eligibleForRadd: false,
      });
    }
  } else {
    if (h.fullBrothers > 0) {
      entries.push({
        heirKey: 'fullBrothers',
        label: `Saudara Laki-laki Kandung (${h.fullBrothers})`,
        count: h.fullBrothers,
        status: 'asabah',
        basis:
          h.fullSisters > 0
            ? 'Asabah bersama saudari kandung rasio 2:1 (QS. An-Nisa: 176)'
            : 'Asabah bin nafs (QS. An-Nisa: 176)',
        originalShare: ZERO,
        finalShare: ZERO,
        eligibleForRadd: false,
      });
      if (h.fullSisters > 0) {
        entries.push({
          heirKey: 'fullSisters',
          label: `Saudara Perempuan Kandung (${h.fullSisters})`,
          count: h.fullSisters,
          status: 'asabah',
          basis: 'Asabah bil ghair bersama saudara laki-laki kandung rasio 1:2 (QS. An-Nisa: 176)',
          originalShare: ZERO,
          finalShare: ZERO,
          eligibleForRadd: false,
        });
      }
    } else if (h.fullSisters > 0) {
      if (h.daughters > 0) {
        // Asabah ma'al ghair
        entries.push({
          heirKey: 'fullSisters',
          label: `Saudara Perempuan Kandung (${h.fullSisters})`,
          count: h.fullSisters,
          status: 'asabah',
          basis: 'Asabah ma’al ghair bersama anak perempuan (mengambil sisa harta)',
          originalShare: ZERO,
          finalShare: ZERO,
          eligibleForRadd: false,
        });
      } else {
        const share = h.fullSisters === 1 ? rat(1, 2) : rat(2, 3);
        entries.push({
          heirKey: 'fullSisters',
          label: `Saudara Perempuan Kandung (${h.fullSisters})`,
          count: h.fullSisters,
          status: 'fardh',
          basis:
            h.fullSisters === 1
              ? '1/2 karena saudari kandung tunggal (kalalah, QS. An-Nisa: 176)'
              : '2/3 dibagi rata karena >= 2 saudari kandung (QS. An-Nisa: 176)',
          originalShare: share,
          finalShare: share,
          eligibleForRadd: true,
        });
      }
    }
  }

  // Sum all initial fixed (fardh) shares
  let fixedSum = ZERO;
  for (const e of entries) {
    fixedSum = add(fixedSum, e.originalShare);
  }

  let awlApplied = false;
  let raddApplied = false;

  const fixedCmp = cmp(fixedSum, ONE);
  if (fixedCmp > 0) {
    // AWL: Fixed shares exceed 1 -> scale all fixed shares proportionally
    awlApplied = true;
    notes.push(
      `Awl diterapkan karena total bagian fardh (${toFractionString(fixedSum)}) melebihi 1. Seluruh bagian fardh dikurangi secara proporsional.`,
    );
    for (const e of entries) {
      if (e.originalShare.num > 0n) {
        e.finalShare = div(e.originalShare, fixedSum);
      }
    }
  } else if (fixedCmp < 0) {
    const remainder = sub(ONE, fixedSum);
    // Distribute remainder to Asabah (in priority order)
    const sonsEntry = entries.find((e) => e.heirKey === 'sons' && e.status === 'asabah');
    const daughtersAsabah = entries.find((e) => e.heirKey === 'daughters' && e.status === 'asabah');
    const fatherAsabah = entries.find(
      (e) => e.heirKey === 'father' && (e.status === 'asabah' || e.status === 'fardh_and_asabah'),
    );
    const broAsabah = entries.find((e) => e.heirKey === 'fullBrothers' && e.status === 'asabah');
    const sisAsabah = entries.find((e) => e.heirKey === 'fullSisters' && e.status === 'asabah');

    if (sonsEntry) {
      const totalUnits = BigInt(sonsEntry.count * 2 + (daughtersAsabah?.count || 0));
      sonsEntry.finalShare = mul(remainder, rat(BigInt(sonsEntry.count * 2), totalUnits));
      if (daughtersAsabah) {
        daughtersAsabah.finalShare = mul(
          remainder,
          rat(BigInt(daughtersAsabah.count), totalUnits),
        );
      }
    } else if (fatherAsabah) {
      fatherAsabah.finalShare = add(fatherAsabah.finalShare, remainder);
    } else if (broAsabah) {
      const totalUnits = BigInt(broAsabah.count * 2 + (sisAsabah?.count || 0));
      broAsabah.finalShare = mul(remainder, rat(BigInt(broAsabah.count * 2), totalUnits));
      if (sisAsabah) {
        sisAsabah.finalShare = mul(remainder, rat(BigInt(sisAsabah.count), totalUnits));
      }
    } else if (sisAsabah) {
      sisAsabah.finalShare = add(sisAsabah.finalShare, remainder);
    } else {
      // No Asabah -> RADD to eligible non-spouse Ashabul Furudh
      const raddHeirs = entries.filter((e) => e.eligibleForRadd && e.finalShare.num > 0n);
      if (raddHeirs.length > 0) {
        raddApplied = true;
        let raddBase = ZERO;
        for (const rh of raddHeirs) raddBase = add(raddBase, rh.finalShare);
        for (const rh of raddHeirs) {
          const extra = mul(remainder, div(rh.finalShare, raddBase));
          rh.finalShare = add(rh.finalShare, extra);
        }
        notes.push(
          'Radd diterapkan karena tidak ada ahli waris asabah; sisa harta dikembalikan secara proporsional kepada Ashabul Furudh selain pasangan.',
        );
      } else {
        // Only spouse exists -> residual goes to Dzawil Arham / Baitul Mal
        requiresScholarReview = true;
        notes.push(
          `Terdapat sisa harta (${toFractionString(remainder)}) karena hanya pasangan yang ada tanpa asabah/ahli waris radd. Konsultasikan ke ulama/Pengadilan Agama (Dzawil Arham / Baitul Mal).`,
        );
      }
    }
  }

  // Convert rational shares to exact IDR with consistency check
  const estate = dto.estateAmountIdr;
  let allocatedTotal = 0;

  const shares: HeirShareBreakdown[] = entries.map((e) => {
    const exactIdr =
      e.finalShare.num === 0n
        ? 0
        : Number((BigInt(estate) * e.finalShare.num) / e.finalShare.den);
    allocatedTotal += exactIdr;
    return {
      heirKey: e.heirKey,
      label: e.label,
      count: e.count,
      status: e.status,
      basis: e.basis,
      originalFraction: toFractionString(e.originalShare),
      finalFraction: toFractionString(e.finalShare),
      percentage: toPercentage(e.finalShare),
      totalAmountIdr: exactIdr,
      perPersonAmountIdr: e.count > 0 ? Math.floor(exactIdr / e.count) : 0,
    };
  });

  // Verify exact rational sum === 1 (unless only spouse exists)
  let totalRational = ZERO;
  for (const e of entries) totalRational = add(totalRational, e.finalShare);
  const consistencyVerified =
    cmp(totalRational, ONE) === 0 || (requiresScholarReview && cmp(totalRational, ONE) < 0);

  return {
    algorithmVersion: 'siraj-faraidh-jumhur-v1.0.0',
    referenceSource: 'QS. An-Nisa (11, 12, 176), Kompilasi Hukum Islam (KHI) & Fikih Jumhur Ulama',
    estateAmountIdr: estate,
    allocatedTotalIdr: allocatedTotal,
    roundingRemainderIdr: Math.max(0, estate - allocatedTotal),
    awlApplied,
    raddApplied,
    requiresScholarReview,
    notes,
    shares,
    consistencyVerified,
    disclaimer:
      'Hasil perhitungan ini merupakan alat bantu edukasi berbasis kaidah faraidh dasar, bukan pengganti fatwa ulama, konsultan fikih waris, maupun penetapan Pengadilan Agama. Pastikan kewajiban tajhiz jenazah, pelunasan utang, dan wasiat (maks. 1/3) telah diselesaikan terlebih dahulu.',
  };
}
