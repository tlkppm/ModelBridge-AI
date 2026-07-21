import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { SettingsService } from './settings.service';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('settings')
@Controller()
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Public()
  @Get('public/brand')
  @ApiOperation({ summary: '公开站点/登录品牌配置' })
  brand() {
    return this.settings.publicBrand();
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Get('admin/settings')
  @ApiOperation({ summary: '系统设置列表' })
  list(@Query('group') group?: string) {
    return this.settings.listAdmin(group);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Post('admin/settings')
  @ApiOperation({ summary: '批量更新系统设置' })
  save(
    @CurrentUser('id') adminId: string,
    @Body()
    body: {
      items: Array<{
        key: string;
        value: string;
        type?: string;
        description?: string;
        group?: string;
      }>;
    },
  ) {
    return this.settings.upsertMany(adminId, body.items || []);
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Get('admin/settings/logs')
  @ApiOperation({ summary: '设置变更日志' })
  logs(@Query('limit') limit?: string) {
    return this.settings.logs(limit ? Number(limit) : 50);
  }
}