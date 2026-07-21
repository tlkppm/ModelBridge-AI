import { Module } from '@nestjs/common';
import { CheckinService } from './checkin.service';
import { CheckinController } from './checkin.controller';
import { CheckinAdminController } from './checkin-admin.controller';

@Module({
  controllers: [CheckinController, CheckinAdminController],
  providers: [CheckinService],
  exports: [CheckinService],
})
export class CheckinModule {}