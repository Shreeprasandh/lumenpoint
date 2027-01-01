import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage } from 'http';
import {
  checkRateLimit,
  getClientIp,
  handleChannelRequest,
  handleGenerateRequest,
  handleTranscriptRequest,
} from './server/handlers';

const MAX_BODY_BYTES = 150 * 1024;

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    req.on('data', (chunk: Buffer | string) => {
      size += typeof chunk === 'string' ? Buffer.byteLength(chunk) : chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw) as Record<string, unknown>);
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function lumenApiPlugin(geminiApiKey: string | undefined): Plugin {
  return {
    name: 'lumen-api-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) {
          next();
          return;
        }

        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        try {
          const body = await readJsonBody(req);
          const ip = getClientIp(req);
          let result: { status: number; data: unknown };

          if (req.url === '/api/transcript') {
            const rl = checkRateLimit(ip, 'transcript', 20);
            result = rl.allowed
              ? await handleTranscriptRequest(body)
              : { status: 429, data: { error: 'Too many requests right now. Please wait a minute or two and try again.' } };
          } else if (req.url === '/api/channel') {
            const rl = checkRateLimit(ip, 'channel', 20);
            result = rl.allowed
              ? await handleChannelRequest(body)
              : { status: 429, data: { error: 'Too many requests right now. Please wait a minute or two and try again.' } };
          } else if (req.url === '/api/generate') {
            const rl = checkRateLimit(ip, 'generate', 10);
            result = rl.allowed
              ? await handleGenerateRequest(body, geminiApiKey)
              : { status: 429, data: { error: 'Too many people are using Lumen Point right now. Please try again in a few minutes.' } };
          } else {
            res.statusCode = 404;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Unknown API route' }));
            return;
          }

          res.statusCode = result.status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(result.data));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : 'Internal server error',
            })
          );
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const geminiApiKey = env.GEMINI_API_KEY || env.VITE_GEMINI_API_KEY;

  return {
    plugins: [react(), lumenApiPlugin(geminiApiKey)],
    assetsInclude: ['**/*.png', '**/*.jpg', '**/*.jpeg', '**/*.svg'],
  };
});
