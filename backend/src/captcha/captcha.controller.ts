import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Request } from 'express';
import { CaptchaAction, CaptchaService } from './captcha.service';
import { SettingsService } from '../settings/settings.service';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('captcha')
@Controller()
export class CaptchaController {
  constructor(
    private readonly captcha: CaptchaService,
    private readonly settings: SettingsService,
  ) {}

  private clientIp(req: Request) {
    return (
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : '') ||
      req.ip ||
      ''
    );
  }

  @Public()
  @Get('public/captcha')
  @ApiOperation({ summary: '公开：当前验证码策略（是否需要展示）' })
  publicPolicy(
    @Query('action') action: string | undefined,
    @Req() req: Request,
  ) {
    const a = (action || 'login') as CaptchaAction;
    return this.captcha.getPolicy(a, this.clientIp(req));
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Get('admin/captcha/status')
  @ApiOperation({ summary: '管理端：验证码配置状态' })
  status() {
    return this.captcha.adminStatus();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Post('admin/captcha/test')
  @ApiOperation({ summary: '管理端：测试 Turnstile 连通性' })
  test() {
    return this.captcha.testConnection();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Get('admin/captcha/logs')
  @ApiOperation({ summary: '管理端：验证码日志' })
  logs(@Query('limit') limit?: string) {
    return this.captcha.recentLogs(limit ? Number(limit) : 50);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Post('admin/captcha/disable')
  @ApiOperation({ summary: '管理端：关闭验证码' })
  async disable(@CurrentUser('id') adminId: string) {
    await this.settings.upsertMany(adminId, [
      { key: 'captcha_enabled', value: 'false' },
      { key: 'captcha_mode', value: 'OFF' },
    ]);
    return this.captcha.adminStatus();
  }
}