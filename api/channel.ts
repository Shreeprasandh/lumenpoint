import type { IncomingMessage, ServerResponse } from 'http';
import { handleChannelRequest } from '../server/handlers';

export default async function handler(req: IncomingMessage & { body?: Record<string, unknown> }, res: ServerResponse & { status: (code: number) => { json: (data: unknown) => void } }) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const result = await handleChannelRequest(req.body || {});
  res.status(result.status).json(result.data);
}
