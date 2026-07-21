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
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { DevelopersService } from './developers.service';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

class DocBodyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  slug?: string;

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
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  sort?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;
}

class ModelDocBodyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  parameters?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  examples?: string;
}

@ApiTags('developers')
@Controller('developers')
export class DevelopersController {
  constructor(private readonly developers: DevelopersService) {}

  @Public()
  @Get('meta')
  @ApiOperation({ summary: '开发者中心基础信息' })
  meta() {
    return this.developers.meta();
  }

  @Public()
  @Get('docs')
  @ApiOperation({ summary: '公开文档目录' })
  listDocs() {
    return this.developers.listDocs(false);
  }

  @Public()
  @Get('docs/:slug')
  @ApiOperation({ summary: '文档详情' })
  getDoc(@Param('slug') slug: string) {
    return this.developers.getDocBySlug(slug, false);
  }

  @Public()
  @Get('models')
  @ApiOperation({ summary: '开发者模型目录' })
  models() {
    return this.developers.modelsCatalog();
  }

  @Public()
  @Get('errors')
  @ApiOperation({ summary: '错误码目录' })
  errors() {
    return {
      format: this.developers.meta().errorFormat,
      items: this.developers.meta().errors,
    };
  }

  @Get('me/access')
  @ApiBearerAuth()
  @ApiOperation({ summary: '当前用户模型权限' })
  myAccess(@CurrentUser('id') userId: string) {
    return this.developers.myAccess(userId);
  }

  @Get('me/stats')
  @ApiBearerAuth()
  @ApiOperation({ summary: '当前用户 API 使用统计' })
  myStats(@CurrentUser('id') userId: string) {
    return this.developers.myStats(userId);
  }
}

@ApiTags('admin-developers')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/api-docs')
export class DevelopersAdminController {
  constructor(private readonly developers: DevelopersService) {}

  @Get()
  @ApiOperation({ summary: '管理端文档列表' })
  list() {
    return this.developers.listAdminDocs();
  }

  @Post('seed')
  @ApiOperation({ summary: '补齐默认文档' })
  seed() {
    return this.developers.reseedMissing();
  }

  @Post()
  @ApiOperation({ summary: '创建文档' })
  create(@Body() body: DocBodyDto) {
    return this.developers.createDoc(body);
  }

  @Patch(':id')
  @ApiOperation({ summary: '更新文档' })
  update(@Param('id') id: string, @Body() body: DocBodyDto) {
    return this.developers.updateDoc(id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除文档' })
  remove(@Param('id') id: string) {
    return this.developers.deleteDoc(id);
  }

  @Get('models/:modelId')
  @ApiOperation({ summary: '模型文档' })
  getModelDoc(@Param('modelId') modelId: string) {
    return this.developers.getModelDoc(modelId);
  }

  @Post('models/:modelId')
  @ApiOperation({ summary: '保存模型文档' })
  upsertModelDoc(
    @Param('modelId') modelId: string,
    @Body() body: ModelDocBodyDto,
  ) {
    return this.developers.upsertModelDoc(modelId, body);
  }
}