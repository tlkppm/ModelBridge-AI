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
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role, Status } from '@prisma/client';
import { Request, Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { PaymentsService } from './payments.service';

class CreateAccountDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  provider?: string;

  @ApiProperty()
  @IsString()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accountId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  secretKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  publishableKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  webhookSecret?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accessToken?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  refreshToken?: string;

  @ApiPropertyOptional({ enum: ['test', 'live'] })
  @IsOptional()
  @IsIn(['test', 'live'])
  mode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  region?: string;
}

class CheckoutDto {
  @ApiProperty({ example: 10 })
  @IsNumber()
  @Min(0.01)
  amount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({ enum: ['recharge', 'plan'] })
  @IsOptional()
  @IsIn(['recharge', 'plan'])
  orderType?: 'recharge' | 'plan';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  planId?: string;

  @ApiPropertyOptional({ description: '人机验证 token' })
  @IsOptional()
  @IsString()
  captchaToken?: string;

  @ApiPropertyOptional({ description: '是否同意充值协议' })
  @IsOptional()
  @IsBoolean()
  agreeRecharge?: boolean;

  @ApiPropertyOptional({ description: '同意的协议版本' })
  @IsOptional()
  @IsString()
  agreementVersion?: string;
}

class PortalSessionDto {
  @ApiPropertyOptional({ description: '返回路径，默认 /billing 或系统设置' })
  @IsOptional()
  @IsString()
  returnPath?: string;
}

class RefundDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0.01)
  amount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

@ApiTags('payments')
@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  // -------- 用户侧 --------
  @Get('payments/packages')
  @ApiBearerAuth()
  @ApiOperation({ summary: '充值套餐金额' })
  packages() {
    return this.payments.packages();
  }

  @Post('payments/checkout')
  @ApiBearerAuth()
  @ApiOperation({ summary: '创建充值 Checkout' })
  checkout(
    @CurrentUser('id') userId: string,
    @Body() dto: CheckoutDto,
    @Req() req: Request,
  ) {
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : '') ||
      req.ip ||
      '';
    return this.payments.createCheckout(userId, dto, {
      ip,
      ua: req.headers['user-agent'] || '',
    });
  }

  @Post('payments/portal')
  @ApiBearerAuth()
  @ApiOperation({ summary: '创建 Stripe Customer Portal Session' })
  portal(
    @CurrentUser('id') userId: string,
    @Body() dto: PortalSessionDto = {},
  ) {
    return this.payments.createPortalSession(userId, {
      returnPath: dto?.returnPath,
    });
  }

  @Get('payments/billing-summary')
  @ApiBearerAuth()
  @ApiOperation({ summary: '账单摘要（套餐/订阅/发票/门户可用性）' })
  billingSummary(@CurrentUser('id') userId: string) {
    return this.payments.getBillingSummary(userId);
  }

  @Post('payments/mock-complete/:orderId')
  @ApiBearerAuth()
  @ApiOperation({ summary: '本地 mock 完成支付（无 Stripe 时）' })
  mockComplete(
    @CurrentUser('id') userId: string,
    @Param('orderId') orderId: string,
  ) {
    return this.payments.mockCompleteForUser(userId, orderId);
  }

  @Get('payments/orders')
  @ApiBearerAuth()
  @ApiOperation({ summary: '我的支付订单' })
  myOrders(
    @CurrentUser('id') userId: string,
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 20,
  ) {
    return this.payments.listOrders(Number(page), Number(pageSize), {
      userId,
    });
  }

  @Get('payments/transactions')
  @ApiBearerAuth()
  @ApiOperation({ summary: '我的余额流水' })
  myTx(
    @CurrentUser('id') userId: string,
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 20,
  ) {
    return this.payments.listTransactions(
      userId,
      Number(page),
      Number(pageSize),
    );
  }

  @Public()
  @Post('payments/webhook/stripe')
  @ApiOperation({ summary: 'Stripe Webhook' })
  webhook(@Body() body: Record<string, unknown>, @Req() req: Request) {
    const sig = String(req.headers['stripe-signature'] || '');
    return this.payments.handleWebhook(body, sig);
  }

  @Public()
  @Get('payments/stripe/oauth/callback')
  @ApiOperation({ summary: 'Stripe Connect OAuth 回调' })
  async stripeOAuthCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('error') error: string,
    @Query('error_description') errorDescription: string,
    @Res() res: Response,
  ) {
    if (error) {
      return res.redirect(
        this.payments.oauthErrorRedirect(
          errorDescription || error || 'Stripe 授权取消',
        ),
      );
    }
    try {
      const result = await this.payments.handleStripeOAuthCallback(
        code,
        state,
      );
      return res.redirect(result.redirectUrl);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'OAuth 失败';
      return res.redirect(this.payments.oauthErrorRedirect(msg));
    }
  }

  // -------- 管理侧 --------
  @Get('admin/payments/accounts')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '支付商户列表' })
  accounts() {
    return this.payments.listAccounts();
  }

  @Get('admin/payments/stripe/oauth/url')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '获取 Stripe Connect 授权 URL' })
  stripeOAuthUrl(
    @CurrentUser('id') adminId: string,
    @Query('name') name?: string,
    @Query('mode') mode?: string,
    @Query('isDefault') isDefault?: string,
  ) {
    return this.payments.buildStripeOAuthUrl({
      adminId,
      name,
      mode,
      isDefault: isDefault === '1' || isDefault === 'true',
    });
  }

  @Post('admin/payments/accounts')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '添加支付商户' })
  createAccount(
    @CurrentUser('id') adminId: string,
    @Body() dto: CreateAccountDto,
  ) {
    return this.payments.createAccount(dto, adminId);
  }

  @Patch('admin/payments/accounts/:id')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '更新支付商户' })
  updateAccount(@Param('id') id: string, @Body() dto: CreateAccountDto) {
    return this.payments.updateAccount(id, {
      ...dto,
      status: undefined,
    });
  }

  @Delete('admin/payments/accounts/:id')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '删除支付商户' })
  deleteAccount(@Param('id') id: string) {
    return this.payments.deleteAccount(id);
  }

  @Post('admin/payments/accounts/:id/test')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '测试支付商户连接' })
  testAccount(@Param('id') id: string) {
    return this.payments.testAccount(id);
  }

  @Post('admin/payments/accounts/:id/disconnect-oauth')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '解除 Stripe OAuth（清 token，保留商户）' })
  disconnectOAuth(@Param('id') id: string) {
    return this.payments.disconnectOAuth(id);
  }

  @Get('admin/payments/orders')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '全部支付订单' })
  adminOrders(
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 20,
    @Query('status') status?: string,
  ) {
    return this.payments.listOrders(Number(page), Number(pageSize), {
      status,
    });
  }

  @Post('admin/payments/orders/:id/refund')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '退款' })
  refund(@Param('id') id: string, @Body() dto: RefundDto) {
    return this.payments.refund(id, dto);
  }

  @Get('admin/payments/logs')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '支付日志' })
  logs(@Query('page') page = 1, @Query('pageSize') pageSize = 50) {
    return this.payments.listLogs(Number(page), Number(pageSize));
  }
}