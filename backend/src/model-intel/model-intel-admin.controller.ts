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
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModelIntelService } from './model-intel.service';

@ApiTags('admin-model-intel')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/model-intel')
export class ModelIntelAdminController {
  constructor(private readonly intel: ModelIntelService) {}

  @Post('seed')
  @ApiOperation({ summary: '确保 Benchmark / 同步任务元数据存在' })
  seed() {
    return this.intel.reseed();
  }

  @Post('sync/openrouter')
  @ApiOperation({
    summary: '从 OpenRouter 公开 API 同步最新模型、价格与 Artificial Analysis 指数',
  })
  syncOpenRouter(
    @Body() body: { replace?: boolean; maxModels?: number },
  ) {
    return this.intel.syncOpenRouter({
      replace: body?.replace !== false,
      maxModels: body?.maxModels ?? 180,
    });
  }

  @Get('models')
  listModels() {
    return this.intel.adminListModels();
  }

  @Post('models')
  createModel(@Body() body: Record<string, unknown>) {
    return this.intel.adminUpsertModel(body);
  }

  @Patch('models/:id')
  updateModel(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.intel.adminUpsertModel(body, id);
  }

  @Delete('models/:id')
  removeModel(@Param('id') id: string) {
    return this.intel.adminDeleteModel(id);
  }

  @Get('benchmarks')
  listBenchmarks() {
    return this.intel.listBenchmarks(false);
  }

  @Post('benchmarks')
  createBenchmark(@Body() body: Record<string, unknown>) {
    return this.intel.adminUpsertBenchmark(body);
  }

  @Patch('benchmarks/:id')
  updateBenchmark(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.intel.adminUpsertBenchmark(body, id);
  }

  @Delete('benchmarks/:id')
  removeBenchmark(@Param('id') id: string) {
    return this.intel.adminDeleteBenchmark(id);
  }

  @Get('scores')
  listScores() {
    return this.intel.adminListScores();
  }

  @Post('scores')
  createScore(@Body() body: Record<string, unknown>) {
    return this.intel.adminUpsertScore(body);
  }

  @Patch('scores/:id')
  updateScore(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.intel.adminUpsertScore(body, id);
  }

  @Delete('scores/:id')
  removeScore(@Param('id') id: string) {
    return this.intel.adminDeleteScore(id);
  }

  @Get('timeline')
  listTimeline() {
    return this.intel.adminListTimeline();
  }

  @Post('timeline')
  createTimeline(@Body() body: Record<string, unknown>) {
    return this.intel.adminUpsertTimeline(body);
  }

  @Patch('timeline/:id')
  updateTimeline(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.intel.adminUpsertTimeline(body, id);
  }

  @Delete('timeline/:id')
  removeTimeline(@Param('id') id: string) {
    return this.intel.adminDeleteTimeline(id);
  }

  @Get('sync-tasks')
  listSyncTasks() {
    return this.intel.adminListSyncTasks();
  }

  @Post('sync-tasks')
  createSyncTask(@Body() body: Record<string, unknown>) {
    return this.intel.adminUpsertSyncTask(body);
  }

  @Patch('sync-tasks/:id')
  updateSyncTask(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.intel.adminUpsertSyncTask(body, id);
  }

  @Delete('sync-tasks/:id')
  removeSyncTask(@Param('id') id: string) {
    return this.intel.adminDeleteSyncTask(id);
  }

  @Post('sync-tasks/:id/run')
  runSyncTask(
    @Param('id') id: string,
    @Body() body: { csvText?: string; json?: unknown },
  ) {
    return this.intel.runSyncTask(id, body || {});
  }
}