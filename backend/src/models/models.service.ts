import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import axios from 'axios';
import { PrismaService } from '../prisma/prisma.service';
import {
  brandLabel,
  brandLogoUrl,
  detectBrand,
  withBrandMeta,
} from '../common/brand';

export interface CreateModelDto {
  providerId: string;
  name: string;
  displayName: string;
  brand?: string;
  protocol?: string;
  roleLabel?: string;
  showPrompt?: boolean;
  inputPrice?: number;
  outputPrice?: number;
  imagePrice?: number;
  audioPrice?: number;
  price?: number;
  maxTokens?: number;
  enabled?: boolean;
  description?: string;
  failoverGroup?: string;
  capabilities?: {
    textSupport?: boolean;
    visionSupport?: boolean;
    imageGeneration?: boolean;
    audioInput?: boolean;
    audioOutput?: boolean;
    embedding?: boolean;
    functionCalling?: boolean;
    streaming?: boolean;
    toolsSupport?: boolean;
    jsonMode?: boolean;
  };
}

export interface ImportModelItem {
  name: string;
  displayName?: string;
  brand?: string;
  inputPrice?: number;
  outputPrice?: number;
  maxTokens?: number;
  description?: string;
  enabled?: boolean;
}

@Injectable()
export class ModelsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 公开模型市场：所有 enabled=true 的模型
   * 不再强制渠道 ACTIVE（避免后台新增后“市场不同步”的困惑；调用时仍校验渠道）
   */
  async listPublic() {
    const rows = await this.prisma.model.findMany({
      where: { enabled: true },
      select: {
        id: true,
        name: true,
        displayName: true,
        brand: true,
        protocol: true,
        roleLabel: true,
        showPrompt: true,
        inputPrice: true,
        outputPrice: true,
        imagePrice: true,
        audioPrice: true,
        price: true,
        maxTokens: true,
        description: true,
        enabled: true,
        provider: {
          select: {
            id: true,
            name: true,
            brand: true,
            status: true,
          },
        },
        capabilities: true,
        systemPrompt: {
          select: {
            title: true,
            prompt: true,
            enabled: true,
            allowOverride: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return rows.map((m) => {
      const brand =
        m.brand ||
        m.provider?.brand ||
        detectBrand(m.name, m.displayName, m.provider?.name);
      const caps = m.capabilities;
      const labels: string[] = [];
      if (caps?.textSupport !== false) labels.push('Text');
      if (caps?.visionSupport) labels.push('Vision');
      if (caps?.imageGeneration) labels.push('Image');
      if (caps?.functionCalling) labels.push('Tools');
      if (caps?.embedding) labels.push('Embedding');
      if (caps?.streaming !== false) labels.push('Stream');
      return {
        ...m,
        brand,
        logoUrl: brandLogoUrl(brand),
        brandLabel: brandLabel(brand),
        capabilityLabels: labels,
        role:
          m.roleLabel ||
          (m.systemPrompt?.enabled ? m.systemPrompt.title : '') ||
          '',
        systemPromptPreview:
          m.showPrompt && m.systemPrompt?.enabled
            ? m.systemPrompt.prompt
            : undefined,
        provider: m.provider
          ? {
              ...m.provider,
              brand:
                m.provider.brand || detectBrand(m.provider.name),
              logoUrl: brandLogoUrl(
                m.provider.brand || detectBrand(m.provider.name),
              ),
              brandLabel: brandLabel(
                m.provider.brand || detectBrand(m.provider.name),
              ),
            }
          : undefined,
      };
    });
  }

  async listAdmin() {
    const rows = await this.prisma.model.findMany({
      include: {
        provider: {
          select: {
            id: true,
            name: true,
            status: true,
            priority: true,
            brand: true,
          },
        },
        capabilities: true,
        systemPrompt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((m) => {
      const brand =
        m.brand ||
        m.provider?.brand ||
        detectBrand(m.name, m.displayName, m.provider?.name);
      return withBrandMeta(
        {
          ...m,
          brand,
          provider: m.provider
            ? withBrandMeta(m.provider as Record<string, unknown>)
            : m.provider,
        } as Record<string, unknown>,
        brand,
      );
    });
  }

  async create(dto: CreateModelDto) {
    const provider = await this.prisma.provider.findUnique({
      where: { id: dto.providerId },
    });
    if (!provider) throw new BadRequestException('渠道不存在');

    const brand =
      dto.brand ||
      provider.brand ||
      detectBrand(dto.name, dto.displayName, provider.name);
    const output = dto.outputPrice ?? dto.price ?? 0;

    const created = await this.prisma.model.create({
      data: {
        providerId: dto.providerId,
        name: dto.name.trim(),
        displayName: dto.displayName.trim(),
        brand,
        protocol: dto.protocol || 'openai_compatible',
        roleLabel: dto.roleLabel || '',
        showPrompt: dto.showPrompt ?? false,
        inputPrice: dto.inputPrice ?? 0,
        outputPrice: output,
        imagePrice: dto.imagePrice ?? 0,
        audioPrice: dto.audioPrice ?? 0,
        price: output,
        maxTokens: dto.maxTokens ?? 4096,
        enabled: dto.enabled ?? true,
        description: dto.description ?? '',
        failoverGroup: dto.failoverGroup ?? '',
        capabilities: {
          create: {
            textSupport: dto.capabilities?.textSupport ?? true,
            visionSupport: dto.capabilities?.visionSupport ?? false,
            imageGeneration: dto.capabilities?.imageGeneration ?? false,
            audioInput: dto.capabilities?.audioInput ?? false,
            audioOutput: dto.capabilities?.audioOutput ?? false,
            embedding: dto.capabilities?.embedding ?? false,
            functionCalling: dto.capabilities?.functionCalling ?? true,
            streaming: dto.capabilities?.streaming ?? true,
            toolsSupport: dto.capabilities?.toolsSupport ?? true,
            jsonMode: dto.capabilities?.jsonMode ?? true,
          },
        },
      },
      include: { capabilities: true },
    });
    return created;
  }

  async update(id: string, dto: Partial<CreateModelDto>) {
    await this.ensure(id);
    const output = dto.outputPrice ?? dto.price;
    const brand =
      dto.brand !== undefined
        ? dto.brand
        : dto.name || dto.displayName
          ? detectBrand(dto.name, dto.displayName)
          : undefined;
    return this.prisma.model.update({
      where: { id },
      data: {
        providerId: dto.providerId,
        name: dto.name?.trim(),
        displayName: dto.displayName?.trim(),
        brand,
        protocol: dto.protocol,
        roleLabel: dto.roleLabel,
        showPrompt: dto.showPrompt,
        inputPrice: dto.inputPrice,
        outputPrice: output,
        imagePrice: dto.imagePrice,
        audioPrice: dto.audioPrice,
        price: output,
        maxTokens: dto.maxTokens,
        enabled: dto.enabled,
        description: dto.description,
        failoverGroup: dto.failoverGroup,
      },
    });
  }

  async remove(id: string) {
    await this.ensure(id);
    await this.prisma.model.delete({ where: { id } });
    return { success: true };
  }

  /**
   * 从上游 OpenAI Compatible GET /models 拉取模型列表
   */
  async fetchUpstreamModels(providerId: string) {
    const provider = await this.prisma.provider.findUnique({
      where: { id: providerId },
    });
    if (!provider) throw new NotFoundException('渠道不存在');

    const base = provider.baseUrl.replace(/\/$/, '');
    const url = `${base}/models`;
    try {
      const res = await axios.get(url, {
        headers: { Authorization: `Bearer ${provider.apiKey}` },
        timeout: 20000,
        validateStatus: () => true,
      });
      if (res.status < 200 || res.status >= 300) {
        throw new BadRequestException(
          `上游返回 HTTP ${res.status}：${JSON.stringify(res.data).slice(0, 200)}`,
        );
      }

      const raw = res.data?.data || res.data?.models || res.data || [];
      const list = Array.isArray(raw) ? raw : [];
      const existing = await this.prisma.model.findMany({
        where: { providerId },
        select: { name: true },
      });
      const existingSet = new Set(existing.map((x) => x.name));

      return list
        .map((item: Record<string, unknown>) => {
          const name = String(item.id || item.name || '').trim();
          if (!name) return null;
          const brand =
            provider.brand || detectBrand(name, provider.name, base);
          return {
            name,
            displayName: name,
            brand,
            logoUrl: brandLogoUrl(brand),
            brandLabel: brandLabel(brand),
            owned: item.owned_by ? String(item.owned_by) : '',
            alreadyAdded: existingSet.has(name),
          };
        })
        .filter(Boolean);
    } catch (e) {
      if (e instanceof BadRequestException) throw e;
      const msg = e instanceof Error ? e.message : String(e);
      throw new BadRequestException(`读取上游模型失败：${msg}`);
    }
  }

  /**
   * 批量导入上游模型到本地（启用后立刻出现在模型市场）
   */
  async importModels(providerId: string, items: ImportModelItem[]) {
    const provider = await this.prisma.provider.findUnique({
      where: { id: providerId },
    });
    if (!provider) throw new NotFoundException('渠道不存在');
    if (!items?.length) throw new BadRequestException('请选择要导入的模型');

    let created = 0;
    let updated = 0;
    const results: Array<{ name: string; action: string }> = [];

    for (const item of items) {
      const name = item.name?.trim();
      if (!name) continue;
      const displayName = (item.displayName || name).trim();
      const brand =
        item.brand ||
        provider.brand ||
        detectBrand(name, displayName, provider.name);
      const output = item.outputPrice ?? 0;
      const existing = await this.prisma.model.findUnique({ where: { name } });

      if (existing) {
        await this.prisma.model.update({
          where: { id: existing.id },
          data: {
            providerId,
            displayName,
            brand,
            enabled: item.enabled ?? true,
            description: item.description ?? existing.description,
            inputPrice: item.inputPrice ?? existing.inputPrice,
            outputPrice: item.outputPrice ?? existing.outputPrice,
            maxTokens: item.maxTokens ?? existing.maxTokens,
          },
        });
        updated += 1;
        results.push({ name, action: 'updated' });
      } else {
        await this.prisma.model.create({
          data: {
            providerId,
            name,
            displayName,
            brand,
            inputPrice: item.inputPrice ?? 0,
            outputPrice: output,
            price: output,
            maxTokens: item.maxTokens ?? 4096,
            enabled: item.enabled ?? true,
            description: item.description ?? '',
          },
        });
        created += 1;
        results.push({ name, action: 'created' });
      }
    }

    return { created, updated, total: created + updated, results };
  }

  private async ensure(id: string) {
    const m = await this.prisma.model.findUnique({ where: { id } });
    if (!m) throw new NotFoundException('模型不存在');
    return m;
  }
}