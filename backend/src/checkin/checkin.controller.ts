import { Controller, Get, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CheckinService } from './checkin.service';

@ApiTags('checkin')
@ApiBearerAuth()
@Controller('checkin')
export class CheckinController {
  constructor(private readonly checkin: CheckinService) {}

  @Get('status')
  @ApiOperation({ summary: '签到状态与概览' })
  status(@CurrentUser('id') userId: string) {
    return this.checkin.getStatus(userId);
  }

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: '每日签到' })
  doCheckin(@CurrentUser('id') userId: string, @Req() req: Request) {
    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.ip ||
      '';
    return this.checkin.checkin(userId, ip);
  }

  @Get('history')
  @ApiOperation({ summary: '签到历史' })
  history(
    @CurrentUser('id') userId: string,
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 30,
  ) {
    return this.checkin.history(userId, Number(page), Number(pageSize));
  }
}