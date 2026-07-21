import { Body, Controller, Delete, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';

class UpdateProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ description: 'IP 白名单，逗号分隔' })
  @IsOptional()
  @IsString()
  ipWhitelist?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nickname?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  language?: string;
}

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Patch('me')
  @ApiOperation({ summary: '更新个人资料' })
  updateMe(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.users.updateProfile(userId, dto);
  }

  @Get('me/balance')
  @ApiOperation({ summary: '查询余额' })
  async balance(@CurrentUser() user: { id: string; balance: number }) {
    return { balance: user.balance };
  }

  @Get('me/export')
  @ApiOperation({ summary: '导出个人数据（隐私合规）' })
  exportMe(@CurrentUser('id') userId: string) {
    return this.users.exportMyData(userId);
  }

  @Delete('me')
  @ApiOperation({ summary: '删除账户并清理关联数据' })
  deleteMe(
    @CurrentUser('id') userId: string,
    @Body() _body?: { confirm?: string },
  ) {
    return this.users.deleteMyAccount(userId);
  }
}