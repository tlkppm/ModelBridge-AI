import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { UsersModule } from '../users/users.module';
import { UsageModule } from '../usage/usage.module';

@Module({
  imports: [UsersModule, UsageModule],
  controllers: [AdminController],
})
export class AdminModule {}