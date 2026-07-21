/**
 * 轻量中英关键词提取 / 脱敏 / 任务分类
 * 不依赖原生 NLP，Windows 可直接运行
 */

export type LangCode = 'zh' | 'en' | 'mixed' | 'unknown';

export interface ExtractedKeyword {
  keyword: string;
  language: LangCode;
  category: string;
  weight: number;
}

const STOP_EN = new Set(
  `a an the is are was were be been being of to and or for in on at by with from as that this these those it its i you he she we they them my your his her our their not no yes do does did done have has had will would can could should may might must shall about into over under after before out up down just only also then than very more most other some any all each few such own same so if because until while where when who what which how why`.split(
    /\s+/,
  ),
);

const STOP_ZH = new Set(
  '的了是在不和有我就人这中大为上个国我以要他时来用们生到作地于出就分对成会可主发年动同工也能下过子说产种面而方后多定行学法所民得经十三之进着等部度家电力里如水化高自二理起小物现实加量都两体制机当使点从业本去把性好应开它合还因由其些然前外天政四日那社义事平形相全表间样与关各重新线内数正心反你明看原又么利比或但质气第向道命此变条只没结解问意建月公无系军很情者最达部被干做必战先回则任取据处队南给色光门即保治北造百规热领七海口东导器压志世金增争济阶油思术极交受联什认六共权收证改清己美再采转更单风切打白教速花带安场身车例真务具万每目至达并法或'.split(
    '',
  ),
);

/** 敏感模式：邮箱/手机/身份证/密钥类，直接丢弃 */
const SENSITIVE_PATTERNS: RegExp[] = [
  /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/gi,
  /\b1[3-9]\d{9}\b/g,
  /\b\d{17}[\dXx]\b/g,
  /\b(sk|pk|api|token|secret|password|passwd|bearer)[-_]?[a-z0-9]{8,}\b/gi,
  /\bmb-ai-sk-[a-z0-9]+\b/gi,
  /\b(sk-|pk-)[a-zA-Z0-9]{16,}\b/g,
  /https?:\/\/[^\s]+/gi,
  /\b\d{6,}\b/g,
];

/** 敏感词表（命中则丢弃该 token） */
const SENSITIVE_WORDS = new Set(
  [
    '密码',
    '口令',
    '身份证',
    '银行卡',
    '信用卡',
    '验证码',
    '私钥',
    '秘钥',
    'password',
    'passwd',
    'secret',
    'apikey',
    'api_key',
    'token',
    'ssn',
    'creditcard',
  ].map((s) => s.toLowerCase()),
);

/** 领域词表：命中提高权重并带分类 */
const DOMAIN_LEXICON: Array<{ terms: string[]; category: string; lang: LangCode }> = [
  {
    category: 'coding',
    lang: 'en',
    terms: [
      'python',
      'javascript',
      'typescript',
      'java',
      'golang',
      'rust',
      'react',
      'vue',
      'nodejs',
      'docker',
      'kubernetes',
      'sql',
      'api',
      'debug',
      'refactor',
      'algorithm',
      'backend',
      'frontend',
      'nestjs',
      'prisma',
      'git',
      'linux',
      'regex',
      'json',
      'http',
      'grpc',
      'websocket',
    ],
  },
  {
    category: 'coding',
    lang: 'zh',
    terms: [
      '代码',
      '编程',
      '开发',
      '接口',
      '前端',
      '后端',
      '调试',
      '重构',
      '算法',
      '数据库',
      '部署',
      '容器',
      '微服务',
      '爬虫',
      '框架',
    ],
  },
  {
    category: 'writing',
    lang: 'zh',
    terms: ['写作', '文案', '润色', '改写', '摘要', '论文', '报告', '小说', '剧本', '标题'],
  },
  {
    category: 'writing',
    lang: 'en',
    terms: ['essay', 'blog', 'rewrite', 'summarize', 'outline', 'article', 'copywriting'],
  },
  {
    category: 'translation',
    lang: 'zh',
    terms: ['翻译', '译成', '英译', '中译', '日译', '本地化'],
  },
  {
    category: 'translation',
    lang: 'en',
    terms: ['translate', 'translation', 'localize', 'localization'],
  },
  {
    category: 'math',
    lang: 'zh',
    terms: ['数学', '方程', '微积分', '概率', '统计', '证明', '几何', '线性代数'],
  },
  {
    category: 'math',
    lang: 'en',
    terms: ['math', 'equation', 'calculus', 'probability', 'statistics', 'geometry', 'algebra'],
  },
  {
    category: 'data_analysis',
    lang: 'zh',
    terms: ['数据分析', '可视化', '报表', '指标', '图表', '透视', '清洗'],
  },
  {
    category: 'data_analysis',
    lang: 'en',
    terms: ['analytics', 'dashboard', 'dataframe', 'pandas', 'chart', 'etl', 'bi'],
  },
  {
    category: 'image',
    lang: 'zh',
    terms: ['绘画', '画图', '生成图', '插画', '海报', 'logo', '图像', '图片'],
  },
  {
    category: 'image',
    lang: 'en',
    terms: ['image', 'illustration', 'midjourney', 'dalle', 'stable diffusion', 'logo', 'poster'],
  },
  {
    category: 'agent',
    lang: 'zh',
    terms: ['智能体', '代理', '工作流', '工具调用', '自主', '多代理'],
  },
  {
    category: 'agent',
    lang: 'en',
    terms: ['agent', 'agents', 'workflow', 'toolcalling', 'autonomous', 'multiagent'],
  },
  {
    category: 'ai',
    lang: 'zh',
    terms: ['大模型', '提示词', '微调', '向量', '嵌入', '检索', 'rag', '幻觉'],
  },
  {
    category: 'ai',
    lang: 'en',
    terms: ['llm', 'prompt', 'embedding', 'rag', 'finetune', 'transformer', 'openai', 'claude'],
  },
];

const TASK_LABELS: Record<string, string> = {
  coding: '编程',
  writing: '写作',
  translation: '翻译',
  math: '数学',
  data_analysis: '数据分析',
  image: '图片生成',
  agent: 'AI Agent',
  ai: 'AI 应用',
  general: '通用',
};

export function taskLabel(code: string) {
  return TASK_LABELS[code] || code || '通用';
}

export function detectLanguage(text: string): LangCode {
  if (!text) return 'unknown';
  const cn = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const en = (text.match(/[a-zA-Z]/g) || []).length;
  if (cn > 0 && en > 0) return 'mixed';
  if (cn > en) return 'zh';
  if (en > 0) return 'en';
  return 'unknown';
}

/** 脱敏：去掉敏感模式，不保留原文片段到下游存储 */
export function sanitizeText(text: string): string {
  let t = text || '';
  for (const re of SENSITIVE_PATTERNS) {
    t = t.replace(re, ' ');
  }
  return t;
}

function isSensitiveToken(token: string) {
  const lower = token.toLowerCase();
  if (SENSITIVE_WORDS.has(lower)) return true;
  if (token.length > 40) return true;
  if (/^\d+$/.test(token) && token.length >= 6) return true;
  return false;
}

function lexiconHits(text: string) {
  const lower = text.toLowerCase();
  const hits: ExtractedKeyword[] = [];
  for (const group of DOMAIN_LEXICON) {
    for (const term of group.terms) {
      if (group.lang === 'en') {
        const re = new RegExp(`\\b${escapeReg(term)}\\b`, 'i');
        if (re.test(lower)) {
          hits.push({
            keyword: term,
            language: 'en',
            category: group.category,
            weight: 3,
          });
        }
      } else if (text.includes(term)) {
        hits.push({
          keyword: term,
          language: 'zh',
          category: group.category,
          weight: 3,
        });
      }
    }
  }
  return hits;
}

function escapeReg(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractEnglish(text: string): ExtractedKeyword[] {
  const words = text.toLowerCase().match(/[a-z][a-z0-9+#.]{1,30}/g) || [];
  const count = new Map<string, number>();
  for (const w of words) {
    if (w.length < 3 || STOP_EN.has(w) || isSensitiveToken(w)) continue;
    count.set(w, (count.get(w) || 0) + 1);
  }
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([keyword, weight]) => ({
      keyword,
      language: 'en' as LangCode,
      category: 'general',
      weight,
    }));
}

/** 中文：优先词表；辅以 2-4 字滑动窗口过滤停用字 */
function extractChinese(text: string): ExtractedKeyword[] {
  const cnOnly = text.replace(/[^\u4e00-\u9fff]/g, '');
  if (!cnOnly) return [];

  const count = new Map<string, number>();
  for (let n = 4; n >= 2; n--) {
    for (let i = 0; i <= cnOnly.length - n; i++) {
      const gram = cnOnly.slice(i, i + n);
      if ([...gram].every((c) => STOP_ZH.has(c))) continue;
      if (isSensitiveToken(gram)) continue;
      // 至少含一个非停用字
      if ([...gram].filter((c) => !STOP_ZH.has(c)).length < Math.ceil(n / 2)) continue;
      count.set(gram, (count.get(gram) || 0) + 1);
    }
  }

  return [...count.entries()]
    .filter(([, c]) => c >= 1)
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, 16)
    .map(([keyword, weight]) => ({
      keyword,
      language: 'zh' as LangCode,
      category: 'general',
      weight,
    }));
}

function classifyTask(keywords: ExtractedKeyword[]): string {
  const scores = new Map<string, number>();
  for (const k of keywords) {
    if (k.category === 'general') continue;
    scores.set(k.category, (scores.get(k.category) || 0) + k.weight);
  }
  let best = 'general';
  let max = 0;
  for (const [cat, s] of scores) {
    if (s > max) {
      max = s;
      best = cat;
    }
  }
  return best;
}

/**
 * 从 messages 提取匿名关键词
 * 只取 user 消息，丢弃 system 中可能含密钥的长段后仍脱敏
 */
export function extractFromMessages(
  messages: Array<{ role: string; content: unknown }>,
  maxKeywords = 8,
): {
  language: LangCode;
  taskType: string;
  keywords: ExtractedKeyword[];
  sampleTextLength: number;
} {
  const parts: string[] = [];
  for (const m of messages || []) {
    if (m.role !== 'user' && m.role !== 'system') continue;
    // system 仅用于分类辅助，截断
    const raw =
      typeof m.content === 'string' ? m.content : JSON.stringify(m.content ?? '');
    const limited = m.role === 'system' ? raw.slice(0, 400) : raw.slice(0, 4000);
    parts.push(sanitizeText(limited));
  }
  const text = parts.join('\n').trim();
  if (!text) {
    return { language: 'unknown', taskType: 'general', keywords: [], sampleTextLength: 0 };
  }

  const language = detectLanguage(text);
  const lex = lexiconHits(text);
  const en = extractEnglish(text);
  const zh = extractChinese(text);

  // 合并去重，词表优先
  const map = new Map<string, ExtractedKeyword>();
  for (const item of [...lex, ...en, ...zh]) {
    const key = item.keyword.toLowerCase();
    const prev = map.get(key);
    if (!prev || item.weight > prev.weight || (item.category !== 'general' && prev.category === 'general')) {
      map.set(key, {
        ...item,
        weight: (prev?.weight || 0) + item.weight,
        category: item.category !== 'general' ? item.category : prev?.category || 'general',
      });
    }
  }

  const keywords = [...map.values()]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, maxKeywords);

  // 二次标注分类
  for (const k of keywords) {
    if (k.category !== 'general') continue;
    for (const group of DOMAIN_LEXICON) {
      if (group.terms.some((t) => t.toLowerCase() === k.keyword.toLowerCase())) {
        k.category = group.category;
        break;
      }
    }
  }

  return {
    language,
    taskType: classifyTask(keywords),
    keywords,
    sampleTextLength: text.length,
  };
}

export function dayKey(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

export function daysAgo(n: number, from = new Date()) {
  const d = new Date(from);
  d.setUTCDate(d.getUTCDate() - n);
  return dayKey(d);
}