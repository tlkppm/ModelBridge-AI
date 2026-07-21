import { Module } from '@nestjs/common';
import {
  DevelopersAdminController,
  DevelopersController,
} from './developers.controller';
import { DevelopersService } from './developers.service';

@Module({
  controllers: [DevelopersController, DevelopersAdminController],
  providers: [DevelopersService],
  exports: [DevelopersService],
})
export class DevelopersModule {}