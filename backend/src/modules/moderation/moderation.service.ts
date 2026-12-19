import * as crypto from 'crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { QuizAttempt, QuizAttemptDocument } from './schemas/quiz-attempt.schema';
import { Achievement, AchievementDocument } from './schemas/achievement.schema';
import { AuditService } from '../audit/audit.service';
import { SecurityService } from '../security/security.service';
import { SecuritySeverity } from '../security/schemas/security-event.schema';

interface ModerationQuizDefinition {
  id: string;
  title: string;
  topic: string;
  summary: string;
  maxPoints: number;
  badgeCode: string;
  badgeTitle: string;
  questions: Array<{
    prompt: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
}

const MODERATION_QUIZZES: ModerationQuizDefinition[] = [
  {
    id: 'wasathiyah-dasar',
    title: 'Prinsip Wasathiyah (Moderasi Beragama)',
    topic: 'Moderasi Beragama',
    summary: 'Memahami empat pilar moderasi beragama: komitmen kebangsaan, toleransi, anti-kekerasan, dan akomodatif terhadap budaya lokal.',
    maxPoints: 60,
    badgeCode: 'MOD_WASATHIYAH_1',
    badgeTitle: 'Duta Literasi Wasathiyah',
    questions: [
      {
        prompt: 'Apa makna utama konsep "Ummatan Wasathan" dalam QS. Al-Baqarah: 143?',
        options: [
          'Umat yang adil, seimbang, dan menjauhi sikap ekstrem',
          'Umat yang memaksakan satu pendapat budaya saja',
          'Umat yang mengisolasi diri dari masyarakat majemuk',
          'Umat yang mengabaikan perbedaan pandangan fikih',
        ],
        correctIndex: 0,
        explanation: 'Wasathiyah berarti adil, seimbang, proporsional, dan menghindari ekstremisme kanan maupun kiri.',
      },
      {
        prompt: 'Bagaimana sikap islami yang tepat ketika menghadapi perbedaan khilafiyah di tengah masyarakat?',
        options: [
          'Menyalahkan dan memutus silaturahmi',
          'Mengedepankan tasamuh (toleransi), dialog santun, dan saling menghormati',
          'Menyebarkan ujaran provokatif di media sosial',
          'Menutup seluruh ruang musyawarah',
        ],
        correctIndex: 1,
        explanation: 'Tasamuh dan husnuzan menjaga persaudaraan (ukhuwah) tanpa mengorbankan prinsip masing-masing.',
      },
      {
        prompt: 'Manakah yang termasuk indikator moderasi beragama menurut Kemenag RI?',
        options: [
          'Komitmen kebangsaan, toleransi, anti-kekerasan, dan ramah terhadap tradisi',
          'Eksklusivisme kelompok dan penolakan dialog',
          'Pengukuran tingkat keimanan orang lain melalui poin aplikasi',
          'Penyebaran berita sensasional tanpa tabayyun',
        ],
        correctIndex: 0,
        explanation: 'Keempat pilar tersebut menjadi acuan nasional penguatan harmoni kehidupan beragama di Indonesia.',
      },
    ],
  },
  {
    id: 'ukhuwah-digital',
    title: 'Ukhuwah & Dialog Damai di Ruang Digital',
    topic: 'Harmoni Sosial',
    summary: 'Menerapkan adab bermusyawarah, anti-ujaran kebencian, dan solidaritas sosial lintas komunitas.',
    maxPoints: 60,
    badgeCode: 'MOD_UKHUWAH_1',
    badgeTitle: 'Pelopor Dialog Damai',
    questions: [
      {
        prompt: 'Langkah pertama saat melihat unggahan yang memicu konflik antar-kelompok adalah...',
        options: [
          'Langsung meneruskan ke seluruh grup agar cepat viral',
          'Melakukan tabayyun, memeriksa sumber resmi, dan tidak terpancing emosi',
          'Membalas dengan komentar kasar agar terlihat tegas',
          'Menilai keimanan penulis unggahan secara sepihak',
        ],
        correctIndex: 1,
        explanation: 'Tabayyun dan menahan diri mencegah eskalasi konflik sosial dan fitnah digital.',
      },
      {
        prompt: 'Apa peran utama gamifikasi dalam modul Smart Moderation SIRAJ?',
        options: [
          'Mengukur tingkat ketakwaan atau keimanan pengguna',
          'Mendorong partisipasi literasi edukasi secara sehat tanpa menilai keimanan',
          'Memberikan peringkat siapa yang paling saleh',
          'Menggantikan peran guru dan ulama',
        ],
        correctIndex: 1,
        explanation: 'Sesuai prinsip SIRAJ (PRD §3.9), gamifikasi murni untuk literasi edukasi, bukan pengukur keimanan.',
      },
    ],
  },
];

@Injectable()
export class ModerationService {
  constructor(
    @InjectModel(QuizAttempt.name) private readonly attemptModel: Model<QuizAttemptDocument>,
    @InjectModel(Achievement.name) private readonly achievementModel: Model<AchievementDocument>,
    private readonly auditService: AuditService,
    private readonly securityService: SecurityService,
  ) {}

  listQuizzes() {
    return {
      disclaimer:
        'Poin, level, badge, dan sertifikat diterbitkan server khusus untuk literasi edukasi moderasi beragama — TIDAK digunakan untuk mengukur tingkat keimanan seseorang (PRD §3.9).',
      items: MODERATION_QUIZZES.map((q) => ({
        id: q.id,
        title: q.title,
        topic: q.topic,
        summary: q.summary,
        maxPoints: q.maxPoints,
        badgeTitle: q.badgeTitle,
        questionsCount: q.questions.length,
        // NEVER send correctIndex to client! Server grades authoritatively.
        questions: q.questions.map((item, idx) => ({
          index: idx,
          prompt: item.prompt,
          options: item.options,
        })),
      })),
    };
  }

  /**
   * Server-Authoritative Quiz Grading & Anti-Farming Guard (PRD §3.9 & §8.5)
   */
  async submitAttempt(
    userId: string,
    userRole: string,
    quizId: string,
    answers: number[],
    meta: { correlationId?: string; ip?: string; ua?: string },
  ) {
    const quiz = MODERATION_QUIZZES.find((q) => q.id === quizId);
    if (!quiz) throw new NotFoundException('Kuis moderasi tidak ditemukan.');

    if (answers.length !== quiz.questions.length) {
      throw new BadRequestException(
        `Jumlah jawaban harus tepat ${quiz.questions.length} sesuai jumlah soal.`,
      );
    }

    // Anomaly velocity detection (automated bot farming check)
    const lastAttempt = await this.attemptModel
      .findOne({ userId: new Types.ObjectId(userId) })
      .sort({ submittedAtServer: -1 })
      .lean()
      .exec();

    if (lastAttempt && Date.now() - new Date(lastAttempt.submittedAtServer).getTime() < 5000) {
      await this.securityService.recordEvent({
        severity: SecuritySeverity.Medium,
        eventType: 'GAMIFICATION_BOT_VELOCITY_ANOMALY',
        userId,
        summary: 'Pengiriman kuis terlalu cepat (< 5 detik); indikasi otomasi/farming poin.',
        details: { quizId },
        ipAddress: meta.ip,
        userAgent: meta.ua,
        correlationId: meta.correlationId,
      });
      throw new BadRequestException(
        'Pengiriman terlalu cepat terdeteksi. Mohon baca pertanyaan dengan saksama.',
      );
    }

    let correctCount = 0;
    const review = quiz.questions.map((q, idx) => {
      const correct = answers[idx] === q.correctIndex;
      if (correct) correctCount += 1;
      return {
        index: idx,
        correct,
        explanation: q.explanation,
      };
    });

    const scorePercent = Math.round((correctCount / quiz.questions.length) * 100);

    // Anti-farming: full points awarded only on first passing attempt for this quiz
    const previousPassing = await this.attemptModel
      .findOne({
        userId: new Types.ObjectId(userId),
        quizId,
        pointsAwarded: { $gt: 0 },
      })
      .select({ _id: 1 })
      .lean()
      .exec();

    const pointsAwarded =
      previousPassing ? 0 : Math.round((scorePercent / 100) * quiz.maxPoints);

    const attempt = await this.attemptModel.create({
      userId: new Types.ObjectId(userId),
      quizId,
      submittedAnswers: answers,
      scorePercent,
      correctCount,
      totalQuestions: quiz.questions.length,
      pointsAwarded,
      submittedAtServer: new Date(),
    });

    let badgeIssued: { badgeCode: string; title: string; certificateSerial: string } | null = null;
    if (scorePercent >= 70) {
      const existingBadge = await this.achievementModel
        .findOne({ userId: new Types.ObjectId(userId), badgeCode: quiz.badgeCode })
        .lean()
        .exec();

      if (!existingBadge) {
        const serial = `SIRAJ-MOD-${Date.now().toString(36).toUpperCase()}-${crypto
          .randomBytes(2)
          .toString('hex')
          .toUpperCase()}`;
        await this.achievementModel.create({
          userId: new Types.ObjectId(userId),
          badgeCode: quiz.badgeCode,
          title: quiz.badgeTitle,
          module: 'smart-moderation',
          certificateSerial: serial,
          issuedAt: new Date(),
        });
        badgeIssued = {
          badgeCode: quiz.badgeCode,
          title: quiz.badgeTitle,
          certificateSerial: serial,
        };
      }
    }

    await this.auditService.record({
      actorId: userId,
      actorRole: userRole,
      action: 'MODERATION_QUIZ_GRADED',
      module: 'smart-moderation',
      resourceType: 'QuizAttempt',
      resourceId: attempt._id.toString(),
      after: { quizId, scorePercent, pointsAwarded, badgeIssued: badgeIssued?.badgeCode || null },
      status: 'success',
      correlationId: meta.correlationId,
      sourceIp: meta.ip,
      userAgent: meta.ua,
    });

    return {
      attemptId: attempt._id.toString(),
      quizId,
      scorePercent,
      correctCount,
      totalQuestions: quiz.questions.length,
      pointsAwarded,
      alreadyRewardedPreviously: Boolean(previousPassing),
      badgeIssued,
      review,
    };
  }

  async getUserProgress(userId: string) {
    const [attempts, badges] = await Promise.all([
      this.attemptModel.find({ userId: new Types.ObjectId(userId) }).lean().exec(),
      this.achievementModel
        .find({ userId: new Types.ObjectId(userId) })
        .sort({ issuedAt: -1 })
        .lean()
        .exec(),
    ]);

    const totalPoints = attempts.reduce((sum, a) => sum + a.pointsAwarded, 0);
    const level = Math.floor(totalPoints / 100) + 1;

    return {
      totalPoints,
      level,
      completedQuizzesCount: new Set(attempts.filter((a) => a.scorePercent >= 70).map((a) => a.quizId)).size,
      totalAttempts: attempts.length,
      badges: badges.map((b) => ({
        badgeCode: b.badgeCode,
        title: b.title,
        module: b.module,
        certificateSerial: b.certificateSerial,
        issuedAt: b.issuedAt,
      })),
      disclaimer:
        'Capaian poin dan badge hanya merepresentasikan partisipasi literasi edukasi, bukan ukuran keimanan.',
    };
  }
}
