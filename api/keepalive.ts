import type { IncomingMessage, ServerResponse } from 'http';

export default async function handler(
  _req: IncomingMessage,
  res: ServerResponse & { status: (code: number) => { json: (data: unknown) => void } }
) {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !serviceKey) {
    res.status(500).json({ ok: false, error: 'Missing Supabase env vars' });
    return;
  }

  try {
    const authRes = await fetch(`${supabaseUrl}/auth/v1/health`, {
      headers: { apikey: serviceKey },
    });
    const restRes = await fetch(`${supabaseUrl}/rest/v1/study_packs?select=id&limit=1`, {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    });

    res.status(200).json({
      ok: authRes.ok,
      authStatus: authRes.status,
      restStatus: restRes.status,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Keepalive failed',
    });
  }
}
