import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  createEsignVerifyInputSchema,
  esignStoreFileSchema,
  generateEsignToken,
  isValidEsignToken,
  type CreateEsignVerifyInput,
  type EsignStoreFile,
  type EsignVerifyRecord,
} from '../src/features/esign/esign-verify-helpers.ts';

const DEFAULT_STORE_PATH = path.resolve(
  import.meta.dirname,
  '..',
  'src',
  'data',
  'json',
  'esign-verify-seed.json',
);

export class EsignStoreError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = 'EsignStoreError';
    this.statusCode = statusCode;
  }
}

export class EsignJsonStore {
  private readonly filePath: string;

  constructor(filePath = DEFAULT_STORE_PATH) {
    this.filePath = path.resolve(filePath);
  }

  private readStore(): EsignStoreFile {
    try {
      if (!fs.existsSync(this.filePath)) {
        return { schemaVersion: 1, items: [] };
      }
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const parsedJson: unknown = JSON.parse(raw);
      const validated = esignStoreFileSchema.safeParse(parsedJson);
      if (!validated.success) {
        return { schemaVersion: 1, items: [] };
      }
      return validated.data;
    } catch {
      throw new EsignStoreError('Gagal membaca data verifikasi tanda tangan.', 500);
    }
  }

  private writeStore(store: EsignStoreFile): void {
    const dir = path.dirname(this.filePath);
    const tmpPath = path.join(dir, `.esign-tmp-${crypto.randomBytes(6).toString('hex')}.json`);
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(tmpPath, `${JSON.stringify(store, null, 2)}\n`, 'utf-8');
      fs.renameSync(tmpPath, this.filePath);
    } catch {
      try {
        if (fs.existsSync(tmpPath)) {
          fs.unlinkSync(tmpPath);
        }
      } catch {
        // ignore cleanup error
      }
      throw new EsignStoreError('Gagal menyimpan data verifikasi tanda tangan.', 500);
    }
  }

  listHistory(): EsignVerifyRecord[] {
    const store = this.readStore();
    return [...store.items].sort((a, b) => {
      if (a.created_at !== b.created_at) {
        return b.created_at.localeCompare(a.created_at);
      }
      return b.id.localeCompare(a.id);
    });
  }

  findByToken(token: string): EsignVerifyRecord | null {
    const clean = token.trim();
    if (!isValidEsignToken(clean)) {
      throw new EsignStoreError('Format token verifikasi tidak valid.', 400);
    }
    const store = this.readStore();
    return store.items.find((item) => item.token === clean) ?? null;
  }

  createRecord(input: CreateEsignVerifyInput): EsignVerifyRecord {
    const parsed = createEsignVerifyInputSchema.safeParse(input);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? 'Data QR Verify tidak valid.';
      throw new EsignStoreError(firstIssue, 400);
    }

    const data = parsed.data;
    if (data.expires_at < data.created_at) {
      throw new EsignStoreError(
        'Masa berlaku tanda tangan tidak boleh lebih awal dari tanggal dibuat.',
        400,
      );
    }

    const store = this.readStore();
    const existingTokens = new Set(store.items.map((item) => item.token));

    let token = data.token?.trim() ?? '';
    if (token) {
      if (existingTokens.has(token)) {
        throw new EsignStoreError('Token verifikasi sudah digunakan.', 409);
      }
    } else {
      let attempts = 0;
      do {
        token = generateEsignToken();
        attempts += 1;
      } while (existingTokens.has(token) && attempts < 10);
      if (existingTokens.has(token)) {
        throw new EsignStoreError('Gagal membuat token unik. Silakan coba lagi.', 500);
      }
    }

    const record: EsignVerifyRecord = {
      id: `esg-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      employee_id: data.employee_id,
      document_type: data.document_type,
      created_at: data.created_at,
      expires_at: data.expires_at,
      description: data.description,
      token,
    };

    this.writeStore({
      schemaVersion: store.schemaVersion,
      items: [record, ...store.items],
    });

    return record;
  }

  deleteById(id: string): boolean {
    const cleanId = id.trim();
    if (!cleanId || cleanId.length > 80) {
      throw new EsignStoreError('ID rekaman tidak valid.', 400);
    }
    const store = this.readStore();
    const nextItems = store.items.filter((item) => item.id !== cleanId);
    if (nextItems.length === store.items.length) {
      return false;
    }
    this.writeStore({
      schemaVersion: store.schemaVersion,
      items: nextItems,
    });
    return true;
  }
}

export const defaultEsignJsonStore = new EsignJsonStore();
