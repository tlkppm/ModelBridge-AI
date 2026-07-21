import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { ApiKeysModule } from './api-keys/api-keys.module';
import { ProvidersModule } from './providers/providers.module';
import { ModelsModule } from './models/models.module';
import { ProxyModule } from './proxy/proxy.module';
import { UsageModule } from './usage/usage.module';
import { AdminModule } from './admin/admin.module';
import { HealthMonitorModule } from './health-monitor/health-monitor.module';
import { PlansModule } from './plans/plans.module';
import { AiCacheModule } from './ai-cache/ai-cache.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { ProtocolModule } from './protocol/protocol.module';
import { SettingsModule } from './settings/settings.module';
import { ProjectsModule } from './projects/projects.module';
import { NotificationsModule } from './notifications/notifications.module';
import { InvitesModule } from './invites/invites.module';
import { PaymentsModule } from './payments/payments.module';
import { WorkspacesModule } from './workspaces/workspaces.module';
import { CaptchaModule } from './captcha/captcha.module';
import { AgreementsModule } from './agreements/agreements.module';
import { DevelopersModule } from './developers/developers.module';
import { CheckinModule } from './checkin/checkin.module';
import { ModelIntelModule } from './model-intel/model-intel.module';
import { HealthController } from './health.controller';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: config.get<number>('THROTTLE_TTL_MS', 60000),
          limit: config.get<number>('THROTTLE_LIMIT', 120),
        },
      ],
    }),
    PrismaModule,
    SettingsModule,
    CaptchaModule,
    AgreementsModule,
    AuthModule,
    UsersModule,
    ApiKeysModule,
    ProvidersModule,
    ModelsModule,
    ProxyModule,
    UsageModule,
    AdminModule,
    HealthMonitorModule,
    PlansModule,
    AiCacheModule,
    AnalyticsModule,
    ProtocolModule,
    ProjectsModule,
    NotificationsModule,
    InvitesModule,
    PaymentsModule,
    WorkspacesModule,
    DevelopersModule,
    CheckinModule,
    ModelIntelModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}