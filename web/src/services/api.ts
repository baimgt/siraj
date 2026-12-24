const API_BASE = (import.meta.env.VITE_API_URL || 'https://siraj-backend-d4jl.onrender.com/api').replace(/\/+$/, '');

export interface SirajSession {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    profileImage?: string | null;
    mfaEnabled?: boolean;
    emailVerified?: boolean;
    authProvider?: string;
    createdAt?: string;
  };
}

const SESSION_KEY = 'siraj_web_session';

export function getStoredSession(): SirajSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as SirajSession) : null;
  } catch {
    return null;
  }
}

export function setStoredSession(session: SirajSession | null) {
  if (!session) {
    sessionStorage.removeItem(SESSION_KEY);
    return;
  }
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export class WebApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean; timeoutMs?: number } = {},
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const session = getStoredSession();
  if (options.auth !== false && session?.accessToken) {
    headers.Authorization = `Bearer ${session.accessToken}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(options.timeoutMs ?? 15000),
  });

  const json = (await res.json().catch(() => null)) as {
    message?: string | string[];
    details?: string[];
  } | null;
  if (!res.ok) {
    const details = Array.isArray(json?.details) ? json.details.filter(Boolean) : [];
    const rawMsg = json?.message;
    const msg =
      details.length > 0
        ? details.join(' · ')
        : Array.isArray(rawMsg)
          ? rawMsg.join(' · ')
          : rawMsg || `Permintaan gagal (HTTP ${res.status}).`;
    throw new WebApiError(msg, res.status);
  }
  return json as T;
}

export interface PrayerScheduleData {
  city: string;
  hijriDate: string;
  times: Array<{ key: string; label: string; time: string }>;
}

export async function fetchPrayerTimesByCoords(
  lat: number,
  lon: number,
  cityLabel: string,
): Promise<PrayerScheduleData> {
  const url = `https://api.aladhan.com/v1/timings?latitude=${lat}&longitude=${lon}&method=20`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error('Prayer API error');
  const json = (await res.json()) as {
    data: {
      timings: Record<string, string>;
      date: { hijri: { day: string; month: { en: string }; year: string } };
    };
  };
  const t = json.data.timings;
  const clean = (s: string) => s.split(' ')[0];
  return {
    city: cityLabel,
    hijriDate: `${json.data.date.hijri.day} ${json.data.date.hijri.month.en} ${json.data.date.hijri.year} H`,
    times: [
      { key: 'subuh', label: 'Subuh', time: clean(t.Fajr) },
      { key: 'terbit', label: 'Terbit', time: clean(t.Sunrise) },
      { key: 'dzuhur', label: 'Dzuhur', time: clean(t.Dhuhr) },
      { key: 'ashar', label: 'Ashar', time: clean(t.Asr) },
      { key: 'maghrib', label: 'Maghrib', time: clean(t.Maghrib) },
      { key: 'isya', label: 'Isya', time: clean(t.Isha) },
    ],
  };
}

export interface SurahDetailAyah {
  number: number;
  arabic: string;
  transliteration: string;
  translationId: string;
}

export async function fetchSurahDetailFast(num: number): Promise<{
  number: number;
  name: string;
  arabicName: string;
  meaning: string;
  ayahs: SurahDetailAyah[];
}> {
  const equranFetch = async () => {
    const r = await fetch(`https://equran.id/api/v2/surat/${num}`, { signal: AbortSignal.timeout(7000) });
    if (!r.ok) throw new Error('equran error');
    const j = (await r.json()) as {
      data: {
        nomor: number;
        namaLatin: string;
        nama: string;
        arti: string;
        ayat: Array<{ nomorAyat: number; teksArab: string; teksLatin: string; teksIndonesia: string }>;
      };
    };
    return {
      number: j.data.nomor,
      name: j.data.namaLatin,
      arabicName: j.data.nama,
      meaning: j.data.arti,
      ayahs: j.data.ayat.map((a) => ({
        number: a.nomorAyat,
        arabic: a.teksArab,
        transliteration: a.teksLatin,
        translationId: a.teksIndonesia,
      })),
    };
  };

  const backendFetch = async () => {
    const j = await request<{
      data: { number: number; name: string; arabicName: string; meaning: string; ayahs: SurahDetailAyah[] };
    }>(`/quran/surahs/${num}`, { auth: false, timeoutMs: 7000 });
    return j.data;
  };

  return Promise.any([equranFetch(), backendFetch()]);
}

export const webApi = {
  apiBase: API_BASE,

  // Auth
  login: (email: string, password: string, mfaCode?: string) =>
    request<{
      data: {
        user: SirajSession['user'];
        tokens: { accessToken: string; refreshToken: string };
      };
    }>('/auth/login', {
      method: 'POST',
      auth: false,
      body: { email, password, mfaCode: mfaCode || undefined, deviceName: 'SIRAJ Web', platform: 'web' },
    }),

  register: (payload: { name: string; email: string; password: string }) =>
    request<{
      message?: string;
      data: {
        requiresEmailVerification?: boolean;
        email?: string;
        expiresInMinutes?: number;
      };
    }>('/auth/register', {
      method: 'POST',
      auth: false,
      body: { ...payload, deviceName: 'SIRAJ Web', platform: 'web' },
    }),

  sendEmailOtp: (email: string, purpose: 'login_otp' | 'email_verification' | 'password_reset') =>
    request<{ message: string; expiresInMinutes?: number }>('/auth/otp/send', {
      method: 'POST',
      auth: false,
      body: { email, purpose },
    }),

  verifyEmailOtp: (payload: {
    email: string;
    otp: string;
    purpose: 'login_otp' | 'email_verification' | 'password_reset';
    newPassword?: string;
  }) =>
    request<{
      data: {
        verified: boolean;
        user?: SirajSession['user'];
        tokens?: { accessToken: string; refreshToken: string };
      };
    }>('/auth/verify-otp', {
      method: 'POST',
      auth: false,
      body: { ...payload, deviceName: 'SIRAJ Web', platform: 'web' },
    }),

  logout: () => request('/auth/logout', { method: 'POST', auth: true }),

  // === User Profile & Avatar ===
  getProfile: () =>
    request<{
      data: SirajSession['user'] & {
        lastLoginAt?: string | null;
        profile: {
          displayName: string;
          phone: string | null;
          bio: string | null;
          preferences?: {
            city?: string;
            language?: string;
            theme?: string;
          };
        } | null;
      };
    }>('/users/profile', { auth: true }),

  updateProfile: (payload: {
    name?: string;
    displayName?: string;
    phone?: string | null;
    bio?: string | null;
    preferences?: Record<string, unknown>;
  }) =>
    request<{
      data: SirajSession['user'] & {
        profile: {
          displayName: string;
          phone: string | null;
          bio: string | null;
          preferences?: { city?: string };
        } | null;
      };
    }>('/users/profile', { method: 'PUT', auth: true, body: payload }),

  uploadAvatar: (imageDataUrl: string) =>
    request<{ data: SirajSession['user'] }>('/users/avatar', {
      method: 'POST',
      auth: true,
      body: { imageDataUrl },
    }),

  removeAvatar: () =>
    request<{ data: SirajSession['user'] }>('/users/avatar', {
      method: 'DELETE',
      auth: true,
    }),

  getUserSecurity: () =>
    request<{
      data: {
        mfaEnabled: boolean;
        emailVerified: boolean;
        role: string;
        lastLoginAt: string | null;
        activeSessionsCount: number;
        sessions: Array<{
          id: string;
          deviceName: string;
          platform: string;
          ipAddress: string | null;
          lastUsedAt: string;
          isCurrent: boolean;
        }>;
        protections: {
          passwordHashing: string;
          sessionTokenRotation: boolean;
          auditLogging: string;
          dataEncryption: string;
        };
      };
    }>('/users/security', { auth: true }),

  getMyActivity: (page = 1, limit = 15, module?: string) => {
    const q = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (module && module !== 'all') q.set('module', module);
    return request<{
      data: {
        items: Array<{
          activityId: string;
          action: string;
          module: string;
          resourceType: string;
          status: 'success' | 'failure' | 'denied';
          serverTimestamp: string;
          correlationId: string;
        }>;
        pagination: { page: number; limit: number; total: number; totalPages: number };
      };
    }>(`/activity?${q.toString()}`, { auth: true });
  },

  setupMfa: () =>
    request<{
      data: { secret: string; otpAuthUrl: string; message: string };
    }>('/auth/mfa/setup', { method: 'POST', auth: true }),

  enableMfa: (code: string) =>
    request<{ data: { mfaEnabled: boolean } }>('/auth/mfa/enable', {
      method: 'POST',
      auth: true,
      body: { code },
    }),

  revokeSession: (sessionId?: string, revokeAll = false) =>
    request('/security/revoke-session', {
      method: 'POST',
      auth: true,
      body: revokeAll ? { revokeAll: true } : { sessionId },
    }),

  // AI
  chatAi: (payload: {
    message: string;
    mode: 'islamic_qa' | 'quran' | 'tabayyun' | 'akhlak';
    history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  }) =>
    request<{
      data: {
        engine: string;
        reply: string;
        arabicSnippet?: string;
        citations: string[];
        followUps?: string[];
        promptInjectionMitigated: boolean;
        disclaimer: string;
        answeredAt: string;
      };
    }>('/ai/chat', { method: 'POST', auth: false, body: payload, timeoutMs: 18000 }),

  // Public Ecosystem
  getCampaigns: () =>
    request<{
      data: Array<{
        slug: string;
        title: string;
        category: string;
        summary: string;
        story?: string;
        location?: string;
        partnerVerified?: boolean;
        deadlineLabel?: string;
        impactExamples?: Array<{ amountIdr: number; label: string }>;
        fundAllocation?: Array<{ label: string; percentage: number; description: string }>;
        highlights?: string[];
        beneficiaryInfo?: string;
        partnerOrganization: string;
        targetAmountIdr: number;
        collectedAmountIdr: number;
        pendingAmountIdr?: number;
        pendingCount?: number;
        disbursedAmountIdr: number;
        donorsCount: number;
        progressPercent: number;
        disbursementReports?: string[];
        paymentGatewayActive?: boolean;
        qrisStaticAvailable?: boolean;
      }>;
    }>('/campaigns', { auth: false }),

  getCampaignDetail: (slug: string) =>
    request<{
      data: {
        slug: string;
        title: string;
        category: string;
        summary: string;
        story: string;
        location: string;
        partnerVerified: boolean;
        deadlineLabel: string;
        impactExamples: Array<{ amountIdr: number; label: string }>;
        fundAllocation: Array<{ label: string; percentage: number; description: string }>;
        highlights: string[];
        beneficiaryInfo: string;
        partnerOrganization: string;
        targetAmountIdr: number;
        collectedAmountIdr: number;
        pendingAmountIdr: number;
        pendingCount: number;
        disbursedAmountIdr: number;
        donorsCount: number;
        progressPercent: number;
        disbursementReports: string[];
        recentDonors: Array<{
          id: string;
          donorName: string;
          isAnonymous: boolean;
          amountIdr: number;
          doaMessage: string | null;
          paidAt: string | null;
        }>;
        paymentChannelInfo: {
          qrisInstantAvailable: boolean;
          qrisStaticAvailable?: boolean;
          merchantName?: string | null;
          provider: 'shopeepay_gateway' | 'qris_static' | 'webhook';
          supportedMethods: string[];
          note: string;
        };
      };
    }>(`/campaigns/${encodeURIComponent(slug)}`, { auth: false }),

  getDonationHistory: () =>
    request<{
      data: {
        items: Array<{
          id: string;
          paymentReference: string;
          paymentProvider?: 'webhook' | 'shopeepay_gateway' | 'qris_static';
          campaignTitle: string;
          baseAmountIdr?: number;
          uniqueCode?: number;
          amountIdr: number;
          paymentStatus: 'pending' | 'verified_paid' | 'failed' | 'expired';
          disbursementStatus: string;
          qrisUrl?: string | null;
          qrisPayload?: string | null;
          paymentExpiresAt?: string | null;
          providerTransactionId?: string | null;
          providerIssuer?: string | null;
          isAnonymous?: boolean;
          isRecurring?: boolean;
          doaMessage?: string | null;
          paidAt?: string | null;
          createdAt: string;
        }>;
      };
    }>('/donations/history', { auth: true }),

  getWakafProjects: () =>
    request<{
      data: Array<{
        slug: string;
        title: string;
        wakafType: string;
        nazhirName: string;
        bwiRegistrationNumber: string;
        summary: string;
        story?: string;
        location?: string;
        akadType?: string;
        targetAmountIdr: number;
        collectedAmountIdr: number;
        pendingAmountIdr?: number;
        verifiedCount?: number;
        contributionsCount?: number;
        progressPercent: number;
        paymentGatewayActive?: boolean;
        qrisStaticAvailable?: boolean;
      }>;
    }>('/wakaf/projects', { auth: false }),

  getWakafProjectDetail: (slug: string) =>
    request<{
      data: {
        slug: string;
        title: string;
        wakafType: string;
        nazhirName: string;
        bwiRegistrationNumber: string;
        summary: string;
        story: string;
        location: string;
        akadType: string;
        beneficiaryInfo: string;
        expectedImpact: string;
        impactExamples: Array<{ amountIdr: number; label: string }>;
        fundAllocation: Array<{ label: string; percentage: number; description: string }>;
        highlights: string[];
        targetAmountIdr: number;
        collectedAmountIdr: number;
        verifiedCount: number;
        pendingAmountIdr: number;
        pendingCount: number;
        contributionsCount: number;
        progressPercent: number;
        progressUpdates: string[];
        recentWakifs: Array<{
          id: string;
          wakifName: string;
          isAnonymous: boolean;
          amountIdr: number;
          wakifDoa: string | null;
          certificateEligible: boolean;
          paidAt: string | null;
        }>;
        paymentChannelInfo: {
          qrisInstantAvailable: boolean;
          qrisStaticAvailable?: boolean;
          merchantName?: string | null;
          provider: 'shopeepay_gateway' | 'qris_static' | 'webhook';
          note: string;
        };
      };
    }>(`/wakaf/projects/${encodeURIComponent(slug)}`, { auth: false }),

  getWakafHistory: () =>
    request<{
      data: Array<{
        id: string;
        wakafReference: string;
        projectSlug?: string;
        projectTitle: string;
        baseAmountIdr?: number;
        uniqueCode?: number;
        amountIdr: number;
        paymentProvider?: 'webhook' | 'shopeepay_gateway' | 'qris_static';
        qrisUrl?: string | null;
        qrisPayload?: string | null;
        paymentExpiresAt?: string | null;
        providerIssuer?: string | null;
        isAnonymous?: boolean;
        wakifDoa?: string | null;
        paidAt?: string | null;
        paymentStatus: string;
        certificateEligible: boolean;
        createdAt: string;
      }>;
    }>('/wakaf/contributions/history', { auth: true }),

  searchHalal: (q?: string, category?: string) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category && category !== 'all') params.set('category', category);
    const qs = params.toString();
    return request<{
      data: {
        verificationPolicy: string;
        items: Array<{
          certificateNumber: string;
          productName: string;
          producer: string;
          category: string;
          certificationStatus: string;
          issuingAuthority: string;
          validUntil: string;
          ingredients?: string[];
        }>;
        externalReferences?: Array<{
          barcode: string;
          productName: string;
          brand: string;
          ingredientsText: string;
          source: string;
        }>;
      };
    }>(`/halal/products${qs ? `?${qs}` : ''}`, { auth: false });
  },

  reportHalalProduct: (payload: {
    productName: string;
    claimedCertificateNumber?: string;
    notes: string;
  }) =>
    request<{ data: { id: string; reviewStatus: string; message: string } }>('/halal/reports', {
      method: 'POST',
      auth: true,
      body: payload,
    }),

  getMyHalalReports: () =>
    request<{
      data: Array<{
        id: string;
        productName: string;
        claimedCertificateNumber: string | null;
        notes: string;
        reviewStatus: string;
        createdAt: string;
      }>;
    }>('/halal/reports/my', { auth: true }),

  getZakatHistory: () =>
    request<{
      data: {
        items: Array<{
          id: string;
          zakatType: string;
          isObligatory: boolean;
          zakatAmountIdr: number;
          nisabThresholdIdr: number;
          rateDescription?: string;
          explanation: string;
          algorithmVersion?: string;
          referenceVersion?: string;
          createdAt: string;
        }>;
      };
    }>('/zakat/history', { auth: true }),

  getFaraidhHistory: () =>
    request<{
      data: {
        items: Array<{
          id: string;
          caseLabel: string;
          estateAmountIdr: number;
          awlApplied: boolean;
          raddApplied: boolean;
          requiresScholarReview?: boolean;
          algorithmVersion?: string;
          createdAt: string;
        }>;
      };
    }>('/faraidh/history', { auth: true }),

  getFaraidhCaseById: (id: string) =>
    request<{
      data: {
        id: string;
        caseLabel: string;
        inputSnapshot: Record<string, unknown>;
        resultSnapshot: {
          estateAmountIdr?: number;
          allocatedTotalIdr?: number;
          awlApplied?: boolean;
          raddApplied?: boolean;
          notes?: string[];
          shares?: Array<{
            heirKey: string;
            label: string;
            count: number;
            status: string;
            finalFraction: string;
            percentage: number;
            totalAmountIdr: number;
            perPersonAmountIdr: number;
          }>;
        };
        algorithmVersion: string;
        referenceSource: string;
        createdAt: string;
      };
    }>(`/faraidh/${encodeURIComponent(id)}`, { auth: true }),

  getFinanceGoals: () =>
    request<{
      data: Array<{
        id: string;
        title: string;
        targetAmountIdr: number;
        savedAmountIdr: number;
        targetMonths: number;
        recommendedMonthlyIdr: number;
        progressPercent: number;
      }>;
    }>('/muslim-finance/goals', { auth: true }),

  getHadiths: (search?: string) =>
    request<{
      data: {
        items: Array<{
          id: string;
          book: string;
          number: string;
          title: string;
          arabic: string;
          translationId: string;
          narrator: string;
          grade: string;
        }>;
      };
    }>(`/hadith${search ? `?search=${encodeURIComponent(search)}` : ''}`, { auth: false }),

  getProvinces: () =>
    request<{ data: Array<{ code: string; name: string }> }>('/regions/provinces', {
      auth: false,
      timeoutMs: 8000,
    }),

  getRegencies: (provinceCode: string) =>
    request<{ data: Array<{ code: string; name: string; type?: 'kota' | 'kabupaten' }> }>(
      `/regions/regencies/${encodeURIComponent(provinceCode)}`,
      { auth: false, timeoutMs: 8000 },
    ),

  geocodeRegion: (q: string) =>
    request<{
      data: Array<{ label: string; lat: number; lon: number; displayName: string }>;
    }>(`/regions/geocode?q=${encodeURIComponent(q)}`, { auth: false, timeoutMs: 8000 }),

  getMasjids: (search?: string) =>
    request<{
      data: Array<{
        slug: string;
        name: string;
        city: string;
        address: string;
        lat?: number;
        lon?: number;
        facilities: string[];
        imamSchedule: string;
        kajianSchedule?: Array<{ day: string; topic: string; speaker: string }>;
        announcement?: string;
        source?: 'directory' | 'openstreetmap';
        distanceKm?: number;
      }>;
    }>(`/masjid${search ? `?search=${encodeURIComponent(search)}` : ''}`, { auth: false }),

  getNearbyMasjids: (params: { lat: number; lon: number; radiusKm?: number; search?: string }) => {
    const q = new URLSearchParams({
      lat: String(params.lat),
      lon: String(params.lon),
      radiusKm: String(params.radiusKm ?? 5),
    });
    if (params.search?.trim()) q.set('search', params.search.trim());
    return request<{
      data: {
        origin: { lat: number; lon: number; radiusKm: number };
        source: 'openstreetmap+directory' | 'directory_fallback';
        liveCount: number;
        withinRadiusCount: number;
        totalCount: number;
        items: Array<{
          slug: string;
          name: string;
          city: string;
          address: string;
          lat: number;
          lon: number;
          facilities: string[];
          imamSchedule: string;
          kajianSchedule?: Array<{ day: string; topic: string; speaker: string }>;
          announcement?: string;
          source: 'directory' | 'openstreetmap';
          distanceKm: number;
        }>;
      };
    }>(`/masjid/nearby?${q.toString()}`, { auth: false, timeoutMs: 15000 });
  },

  getKalender: () =>
    request<{
      data: {
        todayGregorian: string;
        todayHijri: string;
        sunnahToday: string;
        upcomingEvents: Array<{ name: string; hijriLabel: string; type: string }>;
      };
    }>('/kalender-muslim/overview', { auth: false }),

  calculateKhatam: (targetDays: number, completedPages = 0) =>
    request<{ data: { pagesPerDay: number; pagesPerPrayer: number; recommendation: string } }>(
      '/quran/khatam-target',
      { method: 'POST', auth: false, body: { targetDays, completedPages } },
    ),

  calculateZakat: (payload: Record<string, unknown>) =>
    request<{
      data: {
        zakatType: string;
        isObligatory: boolean;
        netBaseIdr: number;
        nisabThresholdIdr: number;
        zakatAmountIdr: number;
        rateDescription: string;
        explanation: string;
        referenceSource: string;
      };
    }>('/zakat/calculate', { method: 'POST', auth: true, body: payload }),

  calculateFaraidh: (payload: Record<string, unknown>) =>
    request<{
      data: {
        estateAmountIdr: number;
        allocatedTotalIdr: number;
        awlApplied: boolean;
        raddApplied: boolean;
        notes: string[];
        shares: Array<{
          heirKey: string;
          label: string;
          count: number;
          status: string;
          finalFraction: string;
          percentage: number;
          totalAmountIdr: number;
          perPersonAmountIdr: number;
        }>;
      };
    }>('/faraidh/calculate', { method: 'POST', auth: true, body: payload }),

  // Donations (authenticated)
  createDonation: (payload: {
    campaignSlug: string;
    amountIdr: number;
    doaMessage?: string;
    isAnonymous?: boolean;
    isRecurring?: boolean;
  }) =>
    request<{
      data: {
        id: string;
        paymentReference: string;
        paymentProvider: 'webhook' | 'shopeepay_gateway' | 'qris_static';
        campaignTitle: string;
        baseAmountIdr: number;
        uniqueCode: number;
        amountIdr: number;
        paymentStatus: string;
        qrisUrl: string | null;
        qrisPayload?: string | null;
        merchantName?: string | null;
        paymentExpiresAt: string | null;
        paymentInstruction: string;
      };
    }>('/donations', { method: 'POST', auth: true, body: payload }),

  checkDonationPayment: (id: string) =>
    request<{
      data: {
        paid: boolean;
        paymentStatus: string;
        providerTransactionId?: string | null;
        providerIssuer?: string | null;
        paidAt?: string | null;
        message: string;
      };
    }>(`/donations/${encodeURIComponent(id)}/check-payment`, { method: 'POST', auth: true }),

  // Admin & Security Auditor
  getAdminDashboard: () =>
    request<{
      data: {
        generatedAt: string;
        indicators: {
          failedLogins24h: number;
          unusualLogins24h: number;
          unauthorizedAttempts24h: number;
          sensitiveChanges24h: number;
          discrepancyAlerts: number;
          botAnomalies24h: number;
          manipulationAttempts24h: number;
          pendingApprovalsCount: number;
        };
        openAlertsBySeverity: Record<string, number>;
        latestIntegrityCheck: {
          id: string;
          overallStatus: string;
          auditChainValid: boolean;
          ledgerConsistent: boolean;
          paymentConsistent: boolean;
          checkedAt: string;
        } | null;
        backupPosture: {
          rpoTarget: string;
          rtoTarget: string;
          recommendedMode: string;
        };
        openSecurityEvents: Array<{
          id: string;
          severity: string;
          eventType: string;
          summary: string;
          status: string;
          serverTimestamp: string;
        }>;
        recentAdminActivities: Array<{
          activityId: string;
          actorId: string;
          actorRole: string;
          action: string;
          module: string;
          status: string;
          serverTimestamp: string;
        }>;
      };
    }>('/admin/security/dashboard', { auth: true }),

  runIntegrityCheck: () =>
    request<{
      data: {
        overallStatus: string;
        auditChainCheck: { valid: boolean; checkedCount: number };
        ledgerReconciliation: { consistent: boolean; discrepanciesCount: number };
        paymentReconciliation: { consistent: boolean; orphanPaidDonations: number };
      };
    }>('/admin/security/integrity-check', { method: 'POST', auth: true }),

  triageEvent: (id: string, status: 'investigating' | 'resolved', resolutionNote: string) =>
    request(`/admin/security/events/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      auth: true,
      body: { status, resolutionNote },
    }),

  getIncidentPlaybook: () =>
    request<{
      data: {
        rpoTargetMinutes: number;
        rtoTargetHours: number;
        evidencePreservationRule: string;
        steps: string[];
      };
    }>('/admin/security/incident-response', { auth: true }),

  getApprovals: (status = 'pending') =>
    request<{
      data: Array<{
        id: string;
        actionType: string;
        targetResource: string;
        reason: string;
        proposedByEmail: string;
        status: string;
        createdAt: string;
      }>;
    }>(`/admin/approvals?status=${encodeURIComponent(status)}`, { auth: true }),

  decideApproval: (id: string, decision: 'approved' | 'rejected', decisionNote: string) =>
    request(`/admin/approvals/${encodeURIComponent(id)}/decision`, {
      method: 'POST',
      auth: true,
      body: { decision, decisionNote },
    }),

  getAuditLogs: (page = 1, limit = 15, module?: string, status?: string) => {
    const q = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (module && module !== 'all') q.set('module', module);
    if (status && status !== 'all') q.set('status', status);
    return request<{
      data: {
        items: Array<{
          sequence: number;
          activityId: string;
          actorId: string;
          actorRole: string;
          action: string;
          module: string;
          status: string;
          serverTimestamp: string;
          entryHash: string;
        }>;
        pagination: { page: number; limit: number; total: number; totalPages: number };
      };
    }>(`/audit/logs?${q.toString()}`, { auth: true });
  },

  verifyAuditChain: () =>
    request<{
      data: { valid: boolean; checkedCount: number; brokenAtSequence?: number; reason?: string };
    }>('/audit/verify', { auth: true }),

  // === Smart Ibadah ===
  getIbadahGuides: () =>
    request<{
      data: {
        reviewPolicy: string;
        items: Array<{
          id: string;
          category: string;
          title: string;
          arabic?: string;
          transliteration?: string;
          summary: string;
          steps: string[];
          sourceReference: string;
        }>;
      };
    }>('/ibadah/guides', { auth: false }),

  getIbadahChecklist: () =>
    request<{ data: { dateKey: string; checklist: Record<string, boolean> } }>(
      '/ibadah/checklist',
      { auth: true },
    ),

  updateIbadahChecklist: (payload: Record<string, boolean>) =>
    request<{ data: { dateKey: string; checklist: Record<string, boolean> } }>(
      '/ibadah/checklist',
      { method: 'POST', auth: true, body: payload },
    ),

  // === Smart Wakaf Contribution ===
  contributeWakaf: (payload: {
    projectSlug: string;
    amountIdr: number;
    isAnonymous?: boolean;
    wakifDoa?: string;
  }) =>
    request<{
      data: {
        id: string;
        wakafReference: string;
        paymentProvider?: 'webhook' | 'shopeepay_gateway' | 'qris_static';
        projectTitle: string;
        baseAmountIdr?: number;
        uniqueCode?: number;
        amountIdr: number;
        paymentStatus: string;
        certificateEligible: boolean;
        qrisUrl?: string | null;
        qrisPayload?: string | null;
        merchantName?: string | null;
        paymentExpiresAt?: string | null;
        paymentInstruction?: string;
      };
    }>('/wakaf/contributions', { method: 'POST', auth: true, body: payload }),

  checkWakafPayment: (id: string) =>
    request<{
      data: {
        paid: boolean;
        wakafReference: string;
        paymentStatus: string;
        providerIssuer?: string | null;
        paidAt?: string | null;
        message: string;
      };
    }>(`/wakaf/contributions/${encodeURIComponent(id)}/check-payment`, { method: 'POST', auth: true }),

  // === Smart Accounting ===
  getTransactions: (type?: string) =>
    request<{
      data: {
        summary: {
          balanceIdr: number;
          totalIncomeIdr: number;
          totalExpenseIdr: number;
          outstandingDebtIdr: number;
          outstandingReceivableIdr: number;
          ledgerEntriesCount: number;
        };
        items: Array<{
          id: string;
          referenceCode: string;
          type: string;
          category: string;
          amount: number;
          description: string;
          date: string;
          status: 'posted' | 'reversed';
          reversalReason?: string | null;
        }>;
      };
    }>(`/transactions${type && type !== 'all' ? `?type=${encodeURIComponent(type)}` : ''}`, {
      auth: true,
    }),

  createTransaction: (payload: {
    type: 'income' | 'expense' | 'debt' | 'receivable' | 'debt_payment' | 'receivable_payment';
    category: string;
    amount: number;
    description: string;
  }) => request<{ data: { balanceIdr: number } }>('/transactions', { method: 'POST', auth: true, body: payload }),

  reverseTransaction: (id: string, reason: string) =>
    request<{ data: { balanceIdr: number } }>(`/transactions/${encodeURIComponent(id)}/reversal`, {
      method: 'POST',
      auth: true,
      body: { reason },
    }),

  // === Smart Muhasabah (AES-256-GCM encrypted server-side) ===
  getJournals: () =>
    request<{
      data: {
        privacyNotice: string;
        stats: { totalEntries: number; averageSelfRating: number };
        items: Array<{
          id: string;
          title: string;
          content: string;
          gratitudeNotes: string | null;
          mood: string;
          selfRating: number;
          entryDateKey: string;
        }>;
      };
    }>('/journals', { auth: true }),

  createJournal: (payload: {
    title: string;
    content: string;
    gratitudeNotes?: string;
    mood: 'tenang' | 'bersyukur' | 'reflektif' | 'lelah' | 'berharap';
    selfRating: number;
  }) => request('/journals', { method: 'POST', auth: true, body: payload }),

  deleteJournal: (id: string) =>
    request(`/journals/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true }),

  // === Smart Moderation ===
  getModerationQuizzes: () =>
    request<{
      data: {
        disclaimer: string;
        items: Array<{
          id: string;
          title: string;
          topic: string;
          summary: string;
          maxPoints: number;
          badgeTitle: string;
          questions: Array<{ index: number; prompt: string; options: string[] }>;
        }>;
      };
    }>('/moderation/quizzes', { auth: false }),

  submitModerationQuiz: (quizId: string, answers: number[]) =>
    request<{
      data: {
        scorePercent: number;
        correctCount: number;
        totalQuestions: number;
        pointsAwarded: number;
        badgeIssued: { title: string; certificateSerial: string } | null;
        review: Array<{ index: number; correct: boolean; explanation: string }>;
      };
    }>(`/moderation/quizzes/${encodeURIComponent(quizId)}/attempt`, {
      method: 'POST',
      auth: true,
      body: { answers },
    }),

  getModerationProgress: () =>
    request<{
      data: {
        totalPoints: number;
        level: number;
        completedQuizzesCount: number;
        badges: Array<{ badgeCode: string; title: string; certificateSerial: string }>;
      };
    }>('/moderation/progress', { auth: true }),

  // === Green Islam ===
  getGreenChallenges: () =>
    request<{
      data: {
        ecotheologyPrinciple: string;
        items: Array<{
          id: string;
          category: string;
          title: string;
          description: string;
          defaultUnit: string;
          ecoPoints: number;
        }>;
      };
    }>('/green-islam/challenges', { auth: false }),

  logGreenAction: (payload: {
    category: 'waste_reduction' | 'water_saving' | 'electricity_saving' | 'tree_planting' | 'clean_campaign';
    title: string;
    quantity: number;
    unit: string;
    evidenceNote: string;
  }) =>
    request<{ data: { ecoPointsAwarded: number } }>('/green-islam/actions', {
      method: 'POST',
      auth: true,
      body: payload,
    }),

  getGreenSummary: () =>
    request<{
      data: {
        totalActions: number;
        totalEcoPoints: number;
        badges: string[];
        items: Array<{
          id: string;
          title: string;
          quantity: number;
          unit: string;
          ecoPointsAwarded: number;
          recordedAtServer: string;
        }>;
      };
    }>('/green-islam/summary', { auth: true }),

  // === Smart Muslim Finance ===
  getMuslimFinanceEducation: () =>
    request<{
      data: {
        principles: string[];
        akads: Array<{ name: string; principle: string; useCase: string }>;
      };
    }>('/muslim-finance/education', { auth: false }),

  simulateFinanceGoal: (payload: {
    title?: string;
    targetAmountIdr: number;
    savedAmountIdr?: number;
    targetMonths: number;
    monthlyHouseholdExpenseIdr?: number;
  }) =>
    request<{
      data: {
        title: string;
        recommendedMonthlyIdr: number;
        emergencyFundMin6xIdr: number | null;
        syariahNote: string;
      };
    }>('/muslim-finance/simulate-goal', { method: 'POST', auth: false, body: payload }),

  saveFinanceGoal: (payload: {
    title: string;
    targetAmountIdr: number;
    savedAmountIdr?: number;
    targetMonths: number;
  }) => request('/muslim-finance/goals', { method: 'POST', auth: true, body: payload }),

  // === Smart Volunteer ===
  getVolunteerEvents: () =>
    request<{
      data: Array<{
        slug: string;
        title: string;
        category: string;
        location: string;
        schedule: string;
        quota: number;
        partner: string;
        summary: string;
      }>;
    }>('/volunteer/events', { auth: false }),

  registerVolunteer: (slug: string, rolePreference = 'Relawan Lapangan') =>
    request<{ data: { certificateSerial: string; status: string } }>(
      `/volunteer/events/${encodeURIComponent(slug)}/register`,
      { method: 'POST', auth: true, body: { rolePreference } },
    ),

  getMyVolunteerRegistrations: () =>
    request<{
      data: Array<{ id: string; eventTitle: string; certificateSerial: string; status: string }>;
    }>('/volunteer/my-registrations', { auth: true }),

  // === Smart Family ===
  getFamilyGuides: () =>
    request<{
      data: Array<{ id: string; title: string; summary: string; tips: string[] }>;
    }>('/family/guides', { auth: false }),

  getFamilyReminders: () =>
    request<{
      data: Array<{
        id: string;
        title: string;
        category: string;
        assignedTo: string;
        scheduleLabel: string;
        completed: boolean;
      }>;
    }>('/family/reminders', { auth: true }),

  createFamilyReminder: (payload: {
    title: string;
    category: 'ibadah_keluarga' | 'pendidikan_anak' | 'komunikasi' | 'tanggung_jawab';
    assignedTo: string;
    scheduleLabel: string;
  }) => request('/family/reminders', { method: 'POST', auth: true, body: payload }),

  toggleFamilyReminder: (id: string) =>
    request<{ data: { completed: boolean } }>(`/family/reminders/${encodeURIComponent(id)}/toggle`, {
      method: 'PATCH',
      auth: true,
    }),

  deleteFamilyReminder: (id: string) =>
    request(`/family/reminders/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true }),
};
