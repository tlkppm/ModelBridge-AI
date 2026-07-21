/**
 * 官方品牌 Logo（CDN：@lobehub/icons-static-svg）
 * 不自绘图标，仅映射厂商官方风格资源
 */

const LOBE_CDN =
  'https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@1.64.0/icons'

const BRAND_ICON: Record<string, string> = {
  openai: 'openai',
  anthropic: 'claude',
  claude: 'claude',
  google: 'gemini-color',
  gemini: 'gemini-color',
  deepseek: 'deepseek-color',
  qwen: 'qwen-color',
  alibaba: 'qwen-color',
  tongyi: 'qwen-color',
  zhipu: 'zhipu-color',
  glm: 'zhipu-color',
  moonshot: 'moonshot',
  kimi: 'moonshot',
  mistral: 'mistral-color',
  meta: 'meta-color',
  llama: 'meta-color',
  groq: 'groq',
  ollama: 'ollama',
  openrouter: 'openrouter',
  siliconflow: 'siliconcloud-color',
  siliconcloud: 'siliconcloud-color',
  azure: 'azure-color',
  cohere: 'cohere-color',
  perplexity: 'perplexity-color',
  yi: 'yi-color',
  baichuan: 'baichuan-color',
  minimax: 'minimax-color',
  stepfun: 'stepfun-color',
  hunyuan: 'hunyuan-color',
  baidu: 'wenxin-color',
  wenxin: 'wenxin-color',
  xai: 'xai',
  grok: 'xai',
}

const ALIASES: Array<{ test: RegExp; brand: string }> = [
  { test: /openai|gpt-?|o1|o3|o4|chatgpt/i, brand: 'openai' },
  { test: /anthropic|claude/i, brand: 'anthropic' },
  { test: /gemini|google|palm/i, brand: 'google' },
  { test: /deepseek/i, brand: 'deepseek' },
  { test: /qwen|tongyi|dashscope|alibaba/i, brand: 'qwen' },
  { test: /zhipu|glm|chatglm/i, brand: 'zhipu' },
  { test: /moonshot|kimi/i, brand: 'moonshot' },
  { test: /mistral|mixtral|codestral/i, brand: 'mistral' },
  { test: /llama|meta-?llama/i, brand: 'meta' },
  { test: /groq/i, brand: 'groq' },
  { test: /ollama/i, brand: 'ollama' },
  { test: /openrouter/i, brand: 'openrouter' },
  { test: /silicon/i, brand: 'siliconflow' },
  { test: /azure/i, brand: 'azure' },
  { test: /cohere|command-r/i, brand: 'cohere' },
  { test: /perplexity|sonar/i, brand: 'perplexity' },
  { test: /\byi-|01\.ai|lingyi/i, brand: 'yi' },
  { test: /baichuan/i, brand: 'baichuan' },
  { test: /minimax|abab/i, brand: 'minimax' },
  { test: /step-?fun|step\d/i, brand: 'stepfun' },
  { test: /hunyuan/i, brand: 'hunyuan' },
  { test: /ernie|wenxin|baidu/i, brand: 'baidu' },
  { test: /grok|xai/i, brand: 'xai' },
]

export function detectBrand(...parts: Array<string | undefined | null>): string {
  const text = parts.filter(Boolean).join(' ')
  if (!text) return 'generic'
  for (const { test, brand } of ALIASES) {
    if (test.test(text)) return brand
  }
  return 'generic'
}

export function brandLogoUrl(brand?: string | null, logoUrl?: string | null): string {
  if (logoUrl) return logoUrl
  const key = (brand || 'generic').toLowerCase()
  const icon = BRAND_ICON[key] || 'openai'
  return `${LOBE_CDN}/${icon}.svg`
}

export function brandLabel(brand?: string | null): string {
  const map: Record<string, string> = {
    openai: 'OpenAI',
    anthropic: 'Anthropic',
    google: 'Google',
    deepseek: 'DeepSeek',
    qwen: '通义千问',
    zhipu: '智谱',
    moonshot: 'Moonshot',
    mistral: 'Mistral',
    meta: 'Meta',
    groq: 'Groq',
    ollama: 'Ollama',
    openrouter: 'OpenRouter',
    siliconflow: 'SiliconFlow',
    azure: 'Azure',
    cohere: 'Cohere',
    perplexity: 'Perplexity',
    yi: '零一万物',
    baichuan: '百川',
    minimax: 'MiniMax',
    stepfun: '阶跃星辰',
    hunyuan: '腾讯混元',
    baidu: '百度文心',
    xai: 'xAI',
    generic: 'AI',
  }
  return map[(brand || 'generic').toLowerCase()] || brand || 'AI'
}

export const BRAND_OPTIONS = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Anthropic / Claude' },
  { value: 'google', label: 'Google / Gemini' },
  { value: 'deepseek', label: 'DeepSeek' },
  { value: 'qwen', label: '通义千问' },
  { value: 'zhipu', label: '智谱 GLM' },
  { value: 'moonshot', label: 'Moonshot / Kimi' },
  { value: 'mistral', label: 'Mistral' },
  { value: 'meta', label: 'Meta / Llama' },
  { value: 'ollama', label: 'Ollama' },
  { value: 'openrouter', label: 'OpenRouter' },
  { value: 'siliconflow', label: 'SiliconFlow' },
  { value: 'azure', label: 'Azure OpenAI' },
  { value: 'groq', label: 'Groq' },
  { value: 'xai', label: 'xAI / Grok' },
  { value: 'generic', label: '其他' },
]