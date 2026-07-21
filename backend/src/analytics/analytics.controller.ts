import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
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
  Max,
  Min,
} from 'class-validator';
import { Response } from 'express';
import { Role } from '@prisma/client';
import { AnalyticsService } from './analytics.service';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

class PrivacyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  analyticsEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  trainingEnabled?: boolean;
}

class ReviewDto {
  @ApiPropertyOptional({ enum: ['approved', 'rejected', 'pending'] })
  @IsString()
  @IsIn(['approved', 'rejected', 'pending'])
  reviewStatus!: 'approved' | 'rejected' | 'pending';
}

class ExportDto {
  @ApiPropertyOptional({ enum: ['jsonl', 'csv'] })
  @IsOptional()
  @IsIn(['jsonl', 'csv'])
  format?: 'jsonl' | 'csv';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  forTrainingOnly?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(50000)
  limit?: number;
}

class PurgeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  olderThanDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reviewStatus?: string;
}

@ApiTags('analytics')
@Controller()
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  // —— 公开 ——
  @Public()
  @Get('analytics/overview')
  @ApiOperation({ summary: '公开：用量总览与模型/任务排行' })
  overview(@Query('days') days?: string) {
    return this.analytics.publicOverview(Number(days) || 30);
  }

  @Public()
  @Get('analytics/keywords')
  @ApiOperation({ summary: '公开：热门关键词 TOP' })
  keywords(
    @Query('limit') limit?: string,
    @Query('days') days?: string,
  ) {
    return this.analytics.topKeywords({
      limit: Number(limit) || 50,
      days: Number(days) || 30,
    });
  }

  @Public()
  @Get('analytics/heatmap')
  @ApiOperation({ summary: '公开：关键词热力' })
  heatmap(@Query('days') days?: string, @Query('top') top?: string) {
    return this.analytics.keywordHeatmap({
      days: Number(days) || 14,
      top: Number(top) || 12,
    });
  }

  @Public()
  @Get('analytics/trends')
  @ApiOperation({ summary: '公开：趋势洞察' })
  trends() {
    return this.analytics.trends();
  }

  // —— 用户隐私 ——
  @ApiBearerAuth()
  @Get('users/me/privacy')
  @ApiOperation({ summary: '数据贡献设置' })
  myPrivacy(@CurrentUser('id') userId: string) {
    return this.analytics.getPrivacy(userId);
  }

  @ApiBearerAuth()
  @Patch('users/me/privacy')
  @ApiOperation({ summary: '更新数据贡献设置；关闭分析会删除匿名样本' })
  updatePrivacy(
    @CurrentUser('id') userId: string,
    @Body() body: PrivacyDto,
  ) {
    return this.analytics.updatePrivacy(userId, body);
  }

  // —— 管理端 ——
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Get('admin/dataset/stats')
  @ApiOperation({ summary: '数据集统计' })
  adminStats() {
    return this.analytics.adminStats();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Get('admin/dataset')
  @ApiOperation({ summary: '数据集列表' })
  adminList(
    @Query('page') page = '1',
    @Query('pageSize') pageSize = '20',
    @Query('taskType') taskType?: string,
    @Query('modelName') modelName?: string,
    @Query('reviewStatus') reviewStatus?: string,
    @Query('forTraining') forTraining?: string,
  ) {
    return this.analytics.adminList({
      page: Number(page) || 1,
      pageSize: Number(pageSize) || 20,
      taskType,
      modelName,
      reviewStatus,
      forTraining:
        forTraining === 'true' ? true : forTraining === 'false' ? false : undefined,
    });
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Patch('admin/dataset/:id/review')
  @ApiOperation({ summary: '审核数据' })
  review(@Param('id') id: string, @Body() body: ReviewDto) {
    return this.analytics.review(id, body.reviewStatus);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Delete('admin/dataset/:id')
  @ApiOperation({ summary: '删除单条' })
  remove(@Param('id') id: string) {
    return this.analytics.removeDataset(id);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Post('admin/dataset/purge')
  @ApiOperation({ summary: '批量清理' })
  purge(@Body() body: PurgeDto) {
    return this.analytics.purgeDataset(body);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Post('admin/dataset/export')
  @ApiOperation({ summary: '导出匿名 JSONL / CSV' })
  async export(
    @Body() body: ExportDto,
    @Res({ passthrough: false }) res: Response,
  ) {
    const result = await this.analytics.exportDataset({
      format: body.format || 'jsonl',
      forTrainingOnly: body.forTrainingOnly,
      limit: body.limit,
    });
    const type =
      result.format === 'csv' ? 'text/csv; charset=utf-8' : 'application/x-ndjson';
    res.setHeader('Content-Type', type);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.setHeader('X-Export-Count', String(result.count));
    res.send(result.content);
  }
}