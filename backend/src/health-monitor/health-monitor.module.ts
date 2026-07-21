import { Module } from '@nestjs/common';
import { HealthService } from './health.service';
import { IncidentService } from './incident.service';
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
  providers: [HealthService, IncidentService],
  exports: [HealthService, IncidentService],
})
export class HealthMonitorModule {}