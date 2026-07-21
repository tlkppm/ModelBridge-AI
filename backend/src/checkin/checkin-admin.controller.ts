import {
  Body,
  Controller,
  Get,
  Put,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { Role } from '@prisma/client';
import { Request } from 'express';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CheckinService } from './checkin.service';

class ContinuousItemDto {
  @ApiProperty()
  @IsNumber()
  @Min(1)
  day!: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  amount!: number;
}

class UpdateCheckinSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  dailyRewardAmount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  maxBalance?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  minBalance?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  continuousEnabled?: boolean;

  @ApiPropertyOptional({ type: [ContinuousItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ContinuousItemDto)
  continuousRewards?: ContinuousItemDto[];
}

class GrantCheckinDto {
  @ApiProperty()
  @IsString()
  userId!: string;

  @ApiProperty()
  @IsNumber()
  @Min(0.0001)
  amount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

@ApiTags('admin-checkin')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/checkin')
export class CheckinAdminController {
  constructor(private readonly checkin: CheckinService) {}

  private actor(adminId: string, req: Request) {
    return {
      id: adminId,
      ip:
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        req.ip ||
        '',
    };
  }

  @Get('settings')
  @ApiOperation({ summary: '签到系统设置' })
  settings() {
    return this.checkin.getSettings();
  }

  @Put('settings')
  @ApiOperation({ summary: '更新签到系统设置' })
  updateSettings(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Body() dto: UpdateCheckinSettingsDto,
  ) {
    return this.checkin.updateSettings(dto, this.actor(adminId, req));
  }

  @Get('records')
  @ApiOperation({ summary: '签到记录' })
  records(
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 50,
    @Query('userId') userId?: string,
    @Query('username') username?: string,
  ) {
    return this.checkin.adminList(Number(page), Number(pageSize), {
      userId,
      username,
    });
  }

  @Post('grant')
  @ApiOperation({ summary: '管理员补发签到余额' })
  grant(
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
    @Body() dto: GrantCheckinDto,
  ) {
    return this.checkin.adminGrant(
      dto.userId,
      dto.amount,
      dto.reason || '活动奖励',
      this.actor(adminId, req),
    );
  }
}