import { Module, forwardRef } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ProvidersModule } from '../providers/providers.module';
import { ProxyModule } from '../proxy/proxy.module';
import { ProtocolService } from './protocol.service';
import { PromptService } from './prompt.service';
import { CapabilitiesService } from './capabilities.service';
import {
  AdminProtocolController,
  ProtocolController,
} from './protocol.controller';

@Module({
  imports: [PrismaModule, ProvidersModule, forwardRef(() => ProxyModule)],
  controllers: [ProtocolController, AdminProtocolController],
  providers: [ProtocolService, PromptService, CapabilitiesService],
  exports: [ProtocolService, PromptService, CapabilitiesService],
})
export class ProtocolModule {}