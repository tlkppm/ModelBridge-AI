import {
  Body,
  Controller,
  Get,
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
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { HealthService } from './health.service';
import {
  IncidentService,
  IncidentStatus,
  OpenIncidentInput,
} from './incident.service';

/** 公开状态：GET /api/status */
@ApiTags('status')
@Controller('status')
export class StatusController {
  constructor(
    private readonly health: HealthService,
    private readonly incidents: IncidentService,
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: '公开模型健康状态 + 事件摘要' })
  publicStatus() {
    return this.health.publicStatus();
  }

  @Public()
  @Get('alerts')
  @ApiOperation({ summary: '活跃异常公告（Dashboard / 顶栏）' })
  alerts() {
    return this.incidents.publicAlerts();
  }

  @Public()
  @Get('incidents')
  @ApiOperation({ summary: '当前活跃事件' })
  activeIncidents() {
    return this.incidents.listActive();
  }

  @Public()
  @Get('incidents/history')
  @ApiOperation({ summary: '事件历史时间线' })
  history(@Query('limit') limit?: string) {
    return this.incidents.listHistory(limit ? Number(limit) : 30);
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

    // 心跳防断连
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

  @Patch('incidents/:id')
  @ApiOperation({ summary: '更新事件状态' })
  updateIncident(
    @Param('id') id: string,
    @Body() body: { status: IncidentStatus; note?: string },
  ) {
    return this.incidents.updateStatus(id, body.status, body.note);
  }

  @Post('incidents/:id/resolve')
  @ApiOperation({ summary: '关闭事件' })
  resolveIncident(
    @Param('id') id: string,
    @Body() body?: { note?: string },
  ) {
    return this.incidents.resolve(id, body?.note);
  }
}