import crypto from 'node:crypto';
import { ServerConfig } from '../config/env.js';
import { getDb } from '../db/database.js';
import { NewsArticle, NewsPreferences } from '../types/agents.js';

type NewsCategory = NewsArticle['category'];

const RSS_FEEDS: Array<{
  publisher: string;
  url: string;
  verification: NewsArticle['verificationStatus'];
  defaultCategory: NewsCategory;
}> = [
  {
    publisher: 'OpenAI News',
    url: 'https://openai.com/news/rss.xml',
    verification: 'verified_official',
    defaultCategory: 'companies',
  },
  {
    publisher: 'Google AI Blog',
    url: 'https://blog.google/technology/ai/rss/',
    verification: 'verified_official',
    defaultCategory: 'companies',
  },
  {
    publisher: 'Hugging Face Blog',
    url: 'https://huggingface.co/blog/feed.xml',
    verification: 'verified_official',
    defaultCategory: 'open_source',
  },
  {
    publisher: 'TechCrunch AI',
    url: 'https://techcrunch.com/category/artificial-intelligence/feed/',
    verification: 'verified_reputable',
    defaultCategory: 'startups',
  },
  {
    publisher: 'MIT Technology Review AI',
    url: 'https://www.technologyreview.com/topic/artificial-intelligence/feed/',
    verification: 'verified_reputable',
    defaultCategory: 'research',
  },
];

function stripHtml(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyNewsCategory(title: string, summary: string, fallback: NewsCategory): NewsCategory {
  const text = `${title} ${summary}`.toLowerCase();
  if (/\b(regulation|policy|eu ai act|copyright|government|lawsuit|senate|india ai mission|safety bill)\b/.test(text)) {
    return 'regulations';
  }
  if (/\b(agent|agentic|multi-agent|langchain|langgraph|tool calling|computer use|mcp|workflow)\b/.test(text)) {
    return 'agents';
  }
  if (/\b(release|model|gpt|gemini|claude|llama|mistral|qwen|deepseek|benchmark|reasoning|multimodal)\b/.test(text)) {
    return 'models';
  }
  if (/\b(nvidia|gpu|chip|tpu|semiconductor|data center|h100|b200|inference cost|blackwell)\b/.test(text)) {
    return 'infrastructure';
  }
  if (/\b(hugging face|open source|open-weight|github|llamaindex|vector database|apache|mit license)\b/.test(text)) {
    return 'open_source';
  }
  if (/\b(funding|raised|series [a-d]|acquisition|acquire|valuation|startup|seed round)\b/.test(text)) {
    return 'startups';
  }
  if (/\b(paper|arxiv|architecture|moe|mixture of experts|fine-tuning|embeddings|rag)\b/.test(text)) {
    return 'research';
  }
  if (/\b(openai|deepmind|anthropic|meta ai|microsoft|nvidia|xai|amazon)\b/.test(text)) {
    return 'companies';
  }
  return fallback;
}

function buildLearningContext(article: {
  title: string;
  summary: string;
  category: NewsCategory;
}): { whatHappened: string; whyItMatters: string; whatToLearn: string } {
  const whatHappened = article.summary
    ? article.summary.slice(0, 240)
    : article.title;

  const whyByCategory: Record<NewsCategory, string> = {
    companies:
      'Major lab announcements shift platform pricing, API capabilities, and ecosystem partnerships.',
    models:
      'New model capabilities, context windows, and reasoning benchmarks directly change accuracy/cost trade-offs.',
    agents:
      'Advances in orchestration, tool calling, and memory directly impact autonomous agent reliability.',
    research:
      'Emerging architectures (MoE, RAG, inference-time compute) become tomorrow’s production developer patterns.',
    open_source:
      'Open-weight models and frameworks expand local self-hosting options and reduce vendor lock-in.',
    infrastructure:
      'Hardware, chip supply, and inference efficiency dictate latency and unit economics for AI apps.',
    startups:
      'Funding and acquisitions signal where enterprise AI demand and competitive moats are forming.',
    regulations:
      'Policy, copyright, and safety rules shape compliance requirements for deploying AI systems.',
  };

  const learnByCategory: Record<NewsCategory, string> = {
    companies: 'Evaluate how this impacts your provider abstraction and multi-model routing.',
    models: 'Compare benchmark gains, tool-calling reliability, and token pricing before migrating.',
    agents: 'Look for patterns applicable to LangGraph, structured tool schemas, and agent memory.',
    research: 'Study the core mechanism (RAG, embeddings, reasoning loops) for practical prototypes.',
    open_source: 'Inspect the repo/weights and test compatibility with local or hybrid pipelines.',
    infrastructure: 'Factor inference speed and cost-per-million-tokens into your app architecture.',
    startups: 'Separate verified product capabilities from funding hype when picking dependencies.',
    regulations: 'Ensure data privacy, citation, and human-in-the-loop approvals stay audit-ready.',
  };

  return {
    whatHappened,
    whyItMatters: whyByCategory[article.category],
    whatToLearn: learnByCategory[article.category],
  };
}

function parseRssOrAtom(
  xml: string,
  publisher: string,
  verification: NewsArticle['verificationStatus'],
  defaultCategory: NewsCategory
): Omit<NewsArticle, 'id' | 'isSaved' | 'retrievedAt'>[] {
  const items: Omit<NewsArticle, 'id' | 'isSaved' | 'retrievedAt'>[] = [];
  const rawItems = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || [];

  for (const block of rawItems.slice(0, 10)) {
    const title = stripHtml(block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
    let link =
      stripHtml(block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] || '') ||
      (block.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1] || '');
    link = link.trim();

    const rawDate =
      block.match(/<(pubDate|published|updated)[^>]*>([\s\S]*?)<\/\1>/i)?.[2] || '';
    const parsedTs = rawDate ? Date.parse(stripHtml(rawDate)) : NaN;
    const publicationDate = !Number.isNaN(parsedTs)
      ? new Date(parsedTs).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    const descRaw =
      block.match(/<(description|summary|content)[^>]*>([\s\S]*?)<\/\1>/i)?.[2] || '';
    const summary = stripHtml(descRaw).slice(0, 360) || title;

    if (!title || !link || !link.startsWith('http')) continue;

    const category = classifyNewsCategory(title, summary, defaultCategory);
    const context = buildLearningContext({ title, summary, category });

    items.push({
      title,
      publisher,
      sourceUrl: link,
      publicationDate,
      eventDate: publicationDate,
      category,
      summary,
      ...context,
      verificationStatus: verification,
    });
  }

  return items;
}

function mapNewsRow(r: Record<string, unknown>): NewsArticle {
  return {
    id: String(r.id),
    title: String(r.title),
    publisher: String(r.publisher),
    sourceUrl: String(r.source_url),
    publicationDate: String(r.publication_date),
    eventDate: r.event_date ? String(r.event_date) : null,
    category: (r.category as NewsCategory) || 'research',
    summary: String(r.summary),
    whatHappened: String(r.what_happened || ''),
    whyItMatters: String(r.why_it_matters || ''),
    whatToLearn: String(r.what_to_learn || ''),
    verificationStatus: (r.verification_status as NewsArticle['verificationStatus']) || 'verified_reputable',
    isSaved: Boolean(r.is_saved),
    retrievedAt: String(r.retrieved_at),
  };
}

function upsertNewsArticles(
  articles: Array<Omit<NewsArticle, 'id' | 'isSaved' | 'retrievedAt'>>
): NewsArticle[] {
  const db = getDb();
  const now = new Date().toISOString();

  const insertOrIgnore = db.prepare(`
    INSERT OR IGNORE INTO news_articles (
      id, title, publisher, source_url, publication_date, event_date, category,
      summary, what_happened, why_it_matters, what_to_learn, verification_status,
      is_saved, retrieved_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `);

  for (const a of articles) {
    insertOrIgnore.run(
      `news_${crypto.randomUUID().slice(0, 10)}`,
      a.title,
      a.publisher,
      a.sourceUrl,
      a.publicationDate,
      a.eventDate,
      a.category,
      a.summary,
      a.whatHappened,
      a.whyItMatters,
      a.whatToLearn,
      a.verificationStatus,
      now
    );
  }

  const rows = db
    .prepare('SELECT * FROM news_articles ORDER BY publication_date DESC, retrieved_at DESC LIMIT 80')
    .all();
  return rows.map(mapNewsRow);
}

export async function fetchLiveAiNews(options: {
  query?: string;
  category?: NewsCategory | 'all';
  days?: number;
  config?: ServerConfig;
}): Promise<{
  retrievedAt: string;
  sourcesChecked: string[];
  sourcesSucceeded: string[];
  errors: string[];
  articles: NewsArticle[];
}> {
  const sourcesChecked: string[] = [];
  const sourcesSucceeded: string[] = [];
  const errors: string[] = [];
  const collected: Array<Omit<NewsArticle, 'id' | 'isSaved' | 'retrievedAt'>> = [];

  // 1. Optional Tavily live search for targeted queries
  if (options.query && options.config?.tavilyApiKey?.trim()) {
    sourcesChecked.push('Tavily Search');
    try {
      const res = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: options.config.tavilyApiKey,
          query: `${options.query} AI news`,
          topic: 'news',
          days: options.days || 7,
          max_results: 8,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{ title?: string; url?: string; content?: string; published_date?: string }>;
        };
        sourcesSucceeded.push('Tavily Search');
        for (const r of data.results || []) {
          if (!r.title || !r.url) continue;
          const cat = classifyNewsCategory(r.title, r.content || '', 'companies');
          const summary = (r.content || r.title).slice(0, 340);
          collected.push({
            title: r.title,
            publisher: new URL(r.url).hostname.replace(/^www\./, ''),
            sourceUrl: r.url,
            publicationDate: r.published_date?.slice(0, 10) || new Date().toISOString().slice(0, 10),
            eventDate: r.published_date?.slice(0, 10) || null,
            category: cat,
            summary,
            ...buildLearningContext({ title: r.title, summary, category: cat }),
            verificationStatus: 'verified_reputable',
          });
        }
      }
    } catch (err) {
      errors.push(`Tavily: ${err instanceof Error ? err.message : 'failed'}`);
    }
  }

  // 2. Parallel RSS feeds (Official + Reputable Tech)
  const feedResults = await Promise.allSettled(
    RSS_FEEDS.map(async (feed) => {
      sourcesChecked.push(feed.publisher);
      const res = await fetch(feed.url, {
        headers: { 'User-Agent': 'RoomTwin-AINewsAgent/1.0' },
        signal: AbortSignal.timeout(6500),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const xml = await res.text();
      return { feed, parsed: parseRssOrAtom(xml, feed.publisher, feed.verification, feed.defaultCategory) };
    })
  );

  for (const res of feedResults) {
    if (res.status === 'fulfilled') {
      sourcesSucceeded.push(res.value.feed.publisher);
      collected.push(...res.value.parsed);
    } else {
      errors.push(String(res.reason));
    }
  }

  // 3. Hugging Face Daily Papers (Official research JSON API)
  sourcesChecked.push('Hugging Face Daily Papers');
  try {
    const hfRes = await fetch('https://huggingface.co/api/daily_papers?limit=8', {
      signal: AbortSignal.timeout(6500),
    });
    if (hfRes.ok) {
      sourcesSucceeded.push('Hugging Face Daily Papers');
      const papers = (await hfRes.json()) as Array<{
        publishedAt?: string;
        paper?: { id?: string; title?: string; summary?: string };
      }>;
      for (const item of papers) {
        const p = item.paper;
        if (!p?.id || !p?.title) continue;
        const summary = (p.summary || p.title).replace(/\s+/g, ' ').slice(0, 340);
        const pubDate = item.publishedAt?.slice(0, 10) || new Date().toISOString().slice(0, 10);
        collected.push({
          title: p.title,
          publisher: 'Hugging Face Daily Papers (arXiv)',
          sourceUrl: `https://huggingface.co/papers/${p.id}`,
          publicationDate: pubDate,
          eventDate: pubDate,
          category: 'research',
          summary,
          ...buildLearningContext({ title: p.title, summary, category: 'research' }),
          verificationStatus: 'verified_official',
        });
      }
    }
  } catch (err) {
    errors.push(`HF Daily Papers: ${err instanceof Error ? err.message : 'failed'}`);
  }

  // 4. Hacker News AI Algolia Search (for current discussions / model releases)
  sourcesChecked.push('Hacker News AI');
  try {
    const q = options.query?.trim() || 'AI LLM agent OpenAI Anthropic Gemini';
    const hnUrl = `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(
      q
    )}&tags=story&hitsPerPage=10`;
    const hnRes = await fetch(hnUrl, { signal: AbortSignal.timeout(6000) });
    if (hnRes.ok) {
      sourcesSucceeded.push('Hacker News AI');
      const data = (await hnRes.json()) as {
        hits?: Array<{ title?: string; url?: string; objectID?: string; created_at?: string }>;
      };
      for (const h of data.hits || []) {
        if (!h.title || !h.url) continue;
        const cat = classifyNewsCategory(h.title, '', 'agents');
        const pubDate = h.created_at?.slice(0, 10) || new Date().toISOString().slice(0, 10);
        collected.push({
          title: h.title,
          publisher: `Hacker News / ${new URL(h.url).hostname.replace(/^www\./, '')}`,
          sourceUrl: h.url,
          publicationDate: pubDate,
          eventDate: pubDate,
          category: cat,
          summary: h.title,
          ...buildLearningContext({ title: h.title, summary: h.title, category: cat }),
          verificationStatus: 'unverified_community',
        });
      }
    }
  } catch (err) {
    errors.push(`HN Algolia: ${err instanceof Error ? err.message : 'failed'}`);
  }

  const allStored = upsertNewsArticles(collected);

  // Filter returned view according to query / category / days
  const cutoffMs = Date.now() - (options.days || 7) * 24 * 60 * 60 * 1000;
  const qLower = (options.query || '').trim().toLowerCase();

  const filtered = allStored.filter((a) => {
    const pubMs = Date.parse(a.publicationDate);
    if (!Number.isNaN(pubMs) && pubMs < cutoffMs) return false;
    if (options.category && options.category !== 'all' && a.category !== options.category) {
      return false;
    }
    if (qLower) {
      const hay = `${a.title} ${a.summary} ${a.publisher} ${a.category}`.toLowerCase();
      const words = qLower.split(/\s+/).filter((w) => w.length >= 2);
      if (words.length > 0 && !words.some((w) => hay.includes(w))) {
        return false;
      }
    }
    return true;
  });

  return {
    retrievedAt: new Date().toISOString(),
    sourcesChecked,
    sourcesSucceeded,
    errors,
    articles: filtered,
  };
}

export function listStoredNews(options: { savedOnly?: boolean; category?: string; limit?: number } = {}) {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM news_articles ORDER BY publication_date DESC, retrieved_at DESC LIMIT ?')
    .all(options.limit || 60);

  return rows
    .map(mapNewsRow)
    .filter((a) => {
      if (options.savedOnly && !a.isSaved) return false;
      if (options.category && options.category !== 'all' && a.category !== options.category) return false;
      return true;
    });
}

export function setNewsArticleSaved(id: string, saved: boolean): NewsArticle | null {
  const db = getDb();
  db.prepare('UPDATE news_articles SET is_saved = ? WHERE id = ?').run(saved ? 1 : 0, id);
  const row = db.prepare('SELECT * FROM news_articles WHERE id = ?').get(id);
  return row ? mapNewsRow(row) : null;
}

export function getNewsPreferences(): NewsPreferences {
  const db = getDb();
  const row = db.prepare("SELECT * FROM news_preferences WHERE id = 'default'").get();
  if (!row) {
    return {
      briefingTime: '08:30',
      watchlistCompanies: ['OpenAI', 'Google DeepMind', 'Anthropic', 'NVIDIA'],
      topics: ['AI Agents', 'Reasoning Models', 'RAG'],
      schedulerPaused: false,
      lastDailyRun: null,
      lastWeeklyRun: null,
    };
  }
  return {
    briefingTime: String(row.briefing_time),
    watchlistCompanies: JSON.parse(String(row.watchlist_companies || '[]')) as string[],
    topics: JSON.parse(String(row.topics || '[]')) as string[],
    schedulerPaused: Boolean(row.scheduler_paused),
    lastDailyRun: row.last_daily_run ? String(row.last_daily_run) : null,
    lastWeeklyRun: row.last_weekly_run ? String(row.last_weekly_run) : null,
  };
}

export function updateNewsPreferences(patch: Partial<NewsPreferences>): NewsPreferences {
  const current = getNewsPreferences();
  const next: NewsPreferences = {
    briefingTime: patch.briefingTime ?? current.briefingTime,
    watchlistCompanies: patch.watchlistCompanies ?? current.watchlistCompanies,
    topics: patch.topics ?? current.topics,
    schedulerPaused: patch.schedulerPaused ?? current.schedulerPaused,
    lastDailyRun: patch.lastDailyRun !== undefined ? patch.lastDailyRun : current.lastDailyRun,
    lastWeeklyRun: patch.lastWeeklyRun !== undefined ? patch.lastWeeklyRun : current.lastWeeklyRun,
  };
  const db = getDb();
  db.prepare(`
    UPDATE news_preferences
    SET briefing_time = ?, watchlist_companies = ?, topics = ?, scheduler_paused = ?,
        last_daily_run = ?, last_weekly_run = ?
    WHERE id = 'default'
  `).run(
    next.briefingTime,
    JSON.stringify(next.watchlistCompanies),
    JSON.stringify(next.topics),
    next.schedulerPaused ? 1 : 0,
    next.lastDailyRun,
    next.lastWeeklyRun
  );
  return next;
}

export async function generateStructuredBriefing(
  briefingType: 'daily' | 'weekly',
  config?: ServerConfig
) {
  const days = briefingType === 'daily' ? 1 : 7;
  const live = await fetchLiveAiNews({ days: briefingType === 'daily' ? 3 : 7, config });
  const articles = live.articles.length > 0 ? live.articles : listStoredNews({ limit: 25 });

  const today = new Date().toISOString().slice(0, 10);
  const periodStart = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const periodLabel = `${periodStart} to ${today}`;

  // Prioritize official/reputable articles first, deduplicated
  const ranked = [...articles].sort((a, b) => {
    const score = (v: NewsArticle['verificationStatus']) =>
      v === 'verified_official' ? 3 : v === 'verified_reputable' ? 2 : 1;
    const diff = score(b.verificationStatus) - score(a.verificationStatus);
    if (diff !== 0) return diff;
    return b.publicationDate.localeCompare(a.publicationDate);
  });

  const payload = {
    briefingType,
    generatedAt: new Date().toISOString(),
    coveragePeriod: periodLabel,
    sourcesSucceeded: live.sourcesSucceeded,
    sourcesErrors: live.errors,
    noNewsFound: ranked.length === 0,
    topHeadlines: ranked.slice(0, 5),
    industryDevelopments: ranked.filter((a) => a.category === 'companies').slice(0, 4),
    modelAndToolReleases: ranked
      .filter((a) => a.category === 'models' || a.category === 'open_source')
      .slice(0, 4),
    researchSpotlight: ranked.filter((a) => a.category === 'research').slice(0, 4),
    startupsAndBusiness: ranked.filter((a) => a.category === 'startups').slice(0, 4),
    technicalDevelopments: ranked
      .filter((a) => a.category === 'agents' || a.category === 'infrastructure')
      .slice(0, 4),
    regulatoryUpdates: ranked.filter((a) => a.category === 'regulations').slice(0, 3),
    conceptWorthLearning:
      ranked[0]
        ? {
            topic: ranked[0].title,
            whyItMattersForBuilders: ranked[0].whatToLearn,
            sourceUrl: ranked[0].sourceUrl,
          }
        : null,
  };

  const db = getDb();
  const id = `brf_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO news_briefings (id, briefing_type, period_label, generated_at, content_json)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, briefingType, periodLabel, payload.generatedAt, JSON.stringify(payload));

  if (briefingType === 'daily') {
    updateNewsPreferences({ lastDailyRun: payload.generatedAt });
  } else {
    updateNewsPreferences({ lastWeeklyRun: payload.generatedAt });
  }

  return { id, ...payload };
}

export function listBriefings(limit = 10) {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM news_briefings ORDER BY generated_at DESC LIMIT ?')
    .all(limit);
  return rows.map((r) => ({
    id: String(r.id),
    briefingType: String(r.briefing_type) as 'daily' | 'weekly',
    periodLabel: String(r.period_label),
    generatedAt: String(r.generated_at),
    content: JSON.parse(String(r.content_json)) as Record<string, unknown>,
  }));
}
