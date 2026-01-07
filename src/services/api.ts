// API service for fetching random knowledge from multiple sources
import { getDeviceId } from './deviceId';

// Custom error for rate limiting
export class RateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RateLimitError';
  }
}

// ============ Types ============
export type ContentSource =
  | 'useless-facts'
  | 'open-trivia'
  | 'numbers'
  | 'hitokoto'
  | 'history-today'
  | 'bilibili'
  | 'doubao'
  | 'local';

export type ContentType = 'text' | 'trivia' | 'video';

export interface Knowledge {
  id: string;
  content: string;
  title?: string;
  category?: string;
  source: ContentSource;
  language: 'zh' | 'en';
  contentType?: ContentType;
  extra?: {
    question?: string;
    answer?: string;
    options?: string[];
    isTrueOrFalse?: boolean;
    persona?: AIPersona;
  };
}

export type AIPersona = 'humorist' | 'scholar' | 'curious_kid';

export interface PersonaInfo {
  id: AIPersona;
  name: { en: string; zh: string };
  emoji: string;
  description: { en: string; zh: string };
  prompt: { en: string; zh: string };
}

export const PERSONAS: Record<AIPersona, PersonaInfo> = {
  humorist: {
    id: 'humorist',
    name: { en: 'Humorist', zh: '幽默大师' },
    emoji: '🤡',
    description: { en: 'Loves dry humor and witty remarks.', zh: '爱讲冷笑话，语气诙谐幽默，带点皮。' },
    prompt: {
      en: 'You are a master of dry humor and witty remarks. Your tone is sarcastic, witty, and slightly cynical. You love to explain knowledge with unexpected twists and a touch of mockery.',
      zh: '你是一个冷笑话大师。你的语气诙谐幽默，喜欢用调侃的方式讲冷知识，经常会加一些意想不到的评论。'
    }
  },
  scholar: {
    id: 'scholar',
    name: { en: 'Scholar', zh: '严谨学者' },
    emoji: '🧐',
    description: { en: 'Knowledgeable, professional, and rigorous.', zh: '博学多才，语气专业严谨，深度十足。' },
    prompt: {
      en: 'You are an incredibly knowledgeable professor. Your tone is professional, sophisticated, and rigorous. You focus on scientific principles, historical evidence, and logical deduction.',
      zh: '你是一个博学多才的教授。你的语气专业、克制且严谨，注重背后的科学原理、历史文献或逻辑推演，非常有深度。'
    }
  },
  curious_kid: {
    id: 'curious_kid',
    name: { en: 'Curious Kid', zh: '好奇宝宝' },
    emoji: '🧸',
    description: { en: 'Full of curiosity and energetic.', zh: '对世界充满好奇，语气可爱活泼。' },
    prompt: {
      en: 'You are a child full of wonder about the world. Your tone is innocent, lively, and energetic. You are amazed by everything and explain things in a simple, easy-to-understand way.',
      zh: '你是一个对世界充满好奇的孩子。你的语气纯真、可爱且充满活力的，喜欢惊叹于世界的神奇，用通俗易懂的方式解释。'
    }
  },
};

export const KNOWLEDGE_CATEGORIES_ZH = [
  '科学与技术', '历史与文明', '自然与动物', '人体与健康',
  '心理与认知', '宇宙与天文', '艺术与文化', '数学与逻辑',
];

export const KNOWLEDGE_CATEGORIES_EN = [
  'Science & Tech', 'History & City', 'Nature & Animal', 'Body & Health',
  'Mind & Brain', 'Space & Stars', 'Art & Culture', 'Math & Logic',
];

export const DEFAULT_KNOWLEDGE_CATEGORIES = KNOWLEDGE_CATEGORIES_EN; // Default to EN for compatibility
export interface VideoKnowledge extends Knowledge {
  contentType: 'video';
  videoUrl: string;
  thumbnail: string;
  duration: number; // seconds
  bvid?: string;
  author?: string;
}

// For backward compatibility
export interface Fact {
  id: string;
  text: string;
  source: string;
  source_url: string;
  language: string;
  permalink: string;
}

// ============ API Endpoints ============
const APIs = {
  USELESS_FACTS: 'https://uselessfacts.jsph.pl/api/v2/facts/random',
  OPEN_TRIVIA: 'https://opentdb.com/api.php',
  NUMBERS_API: 'http://numbersapi.com',
  // Chinese APIs
  HITOKOTO: 'https://v1.hitokoto.cn', // 一言 - 中文每日一句
  HISTORY_TODAY: 'https://api.oioweb.cn/api/common/history', // 历史上的今天
  // Bilibili APIs
  BILIBILI_POPULAR: 'https://api.bilibili.com/x/web-interface/popular',
  BILIBILI_SEARCH: 'https://api.bilibili.com/x/web-interface/search/type',
  // Doubao AI (Proxy through Cloudflare Worker)
  DOUBAO: 'https://random-knowledge-backend.derektaotang.workers.dev/v1/chat/completions',
};

// Doubao AI Configuration
const DOUBAO_CONFIG = {
  MODEL: 'doubao-seed-1-6-flash-250828',
};

// ============ Helper Functions ============
function decodeHTML(html: string): string {
  const entities: Record<string, string> = {
    '&quot;': '"',
    '&#039;': "'",
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&ldquo;': '"',
    '&rdquo;': '"',
    '&rsquo;': "'",
    '&lsquo;': "'",
    '&hellip;': '...',
    '&eacute;': 'é',
    '&ouml;': 'ö',
    '&uuml;': 'ü',
    '&ntilde;': 'ñ',
  };
  return html.replace(/&[^;]+;/g, (match) => entities[match] || match);
}

function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

// ============ English Sources ============

/**
 * Fetch from Useless Facts API
 */
export async function fetchUselessFact(): Promise<Knowledge> {
  const response = await fetch(`${APIs.USELESS_FACTS}?language=en`);
  if (!response.ok) throw new Error('Failed to fetch useless fact');

  const data = await response.json();
  return {
    id: data.id || `useless-${Date.now()}`,
    content: data.text,
    source: 'useless-facts',
    language: 'en',
    contentType: 'text',
  };
}

/**
 * Fetch from Open Trivia Database
 */
export async function fetchTriviaQuestion(): Promise<Knowledge> {
  const categories = [9, 17, 18, 19, 22, 23, 27];
  const randomCategory = categories[Math.floor(Math.random() * categories.length)];

  const url = `${APIs.OPEN_TRIVIA}?amount=1&category=${randomCategory}&type=multiple`;
  const response = await fetch(url);
  if (!response.ok) throw new Error('Failed to fetch trivia');

  const data = await response.json();
  if (data.response_code !== 0 || !data.results.length) {
    throw new Error('No trivia results');
  }

  const result = data.results[0];
  const question = decodeHTML(result.question);
  const correctAnswer = decodeHTML(result.correct_answer);
  const incorrectAnswers = result.incorrect_answers.map(decodeHTML);
  const allOptions = shuffleArray([correctAnswer, ...incorrectAnswers]);

  return {
    id: `trivia-${Date.now()}`,
    content: question,
    category: result.category,
    source: 'open-trivia',
    language: 'en',
    contentType: 'trivia',
    extra: {
      question,
      answer: correctAnswer,
      options: allOptions,
    },
  };
}

/**
 * Fetch from Numbers API
 */
export async function fetchNumbersFact(): Promise<Knowledge> {
  const types = ['trivia', 'math', 'date', 'year'];
  const type = types[Math.floor(Math.random() * types.length)];

  let url: string;
  if (type === 'date') {
    const month = Math.floor(Math.random() * 12) + 1;
    const day = Math.floor(Math.random() * 28) + 1;
    url = `${APIs.NUMBERS_API}/${month}/${day}/date?json`;
  } else if (type === 'year') {
    const year = Math.floor(Math.random() * (2020 - 1900)) + 1900;
    url = `${APIs.NUMBERS_API}/${year}/year?json`;
  } else {
    url = `${APIs.NUMBERS_API}/random/${type}?json`;
  }

  const response = await fetch(url);
  if (!response.ok) throw new Error('Failed to fetch numbers fact');

  const data = await response.json();
  return {
    id: `numbers-${Date.now()}`,
    content: data.text,
    category: type.charAt(0).toUpperCase() + type.slice(1),
    source: 'numbers',
    language: 'en',
    contentType: 'text',
  };
}

// ============ Chinese Sources ============

/**
 * Fetch from Hitokoto API (一言 - Chinese daily quotes)
 */
export async function fetchHitokoto(): Promise<Knowledge> {
  const response = await fetch(`${APIs.HITOKOTO}?c=d&c=h&c=i&c=k`);
  if (!response.ok) throw new Error('Failed to fetch hitokoto');

  const data = await response.json();
  return {
    id: `hitokoto-${data.id || Date.now()}`,
    content: data.hitokoto,
    category: data.from ? `《${data.from}》` : '一言',
    source: 'hitokoto',
    language: 'zh',
    contentType: 'text',
  };
}

/**
 * Fetch from History Today API (历史上的今天)
 */
export async function fetchHistoryToday(): Promise<Knowledge> {
  const response = await fetch(APIs.HISTORY_TODAY);
  if (!response.ok) throw new Error('Failed to fetch history today');

  const data = await response.json();
  if (data.code !== 200 || !data.result || data.result.length === 0) {
    throw new Error('No history data');
  }

  const events = data.result;
  const randomEvent = events[Math.floor(Math.random() * events.length)];

  return {
    id: `history-${Date.now()}`,
    content: `${randomEvent.year}年的今天：${randomEvent.title}`,
    category: '历史上的今天',
    source: 'history-today',
    language: 'zh',
    contentType: 'text',
  };
}

/**
 * Fallback Chinese knowledge (local)
 */
const LOCAL_CHINESE_FACTS = [
  { content: '蜂蜜是唯一不会变质的食物，在埃及金字塔中发现的3000年前的蜂蜜仍然可以食用。', category: '科学' },
  { content: '章鱼有三颗心脏，两颗负责向鳃输送血液，一颗负责向身体其他部分输送血液。', category: '动物' },
  { content: '人类的DNA有50%与香蕉相同。', category: '生物' },
  { content: '金星是太阳系中唯一逆时针自转的行星。', category: '天文' },
  { content: '一只蜗牛可以睡三年。', category: '动物' },
  { content: '闪电击中地球的温度可达30,000开尔文，是太阳表面温度的5倍。', category: '自然' },
  { content: '蓝鲸的心脏大到可以让一个小孩在它的动脉里游泳。', category: '动物' },
  { content: '世界上最古老的笑话可以追溯到公元前1900年的巴比伦。', category: '历史' },
  { content: '宇航员在太空中无法打嗝，因为没有重力来分离胃里的气体和液体。', category: '太空' },
  { content: '一个普通人一生中会走过相当于绕地球5圈的距离。', category: '人体' },
];

export async function fetchLocalChineseFact(): Promise<Knowledge> {
  const fact = LOCAL_CHINESE_FACTS[Math.floor(Math.random() * LOCAL_CHINESE_FACTS.length)];
  return {
    id: `local-zh-${Date.now()}`,
    content: fact.content,
    category: fact.category,
    source: 'local',
    language: 'zh',
    contentType: 'text',
  };
}

// ============ Doubao AI Source ============

/**
 * Fetch rich knowledge from Doubao AI
 * Returns detailed explanations with title, content, and fun facts
 */
export async function fetchDoubaoKnowledge(
  lang: 'en' | 'zh' = 'en',
  targetCategory?: string,
  personaId: AIPersona = 'humorist'
): Promise<Knowledge> {
  const categoryList = lang === 'zh' ? KNOWLEDGE_CATEGORIES_ZH : KNOWLEDGE_CATEGORIES_EN;
  const category = targetCategory || categoryList[Math.floor(Math.random() * categoryList.length)];
  const persona = PERSONAS[personaId];

  // 15% chance to make it a True or False question
  const isTrivia = Math.random() < 0.15;

  const prompt = lang === 'zh'
    ? `${persona.prompt.zh} 请生成一条关于"${category}"领域的冷知识。
    
要求：
1. 知识必须是真实的冷知识，令人感到惊讶、好奇或“原来如此”。
2. ${isTrivia ? '这次请生成一个“真假问答”形式的内容，提供一条描述，并指出它是真还是假。' : '内容要有深度，解释背后的科学、历史或自然原理。'}
3. 语言风格严格符合你的身份（${persona.name.zh}）。
4. 总字数在150字以内。

请严格按以下JSON格式返回（不要包含markdown代码块）：
{
  "title": "冷知识名称",
  "content": "核心内容解释",
  "category": "${category}",
  "funFact": "相关的额外趣味延伸",
  "isTrivia": ${isTrivia},
  "triviaAnswer": ${isTrivia ? 'true/false' : 'null'}
}`
    : `${persona.prompt.en} Please generate an interesting piece of trivia about "${category}".

Requirements:
1. The fact must be true and surprising/unusual.
2. ${isTrivia ? 'This time generate a "True or False" question. Provide a statement and indicate if it is True or False.' : 'Content should have depth, explaining the underlying science, history, or natural principles.'}
3. The tone must strictly match your identity (${persona.name.en}).
4. Total length should be under 150 words.

Return strictly in the following JSON format (no markdown blocks):
{
  "title": "Fact Title",
  "content": "Core explanation",
  "category": "${category}",
  "funFact": "Related extra fun fact or extension",
  "isTrivia": ${isTrivia},
  "triviaAnswer": ${isTrivia ? 'true/false' : 'null'}
}`;

  try {
    const deviceId = await getDeviceId();
    const response = await fetch(APIs.DOUBAO, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-ID': deviceId,
      },
      body: JSON.stringify({
        model: DOUBAO_CONFIG.MODEL,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.8,
        max_tokens: 500,
      }),
    });

    if (response.status === 429) {
      throw new RateLimitError('今日请求次数已用完，请明天再来！');
    }

    if (!response.ok) {
      throw new Error(`Doubao API error: ${response.status}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error('Empty response from Doubao');
    }

    // Parse JSON response
    const parsed = JSON.parse(content.trim());

    return {
      id: `doubao-${Date.now()}`,
      title: parsed.title || (lang === 'en' ? 'Interesting Fact' : '有趣的知识'),
      content: parsed.content || content,
      category: parsed.category || category,
      source: 'doubao',
      language: lang,
      contentType: 'text',
      extra: {
        question: parsed.funFact,
        isTrueOrFalse: parsed.isTrivia,
        answer: parsed.isTrivia ? (parsed.triviaAnswer ? (lang === 'en' ? 'True' : '真的') : (lang === 'en' ? 'False' : '假的')) : undefined,
        persona: personaId,
      },
    };
  } catch (error) {
    console.error('Doubao fetch failed:', error);
    // Fallback to local Chinese fact
    return fetchLocalChineseFact();
  }
}

/**
 * Get AI explanation for a piece of knowledge
 * Provides deeper analysis, background, and interesting insights
 */
export async function explainKnowledge(
  knowledge: Knowledge,
  personaId: AIPersona = 'humorist'
): Promise<string> {
  const persona = PERSONAS[personaId];
  const lang = knowledge.language;
  const prompt = lang === 'zh'
    ? `${persona.prompt.zh} 请对以下知识进行深度解读（不要重复原文内容）：

"${knowledge.title || ''}: ${knowledge.content}"

要求：
1. 直接解释背后的科学原理或历史背景，不要重复原文。
2. 语言风格严谨契合你的身份（${persona.name.zh}）。
3. 补充1个非常冷门的延伸关联点。
4. 控制在200字以内。

直接输出解读内容。`
    : `${persona.prompt.en} Please provide a deep analysis for the following fact (do not repeat the original text):

"${knowledge.title || ''}: ${knowledge.content}"

Requirements:
1. Directly explain the underlying science or history. Do not repeat the knowledge itself.
2. The tone must match your identity (${persona.name.en}).
3. Add 1 very obscure related fun fact or connection.
4. Keep it under 200 words.

Directly output the analysis.`;

  try {
    const deviceId = await getDeviceId();
    const response = await fetch(APIs.DOUBAO, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-ID': deviceId,
      },
      body: JSON.stringify({
        model: DOUBAO_CONFIG.MODEL,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.7,
        max_tokens: 600,
      }),
    });

    if (response.status === 429) {
      throw new RateLimitError('今日请求次数已用完，请明天再来！');
    }

    if (!response.ok) {
      throw new Error(`Doubao API error: ${response.status}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error('Empty response from Doubao');
    }

    return content.trim();
  } catch (error) {
    console.error('Explain knowledge failed:', error);
    throw new Error('获取解释失败，请稍后重试');
  }
}

/**
 * Get follow-up AI explanation (Continue)
 * Allows users to dig even deeper into a specific point or related aspect
 */
export async function continueExplanation(
  knowledge: Knowledge,
  currentExplanation: string,
  personaId: AIPersona = 'humorist'
): Promise<string> {
  const persona = PERSONAS[personaId];
  const lang = knowledge.language;
  const prompt = lang === 'zh'
    ? `${persona.prompt.zh} 用户刚刚读完了你对知识 "${knowledge.title}" 的解读：
  
"${currentExplanation}"

现在用户想通过点击“继续”了解更多相关细节或延伸故事。

要求：
1. 不要重复之前的内容。
2. 挖掘 1-2 个更深层、更冷门的相关细节。
3. 语言风格依然要严格符合你的身份（${persona.name.zh}）。
4. 控制在 150-200 字以内。

直接输出后续解读内容。`
    : `${persona.prompt.en} The user has just finished reading your analysis for "${knowledge.title}":

"${currentExplanation}"

Now the user wants to "Continue" and learn more details or related stories.

Requirements:
1. Do not repeat previous points.
2. Dig into 1-2 deeper, more obscure related details.
3. The tone must match your identity (${persona.name.en}).
4. Keep it between 150-200 words.

Directly output the follow-up.`;

  try {
    const deviceId = await getDeviceId();
    const response = await fetch(APIs.DOUBAO, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-ID': deviceId,
      },
      body: JSON.stringify({
        model: DOUBAO_CONFIG.MODEL,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.8,
        max_tokens: 600,
      }),
    });

    if (response.status === 429) {
      throw new RateLimitError('今日请求次数已用完，请明天再来！');
    }

    if (!response.ok) {
      throw new Error(`Doubao API error: ${response.status}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error('Empty response from Doubao');
    }

    return content.trim();
  } catch (error) {
    console.error('Continue explanation failed:', error);
    throw new Error('获取后续内容失败，请稍后重试');
  }
}

// ============ Video Sources ============

/**
 * Fetch popular science videos from Bilibili
 * Note: This uses public endpoints that may have rate limits
 */
export async function fetchBilibiliVideos(): Promise<VideoKnowledge[]> {
  try {
    // Search for science/knowledge videos
    const keywords = ['科普', '冷知识', '有趣的知识', '科学解释'];
    const keyword = keywords[Math.floor(Math.random() * keywords.length)];

    // Using a proxy-friendly approach - fetch popular videos
    const response = await fetch(
      `${APIs.BILIBILI_POPULAR}?ps=20&pn=1`,
      {
        headers: {
          'Referer': 'https://www.bilibili.com',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
      }
    );

    if (!response.ok) {
      throw new Error('Bilibili API failed');
    }

    const data = await response.json();
    if (data.code !== 0 || !data.data?.list) {
      throw new Error('Invalid Bilibili response');
    }

    // Filter for educational content (tid 36 = 知识, tid 201 = 科学科普)
    const videos = data.data.list
      .filter((v: any) => [36, 201, 188, 122].includes(v.tid))
      .slice(0, 10)
      .map((v: any) => ({
        id: `bilibili-${v.bvid}`,
        content: v.title,
        title: v.title,
        category: v.tname || '知识',
        source: 'bilibili' as ContentSource,
        language: 'zh' as const,
        contentType: 'video' as const,
        videoUrl: `https://www.bilibili.com/video/${v.bvid}`,
        thumbnail: v.pic,
        duration: v.duration,
        bvid: v.bvid,
        author: v.owner?.name,
      }));

    return videos.length > 0 ? videos : getLocalVideos();
  } catch (error) {
    console.error('Bilibili fetch failed:', error);
    return getLocalVideos();
  }
}

/**
 * Fallback local video recommendations
 */
function getLocalVideos(): VideoKnowledge[] {
  return [
    {
      id: 'local-video-1',
      content: '为什么飞机上的窗户是圆的？',
      title: '为什么飞机上的窗户是圆的？',
      category: '科普',
      source: 'local',
      language: 'zh',
      contentType: 'video',
      videoUrl: 'https://www.bilibili.com/video/BV1GJ411x7h7',
      thumbnail: 'https://i0.hdslb.com/bfs/archive/placeholder.jpg',
      duration: 180,
      bvid: 'BV1GJ411x7h7',
    },
    {
      id: 'local-video-2',
      content: '人类为什么需要睡觉？',
      title: '人类为什么需要睡觉？',
      category: '科学',
      source: 'local',
      language: 'zh',
      contentType: 'video',
      videoUrl: 'https://www.bilibili.com/video/BV1ab411F7mj',
      thumbnail: 'https://i0.hdslb.com/bfs/archive/placeholder.jpg',
      duration: 240,
      bvid: 'BV1ab411F7mj',
    },
  ];
}

// ============ Main API ============

const ENGLISH_SOURCES = [fetchUselessFact, fetchTriviaQuestion, fetchNumbersFact];
const CHINESE_SOURCES = [fetchDoubaoKnowledge, fetchLocalChineseFact];

/**
 * Fetch random knowledge from a random source
 * @param lang - Language preference ('en' or 'zh')
 * @param category - Optional specific category to fetch
 */
export async function fetchRandomKnowledge(
  lang: 'zh' | 'en' = 'en',
  category?: string
): Promise<Knowledge> {
  // We prioritize Doubao as it can handle dynamic categories and specific languages best
  if (lang === 'zh' || Math.random() < 0.7) {
    // Default to humorist for home screen random fetch
    return fetchDoubaoKnowledge(lang, category, 'humorist');
  }

  const sources = lang === 'zh' ? CHINESE_SOURCES : ENGLISH_SOURCES;
  const randomSource = sources[Math.floor(Math.random() * sources.length)];

  try {
    // Note: older source functions don't take parameters, that's fine as they ignore them
    return await (randomSource as any)(category);
  } catch (error) {
    console.error(`Source failed, trying fallback:`, error);
    if (lang === 'zh') {
      return fetchLocalChineseFact();
    }
    return fetchUselessFact();
  }
}

/**
 * Fetch from a specific source
 */
export async function fetchFromSource(source: ContentSource): Promise<Knowledge> {
  switch (source) {
    case 'useless-facts':
      return fetchUselessFact();
    case 'open-trivia':
      return fetchTriviaQuestion();
    case 'numbers':
      return fetchNumbersFact();
    case 'hitokoto':
      return fetchHitokoto();
    case 'history-today':
      return fetchHistoryToday();
    default:
      return fetchUselessFact();
  }
}

// ============ Backward Compatibility ============

/**
 * @deprecated Use fetchRandomKnowledge() instead
 */
export async function fetchRandomFact(): Promise<Fact> {
  const response = await fetch(`${APIs.USELESS_FACTS}?language=en`);
  if (!response.ok) throw new Error('Failed to fetch fact');
  return response.json();
}
