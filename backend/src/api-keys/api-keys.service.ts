import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { Status } from '@prisma/client';
import { SettingsService } from '../settings/settings.service';
import { CaptchaService } from '../captcha/captcha.service';

export type CreateApiKeyInput = {
  name?: string;
  billingMode?: 'PLAN' | 'BALANCE';
  permissions?: string;
  ipWhitelist?: string;
  expiresAt?: string | null;
  projectId?: string | null;
  captchaToken?: string;
};

export type UpdateApiKeyInput = {
  name?: string;
  permissions?: string;
  ipWhitelist?: string;
  expiresAt?: string | null;
  projectId?: string | null;
  status?: Status;
  billingMode?: 'PLAN' | 'BALANCE';
};

@Injectable()
export class ApiKeysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly captcha: CaptchaService,
  ) {}

  private generateKey(): string {
    const bytes = this.settings.getNumber('api_key_bytes', 24);
    const hex = randomBytes(Math.max(16, bytes)).toString('hex');
    return `mb-ai-sk-${hex}`;
  }

  async create(
    userId: string,
    input: CreateApiKeyInput = {},
    meta?: { ip?: string },
  ) {
    await this.captcha.assertIfRequired('api_key', input.captchaToken, {
      ip: meta?.ip,
      userId,
    });

    const maxKeys = this.settings.getNumber('max_api_keys_per_user', 20);
    const count = await this.prisma.apiKey.count({ where: { userId } });
    if (count >= maxKeys) {
      throw new BadRequestException(`最多创建 ${maxKeys} 个 API Key`);
    }

    if (input.projectId) {
      const project = await this.prisma.project.findFirst({
        where: { id: input.projectId, userId },
      });
      if (!project) throw new BadRequestException('项目不存在');
    }

    const mode = input.billingMode === 'PLAN' ? 'PLAN' : 'BALANCE';
    const key = this.generateKey();
    const record = await this.prisma.apiKey.create({
      data: {
        userId,
        key,
        name: input.name || 'default',
        status: Status.ACTIVE,
        billingMode: mode,
        permissions: input.permissions || '*',
        ipWhitelist: input.ipWhitelist || '',
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        projectId: input.projectId || null,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'CREATE_API_KEY',
        resource: 'api_key',
        detail: `id=${record.id}, name=${record.name}, billingMode=${mode}`,
      },
    });
    return this.listOne(userId, record.id);
  }

  async list(userId: string) {
    return this.prisma.apiKey.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        key: true,
        name: true,
        status: true,
        billingMode: true,
        permissions: true,
        ipWhitelist: true,
        expiresAt: true,
        projectId: true,
        usageCount: true,
        lastUsedAt: true,
        createdAt: true,
        project: { select: { id: true, name: true } },
      },
    });
  }

  async listOne(userId: string, id: string) {
    const row = await this.prisma.apiKey.findFirst({
      where: { id, userId },
      select: {
        id: true,
        key: true,
        name: true,
        status: true,
        billingMode: true,
        permissions: true,
        ipWhitelist: true,
        expiresAt: true,
        projectId: true,
        usageCount: true,
        lastUsedAt: true,
        createdAt: true,
        project: { select: { id: true, name: true } },
      },
    });
    if (!row) throw new NotFoundException('API Key 不存在');
    return row;
  }

  async update(userId: string, id: string, input: UpdateApiKeyInput) {
    const key = await this.prisma.apiKey.findUnique({ where: { id } });
    if (!key || key.userId !== userId) {
      throw new NotFoundException('API Key 不存在');
    }
    if (input.projectId) {
      const project = await this.prisma.project.findFirst({
        where: { id: input.projectId, userId },
      });
      if (!project) throw new BadRequestException('项目不存在');
    }
    await this.prisma.apiKey.update({
      where: { id },
      data: {
        ...(input.name != null ? { name: input.name } : {}),
        ...(input.permissions != null ? { permissions: input.permissions } : {}),
        ...(input.ipWhitelist != null ? { ipWhitelist: input.ipWhitelist } : {}),
        ...(input.expiresAt !== undefined
          ? { expiresAt: input.expiresAt ? new Date(input.expiresAt) : null }
          : {}),
        ...(input.projectId !== undefined
          ? { projectId: input.projectId || null }
          : {}),
        ...(input.status ? { status: input.status } : {}),
        ...(input.billingMode
          ? {
              billingMode:
                input.billingMode === 'PLAN' ? 'PLAN' : 'BALANCE',
            }
          : {}),
      },
    });
    return this.listOne(userId, id);
  }

  async remove(userId: string, id: string) {
    const key = await this.prisma.apiKey.findUnique({ where: { id } });
    if (!key || key.userId !== userId) {
      throw new NotFoundException('API Key 不存在');
    }
    await this.prisma.apiKey.delete({ where: { id } });
    return { success: true };
  }

  async setStatus(userId: string, id: string, status: Status) {
    return this.update(userId, id, { status });
  }

  async touch(apiKeyId: string) {
    await this.prisma.apiKey.update({
      where: { id: apiKeyId },
      data: {
        usageCount: { increment: 1 },
        lastUsedAt: new Date(),
      },
    });
  }
}