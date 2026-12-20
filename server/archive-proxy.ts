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

  const fetchOnce = () =>
    fetch(resolved.targetUrl.toString(), {
      method: resolved.method,
      redirect: 'follow',
      headers:
        resolved.method === 'POST'
          ? { 'Content-Type': 'text/plain;charset=utf-8' }
          : { Accept: 'application/json' },
      body: resolved.method === 'POST' ? resolved.bodyJson : undefined,
      signal: AbortSignal.timeout(25_000),
    });

  try {
    let response = await fetchOnce();
    if (resolved.method === 'GET' && response.status >= 500) {
      response = await fetchOnce();
    }

    const rawText = await response.text();
    if (!response.ok) {
      const statusHintMap: Record<number, string> = {
        401: 'Google Apps Script menolak akses (401). Pastikan "Yang memiliki akses" diatur ke "Siapa saja" (Anyone).',
        403: 'Google Apps Script menolak izin akses (403). Periksa izin Drive dan pengaturan akses deployment "Siapa saja".',
        404: 'URL Web App Google Apps Script tidak ditemukan (404). Pastikan URL deployment .../exec masih aktif.',
        413: 'Ukuran data unggahan terlalu besar untuk Google Apps Script (413).',
      };
      return {
        status: 502,
        body: {
          error:
            statusHintMap[response.status] ??
            `Google Apps Script merespons status ${response.status}. Periksa URL deployment dan izin akses.`,
        },
      };
    }

    const trimmed = rawText.trim();
    const lower = trimmed.toLowerCase();
    const looksLikeHtml =
      lower.startsWith('<!doctype') ||
      lower.startsWith('<html') ||
      lower.startsWith('<head') ||
      lower.startsWith('<body') ||
      lower.startsWith('<script') ||
      lower.startsWith('<meta');

    if (looksLikeHtml) {
      let htmlHint =
        'Google Apps Script mengembalikan halaman HTML, bukan JSON. Pastikan Code.gs sudah disimpan (Ctrl+S), di-deploy sebagai Web App berakhiran /exec, dan "Yang memiliki akses" diatur ke "Siapa saja" (Anyone).';

      if (resolved.targetUrl.pathname.endsWith('/dev')) {
        htmlHint =
          'URL yang dipakai berakhiran /dev (khusus mode uji editor). Gunakan URL deployment Web App yang berakhiran /exec.';
      } else if (
        response.url.includes('accounts.google.com') ||
        lower.includes('servicelogin')
      ) {
        htmlHint =
          'Google Apps Script meminta login akun Google. Ubah pengaturan deployment "Yang memiliki akses" menjadi "Siapa saja" (Anyone), lalu buat deployment baru atau perbarui deployment.';
      } else if (lower.includes('script function not found')) {
        htmlHint =
          'Fungsi doGet atau doPost tidak ditemukan di deployment Apps Script. Pastikan kode Code.gs sudah disalin lengkap, disimpan (Ctrl+S), lalu buat Deployment baru.';
      } else if (lower.includes('did not return anything')) {
        htmlHint =
          'Fungsi doGet/doPost berjalan tetapi tidak mengembalikan JSON. Pastikan return jsonResponse(...) tidak terhapus di Code.gs.';
      } else if (
        lower.includes('authorization is required') ||
        lower.includes('permission')
      ) {
        htmlHint =
          'Apps Script belum memiliki izin akses Google Drive. Buka editor Apps Script, jalankan atau deploy ulang Web App, lalu selesaikan persetujuan izin akses Drive.';
      }

      return {
        status: 422,
        body: { error: htmlHint },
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
            'Respons dari Google Apps Script bukan format JSON yang valid. Periksa fungsi doGet/doPost pada Code.gs dan pastikan sudah disimpan lalu di-deploy ulang.',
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
