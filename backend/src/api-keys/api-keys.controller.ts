import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Status } from '@prisma/client';
import { Request } from 'express';
import { ApiKeysService } from './api-keys.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';

class CreateApiKeyDto {
  @ApiPropertyOptional({ example: 'production' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  name?: string;

  @ApiPropertyOptional({ enum: ['PLAN', 'BALANCE'], default: 'BALANCE' })
  @IsOptional()
  @IsIn(['PLAN', 'BALANCE'])
  billingMode?: 'PLAN' | 'BALANCE';

  @ApiPropertyOptional({ example: '*' })
  @IsOptional()
  @IsString()
  permissions?: string;

  @ApiPropertyOptional({ description: '逗号分隔 IP 白名单' })
  @IsOptional()
  @IsString()
  ipWhitelist?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  expiresAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  projectId?: string;

  @ApiPropertyOptional({ description: '人机验证 token' })
  @IsOptional()
  @IsString()
  captchaToken?: string;
}

class UpdateApiKeyDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  name?: string;

  @IsOptional()
  @IsString()
  permissions?: string;

  @IsOptional()
  @IsString()
  ipWhitelist?: string;

  @IsOptional()
  @IsString()
  expiresAt?: string | null;

  @IsOptional()
  @IsUUID()
  projectId?: string | null;

  @IsOptional()
  @IsIn(['ACTIVE', 'DISABLED'])
  status?: Status;

  @IsOptional()
  @IsIn(['PLAN', 'BALANCE'])
  billingMode?: 'PLAN' | 'BALANCE';
}

class StatusDto {
  @IsString()
  status!: Status;
}

@ApiTags('api-keys')
@ApiBearerAuth()
@Controller('api-keys')
export class ApiKeysController {
  constructor(private readonly apiKeys: ApiKeysService) {}

  @Get()
  @ApiOperation({ summary: '我的 API Key 列表' })
  list(@CurrentUser('id') userId: string) {
    return this.apiKeys.list(userId);
  }

  @Post()
  @ApiOperation({ summary: '创建 API Key' })
  create(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateApiKeyDto,
    @Req() req: Request,
  ) {
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : '') ||
      req.ip ||
      '';
    return this.apiKeys.create(userId, dto, { ip });
  }

  @Patch(':id')
  @ApiOperation({ summary: '更新 API Key（重命名/权限/过期/白名单/项目）' })
  update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateApiKeyDto,
  ) {
    return this.apiKeys.update(userId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除 API Key' })
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.apiKeys.remove(userId, id);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: '启用/禁用 API Key' })
  setStatus(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: StatusDto,
  ) {
    return this.apiKeys.setStatus(userId, id, dto.status);
  }
}