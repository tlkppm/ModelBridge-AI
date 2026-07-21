import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role, Status } from '@prisma/client';
import { ProvidersService } from './providers.service';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

class ProviderDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  name!: string;

  @ApiProperty({ example: 'https://api.openai.com/v1' })
  @IsString()
  baseUrl!: string;

  @ApiProperty()
  @IsString()
  apiKey!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  priority?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  weight?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remark?: string;

  @ApiPropertyOptional({ description: '品牌：openai/anthropic/deepseek...' })
  @IsOptional()
  @IsString()
  brand?: string;

  @ApiPropertyOptional({ enum: Status })
  @IsOptional()
  @IsEnum(Status)
  status?: Status;
}

@ApiTags('providers')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Controller('providers')
export class ProvidersController {
  constructor(private readonly providers: ProvidersService) {}

  @Get()
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '渠道列表（管理员）' })
  list() {
    return this.providers.list();
  }

  @Post()
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '创建渠道' })
  create(@Body() dto: ProviderDto) {
    return this.providers.create(dto);
  }

  @Patch(':id')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '更新渠道' })
  update(@Param('id') id: string, @Body() dto: Partial<ProviderDto>) {
    return this.providers.update(id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '删除渠道' })
  remove(@Param('id') id: string) {
    return this.providers.remove(id);
  }

  @Post(':id/test')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '测试渠道连接' })
  test(@Param('id') id: string) {
    return this.providers.testConnection(id);
  }

  @Post(':id/keys')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '追加渠道 Key（健康池）' })
  addKey(
    @Param('id') id: string,
    @Body() body: { name?: string; apiKey: string },
  ) {
    return this.providers.addKey(id, body.name || 'backup', body.apiKey);
  }

  @Patch(':id/keys/:keyId')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '更新渠道 Key 状态/隔离' })
  updateKey(
    @Param('id') id: string,
    @Param('keyId') keyId: string,
    @Body()
    body: {
      status?: Status;
      isolated?: boolean;
      name?: string;
      apiKey?: string;
    },
  ) {
    return this.providers.updateKey(id, keyId, body);
  }

  @Delete(':id/keys/:keyId')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '删除渠道 Key' })
  removeKey(@Param('id') id: string, @Param('keyId') keyId: string) {
    return this.providers.removeKey(id, keyId);
  }
}