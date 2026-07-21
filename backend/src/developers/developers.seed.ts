export type SeedDoc = {
  slug: string;
  title: string;
  category: string;
  sort: number;
  content: string;
};

const BASE = 'https://api.modelbridge.ai/v1';

export const DEFAULT_API_DOCS: SeedDoc[] = [
  {
    slug: 'overview',
    title: '欢迎使用 ModelBridge API',
    category: 'overview',
    sort: 10,
    content: `# 欢迎使用 ModelBridge API

ModelBridge 提供 **OpenAI 兼容** 的统一 API，一处接入即可调用 GPT / Claude / Gemini / DeepSeek 等模型。

## 核心能力

- Chat Completions（含 Streaming）
- Function Calling / Tool Calls
- Vision（图片 URL / Base64）
- Image Generation
- Embeddings
- Audio / Files / Assistants（协议兼容）

## 迁移成本

只需把 OpenAI SDK 的 \`base_url\` 改为：

\`${BASE}\`

即可迁移现有代码。`,
  },
  {
    slug: 'quickstart',
    title: '快速开始',
    category: 'quickstart',
    sort: 20,
    content: `# 快速开始

## 4 步接入

1. **创建 API Key** — 在控制台或开发者中心生成密钥
2. **选择模型** — 查看模型列表，复制 \`model\` 名称
3. **发送请求** — 调用 \`POST /v1/chat/completions\`
4. **获取响应** — 同步 JSON 或 SSE 流式输出

## Python（OpenAI SDK）

\`\`\`python
from openai import OpenAI

client = OpenAI(
    api_key="YOUR_API_KEY",
    base_url="${BASE}"
)

resp = client.chat.completions.create(
    model="gpt-4o-mini",
    messages=[{"role": "user", "content": "你好"}]
)
print(resp.choices[0].message.content)
\`\`\`

## cURL

\`\`\`bash
curl ${BASE}/chat/completions \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "gpt-4o-mini",
    "messages": [{"role": "user", "content": "你好"}]
  }'
\`\`\``,
  },
  {
    slug: 'authentication',
    title: '认证与 Base URL',
    category: 'authentication',
    sort: 30,
    content: `# 认证与基础信息

## Base URL

\`${BASE}\`

本地开发可使用：\`http://localhost:3000/v1\`

## 认证方式

Bearer Token

\`\`\`http
Authorization: Bearer YOUR_API_KEY
\`\`\`

## 说明

- API Key 在「API Key 管理」创建
- 权限可设为 \`*\` 或 \`chat,embeddings,images\` 等
- 可配置 IP 白名单与过期时间`,
  },
  {
    slug: 'chat',
    title: 'Chat Completions',
    category: 'api',
    sort: 40,
    content: `# Chat Completions

兼容 OpenAI 协议。

## 接口

\`POST /v1/chat/completions\`

## 请求体

\`\`\`json
{
  "model": "gpt-4o-mini",
  "messages": [
    {"role": "user", "content": "你好"}
  ],
  "stream": false,
  "temperature": 0.7
}
\`\`\`

## 流式

设置 \`"stream": true\`，响应为 SSE（\`text/event-stream\`）。

## 返回

OpenAI 兼容格式：\`choices[].message.content\`、\`usage\` 等。

## 多语言示例

### Node.js

\`\`\`js
import OpenAI from "openai";
const client = new OpenAI({
  apiKey: process.env.MB_KEY,
  baseURL: "${BASE}",
});
const r = await client.chat.completions.create({
  model: "gpt-4o-mini",
  messages: [{ role: "user", content: "Hello" }],
});
\`\`\`

### Java

\`\`\`java
// 使用任意 OpenAI 兼容 HTTP 客户端
// POST ${BASE}/chat/completions
// Header: Authorization: Bearer YOUR_API_KEY
\`\`\`

### Go

\`\`\`go
// req, _ := http.NewRequest("POST", "${BASE}/chat/completions", body)
// req.Header.Set("Authorization", "Bearer YOUR_API_KEY")
\`\`\``,
  },
  {
    slug: 'streaming',
    title: 'Streaming（SSE）',
    category: 'api',
    sort: 50,
    content: `# Streaming

流式输出使用 **Server-Sent Events (SSE)**。

## 请求

\`\`\`json
{
  "model": "gpt-4o-mini",
  "messages": [{"role": "user", "content": "讲个笑话"}],
  "stream": true
}
\`\`\`

## cURL

\`\`\`bash
curl ${BASE}/chat/completions \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -N \\
  -d '{"model":"gpt-4o-mini","messages":[{"role":"user","content":"hi"}],"stream":true}'
\`\`\`

## Python

\`\`\`python
stream = client.chat.completions.create(
    model="gpt-4o-mini",
    messages=[{"role":"user","content":"hi"}],
    stream=True,
)
for chunk in stream:
    delta = chunk.choices[0].delta.content or ""
    print(delta, end="")
\`\`\`

## JavaScript

\`\`\`js
const stream = await client.chat.completions.create({
  model: "gpt-4o-mini",
  messages: [{ role: "user", content: "hi" }],
  stream: true,
});
for await (const chunk of stream) {
  process.stdout.write(chunk.choices[0]?.delta?.content || "");
}
\`\`\``,
  },
  {
    slug: 'vision',
    title: 'Vision API',
    category: 'api',
    sort: 60,
    content: `# Vision

支持图片 URL 与 Base64。

## 示例

\`\`\`json
{
  "model": "gpt-4o",
  "messages": [{
    "role": "user",
    "content": [
      {"type": "text", "text": "描述这张图"},
      {
        "type": "image_url",
        "image_url": {"url": "https://example.com/cat.png"}
      }
    ]
  }]
}
\`\`\`

## Base64

\`\`\`json
{
  "type": "image_url",
  "image_url": {
    "url": "data:image/png;base64,iVBORw0KGgo..."
  }
}
\`\`\`

请选择带 **Vision** 能力的模型。`,
  },
  {
    slug: 'images',
    title: 'Image Generation',
    category: 'api',
    sort: 70,
    content: `# Image Generation

## 接口

\`POST /v1/images/generations\`

## 参数

| 参数 | 说明 |
|------|------|
| prompt | 提示词 |
| model | 生图模型 |
| size | 如 1024x1024 |
| quality | standard / hd |

## 示例

\`\`\`json
{
  "model": "dall-e-3",
  "prompt": "一只在月球上的猫",
  "size": "1024x1024",
  "quality": "standard"
}
\`\`\`

## 返回

\`data[].url\` 或 \`data[].b64_json\`（取决于上游）。`,
  },
  {
    slug: 'embeddings',
    title: 'Embeddings',
    category: 'api',
    sort: 80,
    content: `# Embeddings

## 接口

\`POST /v1/embeddings\`

\`\`\`json
{
  "model": "text-embedding-3-small",
  "input": "ModelBridge AI"
}
\`\`\`

返回 OpenAI 兼容的 \`data[].embedding\` 向量。`,
  },
  {
    slug: 'tools',
    title: 'Function Calling / Tools',
    category: 'api',
    sort: 90,
    content: `# Function Calling / Tool Calls

在 Chat Completions 中传入 \`tools\` / \`functions\` 字段，兼容 OpenAI 协议。

\`\`\`json
{
  "model": "gpt-4o-mini",
  "messages": [{"role": "user", "content": "北京天气？"}],
  "tools": [{
    "type": "function",
    "function": {
      "name": "get_weather",
      "parameters": {
        "type": "object",
        "properties": {
          "city": {"type": "string"}
        }
      }
    }
  }]
}
\`\`\`

模型可能返回 \`tool_calls\`，你执行函数后以 \`role: tool\` 回传结果。`,
  },
  {
    slug: 'audio-files-assistants',
    title: 'Audio / Files / Assistants',
    category: 'api',
    sort: 100,
    content: `# 扩展协议

ModelBridge 目标兼容 OpenAI 生态中的：

- **Audio** — 语音输入 / 输出（按模型能力）
- **Files** — 文件上传与引用
- **Assistants** — Assistants API 风格工作流

实际可用性取决于上游渠道与模型能力标签。请在「模型列表」查看 \`Audio\` / 相关能力。`,
  },
  {
    slug: 'errors',
    title: '错误码',
    category: 'errors',
    sort: 110,
    content: `# 错误码

## 统一响应

\`\`\`json
{
  "error": {
    "code": "model_timeout",
    "message": "模型响应超时"
  }
}
\`\`\`

## 常见 HTTP 状态

| 状态 | 含义 |
|------|------|
| 401 | Invalid API Key |
| 402 | Insufficient Credit |
| 403 | Permission Denied |
| 429 | Rate Limit |
| 500 | Model Error |
| 502 | Upstream Error |
| 503 | Model Unavailable |`,
  },
  {
    slug: 'limits',
    title: '限流与套餐',
    category: 'limits',
    sort: 120,
    content: `# 限流说明

## 套餐 RPM（参考）

| 套餐 | RPM |
|------|-----|
| Free | 10 |
| Pro | 100 |
| Team | 500 |
| Enterprise | 自定义 |

超出限制返回 **429 Rate Limit**。

## 模型权限

套餐可绑定可访问模型列表。未授权模型返回 **403**。

在「开发者控制台」可查看当前套餐可访问 / 不可访问模型。`,
  },
  {
    slug: 'webhooks',
    title: 'Webhooks',
    category: 'webhooks',
    sort: 130,
    content: `# Webhooks

支持事件通知（按部署配置启用）：

- **支付 Webhook** — 充值 / 订阅完成
- **模型状态 Webhook** — 健康状态变更
- **事件通知 Webhook** — 故障 / 恢复等

Payload 为 JSON，建议校验签名头（若已配置）。`,
  },
  {
    slug: 'sdk',
    title: 'SDK 与 OpenAI 兼容',
    category: 'sdk',
    sort: 140,
    content: `# SDK 文档

## OpenAI 官方 SDK

只需修改：

- \`api_key\` → 你的 ModelBridge Key
- \`base_url\` / \`baseURL\` → \`${BASE}\`

### Python

\`\`\`python
from openai import OpenAI
client = OpenAI(api_key="YOUR_KEY", base_url="${BASE}")
\`\`\`

### Node.js

\`\`\`js
import OpenAI from "openai";
const client = new OpenAI({ apiKey: "YOUR_KEY", baseURL: "${BASE}" });
\`\`\`

## 兼容说明

ModelBridge API **兼容 OpenAI SDK**。现有 Chat / Stream / Tools / Embeddings 代码可最小改动迁移。`,
  },
  {
    slug: 'announce',
    title: '更新公告',
    category: 'announce',
    sort: 150,
    content: `# 更新公告

- 开发者中心上线：文档、模型目录、错误码、限流说明
- 事件调查生命周期与状态页 Pro
- OpenAI 兼容 Chat / Stream / Vision / Images / Embeddings

更多更新请关注仓库 Release 与状态页。`,
  },
];

export const ERROR_CATALOG = [
  { status: 401, code: 'invalid_api_key', message: 'Invalid API Key' },
  { status: 402, code: 'insufficient_credit', message: 'Insufficient Credit' },
  { status: 403, code: 'permission_denied', message: 'Permission Denied' },
  { status: 429, code: 'rate_limit', message: 'Rate Limit' },
  { status: 500, code: 'model_error', message: 'Model Error' },
  { status: 502, code: 'upstream_error', message: 'Upstream Error' },
  { status: 503, code: 'model_unavailable', message: 'Model Unavailable' },
  { status: 504, code: 'model_timeout', message: '模型响应超时' },
];

export const RATE_LIMITS = [
  { plan: 'Free', rpm: 10 },
  { plan: 'Pro', rpm: 100 },
  { plan: 'Team', rpm: 500 },
  { plan: 'Enterprise', rpm: '自定义' },
];