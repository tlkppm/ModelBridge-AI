import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { ModelIntelService } from './model-intel.service';

@ApiTags('model-intel')
@Controller('model-intel')
export class ModelIntelController {
  constructor(private readonly intel: ModelIntelService) {}

  @Public()
  @Get('overview')
  @ApiOperation({ summary: '生态中心概览' })
  overview() {
    return this.intel.overview();
  }

  @Public()
  @Get('benchmarks')
  @ApiOperation({ summary: '公开 Benchmark 列表' })
  benchmarks() {
    return this.intel.listBenchmarks(true);
  }

  @Public()
  @Get('models')
  @ApiOperation({ summary: '生态模型数据库' })
  models(@Query('q') q?: string, @Query('vendor') vendor?: string) {
    return this.intel.listModels({ q, vendor, publishedOnly: true });
  }

  @Public()
  @Get('models/:slug')
  @ApiOperation({ summary: '生态模型详情' })
  modelDetail(@Param('slug') slug: string) {
    return this.intel.getModelBySlug(slug);
  }

  @Public()
  @Get('ranking')
  @ApiOperation({ summary: '全球公开模型排行榜' })
  ranking(
    @Query('category') category = 'overall',
    @Query('limit') limit = '50',
  ) {
    return this.intel.ranking(category, Number(limit) || 50);
  }

  @Public()
  @Get('timeline')
  @ApiOperation({ summary: '模型发布时间线' })
  timeline(
    @Query('eventType') eventType?: string,
    @Query('provider') provider?: string,
    @Query('limit') limit?: string,
  ) {
    return this.intel.timeline({
      eventType,
      provider,
      limit: limit ? Number(limit) : 100,
    });
  }

  @Public()
  @Get('compare')
  @ApiOperation({ summary: '模型对比（2-4）' })
  compare(@Query('slugs') slugs = '') {
    const list = slugs
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return this.intel.compare(list);
  }
}