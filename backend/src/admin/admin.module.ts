import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { UsersModule } from '../users/users.module';
import { UsageModule } from '../usage/usage.module';
import { PlansModule } from '../plans/plans.module';
import { QuotaAdminService } from './quota-admin.service';

@Module({
  imports: [UsersModule, UsageModule, PlansModule],
  controllers: [AdminController],
  providers: [QuotaAdminService],
  exports: [QuotaAdminService],
})
export class AdminModule {}