import { executeGasProxy } from '../../server/archive-proxy.ts';

interface VercelRequestLike {
  method?: string;
  body?: unknown;
}

interface VercelResponseLike {
  setHeader(name: string, value: string): void;
  status(code: number): VercelResponseLike;
  json(body: unknown): void;
}

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '16mb',
    },
  },
};

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike,
): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  let parsedBody: unknown = req.body;
  if (Buffer.isBuffer(parsedBody)) {
    parsedBody = parsedBody.toString('utf8');
  }
  if (typeof parsedBody === 'string') {
    try {
      parsedBody = JSON.parse(parsedBody);
    } catch {
      res.status(400).json({ error: 'Format JSON tidak valid.' });
      return;
    }
  }

  const result = await executeGasProxy(parsedBody, process.env);
  res.status(result.status).json(result.body);
}
