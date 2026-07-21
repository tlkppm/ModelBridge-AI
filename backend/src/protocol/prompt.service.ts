import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UnifiedMessage } from './message-format';

@Injectable()
export class PromptService {
  constructor(private readonly prisma: PrismaService) {}

  /** 平台全局规则（可从 SystemSetting 覆盖） */
  async getGlobalPrompt(): Promise<string> {
    const row = await this.prisma.systemSetting.findUnique({
      where: { key: 'global_system_prompt' },
    });
    return row?.value || '';
  }

  async getModelPrompt(modelId: string) {
    return this.prisma.modelSystemPrompt.findUnique({ where: { modelId } });
  }

  /**
   * 注入优先级：
   * 1. 平台全局
   * 2. 模型角色
   * 3. 用户 system（allowOverride=true 时）
   */
  async injectSystemMessages(
    modelId: string,
    messages: UnifiedMessage[],
  ): Promise<{ messages: UnifiedMessage[]; meta: Record<string, unknown> }> {
    const [globalPrompt, modelPrompt] = await Promise.all([
      this.getGlobalPrompt(),
      this.getModelPrompt(modelId),
    ]);

    const allowOverride = modelPrompt?.allowOverride !== false;
    const modelText =
      modelPrompt?.enabled && modelPrompt.prompt ? modelPrompt.prompt : '';

    const userSystems: string[] = [];
    const rest: UnifiedMessage[] = [];
    for (const m of messages) {
      if (m.role === 'system') {
        const text =
          typeof m.content === 'string'
            ? m.content
            : m.content
                .filter((p) => p.type === 'text')
                .map((p) => (p as { text: string }).text)
                .join('\n');
        if (text) userSystems.push(text);
      } else {
        rest.push(m);
      }
    }

    const parts = [
      globalPrompt.trim(),
      modelText.trim(),
      allowOverride ? userSystems.join('\n\n').trim() : '',
    ].filter(Boolean);

    const finalSystem = parts.join('\n\n');
    const out: UnifiedMessage[] = finalSystem
      ? [{ role: 'system', content: finalSystem }, ...rest]
      : rest;

    return {
      messages: out,
      meta: {
        global: Boolean(globalPrompt.trim()),
        modelPrompt: Boolean(modelText),
        userSystem: allowOverride && userSystems.length > 0,
        allowOverride,
        version: modelPrompt?.version || 0,
      },
    };
  }

  async upsertModelPrompt(params: {
    modelId: string;
    prompt: string;
    title?: string;
    enabled?: boolean;
    priority?: number;
    allowOverride?: boolean;
    note?: string;
  }) {
    const model = await this.prisma.model.findUnique({
      where: { id: params.modelId },
    });
    if (!model) throw new NotFoundException('模型不存在');

    const existing = await this.prisma.modelSystemPrompt.findUnique({
      where: { modelId: params.modelId },
    });
    const nextVersion = (existing?.version || 0) + 1;

    await this.prisma.modelPromptVersion.create({
      data: {
        modelId: params.modelId,
        prompt: params.prompt,
        title: params.title || existing?.title || '',
        version: nextVersion,
        note: params.note || '',
      },
    });

    const row = await this.prisma.modelSystemPrompt.upsert({
      where: { modelId: params.modelId },
      create: {
        modelId: params.modelId,
        prompt: params.prompt,
        title: params.title || '',
        enabled: params.enabled ?? true,
        priority: params.priority ?? 100,
        allowOverride: params.allowOverride ?? true,
        version: nextVersion,
      },
      update: {
        prompt: params.prompt,
        title: params.title ?? existing?.title,
        enabled: params.enabled ?? existing?.enabled,
        priority: params.priority ?? existing?.priority,
        allowOverride: params.allowOverride ?? existing?.allowOverride,
        version: nextVersion,
      },
    });

    if (params.title !== undefined) {
      await this.prisma.model.update({
        where: { id: params.modelId },
        data: { roleLabel: params.title },
      });
    }

    return row;
  }

  async listVersions(modelId: string) {
    return this.prisma.modelPromptVersion.findMany({
      where: { modelId },
      orderBy: { version: 'desc' },
      take: 50,
    });
  }

  async restoreVersion(modelId: string, version: number) {
    const ver = await this.prisma.modelPromptVersion.findUnique({
      where: { modelId_version: { modelId, version } },
    });
    if (!ver) throw new NotFoundException('版本不存在');
    return this.upsertModelPrompt({
      modelId,
      prompt: ver.prompt,
      title: ver.title,
      note: `restore v${version}`,
    });
  }

  /** 预览最终注入结果（不落库） */
  async preview(modelId: string, userMessages: UnifiedMessage[]) {
    return this.injectSystemMessages(modelId, userMessages);
  }
}