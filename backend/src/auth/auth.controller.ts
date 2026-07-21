import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { LoginDto, RegisterDto } from './dto/auth.dto';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  private meta(req: Request) {
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : '') ||
      req.ip ||
      '';
    return { ip, ua: req.headers['user-agent'] || '' };
  }

  @Public()
  @Post('register')
  @ApiOperation({ summary: '用户注册' })
  register(
    @Body()
    dto: RegisterDto & {
      inviteCode?: string;
      agreeTerms?: boolean;
      captchaToken?: string;
    },
    @Req() req: Request,
  ) {
    return this.auth.register(dto, this.meta(req));
  }

  @Public()
  @Post('login')
  @ApiOperation({ summary: '用户登录（用户名或邮箱）；开启 2FA 时返回 requires2fa+tempToken' })
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.auth.login(dto, this.meta(req));
  }

  @Public()
  @Post('2fa/verify-login')
  @ApiOperation({ summary: '登录第二步：校验 TOTP / 备份码' })
  verifyLogin2fa(
    @Body() body: { tempToken: string; code: string },
    @Req() req: Request,
  ) {
    return this.auth.verifyLogin2fa(
      body.tempToken,
      body.code,
      this.meta(req),
    );
  }

  @Get('profile')
  @ApiBearerAuth()
  @ApiOperation({ summary: '当前用户信息' })
  profile(@CurrentUser('id') userId: string) {
    return this.auth.profile(userId);
  }

  @Post('change-password')
  @ApiBearerAuth()
  @ApiOperation({ summary: '修改密码' })
  changePassword(
    @CurrentUser('id') userId: string,
    @Body() body: { oldPassword: string; newPassword: string },
  ) {
    return this.auth.changePassword(
      userId,
      body.oldPassword,
      body.newPassword,
    );
  }

  @Get('login-logs')
  @ApiBearerAuth()
  @ApiOperation({ summary: '我的登录历史' })
  loginLogs(
    @CurrentUser('id') userId: string,
    @Query('limit') limit?: string,
  ) {
    return this.auth.loginLogs(userId, limit ? Number(limit) : 30);
  }

  @Get('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: '登录设备/会话' })
  sessions(@CurrentUser('id') userId: string) {
    return this.auth.sessions(userId);
  }

  @Post('sessions/revoke-others')
  @ApiBearerAuth()
  @ApiOperation({ summary: '退出其他设备' })
  revokeOthers(
    @CurrentUser('id') userId: string,
    @Headers('authorization') authorization?: string,
  ) {
    const token = authorization?.replace(/^Bearer\s+/i, '') || '';
    return this.auth.revokeOtherSessions(userId, token);
  }

  @Public()
  @Post('forgot-password')
  @ApiOperation({ summary: '申请找回密码' })
  forgot(
    @Body() body: { email: string; captchaToken?: string },
    @Req() req: Request,
  ) {
    return this.auth.requestPasswordReset(body.email, {
      ...this.meta(req),
      captchaToken: body.captchaToken,
    });
  }

  @Public()
  @Post('reset-password')
  @ApiOperation({ summary: '重置密码' })
  reset(
    @Body()
    body: {
      email: string;
      token: string;
      newPassword: string;
      captchaToken?: string;
    },
    @Req() req: Request,
  ) {
    return this.auth.resetPassword(
      body.email,
      body.token,
      body.newPassword,
      {
        ...this.meta(req),
        captchaToken: body.captchaToken,
      },
    );
  }

  @Post('onboarding/done')
  @ApiBearerAuth()
  @ApiOperation({ summary: '完成首次引导' })
  onboarding(@CurrentUser('id') userId: string) {
    return this.auth.completeOnboarding(userId);
  }

  @Get('2fa/status')
  @ApiBearerAuth()
  @ApiOperation({ summary: '2FA 状态' })
  twoFactorStatus(@CurrentUser('id') userId: string) {
    return this.auth.twoFactorStatus(userId);
  }

  @Post('2fa/setup')
  @ApiBearerAuth()
  @ApiOperation({ summary: '生成 2FA 密钥与二维码' })
  twoFactorSetup(@CurrentUser('id') userId: string) {
    return this.auth.twoFactorSetup(userId);
  }

  @Post('2fa/enable')
  @ApiBearerAuth()
  @ApiOperation({ summary: '确认开启 2FA' })
  twoFactorEnable(
    @CurrentUser('id') userId: string,
    @Body() body: { code: string },
  ) {
    return this.auth.twoFactorEnable(userId, body.code);
  }

  @Post('2fa/disable')
  @ApiBearerAuth()
  @ApiOperation({ summary: '关闭 2FA' })
  twoFactorDisable(
    @CurrentUser('id') userId: string,
    @Body() body: { code: string },
  ) {
    return this.auth.twoFactorDisable(userId, body.code);
  }

  @Post('2fa/backup-codes')
  @ApiBearerAuth()
  @ApiOperation({ summary: '重新生成备份码（需当前 TOTP）' })
  twoFactorRegenerateBackup(
    @CurrentUser('id') userId: string,
    @Body() body: { code: string },
  ) {
    return this.auth.twoFactorRegenerateBackup(userId, body.code);
  }
}