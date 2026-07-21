import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Status } from '@prisma/client';
import { ProjectsService } from './projects.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('projects')
@ApiBearerAuth()
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  @ApiOperation({ summary: '我的项目' })
  list(@CurrentUser('id') userId: string) {
    return this.projects.list(userId);
  }

  @Post()
  @ApiOperation({ summary: '创建项目' })
  create(
    @CurrentUser('id') userId: string,
    @Body() body: { name?: string; description?: string },
  ) {
    return this.projects.create(userId, body.name || '我的 AI 应用', body.description);
  }

  @Patch(':id')
  @ApiOperation({ summary: '更新项目' })
  update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() body: { name?: string; description?: string; status?: Status },
  ) {
    return this.projects.update(userId, id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除项目' })
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.projects.remove(userId, id);
  }

  @Post(':id/keys')
  @ApiOperation({ summary: '绑定 API Key 到项目' })
  bindKey(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() body: { apiKeyId: string },
  ) {
    return this.projects.bindKey(userId, id, body.apiKeyId);
  }
}