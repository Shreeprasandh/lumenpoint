import type { IncomingMessage, ServerResponse } from 'http';
import { checkRateLimit, getClientIp, handleTranscriptRequest } from '../server/handlers';

export default async function handler(
  req: IncomingMessage & { body?: Record<string, unknown> },
  res: ServerResponse & { status: (code: number) => { json: (data: unknown) => void } }
) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const rl = checkRateLimit(getClientIp(req), 'transcript', 20);
  if (!rl.allowed) {
    res.status(429).json({ error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.` });
    return;
  }
  const result = await handleTranscriptRequest(req.body || {});
  res.status(result.status).json(result.data);
}
