import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Status } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class InvitesService {
  constructor(private readonly prisma: PrismaService) {}

  list(page = 1, pageSize = 20) {
    const take = Math.min(Math.max(pageSize, 1), 100);
    const skip = (Math.max(page, 1) - 1) * take;
    return Promise.all([
      this.prisma.inviteCode.count(),
      this.prisma.inviteCode.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
    ]).then(([total, items]) => ({ total, page, pageSize: take, items }));
  }

  async create(data: {
    code?: string;
    note?: string;
    maxUses?: number;
    expiresAt?: string | null;
    createdBy?: string;
  }) {
    const code = (data.code || this.generateCode()).trim().toUpperCase();
    if (code.length < 4) {
      throw new BadRequestException('邀请码至少 4 位');
    }
    const exists = await this.prisma.inviteCode.findUnique({ where: { code } });
    if (exists) throw new BadRequestException('邀请码已存在');

    let expiresAt: Date | null = null;
    if (data.expiresAt) {
      expiresAt = new Date(data.expiresAt);
      if (Number.isNaN(expiresAt.getTime())) {
        throw new BadRequestException('过期时间无效');
      }
    }

    return this.prisma.inviteCode.create({
      data: {
        code,
        note: data.note || '',
        maxUses: Math.max(0, data.maxUses ?? 1),
        expiresAt,
        status: Status.ACTIVE,
        createdBy: data.createdBy || null,
      },
    });
  }

  async setStatus(id: string, status: Status) {
    const row = await this.prisma.inviteCode.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('邀请码不存在');
    return this.prisma.inviteCode.update({
      where: { id },
      data: { status },
    });
  }

  async remove(id: string) {
    const row = await this.prisma.inviteCode.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('邀请码不存在');
    await this.prisma.inviteCode.delete({ where: { id } });
    return { success: true };
  }

  /**
   * 校验并占用一次邀请码。返回邀请码记录 id。
   * 调用方应在用户创建成功后执行 consume。
   */
  async assertUsable(rawCode?: string) {
    const code = (rawCode || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('请填写邀请码');

    const row = await this.prisma.inviteCode.findUnique({ where: { code } });
    if (!row || row.status !== Status.ACTIVE) {
      throw new BadRequestException('邀请码无效或已停用');
    }
    if (row.expiresAt && row.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('邀请码已过期');
    }
    if (row.maxUses > 0 && row.usedCount >= row.maxUses) {
      throw new BadRequestException('邀请码已达使用上限');
    }
    return row;
  }

  async consume(id: string) {
    return this.prisma.inviteCode.update({
      where: { id },
      data: { usedCount: { increment: 1 } },
    });
  }

  private generateCode() {
    return randomBytes(4).toString('hex').toUpperCase();
  }
}