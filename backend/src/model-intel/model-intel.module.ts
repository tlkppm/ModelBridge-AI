import { Module } from '@nestjs/common';
import { ModelIntelService } from './model-intel.service';
import { ModelIntelController } from './model-intel.controller';
import { ModelIntelAdminController } from './model-intel-admin.controller';

@Module({
  controllers: [ModelIntelController, ModelIntelAdminController],
  providers: [ModelIntelService],
  exports: [ModelIntelService],
})
export class ModelIntelModule {}