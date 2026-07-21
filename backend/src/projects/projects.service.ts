import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Status } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    return this.prisma.project.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { apiKeys: true } },
      },
    });
  }

  async create(userId: string, name: string, description = '') {
    return this.prisma.project.create({
      data: {
        userId,
        name: name.trim() || '默认项目',
        description: description || '',
        status: Status.ACTIVE,
      },
    });
  }

  async update(
    userId: string,
    id: string,
    data: { name?: string; description?: string; status?: Status },
  ) {
    const row = await this.prisma.project.findUnique({ where: { id } });
    if (!row || row.userId !== userId) throw new NotFoundException('项目不存在');
    return this.prisma.project.update({
      where: { id },
      data: {
        name: data.name?.trim(),
        description: data.description,
        status: data.status,
      },
    });
  }

  async remove(userId: string, id: string) {
    const row = await this.prisma.project.findUnique({ where: { id } });
    if (!row || row.userId !== userId) throw new NotFoundException('项目不存在');
    // 解绑 Key，不级联删 Key
    await this.prisma.apiKey.updateMany({
      where: { projectId: id },
      data: { projectId: null },
    });
    await this.prisma.project.delete({ where: { id } });
    return { success: true };
  }

  async bindKey(userId: string, projectId: string, apiKeyId: string) {
    const [project, key] = await Promise.all([
      this.prisma.project.findUnique({ where: { id: projectId } }),
      this.prisma.apiKey.findUnique({ where: { id: apiKeyId } }),
    ]);
    if (!project || project.userId !== userId) {
      throw new NotFoundException('项目不存在');
    }
    if (!key || key.userId !== userId) {
      throw new ForbiddenException('API Key 不属于当前用户');
    }
    return this.prisma.apiKey.update({
      where: { id: apiKeyId },
      data: { projectId },
      select: {
        id: true,
        name: true,
        projectId: true,
        status: true,
      },
    });
  }
}