import {
  Body,
  Controller,
  Get,
  OnModuleInit,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { HealthService } from './health.service';
import {
  IncidentService,
  IncidentStatus,
  OpenIncidentInput,
} from './incident.service';
import { StatusPageService } from './status-page.service';

/** 公开状态：GET /api/status */
@ApiTags('status')
@Controller('status')
export class StatusController implements OnModuleInit {
  constructor(
    private readonly health: HealthService,
    private readonly incidents: IncidentService,
    private readonly statusPage: StatusPageService,
  ) {}

  onModuleInit() {
    this.incidents.setNotifyHook((payload) =>
      this.statusPage.notifySubscribers(payload),
    );
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'Status Page Pro 公开总览' })
  publicStatus(@Query('pro') pro?: string) {
    if (pro === '0' || pro === 'false') {
      return this.health.publicStatus();
    }
    return this.statusPage.proOverview();
  }

  @Public()
  @Get('uptime')
  @ApiOperation({ summary: '服务可用率趋势（默认 90 天）' })
  uptime(@Query('days') days?: string) {
    return this.statusPage.uptimeTrend(days ? Number(days) : 90);
  }

  @Public()
  @Get('calendar')
  @ApiOperation({ summary: '状态日历（默认 90 天）' })
  calendar(@Query('days') days?: string) {
    return this.statusPage.statusCalendar(days ? Number(days) : 90);
  }

  @Public()
  @Get('calendar/:date')
  @ApiOperation({ summary: '某日事件列表' })
  calendarDay(@Param('date') date: string) {
    return this.statusPage.incidentsOnDate(date);
  }

  @Public()
  @Get('components')
  @ApiOperation({ summary: 'Service Components 列表' })
  async components() {
    const data = await this.health.publicStatus();
    return {
      updatedAt: data.updatedAt,
      overall: data.overall,
      summary: data.summary,
      components: data.models,
    };
  }

  @Public()
  @Get('components/:slug')
  @ApiOperation({ summary: '服务组件详情' })
  componentDetail(@Param('slug') slug: string) {
    return this.statusPage.componentDetail(decodeURIComponent(slug));
  }

  @Public()
  @Get('alerts')
  @ApiOperation({ summary: '活跃异常公告（Dashboard / 顶栏）' })
  alerts() {
    return this.incidents.publicAlerts();
  }

  @Public()
  @Get('incidents')
  @ApiOperation({ summary: '事件列表（默认活跃；all=1 含历史）' })
  async incidentsList(
    @Query('all') all?: string,
    @Query('limit') limit?: string,
  ) {
    if (all === '1' || all === 'true') {
      return this.incidents.listHistory(limit ? Number(limit) : 50);
    }
    return this.incidents.listActive();
  }

  @Public()
  @Get('incidents/history')
  @ApiOperation({ summary: '事件历史时间线' })
  history(@Query('limit') limit?: string) {
    return this.incidents.listHistory(limit ? Number(limit) : 30);
  }

  @Public()
  @Get('incidents/:id')
  @ApiOperation({ summary: '事件详情 + 更新时间线' })
  incidentDetail(@Param('id') id: string) {
    return this.incidents.getById(id);
  }

  @Public()
  @Post('subscribe')
  @ApiOperation({ summary: '订阅状态更新（email / webhook / inapp）' })
  subscribe(
    @Body()
    body: { channel: 'email' | 'webhook' | 'inapp'; target: string },
    @CurrentUser('id') userId?: string,
  ) {
    return this.statusPage.subscribe({
      channel: body.channel,
      target: body.target,
      userId,
    });
  }

  @Public()
  @Get('stream')
  @ApiOperation({ summary: '状态事件 SSE 推送' })
  stream(@Res() res: Response) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(
      `event: connected\ndata: ${JSON.stringify({ ok: true, ts: Date.now() })}\n\n`,
    );

    const unsubscribe = this.incidents.subscribeSse((payload) => {
      res.write(payload);
    });

    const heartbeat = setInterval(() => {
      res.write(`: ping ${Date.now()}\n\n`);
    }, 25000);

    res.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  }
}

/** 兼容别名：GET /api/health-status */
@ApiTags('status')
@Controller('health-status')
export class HealthStatusAliasController {
  constructor(private readonly health: HealthService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: '公开模型健康状态（别名）' })
  publicStatus() {
    return this.health.publicStatus();
  }
}

/** 管理端健康中心：/api/admin/health */
@ApiTags('admin-health')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/health')
export class AdminHealthController {
  constructor(
    private readonly health: HealthService,
    private readonly incidents: IncidentService,
    private readonly statusPage: StatusPageService,
  ) {}

  @Get()
  @ApiOperation({ summary: '管理端健康中心' })
  adminList() {
    return this.health.adminList();
  }

  @Post('check')
  @ApiOperation({ summary: '立即执行一轮健康检测' })
  runNow() {
    return this.health.runCheckNow();
  }

  @Get('notifications')
  @ApiOperation({ summary: '系统通知列表' })
  notifications(@Query('unreadOnly') unreadOnly?: string) {
    return this.health.notifications(unreadOnly === 'true');
  }

  @Patch('notifications/:id/read')
  @ApiOperation({ summary: '标记通知已读' })
  markRead(@Param('id') id: string) {
    return this.health.markNotificationRead(id);
  }

  @Get('incidents')
  @ApiOperation({ summary: '事件列表（管理端）' })
  listIncidents(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('status') status?: string,
  ) {
    return this.incidents.listAdmin({
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 20,
      status,
    });
  }

  @Post('incidents')
  @ApiOperation({ summary: '手动创建事件' })
  createIncident(@Body() body: OpenIncidentInput) {
    return this.incidents.createManual(body);
  }

  @Get('incidents/:id')
  @ApiOperation({ summary: '事件详情' })
  getIncident(@Param('id') id: string) {
    return this.incidents.getById(id);
  }

  @Patch('incidents/:id')
  @ApiOperation({ summary: '更新事件状态' })
  updateIncident(
    @Param('id') id: string,
    @Body() body: { status: IncidentStatus; note?: string },
  ) {
    return this.incidents.updateStatus(id, body.status, body.note);
  }

  @Post('incidents/:id/updates')
  @ApiOperation({ summary: '追加事件更新记录' })
  addIncidentUpdate(
    @Param('id') id: string,
    @Body() body: { message: string; status?: IncidentStatus },
  ) {
    return this.incidents.addUpdate(id, body);
  }

  @Post('incidents/:id/resolve')
  @ApiOperation({ summary: '关闭事件' })
  resolveIncident(
    @Param('id') id: string,
    @Body() body?: { note?: string },
  ) {
    return this.incidents.resolve(id, body?.note);
  }

  @Get('subscriptions')
  @ApiOperation({ summary: '状态订阅列表' })
  listSubscriptions() {
    return this.statusPage.listSubscriptions();
  }

  @Patch('subscriptions/:id')
  @ApiOperation({ summary: '启用/停用订阅' })
  patchSubscription(
    @Param('id') id: string,
    @Body() body: { active: boolean },
  ) {
    return this.statusPage.setSubscriptionActive(id, Boolean(body.active));
  }
}