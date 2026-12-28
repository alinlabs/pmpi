import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  handleArchiveStatusRequest,
  handleGasProxyRequest,
} from './server/archive-proxy.ts';
import {
  defaultPushServerManager,
  endpointRequestSchema,
  subscribeRequestSchema,
  syncRequestSchema,
} from './server/push-service.ts';
import { EsignStoreError, defaultEsignJsonStore } from './server/esign-store.ts';

async function createServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', true);

  app.get('/api/archive/status', (req, res) => {
    handleArchiveStatusRequest(req, res);
  });

  app.post(
    '/api/archive/gas-proxy',
    express.json({ limit: '16mb' }),
    (req, res) => {
      void handleGasProxyRequest(req, res);
    },
  );

  app.use(express.json({ limit: '512kb' }));

  app.get('/api/push/status', (_req, res) => {
    const publicKey = defaultPushServerManager.getPublicKey();
    res.json({
      configured: Boolean(publicKey),
      publicKey,
      subscriptionCount: defaultPushServerManager.getSubscriptionCount(),
    });
  });

  app.get('/api/push/vapid-public-key', (_req, res) => {
    const publicKey = defaultPushServerManager.getPublicKey();
    res.json({ publicKey });
  });

  app.post('/api/push/subscribe', (req, res) => {
    const parsed = subscribeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Payload langganan notifikasi tidak valid.',
      });
      return;
    }

    const saved = defaultPushServerManager.upsertSubscription(parsed.data);
    res.json({
      ok: true,
      dailyTime: saved.schedule.dailyTime,
      timeZone: saved.schedule.timeZone,
      lastSentDate: saved.lastSentDate,
    });
  });

  app.post('/api/push/sync', (req, res) => {
    const parsed = syncRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Payload sinkronisasi jadwal notifikasi tidak valid.',
      });
      return;
    }

    const updated = defaultPushServerManager.syncSubscription(parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Langganan perangkat tidak ditemukan.' });
      return;
    }

    res.json({
      ok: true,
      dailyTime: updated.schedule.dailyTime,
      timeZone: updated.schedule.timeZone,
      lastSentDate: updated.lastSentDate,
    });
  });

  app.post('/api/push/unsubscribe', (req, res) => {
    const parsed = endpointRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Endpoint langganan tidak valid.' });
      return;
    }
    const removed = defaultPushServerManager.removeSubscription(parsed.data.endpoint);
    res.json({ ok: true, removed });
  });

  app.post('/api/push/test', async (req, res) => {
    const parsed = endpointRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Endpoint langganan tidak valid.' });
      return;
    }
    const result = await defaultPushServerManager.sendTestNotification(
      parsed.data.endpoint,
    );
    if (!result.sent) {
      res
        .status(result.reason === 'subscription-not-found' ? 404 : 502)
        .json({ ok: false, reason: result.reason });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/esign/history', (_req, res) => {
    try {
      const items = defaultEsignJsonStore.listHistory();
      res.json({ items });
    } catch (error) {
      if (error instanceof EsignStoreError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: 'Gagal memuat riwayat QR Verify.' });
    }
  });

  app.get('/api/esign/verify', (req, res) => {
    const token = typeof req.query.auth === 'string' ? req.query.auth.trim() : '';
    if (!token) {
      res.status(400).json({ error: 'Parameter token auth wajib disertakan.' });
      return;
    }
    try {
      const record = defaultEsignJsonStore.findByToken(token);
      if (!record) {
        res.status(404).json({ error: 'Token tanda tangan tidak ditemukan.' });
        return;
      }
      res.json({ record });
    } catch (error) {
      if (error instanceof EsignStoreError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: 'Gagal memverifikasi token tanda tangan.' });
    }
  });

  app.post('/api/esign/verify', (req, res) => {
    try {
      const record = defaultEsignJsonStore.createRecord(req.body);
      res.status(201).json({ record });
    } catch (error) {
      if (error instanceof EsignStoreError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: 'Gagal menyimpan data QR Verify.' });
    }
  });

  app.delete('/api/esign/:id', (req, res) => {
    try {
      const removed = defaultEsignJsonStore.deleteById(req.params.id);
      if (!removed) {
        res.status(404).json({ error: 'Data verifikasi tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      if (error instanceof EsignStoreError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: 'Gagal menghapus data QR Verify.' });
    }
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError) {
      res.status(400).json({ error: 'Format JSON tidak valid.' });
      return;
    }
    res.status(500).json({ error: 'Terjadi kesalahan pada layanan notifikasi server.' });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexHtmlPath)) {
        res.sendFile(indexHtmlPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  defaultPushServerManager.startScheduler(30_000);

  app.listen(port, '0.0.0.0', () => {
    console.log(`HR PMPI server listening on http://0.0.0.0:${port}`);
  });
}

void createServer();
