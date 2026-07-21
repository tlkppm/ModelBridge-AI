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
import { Role } from '@prisma/client';
import { WorkspacesService } from './workspaces.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

@ApiTags('workspaces')
@ApiBearerAuth()
@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  @Get('me')
  @ApiOperation({ summary: '我的工作空间 memberships' })
  listMine(@CurrentUser('id') userId: string) {
    return this.workspaces.listMine(userId);
  }

  @Post()
  @ApiOperation({ summary: '创建工作空间' })
  create(
    @CurrentUser('id') userId: string,
    @Body()
    body: {
      name?: string;
      avatar?: string;
      description?: string;
      planId?: string;
      timezone?: string;
      defaultModelId?: string;
    },
  ) {
    return this.workspaces.create(userId, body || {});
  }

  @Post('invites/:token/accept')
  @ApiOperation({ summary: '接受工作空间邀请' })
  acceptInvite(
    @CurrentUser('id') userId: string,
    @Param('token') token: string,
  ) {
    return this.workspaces.acceptInvite(token, userId);
  }

  @Get(':id')
  @ApiOperation({ summary: '工作空间详情（含席位使用）' })
  getOne(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.workspaces.getDetail(id, userId);
  }

  @Patch(':id')
  @ApiOperation({ summary: '更新工作空间设置' })
  update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      avatar?: string;
      description?: string;
      timezone?: string;
      defaultModelId?: string;
    },
  ) {
    return this.workspaces.update(id, userId, body || {});
  }

  @Post(':id/export')
  @ApiOperation({ summary: '导出工作空间 JSON（OWNER）' })
  export(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.workspaces.exportWorkspace(id, userId);
  }

  @Delete(':id')
  @ApiOperation({ summary: '软删除工作空间（OWNER）' })
  remove(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() body?: { confirm?: boolean | string },
  ) {
    return this.workspaces.softDelete(id, userId, body);
  }

  @Get(':id/members')
  @ApiOperation({ summary: '成员列表' })
  listMembers(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.workspaces.listMembers(id, userId);
  }

  @Patch(':id/members/:memberId')
  @ApiOperation({ summary: '更新成员角色/状态' })
  updateMember(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @Body() body: { role?: string; status?: string },
  ) {
    return this.workspaces.updateMember(id, userId, memberId, body || {});
  }

  @Delete(':id/members/:memberId')
  @ApiOperation({ summary: '移除成员' })
  removeMember(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Param('memberId') memberId: string,
  ) {
    return this.workspaces.removeMember(id, userId, memberId);
  }

  @Post(':id/invites')
  @ApiOperation({ summary: '创建邀请链接' })
  createInvite(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body()
    body: { email?: string; maxUses?: number; expiresInDays?: number },
  ) {
    return this.workspaces.createInvite(id, userId, body || {});
  }

  @Get(':id/invites')
  @ApiOperation({ summary: '邀请列表（OWNER/ADMIN）' })
  listInvites(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.workspaces.listInvites(id, userId);
  }

  @Post(':id/seats/checkout')
  @ApiOperation({ summary: '席位加购 Checkout（mock 可直接加席）' })
  seatsCheckout(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() body: { addSeats?: number },
  ) {
    return this.workspaces.seatsCheckout(id, userId, body || {});
  }

  @Get(':id/usage/stats')
  @ApiOperation({ summary: '近 30 天用量统计' })
  usageStats(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.workspaces.usageStats(id, userId);
  }
}

@ApiTags('admin-workspaces')
@ApiBearerAuth()
@Controller('admin/workspaces')
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
export class AdminWorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  @Get()
  @ApiOperation({ summary: '管理端：工作空间列表' })
  list(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('includeDeleted') includeDeleted?: string,
  ) {
    return this.workspaces.adminList(
      page ? Number(page) : 1,
      pageSize ? Number(pageSize) : 20,
      includeDeleted === '1' || includeDeleted === 'true',
    );
  }

  @Post(':id/restore')
  @ApiOperation({ summary: '管理端：恢复软删除工作空间' })
  restore(@Param('id') id: string) {
    return this.workspaces.adminRestore(id);
  }
}