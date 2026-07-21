import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface CapabilityInput {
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
}

const DEFAULT_CAPS: Required<CapabilityInput> = {
  textSupport: true,
  visionSupport: false,
  imageGeneration: false,
  audioInput: false,
  audioOutput: false,
  embedding: false,
  functionCalling: true,
  streaming: true,
  toolsSupport: true,
  jsonMode: true,
};

@Injectable()
export class CapabilitiesService {
  constructor(private readonly prisma: PrismaService) {}

  /** 布尔能力位（不带 labels，避免 map/labels 互相递归） */
  private flags(row?: CapabilityInput | null) {
    return {
      text: row?.textSupport ?? true,
      vision: row?.visionSupport ?? false,
      imageGeneration: row?.imageGeneration ?? false,
      audioInput: row?.audioInput ?? false,
      audioOutput: row?.audioOutput ?? false,
      embedding: row?.embedding ?? false,
      functionCalling: row?.functionCalling ?? true,
      streaming: row?.streaming ?? true,
      tools: row?.toolsSupport ?? true,
      jsonMode: row?.jsonMode ?? true,
    };
  }

  map(row?: CapabilityInput | null) {
    const f = this.flags(row);
    return { ...f, labels: this.labelsFromFlags(f) };
  }

  labels(row?: CapabilityInput | null) {
    return this.labelsFromFlags(this.flags(row));
  }

  private labelsFromFlags(m: {
    text: boolean;
    vision: boolean;
    imageGeneration: boolean;
    audioInput: boolean;
    audioOutput: boolean;
    embedding: boolean;
    functionCalling: boolean;
    streaming: boolean;
    tools: boolean;
    jsonMode: boolean;
  }) {
    const out: string[] = [];
    if (m.text) out.push('Text');
    if (m.vision) out.push('Vision');
    if (m.imageGeneration) out.push('Image Generation');
    if (m.audioInput) out.push('Audio In');
    if (m.audioOutput) out.push('Audio Out');
    if (m.embedding) out.push('Embedding');
    if (m.functionCalling) out.push('Function Calling');
    if (m.tools) out.push('Tools');
    if (m.streaming) out.push('Streaming');
    if (m.jsonMode) out.push('JSON Mode');
    return out;
  }

  async getOrDefault(modelId: string) {
    const row = await this.prisma.modelCapability.findUnique({
      where: { modelId },
    });
    return this.map(row);
  }

  async upsert(modelId: string, data: CapabilityInput) {
    const model = await this.prisma.model.findUnique({ where: { id: modelId } });
    if (!model) throw new NotFoundException('模型不存在');

    const row = await this.prisma.modelCapability.upsert({
      where: { modelId },
      create: {
        modelId,
        textSupport: data.textSupport ?? DEFAULT_CAPS.textSupport,
        visionSupport: data.visionSupport ?? DEFAULT_CAPS.visionSupport,
        imageGeneration: data.imageGeneration ?? DEFAULT_CAPS.imageGeneration,
        audioInput: data.audioInput ?? DEFAULT_CAPS.audioInput,
        audioOutput: data.audioOutput ?? DEFAULT_CAPS.audioOutput,
        embedding: data.embedding ?? DEFAULT_CAPS.embedding,
        functionCalling: data.functionCalling ?? DEFAULT_CAPS.functionCalling,
        streaming: data.streaming ?? DEFAULT_CAPS.streaming,
        toolsSupport: data.toolsSupport ?? DEFAULT_CAPS.toolsSupport,
        jsonMode: data.jsonMode ?? DEFAULT_CAPS.jsonMode,
      },
      update: {
        textSupport: data.textSupport,
        visionSupport: data.visionSupport,
        imageGeneration: data.imageGeneration,
        audioInput: data.audioInput,
        audioOutput: data.audioOutput,
        embedding: data.embedding,
        functionCalling: data.functionCalling,
        streaming: data.streaming,
        toolsSupport: data.toolsSupport,
        jsonMode: data.jsonMode,
      },
    });
    return this.map(row);
  }

  /** 按能力选模型 */
  async findByCapability(
    need: 'vision' | 'image_generation' | 'embedding' | 'audio_input',
  ) {
    const where =
      need === 'vision'
        ? { visionSupport: true }
        : need === 'image_generation'
          ? { imageGeneration: true }
          : need === 'embedding'
            ? { embedding: true }
            : { audioInput: true };

    return this.prisma.modelCapability.findMany({
      where,
      include: {
        model: {
          select: {
            id: true,
            name: true,
            displayName: true,
            enabled: true,
            protocol: true,
          },
        },
      },
      take: 20,
    });
  }
}