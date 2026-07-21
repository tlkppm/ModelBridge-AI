import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { Request, Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { ApiKeyGuard, ApiKeyUser } from '../common/guards/api-key.guard';
import { PrismaService } from '../prisma/prisma.service';
import { ProtocolService } from './protocol.service';
import { PromptService } from './prompt.service';
import { CapabilitiesService } from './capabilities.service';
import { ProxyService } from '../proxy/proxy.service';
import { inspectUpstreamResponse } from '../proxy/upstream-error';

@ApiTags('v1-protocol')
@Controller('v1')
export class ProtocolController {
  constructor(
    private readonly protocol: ProtocolService,
    private readonly proxy: ProxyService,
    private readonly prisma: PrismaService,
  ) {}

  @Public()
  @UseGuards(ApiKeyGuard)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Post('embeddings')
  @ApiSecurity('api-key')
  @ApiOperation({ summary: 'OpenAI Embeddings' })
  async embeddings(
    @Req() req: Request & { user: ApiKeyUser },
    @Body() body: { model: string; input: string | string[] },
    @Res() res: Response,
  ) {
    await this.proxy.ensureBillingAccess(req.user, body.model);
    const result = await this.protocol.embeddings(body.model, body.input);
    const err = this.rejectIfUpstreamError(result.status, result.data, 'embeddings');
    if (err) return res.status(err.statusCode).json(err.body);
    await this.proxy.recordProtocolUsage({
      user: req.user,
      model: result.model,
      modelName: body.model,
      promptTokens: Array.isArray(body.input)
        ? body.input.join('').length
        : String(body.input || '').length,
      completionTokens: 0,
      ip: this.ip(req),
      protocol: 'embeddings',
    });
    return res.status(200).json(result.data);
  }

  @Public()
  @UseGuards(ApiKeyGuard)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('images/generations')
  @ApiSecurity('api-key')
  @ApiOperation({ summary: 'Images Generations' })
  async images(
    @Req() req: Request & { user: ApiKeyUser },
    @Body()
    body: {
      model: string;
      prompt: string;
      size?: string;
      quality?: string;
      style?: string;
      n?: number;
      response_format?: string;
    },
    @Res() res: Response,
  ) {
    await this.proxy.ensureBillingAccess(req.user, body.model);
    const result = await this.protocol.imagesGenerations(body);
    const err = this.rejectIfUpstreamError(result.status, result.data, 'images');
    if (err) return res.status(err.statusCode).json(err.body);
    await this.proxy.recordProtocolUsage({
      user: req.user,
      model: result.model,
      modelName: body.model,
      promptTokens: body.prompt?.length || 0,
      completionTokens: 0,
      ip: this.ip(req),
      protocol: 'images',
      costMultiplier: 1,
    });
    return res.status(200).json(result.data);
  }

  @Public()
  @UseGuards(ApiKeyGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('audio/transcriptions')
  @ApiSecurity('api-key')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Audio Transcriptions' })
  async transcriptions(
    @Req() req: Request & { user: ApiKeyUser },
    @UploadedFile() file: { buffer: Buffer; originalname?: string; mimetype?: string; size: number },
    @Body() body: { model: string },
    @Res() res: Response,
  ) {
    if (!file) {
      return res.status(400).json({
        error: { message: 'file 必填', type: 'invalid_request_error' },
      });
    }
    await this.proxy.ensureBillingAccess(req.user, body.model);
    const result = await this.protocol.audioTranscription({
      model: body.model,
      file: file.buffer,
      filename: file.originalname || 'audio.webm',
      mimeType: file.mimetype,
    });
    const err = this.rejectIfUpstreamError(result.status, result.data, 'generic');
    if (err) return res.status(err.statusCode).json(err.body);
    await this.proxy.recordProtocolUsage({
      user: req.user,
      model: result.model,
      modelName: body.model,
      promptTokens: Math.ceil(file.size / 100),
      completionTokens: 0,
      ip: this.ip(req),
      protocol: 'audio_transcription',
    });
    return res.status(200).json(result.data);
  }

  @Public()
  @UseGuards(ApiKeyGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('audio/speech')
  @ApiSecurity('api-key')
  @ApiOperation({ summary: 'Audio Speech (TTS)' })
  async speech(
    @Req() req: Request & { user: ApiKeyUser },
    @Body()
    body: {
      model: string;
      input: string;
      voice?: string;
      response_format?: string;
    },
    @Res() res: Response,
  ) {
    await this.proxy.ensureBillingAccess(req.user, body.model);
    const result = await this.protocol.audioSpeech(body);
    // 音频二进制：仅靠 HTTP 状态
    if (result.status >= 400) {
      const hit = inspectUpstreamResponse(result.status, result.data, 'generic');
      if (hit.isError) {
        return res.status(hit.statusCode).json({
          error: {
            message: hit.message,
            type: hit.type || 'upstream_error',
            code: hit.code,
          },
        });
      }
      return res.status(result.status).send(result.data);
    }
    await this.proxy.recordProtocolUsage({
      user: req.user,
      model: result.model,
      modelName: body.model,
      promptTokens: body.input?.length || 0,
      completionTokens: 0,
      ip: this.ip(req),
      protocol: 'audio_speech',
    });
    const ct =
      (result.headers?.['content-type'] as string) || 'audio/mpeg';
    res.setHeader('Content-Type', ct);
    return res.status(200).send(Buffer.from(result.data));
  }

  @Public()
  @UseGuards(ApiKeyGuard)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Post('responses')
  @ApiSecurity('api-key')
  @ApiOperation({ summary: 'OpenAI Responses API' })
  async responses(
    @Req() req: Request & { user: ApiKeyUser },
    @Body() body: Record<string, unknown>,
    @Res() res: Response,
  ) {
    const modelName = String(body.model || '');
    await this.proxy.ensureBillingAccess(req.user, modelName);
    const result = await this.protocol.responses(body);
    const err = this.rejectIfUpstreamError(result.status, result.data, 'generic');
    if (err) return res.status(err.statusCode).json(err.body);
    await this.proxy.recordProtocolUsage({
      user: req.user,
      model: result.model,
      modelName,
      promptTokens: 0,
      completionTokens: 0,
      ip: this.ip(req),
      protocol: 'responses',
    });
    return res.status(200).json(result.data);
  }

  @Public()
  @UseGuards(ApiKeyGuard)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @Post('messages')
  @ApiSecurity('api-key')
  @ApiOperation({ summary: 'Anthropic Messages 兼容' })
  async messages(
    @Req() req: Request & { user: ApiKeyUser },
    @Body() body: Record<string, unknown>,
    @Res() res: Response,
  ) {
    const modelName = String(body.model || '');
    await this.proxy.ensureBillingAccess(req.user, modelName);
    const result = await this.protocol.anthropicMessages(body);
    const err = this.rejectIfUpstreamError(result.status, result.data, 'chat');
    if (err) return res.status(err.statusCode).json(err.body);
    await this.proxy.recordProtocolUsage({
      user: req.user,
      model: result.model,
      modelName,
      promptTokens: 0,
      completionTokens: 0,
      ip: this.ip(req),
      protocol: 'anthropic_messages',
    });
    return res.status(200).json(result.data);
  }

  /**
   * 统一拦截：HTTP 4xx/5xx 或 body 内业务 error（第三方 200+error）
   */
  private rejectIfUpstreamError(
    status: number,
    data: unknown,
    expect: 'chat' | 'embeddings' | 'images' | 'generic',
  ): { statusCode: number; body: unknown } | null {
    const hit = inspectUpstreamResponse(status, data, expect);
    if (!hit.isError) return null;
    return {
      statusCode: hit.statusCode,
      body:
        typeof data === 'object' && data && 'error' in (data as object)
          ? data
          : {
              error: {
                message: hit.message,
                type: hit.type || 'upstream_error',
                code: hit.code || 'upstream_error',
              },
            },
    };
  }

  private ip(req: Request) {
    return (
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : '') ||
      req.ip ||
      ''
    );
  }
}

/** 管理端：能力 / Prompt */
@ApiTags('admin-protocol')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/models')
export class AdminProtocolController {
  constructor(
    private readonly prompts: PromptService,
    private readonly capabilities: CapabilitiesService,
    private readonly prisma: PrismaService,
  ) {}

  @Get(':id/capabilities')
  @ApiOperation({ summary: '模型能力' })
  getCaps(@Param('id') id: string) {
    return this.capabilities.getOrDefault(id);
  }

  @Patch(':id/capabilities')
  @ApiOperation({ summary: '更新模型能力' })
  setCaps(@Param('id') id: string, @Body() body: Record<string, boolean>) {
    return this.capabilities.upsert(id, {
      textSupport: body.text ?? body.textSupport,
      visionSupport: body.vision ?? body.visionSupport,
      imageGeneration: body.imageGeneration,
      audioInput: body.audioInput,
      audioOutput: body.audioOutput,
      embedding: body.embedding,
      functionCalling: body.functionCalling,
      streaming: body.streaming,
      toolsSupport: body.tools ?? body.toolsSupport,
      jsonMode: body.jsonMode,
    });
  }

  @Get(':id/prompt')
  @ApiOperation({ summary: '模型 System Prompt' })
  async getPrompt(@Param('id') id: string) {
    const [prompt, versions, model] = await Promise.all([
      this.prompts.getModelPrompt(id),
      this.prompts.listVersions(id),
      this.prisma.model.findUnique({
        where: { id },
        select: { roleLabel: true, showPrompt: true, protocol: true },
      }),
    ]);
    return { prompt, versions, model };
  }

  @Post(':id/prompt')
  @ApiOperation({ summary: '保存 System Prompt（自动记版本）' })
  savePrompt(
    @Param('id') id: string,
    @Body()
    body: {
      prompt: string;
      title?: string;
      enabled?: boolean;
      priority?: number;
      allowOverride?: boolean;
      note?: string;
      showPrompt?: boolean;
    },
  ) {
    return this.prompts.upsertModelPrompt({
      modelId: id,
      prompt: body.prompt || '',
      title: body.title,
      enabled: body.enabled,
      priority: body.priority,
      allowOverride: body.allowOverride,
      note: body.note,
    }).then(async (row) => {
      if (body.showPrompt !== undefined || body.title !== undefined) {
        await this.prisma.model.update({
          where: { id },
          data: {
            showPrompt: body.showPrompt,
            roleLabel: body.title,
          },
        });
      }
      return row;
    });
  }

  @Post(':id/prompt/restore')
  @ApiOperation({ summary: '恢复 Prompt 历史版本' })
  restore(
    @Param('id') id: string,
    @Body() body: { version: number },
  ) {
    return this.prompts.restoreVersion(id, Number(body.version));
  }

  @Post(':id/prompt/preview')
  @ApiOperation({ summary: '预览最终 System Prompt' })
  preview(
    @Param('id') id: string,
    @Body() body: { messages?: Array<{ role: string; content: string }> },
  ) {
    return this.prompts.preview(id, body.messages || [
      { role: 'user', content: '你好' },
    ]);
  }
}