import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Prisma 服务
 * Windows 兼容：自动确保 database 目录存在
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    // 确保 SQLite 父目录存在（Windows 路径兼容）
    const dbUrl = process.env.DATABASE_URL || '';
    if (dbUrl.startsWith('file:')) {
      const raw = dbUrl.replace(/^file:/, '');
      // 相对路径相对于 prisma schema 目录解析；额外确保仓库根 database 目录存在
      const candidates = [
        path.resolve(process.cwd(), raw),
        path.resolve(process.cwd(), '..', 'database'),
        path.resolve(__dirname, '..', '..', '..', 'database'),
      ];
      for (const dir of candidates) {
        const target = dir.endsWith('.sqlite') || dir.endsWith('.db')
          ? path.dirname(dir)
          : dir;
        try {
          if (!fs.existsSync(target)) {
            fs.mkdirSync(target, { recursive: true });
          }
        } catch {
          // ignore
        }
      }
    }
    super();
  }

  async onModuleInit() {
    await this.$connect();
    this.logger.log('Prisma connected');
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}