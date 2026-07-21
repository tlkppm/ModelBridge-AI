import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Request } from 'express';
import { AgreementsService } from './agreements.service';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

@ApiTags('agreements')
@Controller()
export class AgreementsController {
  constructor(private readonly agreements: AgreementsService) {}

  private meta(req: Request) {
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : '') ||
      req.ip ||
      '';
    return { ip, ua: req.headers['user-agent'] || '' };
  }

  // ── 公开 / 用户 ─────────────────────────────────────────

  @Public()
  @Get('public/recharge-status')
  @ApiOperation({ summary: '公开：充值开关与协议摘要（无正文）' })
  publicRechargeStatus() {
    return this.agreements.rechargeStatus();
  }

  @Get('agreements/recharge')
  @ApiBearerAuth()
  @ApiOperation({ summary: '当前已发布充值协议（含正文）' })
  async rechargeAgreement(@CurrentUser('id') userId: string) {
    const published = await this.agreements.getPublished('RECHARGE');
    const accepted = await this.agreements.hasAcceptedLatest(userId, 'RECHARGE');
    return {
      agreement: published,
      accepted: accepted.accepted,
    };
  }

  @Post('agreements/recharge/accept')
  @ApiBearerAuth()
  @ApiOperation({ summary: '同意当前充值协议' })
  acceptRecharge(
    @CurrentUser('id') userId: string,
    @Body() body: { version?: string },
    @Req() req: Request,
  ) {
    return this.agreements.accept(userId, 'RECHARGE', {
      ...this.meta(req),
      version: body?.version,
    });
  }

  // ── 管理端 ─────────────────────────────────────────────

  @Get('admin/recharge/status')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '管理端：充值功能状态' })
  adminRechargeStatus() {
    return this.agreements.rechargeStatus();
  }

  @Post('admin/recharge/enabled')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '管理端：开启/关闭充值（含前置校验）' })
  setEnabled(
    @CurrentUser('id') adminId: string,
    @Body() body: { enabled: boolean },
  ) {
    return this.agreements.setRechargeEnabled(adminId, Boolean(body?.enabled));
  }

  @Get('admin/agreements')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '管理端：协议列表' })
  list(
    @Query('type') type?: string,
    @Query('includeDraft') includeDraft?: string,
  ) {
    return this.agreements.list(
      type,
      includeDraft === '1' || includeDraft === 'true',
    );
  }

  @Post('admin/agreements')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '管理端：创建协议' })
  create(
    @CurrentUser('id') adminId: string,
    @Body()
    body: {
      type?: string;
      title: string;
      content: string;
      version: string;
      status?: string;
    },
  ) {
    return this.agreements.create(adminId, {
      type: body.type || 'RECHARGE',
      title: body.title,
      content: body.content,
      version: body.version,
      status: body.status,
    });
  }

  @Patch('admin/agreements/:id')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '管理端：更新协议' })
  update(
    @CurrentUser('id') adminId: string,
    @Param('id') id: string,
    @Body()
    body: {
      title?: string;
      content?: string;
      version?: string;
      status?: string;
    },
  ) {
    return this.agreements.update(id, adminId, body || {});
  }

  @Post('admin/agreements/:id/publish')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '管理端：发布协议' })
  publish(@CurrentUser('id') adminId: string, @Param('id') id: string) {
    return this.agreements.publish(id, adminId);
  }

  @Get('admin/agreements/acceptances')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '管理端：用户协议同意记录' })
  acceptances(
    @Query('type') type?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.agreements.acceptances(
      type || 'RECHARGE',
      page ? Number(page) : 1,
      pageSize ? Number(pageSize) : 20,
    );
  }
}