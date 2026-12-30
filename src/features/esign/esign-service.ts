import rawSeedData from '../../data/json/esign-verify-seed.json';
import {
  createEsignVerifyInputSchema,
  esignStoreFileSchema,
  esignVerifyRecordSchema,
  generateEsignToken,
  isValidEsignToken,
  type CreateEsignVerifyInput,
  type EsignVerifyRecord,
} from './esign-verify-helpers';

const LOCAL_CACHE_KEY = 'hr-pmpi-esign-verify-cache-v2';

function readSeedItems(): EsignVerifyRecord[] {
  const parsed = esignStoreFileSchema.safeParse(rawSeedData);
  return parsed.success ? parsed.data.items : [];
}

function readLocalCache(): EsignVerifyRecord[] | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return null;
    const parsedJson: unknown = JSON.parse(raw);
    const parsed = esignStoreFileSchema.safeParse(parsedJson);
    return parsed.success ? parsed.data.items : null;
  } catch {
    return null;
  }
}

function writeLocalCache(items: EsignVerifyRecord[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      LOCAL_CACHE_KEY,
      JSON.stringify({ schemaVersion: 1, items }),
    );
  } catch {
    // ignore storage quota failures
  }
}

function sortRecords(items: EsignVerifyRecord[]): EsignVerifyRecord[] {
  return [...items].sort((a, b) => {
    if (a.created_at !== b.created_at) {
      return b.created_at.localeCompare(a.created_at);
    }
    return b.id.localeCompare(a.id);
  });
}

function getFallbackItems(): EsignVerifyRecord[] {
  return sortRecords(readLocalCache() ?? readSeedItems());
}

export const esignService = {
  async listHistory(): Promise<EsignVerifyRecord[]> {
    try {
      const response = await fetch('/api/esign/history', {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        throw new Error('Server history unavailable');
      }
      const data = (await response.json()) as { items?: unknown };
      const list = Array.isArray(data.items) ? data.items : [];
      const validated = list
        .map((entry) => esignVerifyRecordSchema.safeParse(entry))
        .filter((res): res is { success: true; data: EsignVerifyRecord } => res.success)
        .map((res) => res.data);
      const sorted = sortRecords(validated);
      writeLocalCache(sorted);
      return sorted;
    } catch {
      return getFallbackItems();
    }
  },

  async verifyByToken(token: string): Promise<{
    found: boolean;
    record: EsignVerifyRecord | null;
    invalidFormat?: boolean;
  }> {
    const clean = token.trim();
    if (!isValidEsignToken(clean)) {
      return { found: false, record: null, invalidFormat: true };
    }

    try {
      const response = await fetch(
        `/api/esign/verify?auth=${encodeURIComponent(clean)}`,
        { headers: { Accept: 'application/json' } },
      );
      if (response.status === 404) {
        // Check local fallback cache just in case created offline
        const cached = getFallbackItems().find((item) => item.token === clean) ?? null;
        return { found: Boolean(cached), record: cached };
      }
      if (response.status === 400) {
        return { found: false, record: null, invalidFormat: true };
      }
      if (!response.ok) {
        throw new Error('Server verify unavailable');
      }
      const data = (await response.json()) as { record?: unknown };
      const parsed = esignVerifyRecordSchema.safeParse(data.record);
      if (!parsed.success) {
        return { found: false, record: null };
      }
      return { found: true, record: parsed.data };
    } catch {
      const fallback = getFallbackItems().find((item) => item.token === clean) ?? null;
      return { found: Boolean(fallback), record: fallback };
    }
  },

  async createRecord(input: CreateEsignVerifyInput): Promise<EsignVerifyRecord> {
    const parsed = createEsignVerifyInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message ?? 'Data QR Verify tidak valid.');
    }
    if (parsed.data.expires_at < parsed.data.created_at) {
      throw new Error(
        'Masa berlaku tanda tangan tidak boleh lebih awal dari tanggal dibuat.',
      );
    }

    const tokenToUse = parsed.data.token ?? generateEsignToken();
    const payload: CreateEsignVerifyInput = {
      ...parsed.data,
      token: tokenToUse,
    };

    try {
      const response = await fetch('/api/esign/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const errBody = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        if (response.status >= 400 && response.status < 500 && errBody?.error) {
          throw new Error(errBody.error);
        }
        throw new Error('Server create unavailable');
      }
      const data = (await response.json()) as { record?: unknown };
      const validated = esignVerifyRecordSchema.safeParse(data.record);
      if (!validated.success) {
        throw new Error('Respons server verifikasi tidak valid.');
      }
      const existing = getFallbackItems().filter((item) => item.id !== validated.data.id);
      writeLocalCache(sortRecords([validated.data, ...existing]));
      return validated.data;
    } catch (err) {
      if (
        err instanceof Error &&
        err.message !== 'Server create unavailable' &&
        !err.message.includes('fetch') &&
        !err.message.includes('NetworkError')
      ) {
        throw err;
      }
      const existing = getFallbackItems();
      const localRecord: EsignVerifyRecord = {
        id: `esg-local-${Date.now().toString(36)}`,
        employee_id: payload.employee_id,
        document_type: payload.document_type,
        created_at: payload.created_at,
        expires_at: payload.expires_at,
        description: payload.description,
        token: tokenToUse,
      };
      writeLocalCache(sortRecords([localRecord, ...existing]));
      return localRecord;
    }
  },

  async deleteRecord(id: string): Promise<boolean> {
    try {
      const response = await fetch(`/api/esign/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
      });
      if (response.ok || response.status === 404) {
        const next = getFallbackItems().filter((item) => item.id !== id);
        writeLocalCache(next);
        return response.ok;
      }
      throw new Error('Server delete unavailable');
    } catch {
      const prev = getFallbackItems();
      const next = prev.filter((item) => item.id !== id);
      writeLocalCache(next);
      return next.length !== prev.length;
    }
  },
};
