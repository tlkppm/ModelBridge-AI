import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { ApiKeyGuard, ApiKeyUser } from '../common/guards/api-key.guard';
import { ProxyService, ChatCompletionDto } from './proxy.service';
import { PrismaService } from '../prisma/prisma.service';
import { Status } from '@prisma/client';

/**
 * OpenAI 兼容接口
 * POST /v1/chat/completions
 * GET  /v1/models
 */
@ApiTags('v1')
@Controller('v1')
export class ProxyController {
  constructor(
    private readonly proxy: ProxyService,
    private readonly prisma: PrismaService,
  ) {}

  @Public()
  @UseGuards(ApiKeyGuard)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Post('chat/completions')
  @ApiSecurity('api-key')
  @ApiOperation({ summary: 'OpenAI 兼容 Chat Completions' })
  async chatCompletions(
    @Req() req: Request & { user: ApiKeyUser },
    @Body() body: ChatCompletionDto,
    @Res() res: Response,
  ) {
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : '') ||
      req.ip ||
      '';
    await this.proxy.chatCompletions(req.user, body, ip, res);
  }

  @Public()
  @UseGuards(ApiKeyGuard)
  @Get('models')
  @ApiSecurity('api-key')
  @ApiOperation({ summary: 'OpenAI 兼容模型列表' })
  async listModels() {
    const models = await this.prisma.model.findMany({
      where: { enabled: true, provider: { status: Status.ACTIVE } },
      select: { name: true, createdAt: true },
    });
    return {
      object: 'list',
      data: models.map((m) => ({
        id: m.name,
        object: 'model',
        created: Math.floor(m.createdAt.getTime() / 1000),
        owned_by: 'modelbridge',
      })),
    };
  }
}