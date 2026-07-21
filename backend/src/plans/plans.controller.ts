import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { Role, Status } from '@prisma/client';
import { PlansService, BillingCycle } from './plans.service';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

class LimitItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiProperty({ example: 'CREDIT' })
  @IsString()
  limitType!: string;

  @ApiPropertyOptional({ description: '额度值；0=不限' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  value?: number;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @IsString()
  unit?: string;

  @ApiPropertyOptional({
    example: 'monthly',
    description: 'none|once|daily|weekly|monthly|yearly|custom',
  })
  @IsOptional()
  @IsString()
  resetType?: string;

  @ApiPropertyOptional({ example: '1 00:00 UTC' })
  @IsOptional()
  @IsString()
  resetTime?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  startAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  endAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  sortOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  meta?: string;
}

class QuotaItemDto {
  @ApiProperty({ example: 'CREDIT' })
  @IsString()
  quotaType!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  limitValue?: number;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @IsString()
  unit?: string;

  @ApiPropertyOptional({ example: 'monthly' })
  @IsOptional()
  @IsString()
  resetCycle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  sortOrder?: number;
}

class PlanBodyDto {
  @ApiProperty({ example: 'Pro' })
  @IsString()
  @MinLength(1)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 19 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyPrice?: number;

  @ApiPropertyOptional({ example: 190 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  yearlyPrice?: number;

  @ApiPropertyOptional({ enum: Status })
  @IsOptional()
  @IsIn(['ACTIVE', 'DISABLED'])
  status?: Status;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @IsNumber()
  displayOrder?: number;

  @ApiPropertyOptional({ enum: ['PERSONAL', 'WORKSPACE'], description: '套餐类型' })
  @IsOptional()
  @IsIn(['PERSONAL', 'WORKSPACE'])
  planType?: string;

  @ApiPropertyOptional({ description: 'Stripe 月付 Price id' })
  @IsOptional()
  @IsString()
  stripePriceIdMonthly?: string;

  @ApiPropertyOptional({ description: 'Stripe 年付 Price id' })
  @IsOptional()
  @IsString()
  stripePriceIdYearly?: string;

  @ApiPropertyOptional({ description: 'Workspace 席位单价' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  seatPrice?: number;

  @ApiPropertyOptional({ description: '套餐含席位数' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  includedSeats?: number;

  @ApiPropertyOptional({ description: 'Stripe 席位 Price id' })
  @IsOptional()
  @IsString()
  stripeSeatPriceId?: string;

  @ApiPropertyOptional({ description: '每日小时，0=不限，每天00:00重置' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  dailyHours?: number;

  @ApiPropertyOptional({ description: '每周小时，0=不限，每周一00:00重置' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  weeklyHours?: number;

  @ApiPropertyOptional({ description: '每月小时，0=不限' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyHours?: number;

  @ApiPropertyOptional({ description: '每月 Token，0=不限（兼容）' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyTokens?: number;

  @ApiPropertyOptional({ description: '每月 AI Credit（USD），0=不限' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyCredit?: number;

  @ApiPropertyOptional({ description: '每日请求，0=不限' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  dailyRequests?: number;

  @ApiPropertyOptional({ description: '每月请求，0=不限' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyRequests?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowAllModels?: boolean;

  @ApiPropertyOptional({
    enum: ['ALL', 'SPECIFIC', 'GROUP', 'PREMIUM'],
    description: '模型权限模式',
  })
  @IsOptional()
  @IsIn(['ALL', 'SPECIFIC', 'GROUP', 'PREMIUM'])
  modelAccessMode?: string;

  @ApiPropertyOptional({ description: '模型分组键（GROUP 模式）' })
  @IsOptional()
  modelGroupKeys?: string[] | string;

  @ApiPropertyOptional({ description: '缓存命中不扣套餐额度（兼容）' })
  @IsOptional()
  @IsBoolean()
  cacheHitFree?: boolean;

  @ApiPropertyOptional({
    enum: ['NORMAL', 'FREE_ON_HIT', 'DISCOUNT_ON_HIT'],
    description: '缓存计费策略',
  })
  @IsOptional()
  @IsIn(['NORMAL', 'FREE_ON_HIT', 'DISCOUNT_ON_HIT'])
  cacheBilling?: string;

  @ApiPropertyOptional({ description: '缓存命中折扣 0-1' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  cacheDiscount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  highlight?: boolean;

  @ApiPropertyOptional({ example: '最受欢迎' })
  @IsOptional()
  @IsString()
  badge?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  modelIds?: string[];

  @ApiPropertyOptional({ type: [LimitItemDto], description: '动态额度规则' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LimitItemDto)
  limits?: LimitItemDto[];

  @ApiPropertyOptional({ type: [QuotaItemDto], description: '兼容旧额度策略项' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuotaItemDto)
  quotaItems?: QuotaItemDto[];
}

class UpdatePlanDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  yearlyPrice?: number;

  @ApiPropertyOptional({ enum: Status })
  @IsOptional()
  @IsIn(['ACTIVE', 'DISABLED'])
  status?: Status;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  displayOrder?: number;

  @ApiPropertyOptional({ enum: ['PERSONAL', 'WORKSPACE'], description: '套餐类型' })
  @IsOptional()
  @IsIn(['PERSONAL', 'WORKSPACE'])
  planType?: string;

  @ApiPropertyOptional({ description: 'Stripe 月付 Price id' })
  @IsOptional()
  @IsString()
  stripePriceIdMonthly?: string;

  @ApiPropertyOptional({ description: 'Stripe 年付 Price id' })
  @IsOptional()
  @IsString()
  stripePriceIdYearly?: string;

  @ApiPropertyOptional({ description: 'Workspace 席位单价' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  seatPrice?: number;

  @ApiPropertyOptional({ description: '套餐含席位数' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  includedSeats?: number;

  @ApiPropertyOptional({ description: 'Stripe 席位 Price id' })
  @IsOptional()
  @IsString()
  stripeSeatPriceId?: string;

  @ApiPropertyOptional({ description: '每日小时，0=不限' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  dailyHours?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  weeklyHours?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyHours?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyTokens?: number;

  @ApiPropertyOptional({ description: '每月 AI Credit（USD），0=不限' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyCredit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  dailyRequests?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyRequests?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowAllModels?: boolean;

  @ApiPropertyOptional({ enum: ['ALL', 'SPECIFIC', 'GROUP', 'PREMIUM'] })
  @IsOptional()
  @IsIn(['ALL', 'SPECIFIC', 'GROUP', 'PREMIUM'])
  modelAccessMode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  modelGroupKeys?: string[] | string;

  @ApiPropertyOptional({ description: '缓存命中不扣套餐额度' })
  @IsOptional()
  @IsBoolean()
  cacheHitFree?: boolean;

  @ApiPropertyOptional({ enum: ['NORMAL', 'FREE_ON_HIT', 'DISCOUNT_ON_HIT'] })
  @IsOptional()
  @IsIn(['NORMAL', 'FREE_ON_HIT', 'DISCOUNT_ON_HIT'])
  cacheBilling?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  cacheDiscount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  highlight?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  badge?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  modelIds?: string[];

  @ApiPropertyOptional({ type: [LimitItemDto], description: '动态额度规则' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => LimitItemDto)
  limits?: LimitItemDto[];

  @ApiPropertyOptional({ type: [QuotaItemDto], description: '兼容旧额度策略项' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuotaItemDto)
  quotaItems?: QuotaItemDto[];
}

class BindModelsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  modelIds!: string[];
}

class SubscribeDto {
  @ApiPropertyOptional({ enum: ['WEEKLY', 'MONTHLY', 'YEARLY'], default: 'MONTHLY' })
  @IsOptional()
  @IsIn(['WEEKLY', 'MONTHLY', 'YEARLY'])
  billingCycle?: BillingCycle;
}

class CheckoutDto extends SubscribeDto {
  @ApiPropertyOptional({
    enum: ['stripe', 'paypal', 'alipay', 'wechat', 'mock'],
    default: 'mock',
  })
  @IsOptional()
  @IsIn(['stripe', 'paypal', 'alipay', 'wechat', 'mock', 'balance'])
  provider?: 'stripe' | 'paypal' | 'alipay' | 'wechat' | 'mock' | 'balance';
}

class AssignPlanDto {
  @ApiProperty()
  @IsUUID()
  userId!: string;

  @ApiProperty()
  @IsUUID()
  planId!: string;

  @ApiPropertyOptional({ enum: ['WEEKLY', 'MONTHLY', 'YEARLY'] })
  @IsOptional()
  @IsIn(['WEEKLY', 'MONTHLY', 'YEARLY'])
  billingCycle?: BillingCycle;
}

@ApiTags('plans')
@Controller()
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  // ---------- 公开 / 用户（静态路径必须在 :id 之前） ----------
  @Public()
  @Get('plans')
  @ApiOperation({ summary: '公开套餐列表（首页 Pricing）' })
  listPublic() {
    return this.plans.listPublic();
  }

  @ApiBearerAuth()
  @Get('plans/me/current')
  @ApiOperation({ summary: '当前套餐与剩余额度' })
  myCurrent(@CurrentUser('id') userId: string) {
    return this.plans.getMyPlanStatus(userId);
  }

  @Public()
  @Post('plans/payment/webhook')
  @ApiOperation({ summary: '支付回调预留（成功后激活套餐）' })
  paymentWebhook(@Body() body: Record<string, unknown>) {
    // 未来：校验签名 → 解析 userId/planId → activateForUser
    return {
      ok: true,
      received: true,
      message: 'Webhook reserved for Stripe/PayPal/Alipay/WeChat',
      body,
    };
  }

  @ApiBearerAuth()
  @Post('plans/:id/subscribe')
  @ApiOperation({ summary: '订阅套餐（mock 支付即时激活）' })
  subscribe(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() body: SubscribeDto,
  ) {
    return this.plans.subscribe(userId, id, body.billingCycle || 'MONTHLY');
  }

  @ApiBearerAuth()
  @Post('plans/:id/checkout')
  @ApiOperation({ summary: '创建支付会话（Stripe/PayPal/支付宝/微信预留）' })
  checkout(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() body: CheckoutDto,
  ) {
    return this.plans.createCheckout(
      userId,
      id,
      body.billingCycle || 'MONTHLY',
      body.provider || 'mock',
    );
  }

  @Public()
  @Get('plans/:id')
  @ApiOperation({ summary: '公开套餐详情' })
  getOne(@Param('id') id: string) {
    return this.plans.getById(id);
  }

  // ---------- 管理端 ----------
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Get('admin/plans/quota-catalog')
  @ApiOperation({ summary: '额度类型目录、重置周期、模板（企业级 plan_limits）' })
  quotaCatalog() {
    return this.plans.listQuotaCatalog();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Get('admin/plans')
  @ApiOperation({ summary: '管理端套餐列表' })
  adminList() {
    return this.plans.listAdmin();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Post('admin/plans')
  @ApiOperation({ summary: '创建套餐' })
  adminCreate(@Body() body: PlanBodyDto) {
    return this.plans.create(body);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Patch('admin/plans/:id')
  @ApiOperation({ summary: '更新套餐' })
  adminUpdate(@Param('id') id: string, @Body() body: UpdatePlanDto) {
    return this.plans.update(id, body);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Delete('admin/plans/:id')
  @ApiOperation({ summary: '删除套餐' })
  adminRemove(@Param('id') id: string) {
    return this.plans.remove(id);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Put('admin/plans/:id/models')
  @ApiOperation({ summary: '绑定套餐模型' })
  adminBindModels(@Param('id') id: string, @Body() body: BindModelsDto) {
    return this.plans.setModels(id, body.modelIds || []);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Get('admin/plans/:id/subscribers')
  @ApiOperation({ summary: '查看套餐订阅用户' })
  adminSubscribers(@Param('id') id: string) {
    return this.plans.listSubscribers(id);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Post('admin/plans/assign')
  @ApiOperation({ summary: '管理员为用户分配套餐' })
  adminAssign(@Body() body: AssignPlanDto) {
    return this.plans.activateForUser(
      body.userId,
      body.planId,
      body.billingCycle || 'MONTHLY',
    );
  }
}