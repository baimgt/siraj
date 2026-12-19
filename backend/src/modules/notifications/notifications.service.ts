import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  Notification,
  NotificationCategory,
  NotificationDocument,
} from './schemas/notification.schema';
import { assertOwnership } from '../../common/utils/ownership.util';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
  ) {}

  async notifyUser(input: {
    userId: string;
    category: NotificationCategory;
    title: string;
    body: string;
    isSensitive?: boolean;
    lockScreenPreview?: string;
    metadata?: Record<string, unknown>;
  }): Promise<NotificationDocument> {
    const isSensitive = Boolean(input.isSensitive);
    const lockScreenPreview =
      input.lockScreenPreview ||
      (isSensitive
        ? 'Anda memiliki pemberitahuan penting di SIRAJ. Buka aplikasi untuk melihat detail.'
        : input.body.slice(0, 140));

    return this.notificationModel.create({
      userId: new Types.ObjectId(input.userId),
      category: input.category,
      title: input.title,
      body: input.body,
      lockScreenPreview,
      isSensitive,
      metadata: input.metadata ?? null,
    });
  }

  async findForUser(
    userId: string,
    params: { category?: string; page?: number; limit?: number; maskSensitive?: boolean },
  ) {
    const page = Math.max(1, Number(params.page || 1));
    const limit = Math.min(50, Math.max(1, Number(params.limit || 20)));
    const filter: Record<string, unknown> = { userId: new Types.ObjectId(userId) };

    if (params.category && params.category !== 'all') {
      filter.category = params.category;
    }

    const [items, total, unreadCount] = await Promise.all([
      this.notificationModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.notificationModel.countDocuments(filter).exec(),
      this.notificationModel.countDocuments({ userId: new Types.ObjectId(userId), readAt: null }).exec(),
    ]);

    const mapped = items.map((n) => ({
      id: n._id.toString(),
      category: n.category,
      title: n.title,
      body: params.maskSensitive && n.isSensitive ? n.lockScreenPreview : n.body,
      lockScreenPreview: n.lockScreenPreview,
      isSensitive: n.isSensitive,
      readAt: n.readAt,
      createdAt: (n as unknown as { createdAt?: Date }).createdAt,
    }));

    return {
      items: mapped,
      unreadCount,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async markAsRead(userId: string, notificationId: string) {
    if (!Types.ObjectId.isValid(notificationId)) {
      throw new NotFoundException('Notifikasi tidak ditemukan.');
    }
    const notification = await this.notificationModel.findById(notificationId).exec();
    if (!notification) {
      throw new NotFoundException('Notifikasi tidak ditemukan.');
    }
    assertOwnership(notification.userId, userId, 'notifikasi');

    if (!notification.readAt) {
      notification.readAt = new Date();
      await notification.save();
    }

    return { id: notification._id.toString(), readAt: notification.readAt };
  }

  async markAllAsRead(userId: string) {
    const now = new Date();
    const res = await this.notificationModel
      .updateMany(
        { userId: new Types.ObjectId(userId), readAt: null },
        { $set: { readAt: now } },
      )
      .exec();
    return { updatedCount: res.modifiedCount, readAt: now };
  }
}
