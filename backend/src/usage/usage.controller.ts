import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UsageService } from './usage.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('usage')
@ApiBearerAuth()
@Controller('usage')
export class UsageController {
  constructor(private readonly usage: UsageService) {}

  @Get('logs')
  @ApiOperation({ summary: '我的使用日志' })
  logs(
    @CurrentUser('id') userId: string,
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 20,
  ) {
    return this.usage.myLogs(userId, Number(page), Number(pageSize));
  }

  @Get('stats')
  @ApiOperation({ summary: '我的使用统计' })
  stats(@CurrentUser('id') userId: string) {
    return this.usage.myStats(userId);
  }
}