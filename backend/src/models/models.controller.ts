import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { Role } from '@prisma/client';
import { ModelsService } from './models.service';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { Public } from '../common/decorators/public.decorator';

class ModelDto {
  @ApiProperty()
  @IsUUID()
  providerId!: string;

  @ApiProperty({ example: 'deepseek-chat' })
  @IsString()
  @MinLength(1)
  name!: string;

  @ApiProperty({ example: 'DeepSeek Chat' })
  @IsString()
  displayName!: string;

  @ApiPropertyOptional({ description: '品牌：openai/anthropic/deepseek...' })
  @IsOptional()
  @IsString()
  brand?: string;

  @ApiPropertyOptional({
    description: '协议：openai/anthropic/gemini/azure/ollama/openai_compatible/custom',
    example: 'openai_compatible',
  })
  @IsOptional()
  @IsString()
  protocol?: string;

  @ApiPropertyOptional({ description: '角色摘要（用户侧展示）' })
  @IsOptional()
  @IsString()
  roleLabel?: string;

  @ApiPropertyOptional({ description: '是否展示完整 System Prompt' })
  @IsOptional()
  @IsBoolean()
  showPrompt?: boolean;

  @ApiPropertyOptional({ description: '输入价 $/1M tokens' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  inputPrice?: number;

  @ApiPropertyOptional({ description: '输出价 $/1M tokens' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  outputPrice?: number;

  @ApiPropertyOptional({ description: '图片价 $/张' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  imagePrice?: number;

  @ApiPropertyOptional({ description: '音频价 $/分钟' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  audioPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  maxTokens?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: '故障转移组，同组模型互为备用' })
  @IsOptional()
  @IsString()
  failoverGroup?: string;
}

class ImportItemDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  brand?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  inputPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  outputPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  maxTokens?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

class ImportModelsDto {
  @ApiProperty()
  @IsUUID()
  providerId!: string;

  @ApiProperty({ type: [ImportItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ImportItemDto)
  models!: ImportItemDto[];
}

@ApiTags('models')
@Controller('models')
export class ModelsController {
  constructor(private readonly models: ModelsService) {}

  @Public()
  @Get('public')
  @ApiOperation({ summary: '公开可用模型列表（模型市场）' })
  listPublic() {
    return this.models.listPublic();
  }

  @Get()
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '全部模型（管理员）' })
  listAdmin() {
    return this.models.listAdmin();
  }

  @Get('upstream/:providerId')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '读取上游渠道模型列表 GET /models' })
  fetchUpstream(@Param('providerId') providerId: string) {
    return this.models.fetchUpstreamModels(providerId);
  }

  @Post('import')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '批量导入上游模型到本地市场' })
  importModels(@Body() dto: ImportModelsDto) {
    return this.models.importModels(dto.providerId, dto.models);
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '创建模型' })
  create(@Body() dto: ModelDto) {
    return this.models.create(dto);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '更新模型' })
  update(@Param('id') id: string, @Body() dto: Partial<ModelDto>) {
    return this.models.update(id, dto);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: '删除模型' })
  remove(@Param('id') id: string) {
    return this.models.remove(id);
  }
}