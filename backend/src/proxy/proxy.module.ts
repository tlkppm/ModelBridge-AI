import { Module, forwardRef } from '@nestjs/common';
import { ProxyController } from './proxy.controller';
import { ProxyService } from './proxy.service';
import { ApiKeysModule } from '../api-keys/api-keys.module';
import { ProvidersModule } from '../providers/providers.module';
import { PlansModule } from '../plans/plans.module';
import { AiCacheModule } from '../ai-cache/ai-cache.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { ProtocolModule } from '../protocol/protocol.module';

@Module({
  imports: [
    ApiKeysModule,
    ProvidersModule,
    PlansModule,
    AiCacheModule,
    AnalyticsModule,
    forwardRef(() => ProtocolModule),
  ],
  controllers: [ProxyController],
  providers: [ProxyService],
  exports: [ProxyService],
})
export class ProxyModule {}