import { describe, expect, it, jest } from '@jest/globals';
import { ConflictException, ForbiddenException } from '@nestjs/common';
import { Types } from 'mongoose';
import { QuranHadithService } from './modules/quran-hadith/quran-hadith.service';
import { HalalWakafService } from './modules/halal-wakaf/halal-wakaf.service';
import { CommunityService } from './modules/community/community.service';
import { FamilyFinanceService } from './modules/family-finance/family-finance.service';

describe('SIRAJ Phase 4 -- 9 Additional Modules Functional & Security Suite', () => {
  describe('1. Smart Quran & Smart Hadith (Source Verification & Ownership)', () => {
    it('calculates khatam plan accurately and blocks cross-user Quran bookmark deletion', async () => {
      const ownerId = new Types.ObjectId();
      const otherUserId = new Types.ObjectId();
      const bookmarkModel = {
        findById: jest.fn().mockReturnValue({
          exec: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({
            _id: new Types.ObjectId(),
            userId: ownerId,
          }),
        }),
      };

      const service = new QuranHadithService(bookmarkModel as never, {} as never, {} as never);
      const plan = service.calculateKhatamPlan({ targetDays: 30, completedPages: 4 });
      expect(plan.remainingPages).toBe(600);
      expect(plan.pagesPerDay).toBe(20);
      expect(plan.pagesPerPrayer).toBe(4);

      const surahs = service.listSurahs();
      expect(surahs.sourceNotice).toContain('Kemenag RI');
      expect(surahs.items.length).toBeGreaterThanOrEqual(5);

      const hadiths = service.listHadiths({});
      expect(hadiths.items.length).toBeGreaterThanOrEqual(4);
      expect(hadiths.items.every((h) => h.reviewerStatus === 'approved')).toBe(true);

      await expect(
        service.deleteQuranBookmark(otherUserId.toString(), new Types.ObjectId().toString()),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('2. Smart Halal & Smart Wakaf (No AI-Only Halal Claims & Pending Payment Safety)', () => {
    it('enforces aiClaimForbidden on Halal registry and initializes Wakaf contributions as pending', async () => {
      const halalModel = {
        find: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn<() => Promise<unknown[]>>().mockResolvedValue([]),
          }),
        }),
      };
      const wakafProjectModel = {
        findOne: jest.fn().mockReturnValue({
          exec: jest.fn<() => Promise<null>>().mockResolvedValue(null),
        }),
      };
      const wakafContributionModel = {
        create: jest.fn<(...args: unknown[]) => Promise<Record<string, unknown>>>(async (doc) => ({
          _id: new Types.ObjectId(),
          ...(doc as Record<string, unknown>),
        })),
      };
      const auditService = {
        record: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({}),
      };

      const service = new HalalWakafService(
        halalModel as never,
        {} as never,
        wakafProjectModel as never,
        wakafContributionModel as never,
        auditService as never,
      );

      const halalRes = await service.searchHalalProducts('Kurma');
      expect(halalRes.aiClaimForbidden).toBe(true);
      expect(halalRes.items.length).toBe(1);
      expect(halalRes.items[0].certificateNumber).toBe('ID00410000192830124');

      const wakaf = await service.createWakafContribution(new Types.ObjectId().toString(), 'user', {
        projectSlug: 'wakaf-klinik-ibu-anak',
        amountIdr: 1_500_000,
      });
      expect(wakaf.paymentStatus).toBe('pending');
      expect(wakaf.certificateEligible).toBe(true);
      expect(wakaf.wakafReference.startsWith('WKF-')).toBe(true);
    });
  });

  describe('3. Smart Masjid, Kalender Muslim & Smart Volunteer (Anti-Duplicate Registration)', () => {
    it('provides Masjid directory, Kalender Hijriah transparency, and rejects duplicate volunteer signup', async () => {
      const volunteerModel = {
        create: jest
          .fn<() => Promise<never>>()
          .mockRejectedValue(Object.assign(new Error('dup'), { code: 11000 })),
      };
      const service = new CommunityService(volunteerModel as never, {} as never);

      expect(service.listMasjids('Bandung').length).toBe(1);
      const kalender = service.getKalenderOverview();
      expect(kalender.methodTransparency).toContain('MABIMS');
      expect(kalender.upcomingEvents.length).toBeGreaterThanOrEqual(5);

      await expect(
        service.registerVolunteer(
          new Types.ObjectId().toString(),
          'user',
          'bersih-sungai-green-islam',
        ),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('4. Smart Muslim Finance & Smart Family (Zero-Riba Math & Private Ownership)', () => {
    it('simulates zero-riba savings goal accurately and blocks cross-user family reminder access', async () => {
      const ownerId = new Types.ObjectId();
      const intruderId = new Types.ObjectId();
      const reminderModel = {
        findById: jest.fn().mockReturnValue({
          exec: jest.fn<() => Promise<Record<string, unknown>>>().mockResolvedValue({
            _id: new Types.ObjectId(),
            userId: ownerId,
          }),
        }),
      };

      const service = new FamilyFinanceService({} as never, reminderModel as never, {} as never);
      const sim = service.simulateGoal({
        title: 'Tabungan Haji',
        targetAmountIdr: 25_000_000,
        savedAmountIdr: 1_000_000,
        targetMonths: 24,
        monthlyHouseholdExpenseIdr: 5_000_000,
      });
      expect(sim.shortfallIdr).toBe(24_000_000);
      expect(sim.recommendedMonthlyIdr).toBe(1_000_000);
      expect(sim.emergencyFundMin6xIdr).toBe(30_000_000);

      await expect(
        service.toggleReminder(intruderId.toString(), new Types.ObjectId().toString()),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
