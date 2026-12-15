import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  normalizeGoogleDriveFolderId,
  validateGoogleAppsScriptUrl,
} from '../src/features/archive/archive-utils.ts';

export const gasProxyRequestSchema = z.object({
  scriptUrl: z.string().optional(),
  method: z.enum(['GET', 'POST']).default('GET'),
  query: z.record(z.string(), z.string()).optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
});

export type GasProxyRequestInput = z.infer<typeof gasProxyRequestSchema>;

export interface ArchiveServerStatus {
  serverConfigured: boolean;
  hasScriptUrl: boolean;
  hasFolderId: boolean;
  scriptUrlValid: boolean;
  configError: string | null;
}

export function getServerArchiveConfigStatus(
  env: Record<string, string | undefined> = process.env,
): ArchiveServerStatus {
  const rawScriptUrl = env.GOOGLE_APPS_SCRIPT_URL?.trim() ?? '';
  const rawFolderId = env.GOOGLE_DRIVE_FOLDER_ID?.trim() ?? '';
  const hasScriptUrl = Boolean(rawScriptUrl);
  const hasFolderId = Boolean(normalizeGoogleDriveFolderId(rawFolderId));

  if (!hasScriptUrl) {
    return {
      serverConfigured: false,
      hasScriptUrl: false,
      hasFolderId,
      scriptUrlValid: false,
      configError: null,
    };
  }

  const check = validateGoogleAppsScriptUrl(rawScriptUrl);
  return {
    serverConfigured: check.valid,
    hasScriptUrl: true,
    hasFolderId,
    scriptUrlValid: check.valid,
    configError: check.valid
      ? null
      : (check.error ?? 'URL Google Apps Script pada Secret server tidak valid.'),
  };
}

export type ResolvedGasProxyTarget =
  | {
      ok: true;
      targetUrl: URL;
      method: 'GET' | 'POST';
      bodyJson?: string;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

export function resolveGasProxyTarget(
  input: GasProxyRequestInput,
  env: Record<string, string | undefined> = process.env,
): ResolvedGasProxyTarget {
  const localScriptUrl = input.scriptUrl?.trim() ?? '';
  const envScriptUrl = env.GOOGLE_APPS_SCRIPT_URL?.trim() ?? '';
  const effectiveScriptUrl = localScriptUrl || envScriptUrl;

  if (!effectiveScriptUrl) {
    return {
      ok: false,
      status: 400,
      error:
        'URL Google Apps Script belum dikonfigurasi pada Secret server (GOOGLE_APPS_SCRIPT_URL) maupun pengaturan lokal.',
    };
  }

  const urlValidation = validateGoogleAppsScriptUrl(effectiveScriptUrl);
  if (!urlValidation.valid) {
    return {
      ok: false,
      status: 400,
      error: urlValidation.error ?? 'URL Google Apps Script tidak diizinkan.',
    };
  }

  const envFolderId = normalizeGoogleDriveFolderId(
    env.GOOGLE_DRIVE_FOLDER_ID?.trim() ?? '',
  );
  const envToken = env.GOOGLE_APPS_SCRIPT_TOKEN?.trim() ?? '';

  let targetUrl: URL;
  try {
    targetUrl = new URL(urlValidation.normalizedUrl);
    if (input.query) {
      for (const [key, value] of Object.entries(input.query)) {
        if (value) {
          if (key === 'folderId') {
            const normalizedFolder = normalizeGoogleDriveFolderId(value);
            if (normalizedFolder) {
              targetUrl.searchParams.set(key, normalizedFolder);
            }
          } else {
            targetUrl.searchParams.set(key, value);
          }
        }
      }
    }

    if (
      input.method === 'GET' &&
      envFolderId &&
      !targetUrl.searchParams.get('folderId')
    ) {
      targetUrl.searchParams.set('folderId', envFolderId);
    }

    if (
      input.method === 'GET' &&
      envToken &&
      !targetUrl.searchParams.get('token')
    ) {
      targetUrl.searchParams.set('token', envToken);
    }
  } catch {
    return {
      ok: false,
      status: 400,
      error: 'URL Google Apps Script tidak dapat diproses.',
    };
  }

  let bodyJson: string | undefined;
  if (input.method === 'POST') {
    const nextPayload: Record<string, unknown> = { ...(input.payload ?? {}) };
    const existingParentId =
      typeof nextPayload.parentId === 'string'
        ? normalizeGoogleDriveFolderId(nextPayload.parentId)
        : '';
    const existingFolderId =
      typeof nextPayload.folderId === 'string'
        ? normalizeGoogleDriveFolderId(nextPayload.folderId)
        : '';

    if (existingParentId) {
      nextPayload.parentId = existingParentId;
    } else if (envFolderId) {
      nextPayload.parentId = envFolderId;
    }

    if (existingFolderId) {
      nextPayload.folderId = existingFolderId;
    } else if (envFolderId) {
      nextPayload.folderId = envFolderId;
    }

    if (
      envToken &&
      (typeof nextPayload.token !== 'string' || !nextPayload.token.trim())
    ) {
      nextPayload.token = envToken;
    }

    bodyJson = JSON.stringify(nextPayload);
  }

  return {
    ok: true,
    targetUrl,
    method: input.method,
    bodyJson,
  };
}

export interface GasProxyExecutionResult {
  status: number;
  body: Record<string, unknown>;
}

export async function executeGasProxy(
  rawBody: unknown,
  env: Record<string, string | undefined> = process.env,
): Promise<GasProxyExecutionResult> {
  const parsed = gasProxyRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: 'Permintaan sinkronisasi Google Apps Script tidak valid.' },
    };
  }

  const resolved = resolveGasProxyTarget(parsed.data, env);
  if (!resolved.ok) {
    return {
      status: resolved.status,
      body: { error: resolved.error },
    };
  }

  try {
    const response = await fetch(resolved.targetUrl.toString(), {
      method: resolved.method,
      redirect: 'follow',
      headers:
        resolved.method === 'POST'
          ? { 'Content-Type': 'text/plain;charset=utf-8' }
          : { Accept: 'application/json' },
      body: resolved.method === 'POST' ? resolved.bodyJson : undefined,
      signal: AbortSignal.timeout(25_000),
    });

    const rawText = await response.text();
    if (!response.ok) {
      return {
        status: 502,
        body: {
          error: `Google Apps Script merespons status ${response.status}. Periksa URL deployment dan izin akses.`,
        },
      };
    }

    const trimmed = rawText.trim();
    if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) {
      return {
        status: 422,
        body: {
          error:
            'Google Apps Script mengembalikan halaman HTML, bukan JSON. Pastikan Web App di-deploy dengan akses "Anyone" (Siapa saja).',
        },
      };
    }

    let data: unknown;
    try {
      data = JSON.parse(trimmed);
    } catch {
      return {
        status: 422,
        body: {
          error:
            'Respons dari Google Apps Script bukan format JSON yang valid. Periksa fungsi doGet/doPost pada Code.gs.',
        },
      };
    }

    return {
      status: 200,
      body: { ok: true, data },
    };
  } catch (error) {
    const isTimeout =
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError');
    return {
      status: 504,
      body: {
        error: isTimeout
          ? 'Koneksi ke Google Apps Script melebihi batas waktu (25 detik). Coba sinkronkan ulang.'
          : 'Gagal menghubungi server Google Apps Script. Periksa koneksi internet atau URL Web App.',
      },
    };
  }
}

export function handleArchiveStatusRequest(_req: Request, res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
  res.json(getServerArchiveConfigStatus());
}

export async function handleGasProxyRequest(req: Request, res: Response): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  const result = await executeGasProxy(req.body);
  res.status(result.status).json(result.body);
}
