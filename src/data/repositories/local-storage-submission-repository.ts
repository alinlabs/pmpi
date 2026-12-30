import {
  CATEGORY_DOCUMENT_PREFIX,
  generateLocalDocumentNumber,
} from '../../features/documents/document-number';
import {
  computeAutoLetterNumberParts,
  formatOfficialLetterNumber,
} from '../../features/documents/hrga-letter-number';
import { generatePkwtLetterNumber } from '../../features/documents/pkwt-contract-data';
import { generateId } from '../../lib/id';
import { resolveBrowserLocalStorage, type StorageLike } from '../../lib/storage';
import { calculateTimeDurationMinutes } from '../../lib/time-range';
import {
  leaveRequestStorageListSchema,
  storageMetaSchema as legacyStorageMetaSchema,
  type LeaveRequest,
} from '../schemas/leave-request-schema';
import {
  createSubmissionInputSchema,
  submissionRequestSchema,
  submissionStorageListSchema,
  submissionStorageMetaSchema,
  updateSubmissionInputSchema,
  type CreateSubmissionInput,
  type SubmissionRequest,
  type SubmissionStorageMeta,
  type UpdateSubmissionInput,
} from '../schemas/submission-request-schema';
import type { LetterNumberRegisterEntry } from '../schemas/letter-number-register-schema';
import type { SubmissionCategory } from '../schemas/submission-type-schema';
import {
  LEAVE_REQUESTS_STORAGE_KEY,
  STORAGE_META_KEY as LEGACY_STORAGE_META_KEY,
} from './local-storage-leave-request-repository';
import {
  StorageRepositoryError,
  type SubmissionExportBundle,
  type SubmissionRepository,
} from './repository-contracts';

export const SUBMISSIONS_STORAGE_KEY = 'my-pmpi:v2:submissions';
export const SUBMISSIONS_STORAGE_META_KEY = 'my-pmpi:v2:storage-meta';
export const CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION = 3;
const SUPPORTED_SUBMISSION_STORAGE_VERSIONS = new Set<unknown>([2, 3]);

export interface LocalStorageSubmissionRepositoryOptions {
  storage?: StorageLike | null;
  now?: () => Date;
  idGenerator?: () => string;
  listRegisterEntries?: () => Promise<LetterNumberRegisterEntry[]>;
}

export function mapLegacyLeaveToSubmission(legacy: LeaveRequest): SubmissionRequest {
  return submissionRequestSchema.parse({
    id: legacy.id,
    documentNumber: legacy.documentNumber,
    schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
    category: 'permohonan-cuti',
    employee: legacy.employee,
    details: {
      typeCode: legacy.leave.typeCode,
      startDate: legacy.leave.startDate,
      endDate: legacy.leave.endDate,
      workingDays: legacy.leave.workingDays,
      reason: legacy.leave.reason,
      contactDuringAbsence: legacy.leave.contactDuringLeave,
      handoverTo: legacy.leave.handoverTo,
      handoverNotes: legacy.leave.handoverNotes,
    },
    requestDate: legacy.requestDate,
    status: legacy.status,
    createdAt: legacy.createdAt,
    updatedAt: legacy.updatedAt,
  });
}

export function migrateLegacyV2RecordIfNeeded(rawEntry: unknown): unknown {
  if (typeof rawEntry !== 'object' || rawEntry === null) {
    return rawEntry;
  }

  const record = rawEntry as Record<string, unknown>;
  const category = record.category;
  const details =
    typeof record.details === 'object' && record.details !== null
      ? (record.details as Record<string, unknown>)
      : {};
  const typeCode = typeof details.typeCode === 'string' ? details.typeCode : '';

  if (category === 'cuti') {
    return {
      ...record,
      schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
      category: 'permohonan-cuti',
    };
  }

  if (category === 'izin-tidak-masuk') {
    if (typeCode === 'IZIN_SAKIT') {
      return {
        ...record,
        schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
        category: 'izin-sakit',
        details: {
          ...details,
          typeCode: 'SAKIT_SURAT_DOKTER',
        },
      };
    }

    const mappedType =
      typeCode === 'IZIN_KELUARGA'
        ? 'IZIN_TIDAK_MASUK_KEPERLUAN_PRIBADI'
        : typeCode === 'IZIN_URUSAN_RESMI'
          ? 'IZIN_TIDAK_MASUK_URUSAN_MENDADAK'
          : 'IZIN_TIDAK_MASUK_LAINNYA';

    return {
      ...record,
      schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
      category: 'izin-tidak-masuk-kerja',
      details: {
        typeCode: mappedType,
        date:
          typeof details.date === 'string' && details.date.trim()
            ? details.date.trim()
            : typeof details.startDate === 'string' && details.startDate.trim()
              ? details.startDate.trim()
              : record.requestDate,
        reason: typeof details.reason === 'string' ? details.reason : '',
        attachmentNote:
          typeof details.attachmentNote === 'string' ? details.attachmentNote : undefined,
        handoverTo: typeof details.handoverTo === 'string' ? details.handoverTo : undefined,
        handoverNotes:
          typeof details.handoverNotes === 'string' ? details.handoverNotes : undefined,
      },
    };
  }

  if (category === 'dispensasi-karyawan') {
    const validCodes = new Set([
      'DISPENSASI_TERLAMBAT_DATANG',
      'DISPENSASI_PULANG_CEPAT',
      'DISPENSASI_LUPA_ABSEN_MASUK',
      'DISPENSASI_LUPA_ABSEN_PULANG',
      'DISPENSASI_TIDAK_BISA_ABSEN_MASUK',
      'DISPENSASI_TIDAK_BISA_ABSEN_PULANG',
      'DISPENSASI_LUPA_ABSEN',
      'DISPENSASI_TIDAK_BISA_ABSEN',
      'DISPENSASI_MANUAL',
    ]);
    if (
      validCodes.has(typeCode) &&
      (typeCode === 'DISPENSASI_MANUAL' ||
        (typeof details.date === 'string' && details.date.trim()))
    ) {
      return record;
    }

    const mappedType = validCodes.has(typeCode)
      ? typeCode
      : typeCode === 'DISPENSASI_TERLAMBAT'
        ? 'DISPENSASI_TERLAMBAT_DATANG'
        : typeCode === 'DISPENSASI_PULANG_AWAL'
          ? 'DISPENSASI_PULANG_CEPAT'
          : 'DISPENSASI_LUPA_ABSEN';

    const resolvedDate =
      (typeof details.date === 'string' && details.date.trim()) ||
      (typeof details.startDate === 'string' && details.startDate.trim()) ||
      (typeof record.requestDate === 'string' ? record.requestDate : '');

    return {
      ...record,
      schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
      category: 'dispensasi-karyawan',
      details: {
        typeCode: mappedType,
        date: resolvedDate,
        actualInTime:
          typeof details.actualInTime === 'string' && details.actualInTime.trim()
            ? details.actualInTime.trim()
            : mappedType === 'DISPENSASI_TERLAMBAT_DATANG' ||
                mappedType === 'DISPENSASI_LUPA_ABSEN' ||
                mappedType === 'DISPENSASI_TIDAK_BISA_ABSEN'
              ? '08:00'
              : undefined,
        actualOutTime:
          typeof details.actualOutTime === 'string' && details.actualOutTime.trim()
            ? details.actualOutTime.trim()
            : mappedType === 'DISPENSASI_PULANG_CEPAT'
              ? '15:00'
              : undefined,
        witnessName:
          typeof details.witnessName === 'string' && details.witnessName.trim()
            ? details.witnessName.trim()
            : typeof details.handoverTo === 'string' && details.handoverTo.trim()
              ? details.handoverTo.trim()
              : undefined,
        attachmentNote:
          typeof details.attachmentNote === 'string' ? details.attachmentNote : undefined,
        reason: typeof details.reason === 'string' ? details.reason : '',
      },
    };
  }

  if (category === 'izin-jam-kerja') {
    if (typeCode === 'DATANG_TERLAMBAT') {
      return {
        ...record,
        schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
        category: 'izin-masuk-terlambat',
        details: {
          typeCode: 'TERLAMBAT_KEPERLUAN_PRIBADI',
          date: details.date,
          arrivalTime: details.startTime,
          reason: details.reason,
          workContinuationPlan: details.workContinuationPlan,
        },
      };
    }

    return {
      ...record,
      schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
      category: 'izin-keluar',
      details: {
        ...details,
        typeCode: typeCode === 'PULANG_AWAL' ? 'PULANG_AWAL' : 'KELUAR_SEMENTARA',
      },
    };
  }

  if (category === 'tugas-luar') {
    return {
      ...record,
      schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
      category: 'surat-perintah',
      details: {
        typeCode: 'PERINTAH_TUGAS_LUAR',
        issuerName: details.relatedParty || 'Atasan Langsung',
        startDate: details.startDate,
        endDate: details.endDate,
        workingDays: details.workingDays,
        location: details.destination,
        reason: details.purpose,
        transportNote: details.transportNote,
      },
    };
  }

  if (category === 'surat-pkwt') {
    return {
      ...record,
      schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
      details: {
        typeCode: 'PKWT_BARU',
        contractNumber:
          typeof details.contractNumber === 'string' && details.contractNumber.trim()
            ? details.contractNumber.trim()
            : typeof record.requestDate === 'string' &&
                typeof record.documentNumber === 'string'
              ? generatePkwtLetterNumber(record.requestDate, record.documentNumber)
              : undefined,
        representativeName:
          typeof details.representativeName === 'string' && details.representativeName.trim()
            ? details.representativeName.trim()
            : undefined,
        representativeTitle:
          typeof details.representativeTitle === 'string' && details.representativeTitle.trim()
            ? details.representativeTitle.trim()
            : undefined,
        startDate: details.startDate,
        endDate: details.endDate,
        employeeSnapshot:
          typeof details.employeeSnapshot === 'object' && details.employeeSnapshot !== null
            ? details.employeeSnapshot
            : undefined,
      },
    };
  }

  if (category === 'pb-kompensasi-phk') {
    if (typeCode === 'PB_BERAKHIR_PKWT') {
      return {
        ...record,
        schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
        category: 'pb-kompensasi',
        details: {
          ...details,
          typeCode: 'PB_KOMPENSASI_PKWT',
        },
      };
    }

    return {
      ...record,
      schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
      category: 'surat-phk',
      details: {
        ...details,
        typeCode:
          typeCode === 'PB_PENGUNDURAN_DIRI'
            ? 'PHK_PENGUNDURAN_DIRI'
            : 'PHK_KESEPAKATAN_EFISIENSI',
      },
    };
  }

  if (category === 'sk-kerja-referensi') {
    if (typeCode === 'SURAT_REFERENSI_KERJA') {
      const fallbackEndDate =
        typeof details.endDate === 'string' && details.endDate.trim()
          ? details.endDate
          : typeof record.requestDate === 'string'
            ? record.requestDate
            : details.joinDate;
      return {
        ...record,
        schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
        category: 'surat-referensi',
        details: {
          ...details,
          typeCode: 'REFERENSI_PAKLARING',
          endDate: fallbackEndDate,
        },
      };
    }

    return {
      ...record,
      schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
      category: 'sk-kerja',
      details: {
        typeCode: 'SK_AKTIF_BEKERJA',
        joinDate: details.joinDate,
        purpose: details.purpose,
        reason: details.reason,
      },
    };
  }

  return rawEntry;
}

export function applyOfficialHrgaNumbers(
  category: SubmissionCategory,
  details: SubmissionRequest['details'],
  requestDate: string,
  existingDocuments: readonly SubmissionRequest[],
  excludeDocumentId?: string,
  registerEntries: readonly LetterNumberRegisterEntry[] = [],
): SubmissionRequest['details'] {
  if (category === 'surat-pkwt' && 'startDate' in details) {
    const pkwtDetails = details as Extract<
      SubmissionRequest['details'],
      { typeCode: 'PKWT_BARU' }
    >;
    const autoParts = computeAutoLetterNumberParts({
      category: 'surat-pkwt',
      dateIso: requestDate,
      existingDocuments,
      registerEntries,
      excludeDocumentId,
    });
    return {
      ...pkwtDetails,
      typeCode: 'PKWT_BARU',
      contractNumber: pkwtDetails.contractNumber || formatOfficialLetterNumber(autoParts),
    };
  }

  if (
    category === 'surat-offering' ||
    category === 'perjanjian-kerahasiaan' ||
    category === 'pb-kompensasi' ||
    category === 'surat-phk' ||
    category === 'pb-pengakhiran' ||
    category === 'risalah-bipartite' ||
    category === 'sk-kerja' ||
    category === 'surat-referensi' ||
    category === 'surat-teguran' ||
    category === 'surat-peringatan-hrga' ||
    category === 'surat-umum' ||
    category === 'internal-memo' ||
    category === 'surat-pemberitahuan'
  ) {
    const d = details as SubmissionRequest['details'] & { letterNumber?: string };
    const autoParts = computeAutoLetterNumberParts({
      category,
      dateIso: requestDate,
      existingDocuments,
      registerEntries,
      excludeDocumentId,
    });
    return {
      ...d,
      letterNumber: d.letterNumber || formatOfficialLetterNumber(autoParts),
    } as SubmissionRequest['details'];
  }

  return details;
}

export function enrichSubmissionDetails(
  input: CreateSubmissionInput | UpdateSubmissionInput,
): CreateSubmissionInput['details'] | UpdateSubmissionInput['details'] {
  if (input.category !== 'izin-keluar') {
    return input.details;
  }

  const { startTime, endTime, durationMinutes } = input.details;
  if (endTime && durationMinutes === undefined) {
    const calc = calculateTimeDurationMinutes(startTime, endTime);
    if (calc.valid) {
      return {
        ...input.details,
        durationMinutes: calc.minutes,
      };
    }
  }
  return input.details;
}

export class LocalStorageSubmissionRepository implements SubmissionRepository {
  private readonly storage: StorageLike | null;
  private readonly now: () => Date;
  private readonly idGenerator: () => string;
  private readonly listRegisterEntries?: () => Promise<LetterNumberRegisterEntry[]>;

  constructor(options: LocalStorageSubmissionRepositoryOptions = {}) {
    this.storage =
      options.storage === undefined ? resolveBrowserLocalStorage() : options.storage;
    this.now = options.now ?? (() => new Date());
    this.idGenerator = options.idGenerator ?? generateId;
    this.listRegisterEntries = options.listRegisterEntries;
  }

  private async loadRegisterEntriesSafely(): Promise<LetterNumberRegisterEntry[]> {
    if (!this.listRegisterEntries) return [];
    try {
      return await this.listRegisterEntries();
    } catch {
      return [];
    }
  }

  private requireStorage(): StorageLike {
    if (!this.storage) {
      throw new StorageRepositoryError(
        'STORAGE_UNAVAILABLE',
        'Penyimpanan lokal browser tidak tersedia atau diblokir pada perangkat ini.',
      );
    }
    return this.storage;
  }

  private assertMetaVersion(storage: StorageLike): void {
    const rawMeta = storage.getItem(SUBMISSIONS_STORAGE_META_KEY);
    if (rawMeta === null) {
      return;
    }

    let parsedMeta: unknown;
    try {
      parsedMeta = JSON.parse(rawMeta);
    } catch {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Metadata penyimpanan lokal rusak dan tidak dapat dibaca. Data lama tetap dipertahankan.',
        storage.getItem(SUBMISSIONS_STORAGE_KEY),
      );
    }

    if (
      typeof parsedMeta === 'object' &&
      parsedMeta !== null &&
      'schemaVersion' in parsedMeta &&
      !SUPPORTED_SUBMISSION_STORAGE_VERSIONS.has(
        (parsedMeta as { schemaVersion?: unknown }).schemaVersion,
      )
    ) {
      throw new StorageRepositoryError(
        'VERSION_MISMATCH',
        'Versi data penyimpanan lokal tidak cocok dengan versi aplikasi saat ini. Data lama tetap dipertahankan.',
        storage.getItem(SUBMISSIONS_STORAGE_KEY),
      );
    }

    const validatedMeta = submissionStorageMetaSchema.safeParse(parsedMeta);
    if (!validatedMeta.success) {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Format metadata penyimpanan lokal tidak valid. Data lama tetap dipertahankan.',
        storage.getItem(SUBMISSIONS_STORAGE_KEY),
      );
    }
  }

  private tryMigrateLegacyV1(storage: StorageLike): SubmissionRequest[] | null {
    const rawLegacyMeta = storage.getItem(LEGACY_STORAGE_META_KEY);
    const rawLegacyItems = storage.getItem(LEAVE_REQUESTS_STORAGE_KEY);

    if (rawLegacyMeta === null && rawLegacyItems === null) {
      return null;
    }

    if (rawLegacyMeta !== null) {
      let parsedMeta: unknown;
      try {
        parsedMeta = JSON.parse(rawLegacyMeta);
      } catch {
        throw new StorageRepositoryError(
          'MALFORMED_DATA',
          'Metadata data dokumen lama rusak dan tidak dapat dimigrasikan otomatis. Data lama tetap dipertahankan.',
          rawLegacyItems,
        );
      }

      if (
        typeof parsedMeta === 'object' &&
        parsedMeta !== null &&
        'schemaVersion' in parsedMeta &&
        (parsedMeta as { schemaVersion?: unknown }).schemaVersion !== 1
      ) {
        throw new StorageRepositoryError(
          'VERSION_MISMATCH',
          'Versi data dokumen lama tidak dikenali dan tetap dipertahankan agar tidak hilang.',
          rawLegacyItems,
        );
      }

      if (!legacyStorageMetaSchema.safeParse(parsedMeta).success) {
        throw new StorageRepositoryError(
          'MALFORMED_DATA',
          'Format metadata dokumen lama tidak valid. Data lama tetap dipertahankan.',
          rawLegacyItems,
        );
      }
    }

    if (rawLegacyItems === null) {
      return [];
    }

    let parsedLegacy: unknown;
    try {
      parsedLegacy = JSON.parse(rawLegacyItems);
    } catch {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Data dokumen cuti lama pada browser rusak dan tidak ditimpa otomatis. Anda dapat mengekspor data mentah untuk pemulihan.',
        rawLegacyItems,
      );
    }

    const legacyResult = leaveRequestStorageListSchema.safeParse(parsedLegacy);
    if (!legacyResult.success) {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Struktur data dokumen cuti lama pada browser tidak valid dan tetap dipertahankan agar tidak hilang.',
        rawLegacyItems,
      );
    }

    const migrated = legacyResult.data.map(mapLegacyLeaveToSubmission);
    if (migrated.length > 0) {
      this.writeAllAtomically(migrated, this.now().toISOString());
    }
    return migrated;
  }

  private readAllOrThrow(): SubmissionRequest[] {
    const storage = this.requireStorage();
    this.assertMetaVersion(storage);

    const raw = storage.getItem(SUBMISSIONS_STORAGE_KEY);
    const rawMeta = storage.getItem(SUBMISSIONS_STORAGE_META_KEY);

    if (raw === null && rawMeta === null) {
      const migrated = this.tryMigrateLegacyV1(storage);
      return migrated ?? [];
    }

    if (raw === null) {
      return [];
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Data dokumen yang tersimpan di browser rusak dan tidak ditimpa otomatis. Anda dapat mengekspor data mentah untuk pemulihan.',
        raw,
      );
    }

    if (Array.isArray(parsed)) {
      const hasForeignVersion = parsed.some(
        (entry) =>
          typeof entry === 'object' &&
          entry !== null &&
          'schemaVersion' in entry &&
          !SUPPORTED_SUBMISSION_STORAGE_VERSIONS.has(
            (entry as { schemaVersion?: unknown }).schemaVersion,
          ),
      );
      if (hasForeignVersion) {
        throw new StorageRepositoryError(
          'VERSION_MISMATCH',
          'Sebagian data dokumen memiliki versi format yang berbeda dan tetap dipertahankan agar tidak hilang.',
          raw,
        );
      }
    }

    const normalized = Array.isArray(parsed)
      ? parsed.map(migrateLegacyV2RecordIfNeeded)
      : parsed;

    const result = submissionStorageListSchema.safeParse(normalized);
    if (!result.success) {
      throw new StorageRepositoryError(
        'MALFORMED_DATA',
        'Struktur data dokumen pada browser tidak sesuai dan tetap dipertahankan agar tidak hilang.',
        raw,
      );
    }

    return result.data;
  }

  private writeAllAtomically(items: SubmissionRequest[], timestamp: string): void {
    const storage = this.requireStorage();
    const validatedItems = submissionStorageListSchema.parse(items);
    const meta: SubmissionStorageMeta = submissionStorageMetaSchema.parse({
      schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
      updatedAt: timestamp,
      recordCount: validatedItems.length,
    });

    const serializedItems = JSON.stringify(validatedItems);
    const serializedMeta = JSON.stringify(meta);

    try {
      storage.setItem(SUBMISSIONS_STORAGE_KEY, serializedItems);
      storage.setItem(SUBMISSIONS_STORAGE_META_KEY, serializedMeta);
    } catch {
      throw new StorageRepositoryError(
        'WRITE_FAILED',
        'Gagal menyimpan data ke penyimpanan browser. Periksa sisa kapasitas penyimpanan perangkat Anda.',
      );
    }
  }

  async list(): Promise<SubmissionRequest[]> {
    const items = this.readAllOrThrow();
    return structuredClone(
      [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    );
  }

  async listByCategory(category: SubmissionCategory): Promise<SubmissionRequest[]> {
    const items = await this.list();
    return items.filter((item) => item.category === category);
  }

  async getById(id: string): Promise<SubmissionRequest | null> {
    const items = this.readAllOrThrow();
    const match = items.find((item) => item.id === id);
    return match ? structuredClone(match) : null;
  }

  async create(input: CreateSubmissionInput): Promise<SubmissionRequest> {
    const enrichedInput = {
      ...input,
      details: enrichSubmissionDetails(input),
    } as CreateSubmissionInput;

    const parsedInput = createSubmissionInputSchema.safeParse(enrichedInput);
    if (!parsedInput.success) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        parsedInput.error.issues[0]?.message ?? 'Data dokumen tidak valid.',
      );
    }

    const existing = this.readAllOrThrow();
    const timestamp = this.now().toISOString();
    const prefix = CATEGORY_DOCUMENT_PREFIX[parsedInput.data.category];
    const documentNumber = generateLocalDocumentNumber(
      prefix,
      parsedInput.data.requestDate,
      existing.map((item) => item.documentNumber),
    );

    const registerEntries = await this.loadRegisterEntriesSafely();
    const finalizedDetails = applyOfficialHrgaNumbers(
      parsedInput.data.category,
      parsedInput.data.details as SubmissionRequest['details'],
      parsedInput.data.requestDate,
      existing,
      undefined,
      registerEntries,
    );

    const record = submissionRequestSchema.parse({
      id: this.idGenerator(),
      documentNumber,
      schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
      category: parsedInput.data.category,
      employee: parsedInput.data.employee,
      details: finalizedDetails,
      requestDate: parsedInput.data.requestDate,
      ...(parsedInput.data.issueCity !== undefined ? { issueCity: parsedInput.data.issueCity } : {}),
      ...(parsedInput.data.fontFamily !== undefined ? { fontFamily: parsedInput.data.fontFamily } : {}),
      ...(parsedInput.data.signatureConfig !== undefined
        ? { signatureConfig: parsedInput.data.signatureConfig }
        : {}),
      ...(parsedInput.data.ccList !== undefined ? { ccList: parsedInput.data.ccList } : {}),
      status: parsedInput.data.status,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    this.writeAllAtomically([record, ...existing], timestamp);
    return structuredClone(record);
  }

  async updateDraft(id: string, input: UpdateSubmissionInput): Promise<SubmissionRequest> {
    const enrichedInput = {
      ...input,
      details: enrichSubmissionDetails(input),
    } as UpdateSubmissionInput;

    const parsedInput = updateSubmissionInputSchema.safeParse(enrichedInput);
    if (!parsedInput.success) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        parsedInput.error.issues[0]?.message ?? 'Perubahan draf dokumen tidak valid.',
      );
    }

    const existing = this.readAllOrThrow();
    const index = existing.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new StorageRepositoryError(
        'NOT_FOUND',
        'Draf dokumen yang ingin diubah tidak ditemukan.',
      );
    }

    const current = existing[index];
    if (current.status !== 'draft') {
      throw new StorageRepositoryError(
        'INVALID_STATUS',
        'Hanya dokumen berstatus draf lokal yang dapat diubah.',
      );
    }

    if (current.category !== parsedInput.data.category) {
      throw new StorageRepositoryError(
        'VALIDATION_ERROR',
        'Kategori dokumen tidak boleh diubah saat memperbarui draf.',
      );
    }

    const timestamp = this.now().toISOString();
    const registerEntries = await this.loadRegisterEntriesSafely();
    const updatedDetails = applyOfficialHrgaNumbers(
      parsedInput.data.category,
      parsedInput.data.details as SubmissionRequest['details'],
      parsedInput.data.requestDate,
      existing,
      current.id,
      registerEntries,
    );

    const updated = submissionRequestSchema.parse({
      ...current,
      category: parsedInput.data.category,
      employee: parsedInput.data.employee,
      details: updatedDetails,
      requestDate: parsedInput.data.requestDate,
      issueCity: parsedInput.data.issueCity,
      fontFamily: parsedInput.data.fontFamily,
      signatureConfig: parsedInput.data.signatureConfig,
      ccList: parsedInput.data.ccList,
      status: parsedInput.data.status,
      updatedAt: timestamp,
    });

    const next = [...existing];
    next[index] = updated;
    this.writeAllAtomically(next, timestamp);
    return structuredClone(updated);
  }

  async deleteDraft(id: string): Promise<void> {
    const existing = this.readAllOrThrow();
    const target = existing.find((item) => item.id === id);
    if (!target) {
      throw new StorageRepositoryError(
        'NOT_FOUND',
        'Draf dokumen yang ingin dihapus tidak ditemukan.',
      );
    }

    if (target.status !== 'draft') {
      throw new StorageRepositoryError(
        'INVALID_STATUS',
        'Hanya dokumen berstatus draf lokal yang dapat dihapus.',
      );
    }

    const next = existing.filter((item) => item.id !== id);
    this.writeAllAtomically(next, this.now().toISOString());
  }

  async exportAll(category?: SubmissionCategory): Promise<SubmissionExportBundle> {
    const items = category ? await this.listByCategory(category) : await this.list();
    return {
      schemaVersion: CURRENT_SUBMISSION_STORAGE_SCHEMA_VERSION,
      exportedAt: this.now().toISOString(),
      source: 'local-browser-storage',
      items,
    };
  }

  inspectRawSnapshot(): string | null {
    if (!this.storage) return null;
    try {
      return (
        this.storage.getItem(SUBMISSIONS_STORAGE_KEY) ??
        this.storage.getItem(LEAVE_REQUESTS_STORAGE_KEY)
      );
    } catch {
      return null;
    }
  }

  async clearCorruptedStorage(): Promise<void> {
    const storage = this.requireStorage();
    const hasV2 =
      storage.getItem(SUBMISSIONS_STORAGE_KEY) !== null ||
      storage.getItem(SUBMISSIONS_STORAGE_META_KEY) !== null;

    storage.removeItem(SUBMISSIONS_STORAGE_KEY);
    storage.removeItem(SUBMISSIONS_STORAGE_META_KEY);

    if (!hasV2) {
      storage.removeItem(LEAVE_REQUESTS_STORAGE_KEY);
      storage.removeItem(LEGACY_STORAGE_META_KEY);
    }
  }
}
