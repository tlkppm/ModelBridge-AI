import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { Role } from '@prisma/client';
import { AiCacheService } from './ai-cache.service';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

class UpdateCacheSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  /** 0=永久；3600/86400/604800 */
  @ApiPropertyOptional({ description: 'TTL 秒，0=永久' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  ttlSeconds?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  shortRequestChars?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  longContextChars?: number;

  @ApiPropertyOptional({ enum: ['memory_sqlite', 'memory_sqlite_redis', 'redis'] })
  @IsOptional()
  @IsString()
  @IsIn(['memory_sqlite', 'memory_sqlite_redis', 'redis', 'memory'])
  backend?: string;
}

@ApiTags('admin-cache')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/cache')
export class AiCacheController {
  constructor(private readonly cache: AiCacheService) {}

  @Get('stats')
  @ApiOperation({ summary: '缓存命中统计' })
  stats() {
    return this.cache.stats();
  }

  @Get('settings')
  @ApiOperation({ summary: '缓存配置' })
  settings() {
    return this.cache.getSettings();
  }

  @Patch('settings')
  @ApiOperation({ summary: '更新缓存配置（TTL/开关）' })
  updateSettings(@Body() body: UpdateCacheSettingsDto) {
    return this.cache.updateSettings(body);
  }

  @Get()
  @ApiOperation({ summary: '缓存列表' })
  list(
    @Query('page') page = '1',
    @Query('pageSize') pageSize = '20',
    @Query('keyword') keyword?: string,
    @Query('userId') userId?: string,
    @Query('modelName') modelName?: string,
  ) {
    return this.cache.list({
      page: Number(page) || 1,
      pageSize: Number(pageSize) || 20,
      keyword,
      userId,
      modelName,
    });
  }

  @Delete('expired')
  @ApiOperation({ summary: '清理过期缓存' })
  clearExpired() {
    return this.cache.clearExpired();
  }

  @Delete('all')
  @ApiOperation({ summary: '清空全部缓存' })
  clearAll() {
    return this.cache.clearAll();
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除单条缓存' })
  remove(@Param('id') id: string) {
    return this.cache.remove(id);
  }

  @Post('cleanup')
  @ApiOperation({ summary: '清理过期（POST 兼容）' })
  cleanupPost() {
    return this.cache.clearExpired();
  }
}