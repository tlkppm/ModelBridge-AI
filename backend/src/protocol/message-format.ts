/**
 * 统一消息格式 + 各协议互转
 */

export type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image'; url?: string; base64?: string; mediaType?: string }
  | { type: 'image_url'; image_url: { url: string; detail?: string } }
  | { type: 'file'; url?: string; name?: string; text?: string };

export interface UnifiedMessage {
  role: string;
  content: string | ContentPart[];
  name?: string;
  tool_calls?: unknown;
  tool_call_id?: string;
}

export function normalizeMessages(
  messages: Array<{ role: string; content: unknown; [k: string]: unknown }>,
): UnifiedMessage[] {
  return (messages || []).map((m) => {
    const content = m.content;
    if (typeof content === 'string') {
      return {
        role: m.role,
        content,
        name: typeof m.name === 'string' ? m.name : undefined,
        tool_calls: m.tool_calls,
        tool_call_id: typeof m.tool_call_id === 'string' ? m.tool_call_id : undefined,
      };
    }
    if (Array.isArray(content)) {
      const parts: ContentPart[] = content.map((p: any) => {
        if (p?.type === 'text') return { type: 'text', text: String(p.text || '') };
        if (p?.type === 'image_url') {
          return {
            type: 'image_url',
            image_url: {
              url: String(p.image_url?.url || p.url || ''),
              detail: p.image_url?.detail,
            },
          };
        }
        if (p?.type === 'image') {
          return {
            type: 'image',
            url: p.url,
            base64: p.base64 || p.source?.data,
            mediaType: p.mediaType || p.source?.media_type,
          };
        }
        if (p?.type === 'file') {
          return {
            type: 'file',
            url: p.url,
            name: p.name || p.filename,
            text: p.text,
          };
        }
        return { type: 'text', text: JSON.stringify(p) };
      });
      return {
        role: m.role,
        content: parts,
        name: typeof m.name === 'string' ? m.name : undefined,
        tool_calls: m.tool_calls,
        tool_call_id: typeof m.tool_call_id === 'string' ? m.tool_call_id : undefined,
      };
    }
    return { role: m.role, content: JSON.stringify(content ?? '') };
  });
}

/** OpenAI chat.completions 格式 */
export function toOpenAiMessages(messages: UnifiedMessage[]) {
  return messages.map((m) => {
    if (typeof m.content === 'string') {
      return {
        role: m.role,
        content: m.content,
        ...(m.name ? { name: m.name } : {}),
        ...(m.tool_calls ? { tool_calls: m.tool_calls } : {}),
        ...(m.tool_call_id ? { tool_call_id: m.tool_call_id } : {}),
      };
    }
    const content = m.content.map((p) => {
      if (p.type === 'text') return { type: 'text', text: p.text };
      if (p.type === 'image_url') return { type: 'image_url', image_url: p.image_url };
      if (p.type === 'image') {
        const url =
          p.url ||
          (p.base64
            ? `data:${p.mediaType || 'image/png'};base64,${p.base64}`
            : '');
        return { type: 'image_url', image_url: { url } };
      }
      if (p.type === 'file' && p.text) {
        return { type: 'text', text: `[file:${p.name || 'attachment'}]\n${p.text}` };
      }
      return { type: 'text', text: '' };
    });
    return {
      role: m.role,
      content,
      ...(m.name ? { name: m.name } : {}),
      ...(m.tool_calls ? { tool_calls: m.tool_calls } : {}),
      ...(m.tool_call_id ? { tool_call_id: m.tool_call_id } : {}),
    };
  });
}

/** Anthropic /v1/messages 格式 */
export function toAnthropicPayload(params: {
  model: string;
  messages: UnifiedMessage[];
  system?: string;
  max_tokens?: number;
  temperature?: number;
  stream?: boolean;
  tools?: unknown;
}) {
  const systemParts: string[] = [];
  if (params.system) systemParts.push(params.system);

  const msgs = params.messages
    .filter((m) => {
      if (m.role === 'system') {
        const text =
          typeof m.content === 'string'
            ? m.content
            : m.content
                .filter((p) => p.type === 'text')
                .map((p) => (p as { text: string }).text)
                .join('\n');
        if (text) systemParts.push(text);
        return false;
      }
      return true;
    })
    .map((m) => {
      if (typeof m.content === 'string') {
        return { role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content };
      }
      const content = m.content.map((p) => {
        if (p.type === 'text') return { type: 'text', text: p.text };
        if (p.type === 'image' || p.type === 'image_url') {
          const url =
            p.type === 'image_url'
              ? p.image_url.url
              : p.url ||
                (p.base64
                  ? `data:${p.mediaType || 'image/png'};base64,${p.base64}`
                  : '');
          if (url.startsWith('data:')) {
            const match = url.match(/^data:([^;]+);base64,(.+)$/);
            if (match) {
              return {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: match[1],
                  data: match[2],
                },
              };
            }
          }
          return {
            type: 'image',
            source: { type: 'url', url },
          };
        }
        if (p.type === 'file' && p.text) {
          return { type: 'text', text: `[file:${p.name || 'attachment'}]\n${p.text}` };
        }
        return { type: 'text', text: '' };
      });
      return {
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content,
      };
    });

  return {
    model: params.model,
    max_tokens: params.max_tokens || 4096,
    temperature: params.temperature,
    stream: params.stream,
    system: systemParts.join('\n\n') || undefined,
    messages: msgs,
    ...(params.tools ? { tools: params.tools } : {}),
  };
}

/** Gemini generateContent 格式 */
export function toGeminiPayload(params: {
  messages: UnifiedMessage[];
  system?: string;
  temperature?: number;
  max_tokens?: number;
  tools?: unknown;
}) {
  const contents = params.messages
    .filter((m) => m.role !== 'system')
    .map((m) => {
      const role = m.role === 'assistant' ? 'model' : 'user';
      if (typeof m.content === 'string') {
        return { role, parts: [{ text: m.content }] };
      }
      const parts = m.content.map((p) => {
        if (p.type === 'text') return { text: p.text };
        if (p.type === 'image_url' || p.type === 'image') {
          const url =
            p.type === 'image_url'
              ? p.image_url.url
              : p.url ||
                (p.base64
                  ? `data:${p.mediaType || 'image/png'};base64,${p.base64}`
                  : '');
          if (url.startsWith('data:')) {
            const match = url.match(/^data:([^;]+);base64,(.+)$/);
            if (match) {
              return {
                inline_data: { mime_type: match[1], data: match[2] },
              };
            }
          }
          return { text: `[image] ${url}` };
        }
        if (p.type === 'file' && p.text) {
          return { text: `[file:${p.name || 'attachment'}]\n${p.text}` };
        }
        return { text: '' };
      });
      return { role, parts };
    });

  const systemInstruction = params.system
    ? { parts: [{ text: params.system }] }
    : undefined;

  return {
    contents,
    systemInstruction,
    generationConfig: {
      temperature: params.temperature,
      maxOutputTokens: params.max_tokens,
    },
    ...(params.tools ? { tools: params.tools } : {}),
  };
}

export function extractSystemFromMessages(messages: UnifiedMessage[]): {
  system: string;
  rest: UnifiedMessage[];
} {
  const systems: string[] = [];
  const rest: UnifiedMessage[] = [];
  for (const m of messages) {
    if (m.role === 'system') {
      if (typeof m.content === 'string') systems.push(m.content);
      else {
        systems.push(
          m.content
            .filter((p) => p.type === 'text')
            .map((p) => (p as { text: string }).text)
            .join('\n'),
        );
      }
    } else {
      rest.push(m);
    }
  }
  return { system: systems.filter(Boolean).join('\n\n'), rest };
}

export function hasVisionInput(messages: UnifiedMessage[]): boolean {
  return messages.some((m) => {
    if (typeof m.content === 'string') return false;
    return m.content.some(
      (p) => p.type === 'image' || p.type === 'image_url',
    );
  });
}