import { describe, expect, it } from 'vitest';
import rawSubmissionTypes from '../../data/json/submission-types.json';
import { submissionRequestSchema } from '../../data/schemas/submission-request-schema';
import { submissionTypeCatalogSchema } from '../../data/schemas/submission-type-schema';
import { generateLocalDocumentNumber } from './document-number';
import {
  buildDocumentLookupMaps,
  filterDocumentCatalog,
  filterDocuments,
  groupDocumentCategories,
  resolveSubtypeLabel,
} from './document-service';

describe('document-service & document-number', () => {
  const catalog = submissionTypeCatalogSchema.parse(rawSubmissionTypes).items;

  it('mengelompokkan kategori menjadi tepat 18 Dokumen HRGA dan 12 Dokumen Umum', () => {
    const grouped = groupDocumentCategories(catalog);
    expect(grouped.hrga).toHaveLength(18);
    expect(grouped.umum).toHaveLength(12);
  });

  it('memfilter katalog berdasarkan grup dan kata kunci pencarian', () => {
    const hrgaOnly = filterDocumentCatalog(catalog, { group: 'hrga' });
    expect(hrgaOnly).toHaveLength(18);

    const searchItmk = filterDocumentCatalog(catalog, {
      group: 'umum',
      query: 'Alasan Manual',
    });
    expect(searchItmk.map((item) => item.category)).toEqual(['izin-tidak-masuk-kerja']);

    const searchSp = filterDocumentCatalog(catalog, { query: 'Surat Peringatan' });
    expect(searchSp.map((item) => item.category)).toEqual([
      'surat-peringatan-hrga',
      'surat-peringatan',
    ]);

    const searchPkwt = filterDocumentCatalog(catalog, {
      group: 'hrga',
      query: 'PKWT',
    });
    expect(searchPkwt.map((item) => item.category)).toEqual([
      'surat-pkwt',
      'surat-offering',
      'pb-kompensasi',
      'surat-phk',
    ]);

    const searchOffering = filterDocumentCatalog(catalog, {
      group: 'hrga',
      query: 'Offering',
    });
    expect(searchOffering.map((item) => item.category)).toEqual(['surat-offering']);

    const searchPhk = filterDocumentCatalog(catalog, {
      group: 'hrga',
      query: 'PHK',
    });
    expect(searchPhk.map((item) => item.category)).toEqual(['surat-phk']);

    const searchSk = filterDocumentCatalog(catalog, {
      group: 'hrga',
      query: 'SK Kerja',
    });
    expect(searchSk.map((item) => item.category)).toEqual(['sk-kerja']);

    const searchRef = filterDocumentCatalog(catalog, {
      group: 'hrga',
      query: 'Referensi',
    });
    expect(searchRef.map((item) => item.category)).toEqual(['surat-referensi']);

    const searchPakta = filterDocumentCatalog(catalog, {
      group: 'hrga',
      query: 'Pakta',
    });
    expect(searchPakta.map((item) => item.category)).toEqual(['pakta-integritas']);

    const searchNda = filterDocumentCatalog(catalog, {
      group: 'hrga',
      query: 'Kerahasiaan',
    });
    expect(searchNda.map((item) => item.category)).toEqual([
      'pakta-integritas',
      'perjanjian-kerahasiaan',
    ]);

    const searchNdaTitle = filterDocumentCatalog(catalog, {
      group: 'hrga',
      query: 'Perjanjian Kerahasiaan',
    });
    expect(searchNdaTitle.map((item) => item.category)).toEqual(['perjanjian-kerahasiaan']);

    const searchNdaAlias = filterDocumentCatalog(catalog, {
      group: 'hrga',
      query: 'NDA',
    });
    expect(searchNdaAlias.map((item) => item.category)).toEqual([
      'perjanjian-kerahasiaan',
      'surat-referensi',
      'checklist-interview',
    ]);

    const searchNdaDesc = filterDocumentCatalog(catalog, {
      group: 'hrga',
      query: 'rahasia dagang',
    });
    expect(searchNdaDesc.map((item) => item.category)).toEqual(['perjanjian-kerahasiaan']);

    const searchTeguran = filterDocumentCatalog(catalog, {
      group: 'hrga',
      query: 'Teguran',
    });
    expect(searchTeguran.map((item) => item.category)).toEqual(['surat-teguran']);

    const searchSuratUmum = filterDocumentCatalog(catalog, {
      group: 'hrga',
      query: 'Surat Umum',
    });
    expect(searchSuratUmum.map((item) => item.category)).toEqual(['surat-umum']);

    const searchFormChecklist = filterDocumentCatalog(catalog, {
      group: 'hrga',
      query: 'Form Checklist',
    });
    expect(searchFormChecklist.map((item) => item.category)).toEqual([
      'form-checklist',
      'checklist-interview',
    ]);

    const searchInterview = filterDocumentCatalog(catalog, {
      group: 'hrga',
      query: 'Hasil Interview',
    });
    expect(searchInterview.map((item) => item.category)).toEqual(['checklist-interview']);

    const searchDaily = filterDocumentCatalog(catalog, {
      group: 'hrga',
      query: 'Cek Presensi Masuk',
    });
    expect(searchDaily.map((item) => item.category)).toEqual(['checklist-daily']);
  });

  it('menghasilkan nomor dokumen lokal berurutan tanpa bentrok', () => {
    const first = generateLocalDocumentNumber('PMPI-PKWT', '2026-12-10', []);
    expect(first).toBe('PMPI-PKWT-20261210-001');

    const second = generateLocalDocumentNumber('PMPI-PKWT', '2026-12-10', [first]);
    expect(second).toBe('PMPI-PKWT-20261210-002');
  });

  it('menyelesaikan label subtipe dokumen secara akurat', () => {
    const pkwt = catalog.find((item) => item.category === 'surat-pkwt');
    expect(resolveSubtypeLabel(pkwt, 'PKWT_BARU')).toBe('PKWT Baru');
  });

  it('memfilter riwayat dokumen gabungan berdasarkan jenis kategori, status, dan pencarian', () => {
    const { categoryLabelMap, subtypeLabelMap } = buildDocumentLookupMaps(catalog);

    const leaveItem = submissionRequestSchema.parse({
      id: 'doc-1',
      documentNumber: 'PMPI-CUTI-20261210-001',
      schemaVersion: 3,
      category: 'permohonan-cuti',
      employee: {
        fullName: 'Budi Santoso',
        employeeNumber: 'EMP-001',
        position: 'Staf Operasional',
        department: 'Operasional',
      },
      details: {
        typeCode: 'CUTI_TAHUNAN',
        startDate: '2026-12-11',
        endDate: '2026-12-12',
        workingDays: 2,
        reason: 'Acara keluarga di luar kota',
      },
      requestDate: '2026-12-10',
      status: 'submitted-locally',
      createdAt: '2026-12-10T09:00:00.000Z',
      updatedAt: '2026-12-10T09:00:00.000Z',
    });

    const lateItem = submissionRequestSchema.parse({
      id: 'doc-2',
      documentNumber: 'PMPI-TERLAMBAT-20261210-002',
      schemaVersion: 3,
      category: 'izin-masuk-terlambat',
      employee: {
        fullName: 'Siti Aminah',
        employeeNumber: 'EMP-002',
        position: 'Admin HRGA',
        department: 'HRGA',
      },
      details: {
        typeCode: 'TERLAMBAT_KEPERLUAN_PRIBADI',
        date: '2026-12-10',
        arrivalTime: '09:30',
        reason: 'Mengurus berkas kendaraan',
      },
      requestDate: '2026-12-10',
      status: 'draft',
      createdAt: '2026-12-10T10:00:00.000Z',
      updatedAt: '2026-12-10T10:00:00.000Z',
    });

    const all = [lateItem, leaveItem];

    expect(
      filterDocuments(all, { category: 'permohonan-cuti' }, subtypeLabelMap, categoryLabelMap).map(
        (d) => d.id,
      ),
    ).toEqual(['doc-1']);

    expect(
      filterDocuments(all, { status: 'draft' }, subtypeLabelMap, categoryLabelMap).map(
        (d) => d.id,
      ),
    ).toEqual(['doc-2']);

    expect(
      filterDocuments(all, { query: 'Izin Masuk Terlambat' }, subtypeLabelMap, categoryLabelMap).map(
        (d) => d.id,
      ),
    ).toEqual(['doc-2']);

    expect(
      filterDocuments(all, { query: 'Budi' }, subtypeLabelMap, categoryLabelMap).map(
        (d) => d.id,
      ),
    ).toEqual(['doc-1']);
  });
});
