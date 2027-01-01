import type { IncomingMessage, ServerResponse } from 'http';
import { checkRateLimit, getClientIp, handleGenerateRequest } from '../server/handlers';

export default async function handler(
  req: IncomingMessage & { body?: Record<string, unknown> },
  res: ServerResponse & { status: (code: number) => { json: (data: unknown) => void } }
) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const rl = checkRateLimit(getClientIp(req), 'generate', 10);
  if (!rl.allowed) {
    res.status(429).json({
      error: `Too many people are using Lumen Point right now. Please try again in ${Math.max(1, Math.ceil((rl.retryAfterSec || 60) / 60))} minute(s).`,
    });
    return;
  }
  const apiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY;
  const result = await handleGenerateRequest(req.body || {}, apiKey);
  res.status(result.status).json(result.data);
}
