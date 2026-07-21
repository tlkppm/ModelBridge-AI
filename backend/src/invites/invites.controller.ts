import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Role, Status } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { InvitesService } from './invites.service';

class CreateInviteDto {
  @ApiPropertyOptional({ description: '自定义码，不填则自动生成' })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;

  @ApiPropertyOptional({ description: '最大使用次数，0=不限' })
  @IsOptional()
  @IsInt()
  @Min(0)
  maxUses?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

class SetInviteStatusDto {
  @IsEnum(Status)
  status!: Status;
}

@ApiTags('admin-invites')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/invites')
export class InvitesController {
  constructor(private readonly invites: InvitesService) {}

  @Get()
  @ApiOperation({ summary: '邀请码列表' })
  list(
    @Query('page') page = '1',
    @Query('pageSize') pageSize = '20',
  ) {
    return this.invites.list(Number(page) || 1, Number(pageSize) || 20);
  }

  @Post()
  @ApiOperation({ summary: '创建邀请码' })
  create(
    @Body() dto: CreateInviteDto,
    @CurrentUser('id') adminId: string,
  ) {
    return this.invites.create({ ...dto, createdBy: adminId });
  }

  @Patch(':id/status')
  @ApiOperation({ summary: '启用/停用邀请码' })
  setStatus(@Param('id') id: string, @Body() dto: SetInviteStatusDto) {
    return this.invites.setStatus(id, dto.status);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除邀请码' })
  remove(@Param('id') id: string) {
    return this.invites.remove(id);
  }
}