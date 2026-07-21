import { Module } from '@nestjs/common';
import { HealthService } from './health.service';
import { IncidentService } from './incident.service';
import { StatusPageService } from './status-page.service';
import {
  AdminHealthController,
  HealthStatusAliasController,
  StatusController,
} from './health-monitor.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { SettingsModule } from '../settings/settings.module';

@Module({
  imports: [PrismaModule, SettingsModule],
  controllers: [
    StatusController,
    HealthStatusAliasController,
    AdminHealthController,
  ],
  providers: [HealthService, IncidentService, StatusPageService],
  exports: [HealthService, IncidentService, StatusPageService],
})
export class HealthMonitorModule {}