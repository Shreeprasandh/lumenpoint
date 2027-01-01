import type { IncomingMessage } from 'http';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { YoutubeTranscript } from 'youtube-transcript';

const rateBuckets = new Map<string, number[]>();

export function getClientIp(req: IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function checkRateLimit(
  ip: string,
  bucket: 'generate' | 'transcript' | 'channel',
  maxRequests: number,
  windowMs: number = 60_000
): { allowed: boolean; retryAfterSec?: number } {
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const recent = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);

  if (recent.length >= maxRequests) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    rateBuckets.set(key, recent);
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  rateBuckets.set(key, recent);
  return { allowed: true };
}

export interface MindmapNodeData {
  id: string;
  label: string;
  category: 'core' | 'concept' | 'detail' | 'example';
  summary: string;
}

export interface MindmapEdgeData {
  source: string;
  target: string;
  label?: string;
}

export interface ConceptStep {
  step: number;
  title: string;
  explanation: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface StudyPackPayload {
  summary: string;
  keyTakeaways: string[];
  mindmap: {
    nodes: MindmapNodeData[];
    edges: MindmapEdgeData[];
  };
  conceptFlow: ConceptStep[];
  quiz: QuizQuestion[];
}

export function extractVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (url.hostname.includes('youtu.be')) {
      const id = url.pathname.replace(/^\//, '').split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    const vParam = url.searchParams.get('v');
    if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam;
    const match = url.pathname.match(/\/(?:shorts|embed|live)\/([a-zA-Z0-9_-]{11})/);
    if (match) return match[1];
  } catch {
    // Fallback regex if URL parsing fails
    const match = trimmed.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([a-zA-Z0-9_-]{11})/);
    if (match) return match[1];
  }
  return null;
}

async function fetchOEmbed(videoId: string) {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: string; author_name?: string; thumbnail_url?: string };
    return {
      title: data.title || `YouTube Video (${videoId})`,
      author: data.author_name || 'YouTube Creator',
      thumbnail: data.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    };
  } catch {
    return null;
  }
}

export async function handleTranscriptRequest(body: {
  urlOrId?: string;
  fallbackText?: string;
  title?: string;
}) {
  const rawInput = body.urlOrId?.trim() || '';
  const fallbackText = body.fallbackText?.trim() || '';
  const videoId = rawInput ? extractVideoId(rawInput) : null;

  if (!videoId && !fallbackText) {
    return {
      status: 400,
      data: { error: 'Provide a valid YouTube URL, video ID, or paste transcript/notes.' },
    };
  }

  const meta = videoId
    ? (await fetchOEmbed(videoId)) || {
        title: body.title || `YouTube Video (${videoId})`,
        author: 'YouTube Creator',
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      }
    : {
        title: body.title || 'Custom Study Notes',
        author: 'Manual Input',
        thumbnail: '',
      };

  if (fallbackText) {
    return {
      status: 200,
      data: {
        videoId: videoId || `custom-${Date.now()}`,
        ...meta,
        transcript: fallbackText.slice(0, 30000),
        source: 'manual' as const,
        needsManualTranscript: false,
      },
    };
  }

  try {
    const segments = await YoutubeTranscript.fetchTranscript(videoId!);
    const transcriptText = segments
      .map((s) => s.text.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join(' ');

    if (!transcriptText) {
      return {
        status: 200,
        data: {
          videoId,
          ...meta,
          transcript: '',
          source: 'youtube' as const,
          needsManualTranscript: true,
          message: 'No captions were returned for this video. Paste transcript or notes below to generate.',
        },
      };
    }

    return {
      status: 200,
      data: {
        videoId,
        ...meta,
        transcript: transcriptText.slice(0, 30000),
        source: 'youtube' as const,
        needsManualTranscript: false,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Transcript unavailable';
    return {
      status: 200,
      data: {
        videoId,
        ...meta,
        transcript: '',
        source: 'youtube' as const,
        needsManualTranscript: true,
        message: `Could not auto-fetch captions (${msg}). Paste the transcript or key notes to continue.`,
      },
    };
  }
}

const ALLOWED_YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com']);

async function resolveChannelId(input: string): Promise<string | null> {
  const trimmed = input.trim();
  if (/^UC[a-zA-Z0-9_-]{20,}$/.test(trimmed)) return trimmed;

  const channelMatch = trimmed.match(/youtube\.com\/channel\/(UC[a-zA-Z0-9_-]+)/);
  if (channelMatch) return channelMatch[1];

  let targetUrl: string;
  if (trimmed.startsWith('@')) {
    targetUrl = `https://www.youtube.com/${trimmed}`;
  } else if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    targetUrl = `https://www.youtube.com/@${trimmed.replace(/^@/, '')}`;
  } else {
    targetUrl = trimmed;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(targetUrl);
  } catch {
    return null;
  }

  // Prevent SSRF: allow only public HTTPS YouTube hosts
  if (parsedUrl.protocol !== 'https:' || !ALLOWED_YT_HOSTS.has(parsedUrl.hostname.toLowerCase())) {
    return null;
  }

  try {
    const res = await fetch(parsedUrl.toString(), {
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const idMatch =
      html.match(/"externalId":"(UC[a-zA-Z0-9_-]+)"/) ||
      html.match(/"channelId":"(UC[a-zA-Z0-9_-]+)"/) ||
      html.match(/channel_id=(UC[a-zA-Z0-9_-]+)/);
    return idMatch ? idMatch[1] : null;
  } catch {
    return null;
  }
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export async function handleChannelRequest(body: { channelInput?: string }) {
  const input = body.channelInput?.trim() || '';
  if (!input) {
    return { status: 400, data: { error: 'Provide a YouTube channel URL, @handle, or Channel ID.' } };
  }

  const channelId = await resolveChannelId(input);
  if (!channelId) {
    return {
      status: 404,
      data: { error: 'Could not resolve that YouTube channel. Try pasting the UC... Channel ID or @handle.' },
    };
  }

  try {
    const feedRes = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!feedRes.ok) {
      return { status: 502, data: { error: `YouTube RSS feed returned ${feedRes.status}` } };
    }
    const xml = await feedRes.text();
    const channelTitleMatch = xml.match(/<feed[\s\S]*?<title>([\s\S]*?)<\/title>/);
    const channelTitle = channelTitleMatch ? decodeXmlEntities(channelTitleMatch[1].trim()) : channelId;

    const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)];
    const videos = entries.slice(0, 15).map((match) => {
      const entry = match[1];
      const videoId = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1] || '';
      const title = decodeXmlEntities(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1]?.trim() || 'Untitled');
      const publishedAt = entry.match(/<published>([^<]+)<\/published>/)?.[1] || '';
      const thumbnail =
        entry.match(/<media:thumbnail[^>]+url="([^"]+)"/)?.[1] ||
        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

      return { id: videoId, videoId, title, publishedAt, thumbnail };
    });

    return {
      status: 200,
      data: { channelId, channelTitle, videos },
    };
  } catch (err) {
    return {
      status: 500,
      data: { error: err instanceof Error ? err.message : 'Failed to fetch channel feed' },
    };
  }
}

const MODEL_CANDIDATES = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite-preview',
  'gemini-flash-latest',
  'gemma-4-31b-it',
];

async function generateWithFallback(
  apiKey: string,
  prompt: string,
  jsonMode: boolean
): Promise<string> {
  const genAI = new GoogleGenerativeAI(apiKey);
  let lastError: unknown;

  for (const modelName of MODEL_CANDIDATES) {
    const supportsJsonMime = jsonMode && !modelName.startsWith('gemma-');
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          ...(supportsJsonMime
            ? { generationConfig: { responseMimeType: 'application/json' } }
            : {}),
        });
        const result = await model.generateContent(prompt);
        const text = result.response.text();
        if (text) return text;
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : '';
        const isTransient = msg.includes('503') || msg.includes('429') || msg.includes('high demand');
        if (isTransient && attempt === 0) {
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }
        break;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('HIGH_DEMAND');
}

function toFriendlyAiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : '';
  if (
    msg.includes('503') ||
    msg.includes('429') ||
    msg.includes('high demand') ||
    msg.includes('quota') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('HIGH_DEMAND')
  ) {
    return {
      status: 503,
      message: 'Too many people are using Lumen Point right now. Please try again in a few minutes.',
    };
  }
  return {
    status: 502,
    message: 'Something went wrong while generating your study pack. Please try again in a moment.',
  };
}

export async function handleGenerateRequest(
  body: {
    mode?: 'full' | 'chat';
    title?: string;
    transcript?: string;
    question?: string;
    history?: { role: 'user' | 'assistant'; content: string }[];
  },
  apiKey?: string
) {
  if (!apiKey) {
    return {
      status: 500,
      data: { error: 'Server is missing GEMINI_API_KEY / VITE_GEMINI_API_KEY in .env.' },
    };
  }

  const title = body.title?.trim() || 'Untitled Video';
  const transcript = (body.transcript || '').trim().slice(0, 24000);
  if (!transcript) {
    return { status: 400, data: { error: 'Transcript or study text is required.' } };
  }

  if (body.mode === 'chat') {
    const question = body.question?.trim() || '';
    if (!question) {
      return { status: 400, data: { error: 'Question is required for chat mode.' } };
    }
    const recentHistory = (body.history || [])
      .slice(-6)
      .map((m) => `${m.role === 'user' ? 'Learner' : 'Tutor'}: ${m.content}`)
      .join('\n');

    const prompt = `You are Lumen Point's human-sounding learning tutor. Answer the learner's question using ONLY the video/study transcript below.

Style rules (CRITICAL):
- Write in natural, clear, conversational English — like a sharp, friendly mentor explaining over coffee.
- NEVER use markdown asterisks (* or **) or bullet symbols (*). Use plain, well-formed sentences and short paragraphs. If listing items, use simple numbered lines (1., 2., 3.) with plain text.
- Be concise, accurate, and honest if something isn't covered in the transcript.

Video Title: "${title}"
Transcript:
"""
${transcript}
"""

${recentHistory ? `Recent Conversation:\n${recentHistory}\n` : ''}
Learner Question: ${question}`;

    try {
      const answer = await generateWithFallback(apiKey, prompt, false);
      return { status: 200, data: { answer } };
    } catch (err) {
      const friendly = toFriendlyAiError(err);
      return { status: friendly.status, data: { error: friendly.message } };
    }
  }

  const structuredPrompt = `You are Lumen Point's visual knowledge architect. Distill the following video transcript into a structured interactive study pack.

Video Title: "${title}"
Transcript:
"""
${transcript}
"""

Return ONLY valid JSON matching this exact TypeScript shape:
{
  "summary": "2-3 sentence executive synthesis of the core thesis",
  "keyTakeaways": ["4 to 6 crisp, actionable takeaways"],
  "mindmap": {
    "nodes": [
      { "id": "root", "label": "Short Core Topic (max 5 words)", "category": "core", "summary": "1-2 sentence explanation" },
      { "id": "c1", "label": "Main Pillar 1", "category": "concept", "summary": "1-2 sentence explanation" }
    ],
    "edges": [
      { "source": "root", "target": "c1", "label": "relates to" }
    ]
  },
  "conceptFlow": [
    { "step": 1, "title": "Step Title", "explanation": "Clear 1-2 sentence explanation of how this connects" }
  ],
  "quiz": [
    {
      "question": "Conceptual question testing understanding",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Why the correct option is right"
    }
  ]
}

Rules:
- Create 12 to 16 rich mindmap nodes: 1 "core" node ("root"), 4-5 "concept" nodes connected to "root", and 7-10 "detail" or "example" nodes connected to the concepts so the map captures real depth and nuance.
- Every node id must be unique and referenced accurately in edges.
- Keep node labels crisp (2-5 words) so they fit cleanly inside visual cards, and write thorough 1-2 sentence summaries for every node.
- Create 4 to 5 conceptFlow steps showing how ideas build on each other.
- Create 5 to 6 high-signal quiz questions covering the most important concepts, trade-offs, and core arguments from the video (no trivial questions).
- Write all text in natural, clean, human-readable prose without any markdown asterisks (* or **).`;

  try {
    const raw = await generateWithFallback(apiKey, structuredPrompt, true);
    const stripped = raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    const jsonMatch = stripped.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('AI response did not contain valid JSON');
    }
    const parsed = JSON.parse(jsonMatch[0]) as StudyPackPayload;
    return { status: 200, data: parsed };
  } catch (err) {
    const friendly = toFriendlyAiError(err);
    return { status: friendly.status, data: { error: friendly.message } };
  }
}
