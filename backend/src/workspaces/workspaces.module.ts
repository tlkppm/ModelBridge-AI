import { Module } from '@nestjs/common';
import {
  AdminWorkspacesController,
  WorkspacesController,
} from './workspaces.controller';
import { WorkspacesService } from './workspaces.service';

// 席位 checkout 内联 Stripe/mock，不依赖 PaymentsService
@Module({
  controllers: [WorkspacesController, AdminWorkspacesController],
  providers: [WorkspacesService],
  exports: [WorkspacesService],
})
export class WorkspacesModule {}