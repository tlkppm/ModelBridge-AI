import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string, limit = 30) {
    return this.prisma.userNotification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 100),
    });
  }

  async unreadCount(userId: string) {
    const count = await this.prisma.userNotification.count({
      where: { userId, read: false },
    });
    return { count };
  }

  async markRead(userId: string, id: string) {
    const row = await this.prisma.userNotification.findUnique({ where: { id } });
    if (!row || row.userId !== userId) throw new NotFoundException('通知不存在');
    return this.prisma.userNotification.update({
      where: { id },
      data: { read: true },
    });
  }

  async markAllRead(userId: string) {
    await this.prisma.userNotification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    });
    return { success: true };
  }

  create(
    userId: string,
    data: { title: string; content?: string; type?: string },
  ) {
    return this.prisma.userNotification.create({
      data: {
        userId,
        title: data.title,
        content: data.content || '',
        type: data.type || 'system',
      },
    });
  }
}