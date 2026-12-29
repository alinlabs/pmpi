import { describe, expect, it } from 'vitest';
import {
  filterSopDocuments,
  isSafeSameOriginPdfPath,
  sopService,
} from './sop-service';

describe('sop-service', () => {
  it('memuat daftar Aturan Umum hanya dengan scope general dan kategori terurut', async () => {
    const generalDocs = await sopService.listGeneralRules();
    const generalCategories = await sopService.listGeneralCategories();

    expect(generalDocs.length).toBeGreaterThanOrEqual(2);
    expect(generalDocs.every((doc) => doc.scope === 'general')).toBe(true);
    expect(generalDocs.every((doc) => doc.departmentCodes.length === 0)).toBe(true);
    expect(generalCategories.length).toBeGreaterThan(0);
    expect([...generalCategories].sort((a, b) => a.localeCompare(b, 'id-ID'))).toEqual(
      generalCategories,
    );
  });

  it('memuat SOP khusus departemen berdasarkan departmentCode dan menolak kode kosong', async () => {
    const salesSops = await sopService.listByDepartmentCode('SLS');
    const opsSops = await sopService.listByDepartmentCode('OPS');
    const dirSops = await sopService.listByDepartmentCode('DIR');
    const emptySops = await sopService.listByDepartmentCode('   ');

    expect(salesSops.length).toBeGreaterThanOrEqual(1);
    expect(
      salesSops.every(
        (doc) => doc.scope === 'department' && doc.departmentCodes.includes('SLS'),
      ),
    ).toBe(true);
    expect(opsSops.length).toBeGreaterThanOrEqual(1);
    expect(dirSops).toEqual([]);
    expect(emptySops).toEqual([]);
  });

  it('menyaring dokumen berdasarkan kata kunci, kategori, scope, dan kombinasi kriteria', async () => {
    const docs = await sopService.listDocuments();

    const byTitle = filterSopDocuments(docs, { query: '  GUDANG ' });
    expect(byTitle.some((d) => d.slug === 'penerimaan-dan-pengeluaran-gudang')).toBe(true);

    const byBody = filterSopDocuments(docs, { query: 'stok opname' });
    expect(byBody.some((d) => d.slug === 'pelaksanaan-stok-opname-berkala')).toBe(true);

    const byProcedureStep = filterSopDocuments(docs, { query: 'surat jalan pemasok' });
    expect(byProcedureStep.some((d) => d.slug === 'penerimaan-dan-pengeluaran-gudang')).toBe(true);

    const finance = filterSopDocuments(docs, { category: 'Finance, Accounting & Tax' });
    expect(finance.length).toBeGreaterThan(0);
    expect(finance.every((d) => d.category === 'Finance, Accounting & Tax')).toBe(true);

    const combined = filterSopDocuments(docs, {
      scope: 'department',
      departmentCode: 'OPS',
      query: 'pemasok',
    });
    expect(combined.length).toBeGreaterThan(0);
    expect(combined.every((d) => d.departmentCodes.includes('OPS'))).toBe(true);

    const mismatch = filterSopDocuments(docs, {
      category: 'Finance, Accounting & Tax',
      query: 'cuti karyawan',
    });
    expect(mismatch).toEqual([]);
  });

  it('mengembalikan detail SOP untuk slug valid dan null untuk slug tidak ditemukan', async () => {
    const found = await sopService.getDocumentBySlug('pengajuan-cuti-dan-izin');
    expect(found).not.toBeNull();
    expect(found?.scope).toBe('general');
    expect(found?.title).toBe('Pengajuan Cuti dan Izin Karyawan');

    const missing = await sopService.getDocumentBySlug('slug-tidak-tersedia');
    expect(missing).toBeNull();

    const empty = await sopService.getDocumentBySlug('   ');
    expect(empty).toBeNull();
  });

  it('hanya mengizinkan path PDF same-origin di bawah /assets/sop/', () => {
    expect(isSafeSameOriginPdfPath('/assets/sop/contoh-sop.pdf')).toBe(true);
    expect(isSafeSameOriginPdfPath('https://cdn.example.com/sop.pdf')).toBe(false);
    expect(isSafeSameOriginPdfPath('//cdn.example.com/sop.pdf')).toBe(false);
    expect(isSafeSameOriginPdfPath('/assets/sop/../rahasia.pdf')).toBe(false);
    expect(isSafeSameOriginPdfPath('/assets/sop/bukan-pdf.txt')).toBe(false);
  });
});
