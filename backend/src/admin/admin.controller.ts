import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role, Status } from '@prisma/client';
import { Request } from 'express';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UsersService } from '../users/users.service';
import { UsageService } from '../usage/usage.service';
import { QuotaAdminService } from './quota-admin.service';

class SetBalanceDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  balance!: number;
}

class SetStatusDto {
  @ApiProperty({ enum: Status })
  @IsEnum(Status)
  status!: Status;
}

  class AdjustQuotaDto {
  @ApiPropertyOptional({ example: 'TOKEN' })
  @IsOptional()
  @IsString()
  quotaType?: string;

  @ApiPropertyOptional({ description: '增量，可正可负' })
  @IsOptional()
  @IsNumber()
  delta?: number;

  @ApiPropertyOptional({ description: '直接设置总额' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  total?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  frozen?: boolean;
}

class ResetPlanQuotaDto {
  @ApiPropertyOptional({ description: '重置全部额度' })
  @IsOptional()
  @IsBoolean()
  all?: boolean;

  @ApiPropertyOptional({
    description:
      '指定类型：dailyRequests/monthlyTokens/monthlyCredit/balance/token',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  types?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

class AdjustPlanQuotaDto {
  @ApiProperty({
    description: '调整项列表',
    example: [{ quotaType: 'monthlyCredit', delta: 50 }],
  })
  @IsArray()
  adjustments!: Array<{ quotaType: string; delta: number }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  expireTime?: string;
}

class BanUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;

  @ApiPropertyOptional({ description: '封禁小时数，0=永久' })
  @IsOptional()
  @IsNumber()
  hours?: number;
}

class ResetPasswordDto {
  @ApiPropertyOptional({ description: '可选指定临时密码，否则自动生成' })
  @IsOptional()
  @IsString()
  temporaryPassword?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  forceChange?: boolean;
}

class UpdateUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  username?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nickname?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  avatar?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  levelCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  roleCode?: string;

  @ApiPropertyOptional({ enum: Role })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @ApiPropertyOptional({ description: '* 或 chat,images' })
  @IsOptional()
  @IsString()
  apiPermissions?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  maxConcurrency?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  rateLimitPerMin?: number;
}

class AssignPlanDto {
  @ApiProperty()
  @IsString()
  planId!: string;

  @ApiPropertyOptional({ description: '有效天数' })
  @IsOptional()
  @IsNumber()
  days?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  expireNow?: boolean;
}

class NotifyDto {
  @ApiProperty()
  @IsString()
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  type?: string;
}

class BatchDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  ids!: string[];

  @ApiProperty({ enum: ['disable', 'enable', 'notify', 'adjust_quota'] })
  @IsIn(['disable', 'enable', 'notify', 'adjust_quota'])
  action!: 'disable' | 'enable' | 'notify' | 'adjust_quota';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  quotaType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  delta?: number;
}

class SetKeyStatusDto {
  @ApiProperty({ enum: Status })
  @IsEnum(Status)
  status!: Status;
}

class RiskControlDto {
  @ApiProperty({
    enum: ['set_risk', 'limit', 'freeze_api', 'unfreeze_api', 'ban'],
  })
  @IsIn(['set_risk', 'limit', 'freeze_api', 'unfreeze_api', 'ban'])
  action!: 'set_risk' | 'limit' | 'freeze_api' | 'unfreeze_api' | 'ban';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  riskScore?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  riskLevel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  rateLimitPerMin?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  maxConcurrency?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly users: UsersService,
    private readonly usage: UsageService,
    private readonly quotaAdmin: QuotaAdminService,
  ) {}

  private actor(adminId: string, req: Request) {
    return {
      id: adminId,
      ip:
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        req.ip ||
        '',
    };
  }

  @Get('dashboard')
  @ApiOperation({ summary: '管理后台 Dashboard 统计' })
  dashboard() {
    return this.usage.adminStats();
  }

  @Get('users')
  @ApiOperation({ summary: '用户列表（搜索/筛选/排序）' })
  listUsers(
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 20,
    @Query('keyword') keyword?: string,
    @Query('status') status?: string,
    @Query('levelCode') levelCode?: string,
    @Query('riskLevel') riskLevel?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
  ) {
    return this.users.list(Number(page), Number(pageSize), {
      keyword,
      status,
      levelCode,
      riskLevel,
      sortBy,
      sortOrder,
    });
  }

  @Post('users/batch')
  @ApiOperation({ summary: '批量用户操作' })
  batch(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Body() dto: BatchDto,
  ) {
    return this.users.batchAction(
      dto.ids,
      dto.action,
      {
        title: dto.title,
        content: dto.content,
        quotaType: dto.quotaType,
        delta: dto.delta,
      },
      this.actor(adminId, req),
    );
  }

  @Get('users/action-logs')
  @ApiOperation({ summary: '管理员操作日志' })
  actionLogs(
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 50,
    @Query('targetUserId') targetUserId?: string,
  ) {
    return this.users.listActionLogs(
      Number(page),
      Number(pageSize),
      targetUserId,
    );
  }

  @Get('users/:id')
  @ApiOperation({ summary: '用户详情（套餐/Key/风险/登录/调用/操作日志）' })
  userDetail(@Param('id') id: string) {
    return this.users.getAdminDetail(id);
  }

  @Patch('users/:id')
  @ApiOperation({ summary: '管理员修改用户资料' })
  updateUser(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.users.adminUpdateProfile(id, dto, this.actor(adminId, req));
  }

  @Patch('users/:id/balance')
  @ApiOperation({ summary: '修改用户余额' })
  async setBalance(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: SetBalanceDto,
  ) {
    await this.quotaAdmin.assertCanManageQuota(adminId);
    return this.users.setBalance(id, dto.balance, this.actor(adminId, req));
  }

  @Post('users/:id/quota')
  @ApiOperation({ summary: '调整用户额度（赠送/扣减/冻结）' })
  async adjustQuota(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: AdjustQuotaDto,
  ) {
    await this.quotaAdmin.assertCanManageQuota(adminId);
    return this.users.adjustQuota(id, dto, this.actor(adminId, req));
  }

  @Get('users/:id/quota-manage')
  @ApiOperation({ summary: '用户额度管理总览（套餐/用量/日志/时间线）' })
  quotaManage(@Param('id') id: string) {
    return this.quotaAdmin.getOverview(id);
  }

  @Post('users/:id/quota-reset')
  @ApiOperation({ summary: '重置用户套餐额度' })
  resetPlanQuota(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: ResetPlanQuotaDto,
  ) {
    return this.quotaAdmin.resetQuota(
      id,
      {
        all: dto.all,
        types: dto.types,
        reason: dto.reason,
      },
      this.actor(adminId, req),
    );
  }

  @Post('users/:id/quota-adjust')
  @ApiOperation({ summary: '自定义增减套餐/余额额度' })
  adjustPlanQuota(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: AdjustPlanQuotaDto,
  ) {
    return this.quotaAdmin.adjustQuota(
      id,
      {
        adjustments: dto.adjustments || [],
        reason: dto.reason,
        expireTime: dto.expireTime,
      },
      this.actor(adminId, req),
    );
  }

  @Get('users/:id/quota-logs')
  @ApiOperation({ summary: '额度变更日志' })
  quotaLogs(
    @Param('id') id: string,
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 50,
  ) {
    return this.quotaAdmin.listLogs(id, Number(page), Number(pageSize));
  }

  @Patch('users/:id/status')
  @ApiOperation({ summary: '设置账号状态' })
  setStatus(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: SetStatusDto,
  ) {
    return this.users.setStatus(id, dto.status, this.actor(adminId, req));
  }

  @Post('users/:id/ban')
  @ApiOperation({ summary: '封禁用户' })
  ban(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: BanUserDto,
  ) {
    return this.users.banUser(id, dto, this.actor(adminId, req));
  }

  @Post('users/:id/unban')
  @ApiOperation({ summary: '解封用户' })
  unban(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
  ) {
    return this.users.unbanUser(id, this.actor(adminId, req));
  }

  @Post('users/:id/reset-password')
  @ApiOperation({ summary: '重置用户密码（返回临时密码，不可见原密码）' })
  resetPassword(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: ResetPasswordDto,
  ) {
    return this.users.resetPassword(id, dto, this.actor(adminId, req));
  }

  @Post('users/:id/force-password-change')
  @ApiOperation({ summary: '强制下次登录改密' })
  forcePassword(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: { force?: boolean },
  ) {
    return this.users.setForcePasswordChange(
      id,
      body.force !== false,
      this.actor(adminId, req),
    );
  }

  @Post('users/:id/force-logout')
  @ApiOperation({ summary: '强制退出所有设备' })
  forceLogout(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
  ) {
    return this.users.forceLogout(id, this.actor(adminId, req));
  }

  @Post('users/:id/plan')
  @ApiOperation({ summary: '修改/延期/立即过期用户套餐' })
  assignPlan(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: AssignPlanDto,
  ) {
    return this.users.assignPlan(id, dto, this.actor(adminId, req));
  }

  @Post('users/:id/notify')
  @ApiOperation({ summary: '发送站内通知' })
  notify(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: NotifyDto,
  ) {
    return this.users.notifyUser(id, dto, this.actor(adminId, req));
  }

  @Post('users/:id/risk')
  @ApiOperation({ summary: '风险控制（评分/限流/冻结API/封禁）' })
  riskControl(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: RiskControlDto,
  ) {
    return this.users.riskControl(id, dto, this.actor(adminId, req));
  }

  @Post('users/:id/api-keys/reset-all')
  @ApiOperation({ summary: '禁用用户全部 API Key' })
  resetKeys(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
  ) {
    return this.users.resetAllApiKeys(id, this.actor(adminId, req));
  }

  @Patch('users/:id/api-keys/:keyId/status')
  @ApiOperation({ summary: '设置用户 API Key 状态' })
  setKeyStatus(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
    @Param('keyId') keyId: string,
    @Body() dto: SetKeyStatusDto,
  ) {
    return this.users.setApiKeyStatus(
      id,
      keyId,
      dto.status,
      this.actor(adminId, req),
    );
  }

  @Delete('users/:id/api-keys/:keyId')
  @ApiOperation({ summary: '删除用户 API Key（不可见完整 key）' })
  deleteKey(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
    @Param('keyId') keyId: string,
  ) {
    return this.users.deleteApiKey(id, keyId, this.actor(adminId, req));
  }

  @Delete('users/:id')
  @ApiOperation({ summary: '软删除用户（保留账单/调用/审计）' })
  softDelete(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
  ) {
    return this.users.softDelete(id, this.actor(adminId, req));
  }

  @Delete('users/:id/permanent')
  @ApiOperation({ summary: '永久删除用户（高危二次确认）' })
  hardDelete(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body?: { confirm?: string },
  ) {
    if (body?.confirm !== 'DELETE') {
      throw new BadRequestException('请传 confirm=DELETE 确认永久删除');
    }
    return this.users.hardDelete(id, this.actor(adminId, req));
  }

  @Get('usage-logs')
  @ApiOperation({ summary: '全局使用日志' })
  usageLogs(
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 50,
  ) {
    return this.usage.adminLogs(Number(page), Number(pageSize));
  }
}