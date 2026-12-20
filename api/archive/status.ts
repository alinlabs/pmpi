import { getServerArchiveConfigStatus } from '../../server/archive-proxy.ts';

interface VercelRequestLike {
  method?: string;
}

interface VercelResponseLike {
  setHeader(name: string, value: string): void;
  status(code: number): VercelResponseLike;
  json(body: unknown): void;
}

export default function handler(req: VercelRequestLike, res: VercelResponseLike): void {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  res.status(200).json(getServerArchiveConfigStatus(process.env));
}
