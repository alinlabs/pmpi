import assert from 'node:assert/strict';
import { test } from 'vitest';
import jobRoleCatalog from '../data/json/job-roles.json';
import kpiCatalog from '../data/json/kpi-definitions.json';
import kpiGeneralDefaults from '../data/json/kpi-general-defaults.json';
import sopCatalog from '../data/json/sop-documents.json';
import submissionCatalog from '../data/json/submission-types.json';
import type { JobRole } from '../data/schemas/job-role-schema';
import type { KpiDefinition } from '../data/schemas/kpi-definition-schema';
import type { KpiGeneralConfig } from '../data/schemas/kpi-general-schema';
import type { CreateKpiRecordInput } from '../data/schemas/kpi-record-schema';
import type { SopDocument } from '../data/schemas/sop-document-schema';
import type { SubmissionRequest } from '../data/schemas/submission-request-schema';
import type {
  SubmissionCategory,
  SubmissionCategoryCatalogItem,
} from '../data/schemas/submission-type-schema';
import { summarizeScorecardWeights } from '../features/kpi/kpi-calculator';
import {
  applyPdfCorsToNodeResponse,
  buildPdfCorsHeaders,
  handlePdfCorsPreflight,
  isPdfMagicHeader,
  isPdfOriginAllowed,
  validatePdfResourceUrl,
} from './cors-handler';
import {
  getDocumentDeclarationText,
  getDocumentSignatureSlots,
} from './document-pdf-builder';
import { derivePdfFilenameFromUrl, generatePdfDocument } from './generator';
import {
  fitSignatureVisualToMeteraiSlot,
  OFFICIAL_METERAI_HEIGHT_MM,
} from './pdf-layout';

function getCatalogItem(category: SubmissionCategory): SubmissionCategoryCatalogItem {
  const item = (submissionCatalog.items as SubmissionCategoryCatalogItem[]).find(
    (entry) => entry.category === category,
  );
  assert.ok(item, `Missing catalog item for ${category}`);
  return item;
}

function pdfContainsAsciiText(bytes: Uint8Array, needle: string): boolean {
  const raw = Buffer.from(bytes).toString('latin1');
  return raw.includes(needle);
}

test('cors-handler validates allowed origins and preflight responses', () => {
  assert.equal(isPdfOriginAllowed('https://portal.pmpi.co.id', ['https://portal.pmpi.co.id']), true);
  assert.equal(isPdfOriginAllowed('https://evil.example', ['https://portal.pmpi.co.id']), false);
  assert.equal(isPdfOriginAllowed('javascript:alert(1)', ['*']), false);

  const preflightAllowed = handlePdfCorsPreflight('https://portal.pmpi.co.id', {
    allowedOrigins: ['https://portal.pmpi.co.id'],
    allowCredentials: true,
  });
  assert.equal(preflightAllowed.allowed, true);
  assert.equal(preflightAllowed.status, 204);
  assert.equal(preflightAllowed.headers['Access-Control-Allow-Origin'], 'https://portal.pmpi.co.id');
  assert.equal(preflightAllowed.headers['Access-Control-Allow-Credentials'], 'true');

  const preflightDenied = handlePdfCorsPreflight('https://untrusted.example', {
    allowedOrigins: ['https://portal.pmpi.co.id'],
  });
  assert.equal(preflightDenied.allowed, false);
  assert.equal(preflightDenied.status, 403);
  assert.equal(preflightDenied.headers['Access-Control-Allow-Origin'], undefined);

  const headers = buildPdfCorsHeaders('https://cdn.example', { allowedOrigins: ['*'] });
  assert.equal(headers['Access-Control-Allow-Origin'], '*');

  const capturedHeaders: Record<string, string> = {};
  let ended = false;
  const res = {
    statusCode: 200,
    setHeader(name: string, value: string) {
      capturedHeaders[name] = value;
    },
    end() {
      ended = true;
    },
  };
  const handled = applyPdfCorsToNodeResponse(
    { method: 'OPTIONS', headers: { origin: 'https://portal.pmpi.co.id' } },
    res,
    { allowedOrigins: ['https://portal.pmpi.co.id'] },
  );
  assert.equal(handled, true);
  assert.equal(res.statusCode, 204);
  assert.equal(ended, true);
  assert.equal(capturedHeaders['Access-Control-Allow-Origin'], 'https://portal.pmpi.co.id');
});

test('cors-handler validates safe resource URLs and blocks SSRF/private hosts', () => {
  const localAsset = validatePdfResourceUrl('/assets/sop/aturan-umum.pdf');
  assert.equal(localAsset.pathname, '/assets/sop/aturan-umum.pdf');

  const remoteAllowed = validatePdfResourceUrl('https://cdn.pmpi.co.id/docs/sop.pdf', [
    'https://cdn.pmpi.co.id',
  ]);
  assert.equal(remoteAllowed.origin, 'https://cdn.pmpi.co.id');

  assert.throws(() => validatePdfResourceUrl('http://cdn.pmpi.co.id/docs/sop.pdf'));
  assert.throws(() => validatePdfResourceUrl('https://127.0.0.1/secret.pdf'));
  assert.throws(() => validatePdfResourceUrl('https://169.254.169.254/latest/meta-data'));
  assert.throws(() => validatePdfResourceUrl('https://192.168.1.10/doc.pdf'));
  assert.throws(() =>
    validatePdfResourceUrl('https://other.example/doc.pdf', ['https://cdn.pmpi.co.id']),
  );

  assert.equal(isPdfMagicHeader(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31])), true);
  assert.equal(isPdfMagicHeader(new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c])), false);
});

test('generatePdfDocument creates valid Cambria A4 PDF binaries for all 10 HRGA documents', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';

  // 1. Surat PKWT (multi-page)
  const pkwtRequest: SubmissionRequest = {
    id: 'req-pkwt-1',
    documentNumber: 'PMPI-PKWT-20261207-099',
    schemaVersion: 3,
    category: 'surat-pkwt',
    status: 'submitted-locally',
    requestDate: '2026-12-07',
    createdAt: '2026-12-07T08:00:00.000Z',
    updatedAt: '2026-12-07T08:00:00.000Z',
    employee: {
      fullName: 'Kevin Pebie Ali',
      employeeNumber: 'PMPI-099 / 1871051909950002',
      position: 'IT Macro & Development Staff',
      department: 'IT',
    },
    details: {
      typeCode: 'PKWT_BARU',
      contractNumber: '099/PKWT-PMPI/XII/2026',
      startDate: '2026-12-07',
      endDate: '2027-06-06',
      employeeSnapshot: {
        employeeCode: 'PMPI-099',
        nationalId: '1871051909950002',
        birthPlace: 'Bandar Lampung',
        birthDate: '19 September 1995',
        gender: 'Laki-laki',
        phoneNumber: '081367999390',
        ktpStreet: 'Kedamaian Indah Blok I No.12 A',
        ktpVillage: 'Kedamaian',
        ktpDistrict: 'Kedamaian',
        ktpCity: 'Kota Bandar Lampung',
      },
    },
  };
  const pkwtPdf = generatePdfDocument({
    kind: 'submission-document',
    request: pkwtRequest,
    categoryCatalog: getCatalogItem('surat-pkwt'),
    companyName,
    subtypeLabel: 'PKWT Baru',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(isPdfMagicHeader(pkwtPdf.bytes), true);
  assert.equal(pkwtPdf.filename, 'Perjanjian-Kerja-PKWT-Kevin-Pebie-Ali-07-12-2026.pdf');
  assert.ok(pkwtPdf.pageCount >= 4 && pkwtPdf.pageCount <= 6);
  assert.equal(pdfContainsAsciiText(pkwtPdf.bytes, 'Times'), true);

  // 2. Surat Offering (exactly 2 pages with Kop Surat on both)
  const offeringRequest: SubmissionRequest = {
    id: 'req-off-1',
    documentNumber: 'PMPI-OFF-20261120-033',
    schemaVersion: 3,
    category: 'surat-offering',
    status: 'submitted-locally',
    requestDate: '2026-11-20',
    createdAt: '2026-11-20T08:00:00.000Z',
    updatedAt: '2026-11-20T08:00:00.000Z',
    employee: {
      fullName: 'Alvareza Hilka Pratama',
      employeeNumber: 'PMPI-033',
      position: 'HRGA Staff',
      department: 'HRGA',
    },
    details: {
      typeCode: 'OFFERING_PKWT',
      letterNumber: '033/PK/HGA.PMPI/20.11/2026',
      targetJoinDate: '2026-12-07',
      responseDeadline: '2026-11-27',
      recipientAddress: 'Kp. Cilopang, RT.006 / RW.002, Desa Ciracas, Kec. Kiarapedes, Purwakarta',
      employmentStatusText: 'Perjanjian Kerja Waktu Tertentu selama 6 (enam) bulan',
      grade: 'G03',
      directSupervisor: 'HRGA SPV',
      workingDaysSchedule: 'Senin – Sabtu, sesuai aturan perusahaan',
      resignationNoticeDays: '30 (tiga puluh) hari',
      baseSalary: 'Rp 5.729.876 – Nett/bulan',
      incentive: 'Rp 270.124',
    },
  };
  const offeringPdf = generatePdfDocument({
    kind: 'submission-document',
    request: offeringRequest,
    categoryCatalog: getCatalogItem('surat-offering'),
    companyName,
    subtypeLabel: 'Offering Letter PKWT',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(isPdfMagicHeader(offeringPdf.bytes), true);
  assert.equal(offeringPdf.pageCount, 2);
  assert.equal(pdfContainsAsciiText(offeringPdf.bytes, 'Times'), true);

  // 3. Pakta Integritas (1 page)
  const paktaRequest: SubmissionRequest = {
    id: 'req-pakta-1',
    documentNumber: 'PMPI-PAKTA-20261210-001',
    schemaVersion: 3,
    category: 'pakta-integritas',
    status: 'submitted-locally',
    requestDate: '2026-12-10',
    createdAt: '2026-12-10T08:00:00.000Z',
    updatedAt: '2026-12-10T08:00:00.000Z',
    employee: {
      fullName: 'Alvareza Hilka Pratama',
      employeeNumber: 'PMPI-033',
      position: 'HRGA Staff',
      department: 'HRGA',
    },
    details: {
      typeCode: 'PAKTA_UMUM',
      effectiveDate: '2026-12-10',
    },
  };
  const paktaPdf = generatePdfDocument({
    kind: 'submission-document',
    request: paktaRequest,
    categoryCatalog: getCatalogItem('pakta-integritas'),
    companyName,
    subtypeLabel: 'Pakta Integritas Umum',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(isPdfMagicHeader(paktaPdf.bytes), true);
  assert.equal(paktaPdf.pageCount, 1);
  assert.equal(pdfContainsAsciiText(paktaPdf.bytes, 'Times'), true);

  // 4. PB Kompensasi (1 page, no kop)
  const pbKompRequest: SubmissionRequest = {
    id: 'req-pbk-1',
    documentNumber: 'PMPI-PBK-20261116-023',
    schemaVersion: 3,
    category: 'pb-kompensasi',
    status: 'submitted-locally',
    requestDate: '2026-11-16',
    createdAt: '2026-11-16T08:00:00.000Z',
    updatedAt: '2026-11-16T08:00:00.000Z',
    employee: {
      fullName: 'Achmad Syaihu',
      employeeNumber: 'PMPI-023 / 3175030811890003',
      position: 'GA Staff',
      department: 'GA',
    },
    details: {
      typeCode: 'PB_KOMPENSASI_PKWT',
      letterNumber: '023/PK/HGA.PMPI/16.11/2026',
      joinDate: '2026-10-15',
      effectiveDate: '2026-11-15',
      pkwtNumber: '087/PKWT-PMPI/X/2026',
      pkwtDate: '2026-10-15',
      compensationAmount: '100000',
      employeeSnapshot: {
        nationalId: '3175030811890003',
        birthPlace: 'Jakarta',
        birthDate: '08 November 1989',
        ktpAddress:
          'KP Besar No.23, RT 005 RW 008, Kel. Cipinang Besar Selatan, Kec. Jatinegara, Kota Jakarta Timur',
      },
    },
  };
  const pbKompPdf = generatePdfDocument({
    kind: 'submission-document',
    request: pbKompRequest,
    categoryCatalog: getCatalogItem('pb-kompensasi'),
    companyName,
    subtypeLabel: 'PB Kompensasi PKWT',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(isPdfMagicHeader(pbKompPdf.bytes), true);
  assert.equal(pbKompPdf.pageCount, 1);
  assert.equal(pdfContainsAsciiText(pbKompPdf.bytes, 'Times'), true);
  const pbKompText = await extractPdfText(pbKompPdf.bytes);
  assert.equal(pbKompText.includes('023/PK/HGA.PMPI/16.11/2026'), true);
  assert.equal(pbKompText.includes('No. 023/PK/HGA.PMPI/16.11/2026'), false);
  assert.equal(pbKompText.includes('Halaman 1 dari'), false);

  // 5. PB Pengakhiran Hubungan Kerja (1 page, no kop)
  const phkRequest: SubmissionRequest = {
    id: 'req-phk-1',
    documentNumber: 'PMPI-PHK-20261223-058',
    schemaVersion: 3,
    category: 'surat-phk',
    status: 'submitted-locally',
    requestDate: '2026-12-23',
    createdAt: '2026-12-23T08:00:00.000Z',
    updatedAt: '2026-12-23T08:00:00.000Z',
    employee: {
      fullName: 'Yusuf Kurniawan',
      employeeNumber: 'PMPI-058 / 3307092811940002',
      position: 'IT Staff',
      department: 'IT',
    },
    details: {
      typeCode: 'PHK_KESEPAKATAN',
      letterNumber: '058/PK/HGA.PMPI/23.12/2026',
      effectiveDate: '2026-12-23',
      pkwtNumber: '051/PKWT-PMPI/XII/2025',
      pkwtDate: '2026-12-23',
      employeeSnapshot: {
        nationalId: '3307092811940002',
        birthPlace: 'Bandar Lampung',
        birthDate: '28 November 1994',
        ktpAddress:
          'Jl. Mayor Kaslam 35, RT. 001/RW. 011, Kel. Wonosobo, Kec. Wonosobo Barat, Kec. Wonosobo, Kab. Wonosobo',
      },
    },
  };
  const phkPdf = generatePdfDocument({
    kind: 'submission-document',
    request: phkRequest,
    categoryCatalog: getCatalogItem('surat-phk'),
    companyName,
    subtypeLabel: 'PHK Kesepakatan Bersama',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(isPdfMagicHeader(phkPdf.bytes), true);
  assert.equal(phkPdf.pageCount, 1);
  assert.equal(pdfContainsAsciiText(phkPdf.bytes, 'Times'), true);
  const phkText = await extractPdfText(phkPdf.bytes);
  assert.equal(phkText.includes('058/PK/HGA.PMPI/23.12/2026'), true);
  assert.equal(phkText.includes('No. 058/PK/HGA.PMPI/23.12/2026'), false);
  assert.equal(phkText.includes('PKWT NO.'), false);
  assert.equal(phkText.includes('Halaman 1 dari'), false);

  // 6. Surat Referensi Kerja (1 page, bilingual ID/EN)
  const refRequest: SubmissionRequest = {
    id: 'req-ref-1',
    documentNumber: 'PMPI-REF-20261203-071',
    schemaVersion: 3,
    category: 'surat-referensi',
    status: 'submitted-locally',
    requestDate: '2026-12-03',
    createdAt: '2026-12-03T08:00:00.000Z',
    updatedAt: '2026-12-03T08:00:00.000Z',
    employee: {
      fullName: 'Roby Asit Effendi',
      employeeNumber: 'PMPI-071 / 3173012708900005',
      position: 'Finance Staff',
      department: 'Finance',
    },
    details: {
      typeCode: 'REFERENSI_PAKLARING',
      letterNumber: '71/SK/HRGA.PMPI/03.12/2026',
      joinDate: '2026-08-03',
      endDate: '2026-12-03',
      reason: 'Habis Kontrak',
      reasonForLeavingEn: 'End Contract',
      employeeSnapshot: {
        nationalId: '3173012708900005',
        ktpAddress:
          'Perumahan Pondok Cituis Indah, B2 No. 47, RT 04 / RW 05, Kel. Surya Bahari, Kec. Paku Haji, Kab. Tangerang, Banten',
      },
    },
  };
  const refPdf = generatePdfDocument({
    kind: 'submission-document',
    request: refRequest,
    categoryCatalog: getCatalogItem('surat-referensi'),
    companyName,
    subtypeLabel: 'Surat Referensi Kerja',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(isPdfMagicHeader(refPdf.bytes), true);
  assert.equal(refPdf.pageCount, 1);
  assert.equal(pdfContainsAsciiText(refPdf.bytes, 'Times'), true);
  const refText = await extractPdfText(refPdf.bytes);
  assert.equal(refText.includes('71/SK/HRGA.PMPI/03.12/2026'), true);
  assert.equal(refText.includes('NO : 71/SK/HRGA.PMPI/03.12/2026'), false);

  // 7. Surat Keterangan Kerja (1 page, bilingual ID/EN)
  const skRequest: SubmissionRequest = {
    id: 'req-sk-1',
    documentNumber: 'PMPI-SKK-20261204-072',
    schemaVersion: 3,
    category: 'sk-kerja',
    status: 'submitted-locally',
    requestDate: '2026-12-03',
    createdAt: '2026-12-03T08:00:00.000Z',
    updatedAt: '2026-12-03T08:00:00.000Z',
    employee: {
      fullName: 'Roby Asit Effendi',
      employeeNumber: 'PMPI-072 / 3173012708900005',
      position: 'Finance Staff',
      department: 'Finance',
    },
    details: {
      typeCode: 'SK_KERJA_AKTIF',
      letterNumber: '072/SK/HRGA.PMPI/04.12/2026',
      joinDate: '2026-08-03',
      endDate: '2026-12-03',
      reasonForLeaving: 'Habis Kontrak',
      reasonForLeavingEn: 'End Contract',
      purpose: 'mengurus dokumen BPJS karyawan',
      employeeSnapshot: {
        nationalId: '3173012708900005',
        ktpAddress:
          'Perumahan Pondok Cituis Indah, B2 No. 47, RT 04 / RW 05, Kel. Surya Bahari, Kec. Paku Haji, Kab. Tangerang, Banten',
      },
    },
  };
  const skPdf = generatePdfDocument({
    kind: 'submission-document',
    request: skRequest,
    categoryCatalog: getCatalogItem('sk-kerja'),
    companyName,
    subtypeLabel: 'Surat Keterangan Kerja',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(isPdfMagicHeader(skPdf.bytes), true);
  assert.equal(skPdf.pageCount, 1);
  assert.equal(pdfContainsAsciiText(skPdf.bytes, 'Times'), true);
  const skText = await extractPdfText(skPdf.bytes);
  assert.equal(skText.includes('072/SK/HRGA.PMPI/04.12/2026'), true);
  assert.equal(skText.includes('NO: 072/SK/HRGA.PMPI/04.12/2026'), false);

  // 8. Surat Perjanjian Kerahasiaan (NDA — Official 10-Pasal Template)
  const ndaRequest: SubmissionRequest = {
    id: 'req-nda-1',
    documentNumber: 'PMPI-NDA-20261118-025',
    schemaVersion: 3,
    category: 'perjanjian-kerahasiaan',
    status: 'submitted-locally',
    requestDate: '2026-11-18',
    createdAt: '2026-11-18T08:00:00.000Z',
    updatedAt: '2026-11-18T08:00:00.000Z',
    employee: {
      fullName: 'BAGUS PRATAMA',
      employeeNumber: 'PMPI-025 / 3201011205940001',
      position: 'Finance Staff',
      department: 'Finance',
    },
    details: {
      typeCode: 'NDA_KARYAWAN',
      letterNumber: '025/PK/HGA.PMPI/18.11/2026',
      effectiveDate: '2026-11-18',
      confidentialityScope: 'Laporan keuangan bulanan dan kredensial sistem ERP internal.',
      postEmploymentYears: '3 (tiga) tahun',
      representativeName: 'MARIA DINI PRASETIO',
      representativeTitle: 'HRGA SPV',
      employeeSnapshot: {
        nationalId: '3201011205940001',
        birthPlace: 'Bekasi',
        birthDate: '12 Mei 1994',
        ktpAddress: 'Jl. Melati No. 18, Bekasi Selatan',
      },
    },
  };
  const ndaPdf = generatePdfDocument({
    kind: 'submission-document',
    request: ndaRequest,
    categoryCatalog: getCatalogItem('perjanjian-kerahasiaan'),
    companyName,
    subtypeLabel: 'Perjanjian Kerahasiaan Karyawan (NDA)',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(isPdfMagicHeader(ndaPdf.bytes), true);
  assert.equal(ndaPdf.filename, 'Perjanjian-Kerahasiaan-Bagus-Pratama-18-11-2026.pdf');
  assert.ok(ndaPdf.pageCount >= 3 && ndaPdf.pageCount <= 5);
  assert.equal(pdfContainsAsciiText(ndaPdf.bytes, 'Times'), true);
  const ndaText = await extractPdfText(ndaPdf.bytes);
  assert.equal(ndaText.includes('PERJANJIAN KERAHASIAAN'), true);
  assert.equal(ndaText.includes('025/PK/HGA.PMPI/18.11/2026'), true);
  assert.equal(ndaText.includes('No. : 025/PK/HGA.PMPI/18.11/2026'), false);
  assert.equal(ndaText.includes('Bagus Pratama'), true);
  assert.equal(ndaText.includes('BAGUS PRATAMA'), false);
  assert.equal(ndaText.includes('Maria Dini Prasetio'), true);
  assert.equal(ndaText.includes('Rabu tanggal Delapan Belas bulan November tahun Dua Ribu Dua Puluh Enam'), true);
  assert.equal(ndaText.includes('PASAL 1'), true);
  assert.equal(ndaText.includes('PASAL 5'), true);
  assert.equal(ndaText.includes('PASAL 10'), true);
  assert.equal(ndaText.includes('KETERPISAHAN'), true);
  assert.equal(ndaText.includes('PIHAK PERTAMA'), true);
  assert.equal(ndaText.includes('PIHAK KEDUA'), true);
  assert.equal(ndaText.includes(`Halaman 1 dari ${ndaPdf.pageCount}`), true);

  // 9. Surat Teguran Karyawan (Bertempo, tanpa level ST 1/2/3, wajib konfirmasi atasan langsung & HRGA)
  const teguranRequest: SubmissionRequest = {
    id: 'req-stg-1',
    documentNumber: 'PMPI-STG-20261209-004',
    schemaVersion: 3,
    category: 'surat-teguran',
    status: 'submitted-locally',
    requestDate: '2026-12-09',
    createdAt: '2026-12-09T08:00:00.000Z',
    updatedAt: '2026-12-09T08:00:00.000Z',
    employee: {
      fullName: 'DENI SAPUTRA',
      employeeNumber: 'PMPI-088 / 3275011508920004',
      position: 'Staff Gudang',
      department: 'Logistik',
    },
    details: {
      typeCode: 'SURAT_TEGURAN',
      letterNumber: '004/ST/HRGA.PMPI/09.12/2026',
      incidentDate: '2026-12-08',
      ruleReference: 'Peraturan Perusahaan Bab IV Kedisiplinan Kerja',
      violationSummary: 'Terlambat hadir lebih dari 45 menit tanpa pemberitahuan kepada atasan.',
      correctiveExpectation: 'Hadir sesuai jadwal masuk pukul 08.00 WIB dan mengisi absensi tepat waktu.',
      validityPeriod: '3 (tiga) bulan',
      priorSpLevel: 'SP_1',
      directSupervisor: 'Manager Logistik',
      confirmationDeadline: '1x48 jam dari tanggal terbit surat',
      representativeName: 'MARIA DINI PRASETIO',
      representativeTitle: 'HRGA SPV',
      employeeSnapshot: {
        nationalId: '3275011508920004',
      },
    },
  };
  const teguranPdf = generatePdfDocument({
    kind: 'submission-document',
    request: teguranRequest,
    categoryCatalog: getCatalogItem('surat-teguran'),
    companyName,
    subtypeLabel: 'Surat Teguran (Bertempo)',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(isPdfMagicHeader(teguranPdf.bytes), true);
  assert.equal(teguranPdf.filename, 'Surat-Teguran-Deni-Saputra-09-12-2026.pdf');
  assert.equal(teguranPdf.pageCount, 1);
  assert.equal(pdfContainsAsciiText(teguranPdf.bytes, 'Times'), true);
  const teguranText = await extractPdfText(teguranPdf.bytes);
  assert.equal(teguranText.includes('SURAT TEGURAN'), true);
  assert.equal(teguranText.includes('SURAT TEGURAN PERTAMA'), false);
  assert.equal(teguranText.includes('SURAT TEGURAN KEDUA'), false);
  assert.equal(teguranText.includes('Tidak perlu menghadap'), false);
  assert.equal(teguranText.includes('Konfirmasi & Tenggat'), false);
  assert.equal(
    teguranText.includes('Wajib konfirmasi ke Atasan Langsung (Manager Logistik) & HRGA'),
    false,
  );
  assert.equal(teguranText.includes('Kewajiban Konfirmasi & Tenggat Waktu:'), false);
  assert.equal(
    teguranText.includes(
      'mengisi absensi tepat waktu. Sehubungan dengan diterbitkannya Surat Teguran ini',
    ),
    true,
  );
  assert.equal(teguranText.includes('Surat Peringatan Pertama (SP 1)'), true);
  assert.equal(teguranText.includes('Surat Peringatan Kedua (SP 2)'), true);
  assert.equal(teguranText.includes('004/ST/HRGA.PMPI/09.12/2026'), true);
  assert.equal(teguranText.includes('NO: 004/ST/HRGA.PMPI/09.12/2026'), false);
  assert.equal(teguranText.includes('NO:'), false);
  assert.equal(teguranText.includes('Deni Saputra'), true);
  assert.equal(teguranText.includes('DENI SAPUTRA'), false);
  assert.equal(teguranText.includes('Nama Lengkap'), true);
  assert.equal(teguranText.includes('ID Karyawan'), true);
  assert.equal(teguranText.includes('PMPI-088'), true);
  assert.equal(teguranText.includes('3275011508920004'), false);
  assert.equal(teguranText.includes('ID Karyawan / NIK'), false);
  assert.equal(teguranText.includes('Jabatan'), true);
  assert.equal(teguranText.includes('Departemen'), true);
  assert.equal(teguranText.includes('Divisi / Departemen'), false);
  assert.equal(teguranText.includes('Terlambat hadir lebih dari 45 menit'), true);

  // 10a. Surat Umum HRGA (standard correspondence header without centered custom title)
  const suratUmumStandardRequest: SubmissionRequest = {
    id: 'req-um-1',
    documentNumber: 'PMPI-UM-20261211-012',
    schemaVersion: 3,
    category: 'surat-umum',
    status: 'submitted-locally',
    requestDate: '2026-12-11',
    createdAt: '2026-12-11T08:00:00.000Z',
    updatedAt: '2026-12-11T08:00:00.000Z',
    employee: {
      fullName: 'Maria Dini Prasetio',
      employeeNumber: 'PMPI-002',
      position: 'HRGA SPV',
      department: 'HRGA',
    },
    details: {
      typeCode: 'SURAT_UMUM_EKSTERNAL',
      letterNumber: '012/IN/HGA.PMPI/11.12/2026',
      letterSubject: 'Permohonan Jadwal Pemeriksaan Kesehatan Karyawan',
      attachmentLabel: '1 (satu) Lampiran Daftar Karyawan',
      recipientName: 'Manajer Klinik Medika Sunter',
      recipientAddress: 'Jl. Agung Perkasa VIII No. 10\nJakarta Utara',
      salutation: 'Dengan hormat,',
      bodyContent:
        'Sehubungan dengan agenda pemeriksaan kesehatan tahunan PT Putra Mandiri Perkasa Indonesia, kami bermaksud mengajukan penjadwalan MCU karyawan.\n\n1. Tanggal pelaksanaan: 18 Desember 2026\n2. Estimasi peserta: 35 orang\n- Paket pemeriksaan standar kerja',
      closingContent: 'Atas kerja sama yang baik, kami ucapkan terima kasih.',
      ccList: 'Direktur PT PMPI\nArsip HRGA',
      representativeName: 'MARIA DINI PRASETIO',
      representativeTitle: 'HRGA SPV',
    },
  };
  const suratUmumStdPdf = generatePdfDocument({
    kind: 'submission-document',
    request: suratUmumStandardRequest,
    categoryCatalog: getCatalogItem('surat-umum'),
    companyName,
    subtypeLabel: 'Surat Umum Eksternal',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(isPdfMagicHeader(suratUmumStdPdf.bytes), true);
  assert.equal(suratUmumStdPdf.filename, 'Surat-Umum-Maria-Dini-Prasetio-11-12-2026.pdf');
  assert.equal(suratUmumStdPdf.pageCount, 1);
  assert.equal(pdfContainsAsciiText(suratUmumStdPdf.bytes, 'Times'), true);
  const suratUmumStdText = await extractPdfText(suratUmumStdPdf.bytes);
  assert.equal(suratUmumStdText.includes('012/IN/HGA.PMPI/11.12/2026'), true);
  assert.equal(suratUmumStdText.includes('Permohonan Jadwal Pemeriksaan Kesehatan Karyawan'), true);
  assert.equal(suratUmumStdText.includes('Manajer Klinik Medika Sunter'), true);
  assert.equal(suratUmumStdText.includes('Tanggal pelaksanaan: 18 Desember 2026'), true);
  assert.equal(suratUmumStdText.includes('Tembusan :'), true);
  assert.equal(suratUmumStdText.includes('Maria Dini Prasetio'), true);
  assert.equal(suratUmumStdText.includes('MARIA DINI PRASETIO'), false);

  // 10b. Surat Umum HRGA (with centered optional title)
  const suratUmumTitledRequest: SubmissionRequest = {
    ...suratUmumStandardRequest,
    id: 'req-um-2',
    documentNumber: 'PMPI-UM-20261211-013',
    details: {
      ...suratUmumStandardRequest.details,
      typeCode: 'SURAT_UMUM_INTERNAL',
      letterNumber: '013/IN/HGA.PMPI/11.12/2026',
      letterTitle: 'SURAT EDARAN INTERNAL',
      letterSubject: 'Penyesuaian Jam Operasional Menjelang Libur Akhir Tahun',
      recipientName: 'Seluruh Karyawan PT PMPI',
    },
  };
  const suratUmumTitledPdf = generatePdfDocument({
    kind: 'submission-document',
    request: suratUmumTitledRequest,
    categoryCatalog: getCatalogItem('surat-umum'),
    companyName,
    subtypeLabel: 'Surat Umum Internal',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(isPdfMagicHeader(suratUmumTitledPdf.bytes), true);
  const suratUmumTitledText = await extractPdfText(suratUmumTitledPdf.bytes);
  assert.equal(suratUmumTitledText.includes('SURAT EDARAN INTERNAL'), true);
  assert.equal(suratUmumTitledText.includes('013/IN/HGA.PMPI/11.12/2026'), true);
  assert.equal(suratUmumTitledText.includes('NO : 013/IN/HGA.PMPI/11.12/2026'), false);
}, 15000);

test('generatePdfDocument creates valid Cambria A4 PDF binaries for Umum submission-document', () => {
  const categoryCatalog = getCatalogItem('permohonan-cuti');

  const request: SubmissionRequest = {
    id: 'req-1',
    documentNumber: 'PMPI/CUTI/2026/001',
    schemaVersion: 3,
    category: 'permohonan-cuti',
    status: 'submitted-locally',
    requestDate: '2026-12-10',
    createdAt: '2026-12-10T08:00:00.000Z',
    updatedAt: '2026-12-10T08:00:00.000Z',
    employee: {
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-010',
      position: 'Staff Operasional',
      department: 'Operasional',
    },
    details: {
      typeCode: 'cuti-tahunan',
      startDate: '2026-12-14',
      endDate: '2026-12-16',
      workingDays: 3,
      reason: 'Keperluan keluarga di luar kota.',
      contactDuringAbsence: '081234567890',
      handoverTo: 'Andi Wijaya',
      handoverNotes: 'Monitoring jadwal operasional harian.',
    },
  };

  const pdf = generatePdfDocument({
    kind: 'submission-document',
    request,
    categoryCatalog,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Cuti Tahunan',
    requiresAttachment: false,
    workWeekSummary: 'Senin - Jumat',
  });

  assert.equal(pdf.mimeType, 'application/pdf');
  assert.equal(pdf.filename, 'Permohonan-Cuti-Budi-Santoso-10-12-2026.pdf');
  assert.ok(pdf.pageCount >= 1);
  assert.equal(isPdfMagicHeader(pdf.bytes), true);
  assert.equal(pdfContainsAsciiText(pdf.bytes, 'Times'), true);
});

test('generatePdfDocument creates valid Cambria A4 PDF binaries for kpi-record in rating and target modes', () => {
  const baseRecord: CreateKpiRecordInput = {
    status: 'finalized',
    inputMode: 'rating-scale',
    roleCode: 'OP-STAFF',
    roleSlug: 'staff-operasional',
    roleTitle: 'Staff Operasional',
    departmentCode: 'OPS',
    departmentName: 'Operasional',
    composition: {
      generalSharePercent: 40,
      roleSharePercent: 60,
    },
    employee: {
      fullName: 'Siti Rahma',
      employeeNumber: 'PMPI-025',
      evaluatorName: 'Hendra Gunawan',
      evaluatorTitle: 'Manajer Operasional',
    },
    period: {
      periodType: 'monthly',
      periodLabel: 'Desember 2026',
      evaluationDate: '2026-12-10',
    },
    generalEntries: [
      {
        code: 'KPI-HRD-01',
        title: 'Kedisiplinan Kehadiran',
        unit: '%',
        direction: 'higher-is-better',
        frequency: 'monthly',
        weight: 40,
        dataSource: 'Rekap absensi bulanan',
        targetValue: 100,
        actualValue: 98,
        ratingScore: 80,
        notes: 'Tepat waktu',
      },
    ],
    roleEntries: [
      {
        code: 'KPI-OPS-01',
        title: 'Ketepatan Jadwal Pengiriman',
        unit: '%',
        direction: 'higher-is-better',
        frequency: 'monthly',
        weight: 60,
        dataSource: 'Log pengiriman harian',
        targetValue: 95,
        actualValue: 97,
        ratingScore: 100,
        notes: 'Melampaui target',
      },
    ],
    summaryNotes: 'Kinerja sangat baik dan konsisten.',
  };

  const ratingPdf = generatePdfDocument({
    kind: 'kpi-record',
    record: baseRecord,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
  });
  assert.equal(isPdfMagicHeader(ratingPdf.bytes), true);
  assert.equal(pdfContainsAsciiText(ratingPdf.bytes, 'Times'), true);
  assert.equal(ratingPdf.filename, 'Penilaian-KPI-Siti-Rahma-10-12-2026.pdf');

  const targetPdf = generatePdfDocument({
    kind: 'kpi-record',
    record: { ...baseRecord, inputMode: 'target-actual' },
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
  });
  assert.equal(isPdfMagicHeader(targetPdf.bytes), true);
  assert.equal(pdfContainsAsciiText(targetPdf.bytes, 'Times'), true);
});

test('generatePdfDocument creates valid Cambria A4 PDF binaries for sop-document, job-desk, and kpi-scorecard', () => {
  const sopDoc = (sopCatalog.items as SopDocument[])[0];
  assert.ok(sopDoc);
  const sopPdf = generatePdfDocument({
    kind: 'sop-document',
    document: sopDoc,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
  });
  assert.equal(isPdfMagicHeader(sopPdf.bytes), true);
  assert.equal(pdfContainsAsciiText(sopPdf.bytes, 'Times'), true);
  assert.ok(sopPdf.pageCount >= 1);
  assert.ok(sopPdf.filename.startsWith('sop-'));

  const role = (jobRoleCatalog.items as JobRole[])[0];
  assert.ok(role);
  const jobDeskPdf = generatePdfDocument({
    kind: 'job-desk',
    role,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    supervisorTitle: null,
    subordinateTitles: ['Kepala HRGA'],
  });
  assert.equal(isPdfMagicHeader(jobDeskPdf.bytes), true);
  assert.equal(pdfContainsAsciiText(jobDeskPdf.bytes, 'Times'), true);
  assert.ok(jobDeskPdf.pageCount >= 1);
  assert.ok(jobDeskPdf.filename.startsWith('jobdesk-'));

  const roleKpis = (kpiCatalog.items as KpiDefinition[]).filter((item) =>
    item.roleCodes.includes(role.code),
  );
  const scorecardPdf = generatePdfDocument({
    kind: 'kpi-scorecard',
    scorecard: {
      role,
      items: roleKpis,
      weightSummary: summarizeScorecardWeights(roleKpis),
    },
    generalConfig: kpiGeneralDefaults as KpiGeneralConfig,
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
  });
  assert.equal(isPdfMagicHeader(scorecardPdf.bytes), true);
  assert.equal(pdfContainsAsciiText(scorecardPdf.bytes, 'Times'), true);
  assert.ok(scorecardPdf.pageCount >= 1);
  assert.ok(scorecardPdf.filename.startsWith('standar-kpi-'));

  assert.equal(
    derivePdfFilenameFromUrl('/assets/sop/pedoman-cuti.pdf', 'Pedoman Cuti'),
    'pedoman-cuti.pdf',
  );
});

async function extractPdfPages(bytes: Uint8Array): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
  try {
    const pages: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      pages.push(
        content.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' '),
      );
    }
    return pages;
  } finally {
    await doc.cleanup();
  }
}

async function extractPdfText(bytes: Uint8Array): Promise<string> {
  const pages = await extractPdfPages(bytes);
  return pages.join('\n').replace(/\s+/g, ' ');
}

test('generatePdfDocument never renders uppercase person names in PKWT, Offering, PB, or Pakta PDFs', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';

  const pkwtUpper: SubmissionRequest = {
    id: 'req-pkwt-upper',
    documentNumber: 'PMPI-PKWT-20261207-109',
    schemaVersion: 3,
    category: 'surat-pkwt',
    status: 'submitted-locally',
    requestDate: '2026-12-07',
    createdAt: '2026-12-07T08:00:00.000Z',
    updatedAt: '2026-12-07T08:00:00.000Z',
    employee: {
      fullName: 'KEVIN PEBIE ALI',
      employeeNumber: 'PMPI-099 / 1871051909950002',
      position: 'IT Macro & Development Staff',
      department: 'IT',
    },
    details: {
      typeCode: 'PKWT_BARU',
      contractNumber: '109/PKWT-PMPI/XII/2026',
      representativeName: 'MARIA DINI PRASETIO',
      representativeTitle: 'HRGA SPV',
      startDate: '2026-12-07',
      endDate: '2027-06-06',
    },
  };
  const pkwtPdf = generatePdfDocument({
    kind: 'submission-document',
    request: pkwtUpper,
    categoryCatalog: getCatalogItem('surat-pkwt'),
    companyName,
    subtypeLabel: 'PKWT Baru',
    workWeekSummary: 'Senin - Sabtu',
  });
  const pkwtText = await extractPdfText(pkwtPdf.bytes);
  assert.equal(pkwtText.includes('Kevin Pebie Ali'), true);
  assert.equal(pkwtText.includes('Maria Dini Prasetio'), true);
  assert.equal(pkwtText.includes('KEVIN PEBIE ALI'), false);
  assert.equal(pkwtText.includes('MARIA DINI PRASETIO'), false);
  assert.equal(pkwtText.includes('PT. PUTRA MANDIRI PERKASA INDONESIA'), true);

  const offeringUpper: SubmissionRequest = {
    id: 'req-off-upper',
    documentNumber: 'PMPI-OFF-20261120-044',
    schemaVersion: 3,
    category: 'surat-offering',
    status: 'submitted-locally',
    requestDate: '2026-11-20',
    createdAt: '2026-11-20T08:00:00.000Z',
    updatedAt: '2026-11-20T08:00:00.000Z',
    employee: {
      fullName: 'ALVAREZA HILKA PRATAMA',
      employeeNumber: 'PMPI-033',
      position: 'HRGA Staff',
      department: 'HRGA',
    },
    details: {
      typeCode: 'OFFERING_PKWT',
      letterNumber: '044/PK/HGA.PMPI/20.11/2026',
      targetJoinDate: '2026-12-07',
      signerName: 'FERRY DWICAHYA KSATRIA',
      signerTitle: 'Direktur – PT. PMPI',
    },
  };
  const offeringPdf = generatePdfDocument({
    kind: 'submission-document',
    request: offeringUpper,
    categoryCatalog: getCatalogItem('surat-offering'),
    companyName,
    subtypeLabel: 'Offering Letter PKWT',
    workWeekSummary: 'Senin - Sabtu',
  });
  const offeringText = await extractPdfText(offeringPdf.bytes);
  assert.equal(offeringText.includes('Alvareza Hilka Pratama'), true);
  assert.equal(offeringText.includes('Ferry Dwicahya Ksatria'), true);
  assert.equal(offeringText.includes('ALVAREZA HILKA PRATAMA'), false);
  assert.equal(offeringText.includes('FERRY DWICAHYA KSATRIA'), false);

  const pbKompUpper: SubmissionRequest = {
    id: 'req-pbk-upper',
    documentNumber: 'PMPI-PBK-20261116-045',
    schemaVersion: 3,
    category: 'pb-kompensasi',
    status: 'submitted-locally',
    requestDate: '2026-11-16',
    createdAt: '2026-11-16T08:00:00.000Z',
    updatedAt: '2026-11-16T08:00:00.000Z',
    employee: {
      fullName: 'ACHMAD SYAIHU',
      employeeNumber: 'PMPI-023 / 3175030811890003',
      position: 'GA Staff',
      department: 'GA',
    },
    details: {
      typeCode: 'PB_KOMPENSASI_PKWT',
      letterNumber: '045/PK/HGA.PMPI/16.11/2026',
      effectiveDate: '2026-11-15',
      representativeName: 'MARIA DINI PRASETIO',
    },
  };
  const pbKompPdf = generatePdfDocument({
    kind: 'submission-document',
    request: pbKompUpper,
    categoryCatalog: getCatalogItem('pb-kompensasi'),
    companyName,
    subtypeLabel: 'PB Kompensasi PKWT',
    workWeekSummary: 'Senin - Sabtu',
  });
  const pbKompText = await extractPdfText(pbKompPdf.bytes);
  assert.equal(pbKompText.includes('Achmad Syaihu'), true);
  assert.equal(pbKompText.includes('Maria Dini Prasetio'), true);
  assert.equal(pbKompText.includes('ACHMAD SYAIHU'), false);
  assert.equal(pbKompText.includes('MARIA DINI PRASETIO'), false);
});

test('generatePdfDocument renders clean non-broken PDFs for empty and partial unsaved form previews across all 28 categories', async () => {
  const {
    buildInitialDocumentValues,
    buildUnsavedPreviewSubmissionRequest,
  } = await import('../pages/dokumen/document-form-helpers');

  const companyName = 'PT Putra Mandiri Perkasa Indonesia';
  const catalogItems = submissionCatalog.items as SubmissionCategoryCatalogItem[];
  assert.equal(catalogItems.length, 33);

  const inspectCategories = new Set<SubmissionCategory>([
    'surat-pkwt',
    'surat-offering',
    'pakta-integritas',
    'perjanjian-kerahasiaan',
    'pb-kompensasi',
    'surat-phk',
    'sk-kerja',
    'surat-referensi',
    'surat-teguran',
    'surat-peringatan-hrga',
    'surat-umum',
    'form-checklist',
    'checklist-interview',
    'checklist-daily',
    'notulensi',
    'daily-report',
    'permohonan-cuti',
    'izin-masuk-terlambat',
    'izin-keluar',
    'izin-sakit',
    'izin-tidak-masuk-kerja',
    'pengajuan-tali-asih',
    'lupa-absen',
    'dispensasi-karyawan',
    'surat-perintah',
    'permohonan-tenaga-kerja',
    'mutasi-demosi',
    'surat-peringatan',
  ]);

  for (const catalogItem of catalogItems) {
    const emptyValues = buildInitialDocumentValues(catalogItem);
    const previewRequest = buildUnsavedPreviewSubmissionRequest({
      categoryCatalog: catalogItem,
      values: emptyValues,
      workingDays: 0,
      durationMinutes: undefined,
      autoLetterParts: {
        seq: '001',
        code: 'TEST-HRGA',
        month: 'XII',
        year: '2026',
      },
    });

    assert.equal(previewRequest.id, 'preview-unsaved');
    assert.equal(previewRequest.documentNumber, `${catalogItem.documentPrefix}-PRATINJAU`);

    const activeSubtype = catalogItem.subtypes.find((s) => s.active) ?? catalogItem.subtypes[0];
    const pdf = generatePdfDocument({
      kind: 'submission-document',
      request: previewRequest,
      categoryCatalog: catalogItem,
      companyName,
      subtypeLabel: activeSubtype?.label ?? catalogItem.label,
      requiresAttachment: activeSubtype?.requiresAttachment,
      workWeekSummary: 'Senin - Sabtu',
    });

    assert.equal(isPdfMagicHeader(pdf.bytes), true, `${catalogItem.category} must generate valid PDF`);
    assert.ok(pdf.pageCount >= 1, `${catalogItem.category} must have >= 1 page`);

    if (inspectCategories.has(catalogItem.category)) {
      const text = await extractPdfText(pdf.bytes);
      assert.equal(
        text.includes('****') || text.includes('******'),
        false,
        `${catalogItem.category} empty preview must not leak raw bold/italic markers`,
      );
      assert.equal(
        text.includes('undefined') || text.includes('NaN'),
        false,
        `${catalogItem.category} empty preview must not render undefined or NaN`,
      );
    }
  }
}, 15000);

test('generatePdfDocument menghasilkan PDF Form Checklist 4-kotak per 1 A4 berisi 13 dokumen, Bergabung Pada, dan keterangan', async () => {
  const { buildDefaultFormChecklistItems } = await import(
    '../features/documents/form-checklist'
  );
  const items = buildDefaultFormChecklistItems().map((item) =>
    item.code === 'ktp'
      ? { ...item, checked: true, note: 'Fotokopi jelas' }
      : item.code === 'rekening_bank_mandiri'
        ? { ...item, checked: true, note: 'Aktif' }
        : item,
  );

  const checklistRequest: SubmissionRequest = {
    id: 'req-checklist-1',
    documentNumber: 'PMPI-FCL-20261211-001',
    schemaVersion: 3,
    category: 'form-checklist',
    status: 'submitted-locally',
    requestDate: '2026-12-11',
    createdAt: '2026-12-11T08:00:00.000Z',
    updatedAt: '2026-12-11T08:00:00.000Z',
    employee: {
      fullName: 'Budi Santoso',
      employeeNumber: 'PMPI-021',
      position: 'Operasional',
      department: 'Logistik',
    },
    details: {
      typeCode: 'FORM_CHECKLIST',
      joinDate: '2026-01-15',
      checklistItems: items,
      representativeName: 'Maria Dini Prasetio',
      representativeTitle: 'HRGA SPV',
    },
  };

  const pdf = generatePdfDocument({
    kind: 'submission-document',
    request: checklistRequest,
    categoryCatalog: getCatalogItem('form-checklist'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Form Checklist Kelengkapan Dokumen',
    workWeekSummary: 'Senin - Sabtu',
  });

  assert.equal(isPdfMagicHeader(pdf.bytes), true);
  assert.equal(pdfContainsAsciiText(pdf.bytes, 'Times'), true);
  assert.equal(pdf.pageCount, 1);

  const text = await extractPdfText(pdf.bytes);
  assert.equal(text.includes('FORM CHECKLIST'), true);
  assert.equal(text.includes('Budi Santoso'), true);
  assert.equal(text.includes('Bergabung Pada'), true);
  assert.equal(text.includes('15 Januari 2026'), true);
  assert.equal(text.includes('Fotokopi jelas'), true);
  assert.equal(text.includes('Rekening Mandiri'), true);
  assert.equal(text.includes('Surat Pengalaman Kerja'), true);
  assert.equal(text.includes('Karyawan,'), false);
  assert.equal(text.includes('Diverifikasi HRGA'), false);
  assert.equal(text.includes('Jakarta,'), false);
});

test('generatePdfDocument creates official PMPI-HRD-FRM-01-001..011 Cambria A4 PDFs for all 12 Dokumen Umum categories', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';
  const baseEmployee = {
    fullName: 'BUDI SANTOSO',
    employeeNumber: 'PMPI-010',
    position: 'Staff Operasional',
    department: 'Operasional',
  };

  const cases: Array<{
    request: SubmissionRequest;
    subtypeLabel: string;
    expectedCode: string;
    expectedSnippets: string[];
    forbiddenSnippets?: string[];
  }> = [
    {
      request: {
        id: 'umum-1',
        documentNumber: 'PMPI-CUTI-20261212-001',
        schemaVersion: 3,
        category: 'permohonan-cuti',
        status: 'submitted-locally',
        requestDate: '2026-12-12',
        createdAt: '2026-12-12T08:00:00.000Z',
        updatedAt: '2026-12-12T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'CUTI_TAHUNAN',
          startDate: '2026-12-14',
          endDate: '2026-12-16',
          workingDays: 3,
          reason: 'Acara keluarga.',
          contactDuringAbsence: '08123456789',
          handoverTo: 'ANDI WIJAYA',
          leaveEntitlementYear: '2026',
          leaveQuotaDays: '12',
          leaveTakenDays: '2',
          leaveRemainingDays: '10',
          supervisorName: 'HENDRA GUNAWAN',
        },
      },
      subtypeLabel: 'Cuti Tahunan',
      expectedCode: 'PMPI-HRD-FRM-01-001',
      expectedSnippets: [
        'FORM',
        'PERMOHONAN CUTI DAN IZIN',
        'TIDAK MASUK KERJA',
        'Dept./ Bagian :',
        'NIK',
        'Jumlah cuti yang diminta',
        'Izin dibayar perusahaan',
        'Izin tidak dibayar perusahaan',
        'Pelaksanaan cuti tahunan',
        'Generate by sistem Jpayroll',
        'Catatan',
        'Hak cuti tahun',
        'KETERANGAN',
        '* Alasan izin/ cuti :',
        'Persetujuan',
        '(Budi Santoso)',
        '(Hendra Gunawan)',
        'Effective Date: 07 Desember 2025',
      ],
      forbiddenSnippets: [
        'Saya yang bertanda tangan',
        'ID Karyawan',
        'Rekap Cuti (Jpayroll)',
        'Menyetujui,',
        'Tembusan :',
        '- HRGA Departemen',
      ],
    },
    {
      request: {
        id: 'umum-2',
        documentNumber: 'PMPI-TERLAMBAT-20261212-002',
        schemaVersion: 3,
        category: 'izin-masuk-terlambat',
        status: 'submitted-locally',
        requestDate: '2026-12-12',
        createdAt: '2026-12-12T08:00:00.000Z',
        updatedAt: '2026-12-12T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'TERLAMBAT_MACET',
          date: '2026-12-12',
          arrivalTime: '09:30',
          reason: 'Kendala transportasi di jalan tol.',
          supervisorName: 'HENDRA GUNAWAN',
        },
      },
      subtypeLabel: 'Izin Masuk Terlambat',
      expectedCode: 'PMPI-HRD-FRM-01-002',
      expectedSnippets: [
        'FORM IZIN MASUK TERLAMBAT',
        'Saya yang bertanda tangan di bawah ini',
        'ID Karyawan',
        '09:30 WIB',
        'Hal Tersebut Terjadi Karena',
        'Staff Operasional',
        'Hendra Gunawan',
        'Menyetujui,',
      ],
      forbiddenSnippets: [
        'NIK',
        'Atasan Langsung',
        'Mengetahui,',
        'Mengetahui, HRGA',
        'Tembusan :',
        '- HRGA Departemen',
        'Keperluan / Alasan Keterlambatan',
      ],
    },
    {
      request: {
        id: 'umum-3',
        documentNumber: 'PMPI-KELUAR-20261212-003',
        schemaVersion: 3,
        category: 'izin-keluar',
        status: 'submitted-locally',
        requestDate: '2026-12-12',
        createdAt: '2026-12-12T08:00:00.000Z',
        updatedAt: '2026-12-12T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'KELUAR_SEMENTARA',
          date: '2026-12-12',
          startTime: '13:00',
          endTime: '15:00',
          durationMinutes: 120,
          destination: 'Kantor Pajak Sunter',
          reason: 'Mengurus pelaporan pajak perusahaan.',
          supervisorName: 'HENDRA GUNAWAN',
        },
      },
      subtypeLabel: 'Izin Keluar Sementara',
      expectedCode: 'PMPI-HRD-FRM-01-003',
      expectedSnippets: [
        'FORM IZIN KELUAR',
        'Saya yang bertanda tangan di bawah ini',
        'ID Karyawan',
        '13:00 WIB',
        '15:00 WIB',
        'Kantor Pajak Sunter',
        'Hal Tersebut Terjadi Karena',
        'Staff Operasional',
        'Hendra Gunawan',
        'Menyetujui,',
      ],
      forbiddenSnippets: [
        'NIK',
        'Atasan Langsung',
        'Mengetahui,',
        'Mengetahui, HRGA',
        'Tembusan :',
        '- HRGA Departemen',
        'Uraian Keperluan & Tujuan Keluar',
      ],
    },
    {
      request: {
        id: 'umum-4',
        documentNumber: 'PMPI-SAKIT-20261212-004',
        schemaVersion: 3,
        category: 'izin-sakit',
        status: 'submitted-locally',
        requestDate: '2026-12-12',
        createdAt: '2026-12-12T08:00:00.000Z',
        updatedAt: '2026-12-12T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'SAKIT_RAWAT_INAP',
          startDate: '2026-12-10',
          endDate: '2026-12-11',
          workingDays: 2,
          hasDoctorNote: true,
          isInpatient: true,
          reason: 'Demam tinggi dan observasi dokter.',
          attachmentNote: 'Surat Keterangan Dokter RS Mitra',
        },
      },
      subtypeLabel: 'Rawat Inap',
      expectedCode: 'PMPI-HRD-FRM-01-004',
      expectedSnippets: [
        'FORM IZIN SAKIT',
        'Saya yang bertanda tangan di bawah ini',
        'ID Karyawan',
        'Surat dokter',
        'Ada (Rawat Inap)',
        'Hal Tersebut Terjadi Karena',
        'Staff Operasional',
        'Menyetujui,',
      ],
      forbiddenSnippets: ['NIK', 'Atasan Langsung', 'Mengetahui,', 'Mengetahui, HRGA', 'Tembusan :', '- HRGA Departemen'],
    },
    {
      request: {
        id: 'umum-4b',
        documentNumber: 'PMPI-ITMK-20261212-012',
        schemaVersion: 3,
        category: 'izin-tidak-masuk-kerja',
        status: 'submitted-locally',
        requestDate: '2026-12-14',
        createdAt: '2026-12-14T08:00:00.000Z',
        updatedAt: '2026-12-14T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'IZIN_TIDAK_MASUK_MANUAL',
          customReasonLabel: 'Pengurusan Dokumen Sipil',
          date: '2026-12-14',
          reason: 'Mengurus perpanjangan paspor dan administrasi keluarga di kantor imigrasi.',
          attachmentNote: 'Bukti antrean online imigrasi',
          contactDuringAbsence: '08123456789',
          handoverTo: 'ANDI WIJAYA',
          handoverNotes: 'Rekap laporan harian dialihkan sementara.',
          supervisorName: 'HENDRA GUNAWAN',
        },
      },
      subtypeLabel: 'Alasan Manual (Isi Sendiri)',
      expectedCode: 'PMPI-HRD-FRM-01-006',
      expectedSnippets: [
        'FORM',
        'PERMOHONAN IZIN',
        'TIDAK MASUK KERJA',
        'Dept./ Bagian :',
        'NIK',
        'Jenis izin yang diminta',
        'Izin tidak dibayar perusahaan',
        'Pelaksanaan izin tidak dibayar',
        'Generate by sistem Jpayroll',
        'Catatan',
        'Kode absen',
        'KETERANGAN',
        'Pengurusan Dokumen Sipil',
        'Mengurus perpanjangan paspor',
        'Staff Operasional',
        'Hendra Gunawan',
        'Pengalihan tugas',
        'Persetujuan',
      ],
      forbiddenSnippets: ['Hak cuti tahun', 'Cuti yang diambil', 'Sisa cuti tahunan', 'Mengetahui, HRGA', 'Tembusan :', '- HRGA Departemen'],
    },
    {
      request: {
        id: 'umum-5',
        documentNumber: 'PMPI-TAL-20261212-005',
        schemaVersion: 3,
        category: 'pengajuan-tali-asih',
        status: 'submitted-locally',
        requestDate: '2026-12-12',
        createdAt: '2026-12-12T08:00:00.000Z',
        updatedAt: '2026-12-12T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'TALI_ASIH_KELAHIRAN',
          eventDate: '2026-12-05',
          recipientRelation: 'Anak Pertama',
          requestedAmount: '500000',
          attachedDocs: ['KK', 'AKTA_KELAHIRAN'],
          reason: 'Kelahiran anak pertama karyawan.',
        },
      },
      subtypeLabel: 'Kelahiran Anak',
      expectedCode: 'PMPI-HRD-FRM-01-005',
      expectedSnippets: [
        'PENGAJUAN TALI ASIH',
        'Rp 500.000,-',
        'Kartu Keluarga',
        'Akta Kelahiran',
      ],
    },
    {
      request: {
        id: 'umum-6',
        documentNumber: 'PMPI-LA-20261212-006',
        schemaVersion: 3,
        category: 'lupa-absen',
        status: 'submitted-locally',
        requestDate: '2026-12-11',
        createdAt: '2026-12-12T08:00:00.000Z',
        updatedAt: '2026-12-12T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'LUPA_ABSEN_PULANG',
          date: '2026-12-11',
          companySubtitle: 'PT DEXTONE LEMINDO',
          departmentLabel: 'Production',
          supervisorTitle: '....... Manager',
          reason: '',
          entries: [
            {
              id: 'row-1',
              employeeName: 'Budi Santoso',
              checkInTime: '08:00',
              checkOutTime: '17:30',
              shift: '1',
              keterangan: 'Tidak Absen Keluar',
            },
            {
              id: 'row-2',
              employeeName: 'Siti Rahma',
              checkInTime: '08:05',
              checkOutTime: '',
              shift: '1',
              keterangan: 'Tidak Absen Masuk',
            },
          ],
        },
      },
      subtypeLabel: 'Lupa Absen Pulang',
      expectedCode: 'PMPI-HRD-FRM-01-006',
      expectedSnippets: [
        'KARYAWAN LUPA/ TIDAK ABSEN',
        'PT DEXTONE LEMINDO',
        '07 Desember 2026',
        'Nama-nama yang tidak absen dibawah ini:',
        'Hari/ Tanggal',
        'Jumat, 11 Desember 2026',
        'Dept./ Bagian',
        'Production',
        'No',
        'Nama',
        'Jam Masuk',
        'Jam Keluar',
        'Shift',
        'Keterangan',
        'Budi Santoso',
        '08.00',
        '17.30',
        'Tidak Absen Keluar',
        'Siti Rahma',
        '08.05',
        'Tidak Absen Masuk',
        'Demikian laporan absensi karyawan',
        'Mengetahui Atasan',
        '....... Manager',
      ],
      forbiddenSnippets: [
        'PMPI-HRD-FRM-01-007',
        'FORM PERMOHONAN DISPENSASI ABSENSI',
        'Tembusan :',
        '- HRGA Departemen',
      ],
    },
    {
      request: {
        id: 'umum-7',
        documentNumber: 'PMPI-DISP-20261212-007',
        schemaVersion: 3,
        category: 'dispensasi-karyawan',
        status: 'submitted-locally',
        requestDate: '2026-12-12',
        createdAt: '2026-12-12T08:00:00.000Z',
        updatedAt: '2026-12-12T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'DISPENSASI_TERLAMBAT_DATANG',
          date: '2026-12-15',
          actualInTime: '09:15',
          witnessName: 'RINA KURNIA',
          reason: 'Kendala lalu lintas di jalur utama pagi hari.',
        },
      },
      subtypeLabel: 'Terlambat Datang',
      expectedCode: 'PMPI-HRD-FRM-01-007',
      expectedSnippets: [
        'PMPI-HRD-FRM-01-007',
        'Effective Date : 07 Desember 2026',
        'FORM PERMOHONAN DISPENSASI ABSENSI',
        'Nama Karyawan',
        'ID Karyawan/NIK',
        'Jabatan',
        'Departemen',
        'JENIS DISPENSASI',
        'TERLAMBAT MASUK',
        'Tanggal',
        '15 Des 2026',
        'Masuk Tercatat',
        'Keterlambatan',
        'Keterangan',
        '75 menit',
        'Kendala lalu lintas di jalur utama pagi hari.',
        '09.15 WIB',
        'Dengan mengajukan dispensasi ini, saya menyatakan bahwa informasi yang disampaikan benar dan dapat',
        'dipertanggungjawabkan.',
        'Diajukan oleh,',
        'Mengetahui,',
        'Menyetujui,',
        'Maria Dini Prasetio',
        'HRGA SPV',
        'Winda Safitri Yandi',
        'Operation Manager',
      ],
      forbiddenSnippets: [
        'FORM DISPENSASI ABSENSI KARYAWAN',
        'Keterangan/Alasan Pengajuan:',
        'Beri tanda centang',
        'Terlambat Masuk Kerja (LT)',
        'Lupa Melakukan Absensi Masuk/Pulang (ICC)',
        'Pulang Lebih Awal (LE)',
        'SURAT PERMOHONAN DISPENSASI PRESENSI',
        'Lampiran (jika ada)',
        'Lampiran',
        'Tembusan :',
        '- HRGA Departemen',
        'Tanggal Pengajuan',
      ],
    },
    {
      request: {
        id: 'umum-8',
        documentNumber: 'PMPI-SPK-20261212-008',
        schemaVersion: 3,
        category: 'surat-perintah',
        status: 'submitted-locally',
        requestDate: '2026-12-12',
        createdAt: '2026-12-12T08:00:00.000Z',
        updatedAt: '2026-12-12T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'PERINTAH_TUGAS_LUAR',
          issuerName: 'HENDRA GUNAWAN',
          issuerTitle: 'Manajer Operasional',
          startDate: '2026-12-14',
          endDate: '2026-12-15',
          startTime: '08:00',
          endTime: '17:00',
          workingDays: 2,
          location: 'Gudang Cikarang',
          reason: 'Stock opname gudang akhir tahun.',
        },
      },
      subtypeLabel: 'Surat Perintah Tugas Luar',
      expectedCode: 'PMPI-HRD-FRM-01-008',
      expectedSnippets: ['SURAT PERINTAH TUGAS LUAR', 'Hendra Gunawan', 'Gudang Cikarang'],
    },
    {
      request: {
        id: 'umum-9',
        documentNumber: 'PMPI-PTK-20261212-009',
        schemaVersion: 3,
        category: 'permohonan-tenaga-kerja',
        status: 'submitted-locally',
        requestDate: '2026-12-12',
        createdAt: '2026-12-12T08:00:00.000Z',
        updatedAt: '2026-12-12T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'PTK_PENGGANTIAN',
          requestedPosition: 'Admin Logistik',
          targetDepartment: 'Operasional',
          division: 'Gudang',
          headcount: 1,
          targetJoinDate: '2027-01-05',
          grade: 'G02',
          employmentType: 'KONTRAK',
          replacedEmployeeName: 'JOKO SUSANTO',
          isMpp: false,
          mppNote: 'Kebutuhan mendesak operasional Q1',
          education: 'Min. D3',
          reason: 'Menggantikan staf yang resign.',
        },
      },
      subtypeLabel: 'Penggantian Karyawan',
      expectedCode: 'PMPI-HRD-FRM-01-009',
      expectedSnippets: [
        'FORM PERMOHONAN TENAGA KERJA',
        'Admin Logistik',
        'Joko Susanto',
        'Kebutuhan mendesak operasional Q1',
      ],
    },
    {
      request: {
        id: 'umum-10',
        documentNumber: 'PMPI-MUT-20261212-010',
        schemaVersion: 3,
        category: 'mutasi-demosi',
        status: 'submitted-locally',
        requestDate: '2026-12-12',
        createdAt: '2026-12-12T08:00:00.000Z',
        updatedAt: '2026-12-12T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'PENGAJUAN_PROMOSI',
          employeeCategory: 'INTERNAL',
          effectiveDate: '2027-01-01',
          newPosition: 'Senior Staff Operasional',
          newDepartment: 'Operasional',
          currentSite: 'Jakarta',
          newSite: 'Sunter',
          currentGrade: 'G02',
          newGrade: 'G03',
          reason: 'Evaluasi kinerja melebihi target.',
          evaluationResult: 'Nilai KPI rata-rata 94%',
        },
      },
      subtypeLabel: 'Promosi Jabatan',
      expectedCode: 'PMPI-HRD-FRM-01-010',
      expectedSnippets: [
        'Form Pengajuan Rotasi/Mutasi/Demosi',
        'PT Putra Mandiri Perkasa Indonesia',
        'Senior Staff Operasional',
        'Nilai KPI rata-rata 94%',
      ],
      forbiddenSnippets: ['Dextone'],
    },
    {
      request: {
        id: 'umum-11',
        documentNumber: 'PMPI-SP-20261212-011',
        schemaVersion: 3,
        category: 'surat-peringatan',
        status: 'submitted-locally',
        requestDate: '2026-12-12',
        createdAt: '2026-12-12T08:00:00.000Z',
        updatedAt: '2026-12-12T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'SP_1',
          incidentDate: '2026-12-10',
          effectiveDate: '2026-12-12',
          requesterName: 'HENDRA GUNAWAN',
          reason: 'Mangkir kerja 2 hari tanpa keterangan tertulis.',
          correctiveAction: 'Pembinaan kedisiplinan oleh atasan langsung.',
        },
      },
      subtypeLabel: 'Surat Peringatan 1 (SP 1)',
      expectedCode: 'PMPI-HRD-FRM-01-011',
      expectedSnippets: [
        'PERMINTAAN SURAT PERINGATAN',
        '1 (Pertama)',
        'Hendra Gunawan',
      ],
    },
  ];

  for (const item of cases) {
    const pdf = generatePdfDocument({
      kind: 'submission-document',
      request: item.request,
      categoryCatalog: getCatalogItem(item.request.category),
      companyName,
      subtypeLabel: item.subtypeLabel,
      workWeekSummary: 'Senin - Sabtu',
    });

    assert.equal(isPdfMagicHeader(pdf.bytes), true, `${item.request.category} magic header`);
    assert.equal(pdfContainsAsciiText(pdf.bytes, 'Times'), true, `${item.request.category} Times New Roman default font`);
    assert.equal(pdf.pageCount, 1, `${item.request.category} must fit 1 A4 page cleanly`);

    const extracted = await extractPdfText(pdf.bytes);
    assert.equal(
      extracted.includes(item.expectedCode),
      true,
      `${item.request.category} missing form code ${item.expectedCode}`,
    );
    assert.equal(
      extracted.includes('BUDI SANTOSO'),
      false,
      `${item.request.category} must convert uppercase employee name to Proper Case`,
    );
    for (const snippet of item.expectedSnippets) {
      assert.equal(
        extracted.includes(snippet),
        true,
        `${item.request.category} missing snippet "${snippet}"`,
      );
    }
    for (const forbidden of item.forbiddenSnippets ?? []) {
      assert.equal(
        extracted.includes(forbidden),
        false,
        `${item.request.category} must not contain "${forbidden}"`,
      );
    }
  }
});

test('generatePdfDocument Form Izin Sakit mendukung versi Dengan Tanda Tangan Atasan dan Rekap HRD Kosong (6 form per 1 lembar A4 tanpa tanda tangan & checklist kosong)', async () => {
  const hrOnlyRequest: Extract<SubmissionRequest, { category: 'izin-sakit' }> = {
    id: 'sakit-hr-only-1',
    documentNumber: 'PMPI-SAKIT-20261213-001',
    schemaVersion: 3,
    category: 'izin-sakit',
    status: 'submitted-locally',
    requestDate: '2026-12-13',
    createdAt: '2026-12-13T08:00:00.000Z',
    updatedAt: '2026-12-13T08:00:00.000Z',
    employee: {
      fullName: '',
      employeeNumber: '',
      position: '',
      department: '',
    },
    details: {
      typeCode: 'SAKIT_SURAT_DOKTER',
      approvalMode: 'hr-only',
      startDate: '',
      endDate: '',
      workingDays: 0,
      hasDoctorNote: false,
      isInpatient: false,
      reason: '',
    },
  };

  const hrOnlyPdf = generatePdfDocument({
    kind: 'submission-document',
    request: hrOnlyRequest,
    categoryCatalog: getCatalogItem('izin-sakit'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Sakit dengan Surat Dokter',
    workWeekSummary: 'Senin - Sabtu',
  });

  assert.equal(isPdfMagicHeader(hrOnlyPdf.bytes), true);
  assert.equal(hrOnlyPdf.pageCount, 1);

  const hrText = await extractPdfText(hrOnlyPdf.bytes);
  assert.equal(hrText.match(/FORM IZIN SAKIT/g)?.length, 6);
  assert.equal(hrText.includes('PMPI-HRD-FRM-01-004'), true);
  assert.equal(hrText.includes('ID Karyawan'), true);
  assert.equal(hrText.includes('NIK'), false);
  assert.equal(hrText.includes('Rekap HRD'), true);
  assert.equal(hrText.match(/hari kerja/g)?.length, 6);
  assert.equal(hrText.includes('Pemohon,'), false);
  assert.equal(hrText.includes('Mengetahui,'), false);
  assert.equal(hrText.includes('Atasan Langsung'), false);
  assert.equal(hrText.includes('Menyetujui'), false);
  assert.equal(hrText.includes('Jakarta,'), false);

  const withSupervisorPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      ...hrOnlyRequest,
      id: 'sakit-sup-1',
      employee: {
        fullName: 'BUDI SANTOSO',
        employeeNumber: 'PMPI-010',
        position: 'Staff Operasional',
        department: 'Operasional',
      },
      details: {
        ...hrOnlyRequest.details,
        approvalMode: 'with-supervisor',
        startDate: '2026-12-13',
        endDate: '2026-12-14',
        workingDays: 2,
        hasDoctorNote: true,
        reason: 'Demam tinggi dan batuk berdahak.',
        attachmentNote: 'Surat Keterangan Dokter Klinik Sehat',
      },
    },
    categoryCatalog: getCatalogItem('izin-sakit'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Sakit dengan Surat Dokter',
    workWeekSummary: 'Senin - Sabtu',
    supervisorPosition: 'Operation SPV',
  });

  const supText = await extractPdfText(withSupervisorPdf.bytes);
  assert.equal(withSupervisorPdf.pageCount, 1);
  assert.equal(supText.match(/FORM IZIN SAKIT/g)?.length, 1);
  assert.equal(supText.includes('Saya yang bertanda tangan di bawah ini'), true);
  assert.equal(supText.includes('ID Karyawan'), true);
  assert.equal(supText.includes('NIK'), false);
  assert.equal(supText.includes('Budi Santoso'), true);
  assert.equal(supText.includes('Demam tinggi dan batuk berdahak.'), true);
  assert.equal(supText.includes('Staff Operasional'), true);
  assert.equal(supText.includes('Operation SPV'), true);
  assert.equal(supText.includes('Atasan Langsung'), false);
  assert.equal(supText.includes('Menyetujui,'), true);
  assert.equal(supText.includes('Tembusan :'), false);
  assert.equal(supText.includes('- HRGA Departemen'), false);
  assert.equal(supText.includes('Mengetahui,'), false);

  const dispensasiReq: SubmissionRequest = {
    id: 'disp-slots-1',
    documentNumber: 'PMPI-DSP-20261216-001',
    schemaVersion: 3,
    category: 'dispensasi-karyawan',
    status: 'submitted-locally',
    requestDate: '2026-12-16',
    createdAt: '2026-12-16T08:00:00.000Z',
    updatedAt: '2026-12-16T08:00:00.000Z',
    employee: {
      fullName: 'BUDI SANTOSO',
      employeeNumber: 'PMPI-010',
      position: 'Admin FAT',
      department: 'Finance & Accounting',
    },
    details: {
      typeCode: 'DISPENSASI_PULANG_CEPAT',
      date: '2026-12-16',
      actualOutTime: '15:00',
      reason: 'Keperluan mendesak kurang dari 1 hari.',
    },
  };
  const slots = getDocumentSignatureSlots(dispensasiReq);
  assert.equal(slots.length, 3);
  assert.equal(slots[0]?.roleLabel, 'Pemohon, Admin FAT');
  assert.equal(slots[1]?.roleLabel, 'Menyetujui, Finance, Accounting & Tax Manager');
  assert.equal(slots[1]?.signerName, 'Ery Rachmawati');
  assert.equal(slots[2]?.roleLabel, 'Mengetahui, HRGA SPV');
  assert.equal(slots[2]?.signerName, 'Maria Dini Prasetio');
  assert.equal(
    getDocumentDeclarationText(dispensasiReq).includes('tembusan HRGA Departemen'),
    true,
  );

  const tidakBisaAbsenPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      ...dispensasiReq,
      id: 'disp-slots-2',
      documentNumber: 'PMPI-DSP-20261216-002',
      details: {
        typeCode: 'DISPENSASI_TIDAK_BISA_ABSEN',
        date: '2026-12-16',
        actualInTime: '08:04',
        reason: 'Mesin fingerprint tidak merespons saat absen masuk.',
      },
    },
    categoryCatalog: getCatalogItem('dispensasi-karyawan'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Tidak Bisa Absensi',
    workWeekSummary: 'Senin - Sabtu',
  });
  const tidakBisaText = await extractPdfText(tidakBisaAbsenPdf.bytes);
  assert.equal(tidakBisaAbsenPdf.pageCount, 1);
  assert.equal(tidakBisaText.includes('FORM PERMOHONAN DISPENSASI ABSENSI'), true);
  assert.equal(tidakBisaText.includes('FORM DISPENSASI ABSENSI KARYAWAN'), false);
  assert.equal(tidakBisaText.includes('Beri tanda centang'), false);
  assert.equal(tidakBisaText.includes('TIDAK BISA ABSENSI'), true);
  assert.equal(tidakBisaText.includes('Lupa Melakukan Absensi Masuk/Pulang (ICC)'), false);
  assert.equal(tidakBisaText.includes('Terlambat Masuk Kerja (LT)'), false);
  assert.equal(tidakBisaText.includes('Pulang Lebih Awal (LE)'), false);
  assert.equal(tidakBisaText.includes('Maria Dini Prasetio'), true);
  assert.equal(tidakBisaText.includes('HRGA SPV'), true);
  assert.equal(tidakBisaText.includes('Ery Rachmawati'), true);
  assert.equal(tidakBisaText.includes('F.A.T Manager'), true);
  assert.equal(tidakBisaText.includes('Admin FAT'), true);
  assert.equal(tidakBisaText.includes('Lampiran'), false);
  assert.equal(tidakBisaText.includes('Mesin fingerprint tidak merespons saat absen masuk.'), true);
  assert.equal(tidakBisaText.includes('08.04 WIB'), true);
  assert.equal(tidakBisaText.includes('Tembusan :'), false);
  assert.equal(tidakBisaText.includes('- HRGA Departemen'), false);

  const lupaPulangPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      ...dispensasiReq,
      id: 'disp-lupa-pulang-1',
      documentNumber: 'PMPI-DSP-20261216-004',
      details: {
        typeCode: 'DISPENSASI_LUPA_ABSEN_PULANG',
        date: '2026-12-16',
        actualInTime: '08:00',
        reason: 'Lupa tap mesin absensi saat pulang sore.',
      },
    },
    categoryCatalog: getCatalogItem('dispensasi-karyawan'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Lupa Absensi Pulang',
    workWeekSummary: 'Senin - Sabtu',
  });
  const lupaPulangText = await extractPdfText(lupaPulangPdf.bytes);
  assert.equal(lupaPulangText.includes('LUPA PRESENSI PULANG'), true);
  assert.equal(lupaPulangText.includes('Lupa Melakukan Absensi Pulang (ICC)'), false);
  assert.equal(lupaPulangText.includes('Masuk/Pulang'), false);
  assert.equal(lupaPulangText.includes('Lupa Melakukan Absensi Masuk/Pulang (ICC)'), false);
  const lupaPulangBoxes = await extractPdfTextBoxes(lupaPulangPdf.bytes);
  const jenisHeadingBox = lupaPulangBoxes.find((b) => b.str.includes('JENIS DISPENSASI'));
  const jenisValueBox = lupaPulangBoxes.find((b) => b.str.includes('LUPA PRESENSI PULANG'));
  assert.ok(jenisHeadingBox && jenisValueBox, 'JENIS DISPENSASI dan isinya harus ada');
  assert.ok(
    Math.abs((jenisHeadingBox.xMm + jenisHeadingBox.endXMm) / 2 - 105) < 1.5,
    `JENIS DISPENSASI harus rata tengah (pusat aktual: ${(jenisHeadingBox.xMm + jenisHeadingBox.endXMm) / 2}mm)`,
  );
  assert.ok(
    Math.abs((jenisValueBox.xMm + jenisValueBox.endXMm) / 2 - 105) < 1.5,
    `Isi jenis dispensasi harus rata tengah (pusat aktual: ${(jenisValueBox.xMm + jenisValueBox.endXMm) / 2}mm)`,
  );
  assert.ok(
    jenisValueBox.yMm < jenisHeadingBox.yMm,
    'Isi jenis dispensasi harus berada di bawah judul JENIS DISPENSASI',
  );
  assert.ok(
    jenisValueBox.fontSizePt > jenisHeadingBox.fontSizePt,
    `Font isi jenis dispensasi (${jenisValueBox.fontSizePt}pt) harus lebih besar dari judul JENIS DISPENSASI (${jenisHeadingBox.fontSizePt}pt)`,
  );
  assert.ok(
    Math.abs(jenisHeadingBox.fontSizePt - 10) < 0.1,
    `Font judul JENIS DISPENSASI harus 10pt (aktual: ${jenisHeadingBox.fontSizePt}pt)`,
  );
  assert.ok(
    Math.abs(jenisValueBox.fontSizePt - 14) < 0.1,
    `Font isi jenis dispensasi harus 14pt (aktual: ${jenisValueBox.fontSizePt}pt)`,
  );
  const diajukanBox = lupaPulangBoxes.find((b) => b.str.includes('Diajukan oleh,'));
  const menyetujuiBox = lupaPulangBoxes.find((b) => b.str.includes('Menyetujui,'));
  const mengetahuiBox = lupaPulangBoxes.find((b) => b.str.includes('Mengetahui,'));
  assert.ok(diajukanBox && menyetujuiBox && mengetahuiBox);
  assert.ok(
    diajukanBox.xMm < menyetujuiBox.xMm && menyetujuiBox.xMm < mengetahuiBox.xMm,
    `Urutan TTD dispensasi harus Diajukan oleh < Menyetujui < Mengetahui (aktual: ${diajukanBox.xMm}, ${menyetujuiBox.xMm}, ${mengetahuiBox.xMm})`,
  );

  const paDispensasiPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      ...dispensasiReq,
      id: 'disp-pa-1',
      documentNumber: 'PMPI-DSP-20261216-003',
      employee: {
        fullName: 'Anna Safira Devina',
        employeeNumber: '151250005',
        position: 'Personal Assistant',
        department: 'Personal Assistant',
      },
      details: {
        typeCode: 'DISPENSASI_TERLAMBAT_DATANG',
        date: '2026-12-16',
        actualInTime: '08:30',
        reason: 'Koordinasi eksternal pagi hari.',
      },
    },
    categoryCatalog: getCatalogItem('dispensasi-karyawan'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Terlambat Datang',
    workWeekSummary: 'Senin - Sabtu',
  });
  const paText = await extractPdfText(paDispensasiPdf.bytes);
  assert.equal(paDispensasiPdf.pageCount, 1);
  assert.equal(paText.includes('Anna Safira Devina'), true);
  assert.equal(paText.includes('Personal Assistant'), true);
  assert.equal(paText.includes('Maria Dini Prasetio'), true);
  assert.equal(paText.includes('HRGA SPV'), true);
  assert.equal(paText.includes('Ferry Dwicahya Ksatria'), true);
  assert.equal(paText.includes('Direktur'), true);

  const manualBlankPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'disp-manual-blank',
      documentNumber: 'PMPI-DSP-20261217-099',
      schemaVersion: 3,
      category: 'dispensasi-karyawan',
      status: 'submitted-locally',
      requestDate: '2026-12-17',
      createdAt: '2026-12-17T08:00:00.000Z',
      updatedAt: '2026-12-17T08:00:00.000Z',
      employee: {
        fullName: '',
        employeeNumber: '',
        position: '',
        department: '',
      },
      details: {
        typeCode: 'DISPENSASI_MANUAL',
        date: '',
        reason: '',
        blankDocumentDate: true,
      },
    },
    categoryCatalog: getCatalogItem('dispensasi-karyawan'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Versi Manual (Print Kosong — Masuk & Pulang)',
    workWeekSummary: 'Senin - Sabtu',
  });
  const manualBlankText = await extractPdfText(manualBlankPdf.bytes);
  assert.equal(manualBlankText.includes('FORM PERMOHONAN DISPENSASI ABSENSI'), true);
  assert.equal(manualBlankText.includes('FORM DISPENSASI ABSENSI KARYAWAN'), false);
  assert.equal(manualBlankText.includes('JENIS DISPENSASI'), true);
  assert.equal(manualBlankText.includes('Jam Masuk'), true);
  assert.equal(manualBlankText.includes('Jam Pulang'), true);
  assert.equal(manualBlankText.includes('Keterangan'), true);
  assert.equal(manualBlankText.includes('Diajukan oleh,'), true);
  assert.equal(manualBlankText.includes('Nama Karyawan'), true);
  assert.equal(manualBlankText.includes('Jabatan'), true);
  assert.equal(manualBlankText.includes('Maria Dini Prasetio'), true);
  assert.equal(manualBlankText.includes('HRGA SPV'), true);
  assert.equal(manualBlankText.includes('Dept. Manager'), true);
  assert.equal(manualBlankText.includes('Lampiran'), false);
  assert.equal(manualBlankText.includes('Beri tanda centang'), false);
  assert.equal(manualBlankPdf.filename, 'Permohonan-Dispensasi-Manual-17-12-2026.pdf');

  // Verify conditional attachment image + caption stays strictly on 1 A4 page
  const sampleAttachmentPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const withAttachmentPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      ...dispensasiReq,
      id: 'disp-with-att-1',
      documentNumber: 'PMPI-DSP-20261217-105',
      details: {
        typeCode: 'DISPENSASI_TERLAMBAT_DATANG',
        date: '2026-12-17',
        actualInTime: '09:10',
        reason: 'Kendala ban bocor di perjalanan.',
        attachmentNote: 'Foto bukti kendala di jalan tol.',
        attachmentImageDataUrl: sampleAttachmentPng,
        attachmentImageWidth: 1080,
        attachmentImageHeight: 2400,
      },
    },
    categoryCatalog: getCatalogItem('dispensasi-karyawan'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Terlambat Datang',
    workWeekSummary: 'Senin - Sabtu',
  });
  const withAttachmentText = await extractPdfText(withAttachmentPdf.bytes);
  assert.equal(withAttachmentPdf.pageCount, 1);
  assert.equal(withAttachmentText.includes('Lampiran'), true);
  assert.equal(withAttachmentText.includes('Foto bukti kendala di jalan tol.'), true);
  // Ensure attachment note is NOT duplicated inside Keterangan/Alasan Pengajuan
  assert.equal(
    withAttachmentText.split('Foto bukti kendala di jalan tol.').length - 1,
    1,
  );

  // Verify embedded employee signature image is included safely
  const sampleSigPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const withSigPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'disp-with-sig',
      documentNumber: 'PMPI-DSP-20261217-100',
      schemaVersion: 3,
      category: 'dispensasi-karyawan',
      status: 'submitted-locally',
      requestDate: '2026-12-17',
      createdAt: '2026-12-17T08:00:00.000Z',
      updatedAt: '2026-12-17T08:00:00.000Z',
      employee: dispensasiReq.employee,
      details: {
        typeCode: 'DISPENSASI_LUPA_ABSEN',
        date: '2026-12-17',
        actualInTime: '08:00',
        actualOutTime: '17:00',
        reason: 'Lupa tap keluar.',
        employeeSignatureDataUrl: sampleSigPng,
        employeeSignatureWidth: 2,
        employeeSignatureHeight: 2,
      },
    },
    categoryCatalog: getCatalogItem('dispensasi-karyawan'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Lupa Absensi',
    workWeekSummary: 'Senin - Sabtu',
  });
  const withoutSigPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'disp-without-sig',
      documentNumber: 'PMPI-DSP-20261217-100',
      schemaVersion: 3,
      category: 'dispensasi-karyawan',
      status: 'submitted-locally',
      requestDate: '2026-12-17',
      createdAt: '2026-12-17T08:00:00.000Z',
      updatedAt: '2026-12-17T08:00:00.000Z',
      employee: dispensasiReq.employee,
      details: {
        typeCode: 'DISPENSASI_LUPA_ABSEN',
        date: '2026-12-17',
        actualInTime: '08:00',
        actualOutTime: '17:00',
        reason: 'Lupa tap keluar.',
      },
    },
    categoryCatalog: getCatalogItem('dispensasi-karyawan'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Lupa Absensi',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.ok(
    withSigPdf.bytes.length > withoutSigPdf.bytes.length,
    'PDF dengan TTD karyawan harus memuat gambar XObject tambahan',
  );
  const withSigText = await extractPdfText(withSigPdf.bytes);
  assert.equal(withSigText.includes('Budi Santoso'), true);
  assert.equal(withSigText.includes('Lupa tap keluar.'), true);
  assert.equal(withSigText.includes('08.00 WIB'), true);
  assert.equal(withSigText.includes('17.00 WIB'), true);
  assert.equal(withSigText.includes('Jam Masuk'), true);
  assert.equal(withSigText.includes('Jam Pulang'), true);
});

test('generatePdfDocument Surat Teguran mewajibkan konfirmasi atasan langsung & HRGA dengan tenggat waktu, sedangkan Surat Peringatan menjaga pemanggilan HRGA opsional', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';

  const teguranConfirmationPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'stg-confirm-1',
      documentNumber: 'PMPI-STG-20261213-010',
      schemaVersion: 3,
      category: 'surat-teguran',
      status: 'submitted-locally',
      requestDate: '2026-12-13',
      createdAt: '2026-12-13T08:00:00.000Z',
      updatedAt: '2026-12-13T08:00:00.000Z',
      employee: {
        fullName: 'Deni Saputra',
        employeeNumber: 'PMPI-088',
        position: 'Staff Gudang',
        department: 'Logistik',
      },
      details: {
        typeCode: 'SURAT_TEGURAN',
        letterNumber: '010/ST/HRGA.PMPI/13.12/2026',
        incidentDate: '2026-12-12',
        violationSummary: 'Tidak mengikuti briefing pagi dan SOP keselamatan kerja.',
        directSupervisor: 'Kepala Gudang',
        confirmationDeadline: '1x24 jam sejak surat diterima',
      },
    },
    categoryCatalog: getCatalogItem('surat-teguran'),
    companyName,
    subtypeLabel: 'Surat Teguran (Bertempo)',
    workWeekSummary: 'Senin - Sabtu',
  });

  assert.equal(teguranConfirmationPdf.pageCount, 1);
  const teguranConfirmationText = await extractPdfText(teguranConfirmationPdf.bytes);
  assert.equal(teguranConfirmationText.includes('SURAT TEGURAN'), true);
  assert.equal(teguranConfirmationText.includes('SURAT TEGURAN PERTAMA'), false);
  assert.equal(teguranConfirmationText.includes('Konfirmasi & Tenggat'), false);
  assert.equal(
    teguranConfirmationText.includes('Wajib konfirmasi ke Atasan Langsung (Kepala Gudang) & HRGA'),
    false,
  );
  assert.equal(
    teguranConfirmationText.includes('1x24 jam sejak surat diterima'),
    true,
  );
  assert.equal(
    teguranConfirmationText.includes(
      'diwajibkan melakukan konfirmasi dan klarifikasi kepada Atasan Langsung (Kepala Gudang) serta Bagian HRGA',
    ),
    true,
  );
  assert.equal(
    teguranConfirmationText.includes('Kewajiban Konfirmasi & Tenggat Waktu:'),
    false,
  );
  assert.equal(
    teguranConfirmationText.includes('periode evaluasi selanjutnya (mulai cutoff bulan depan)'),
    true,
  );
  assert.equal(teguranConfirmationText.includes('Tidak perlu menghadap'), false);

  const spSummonPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'sp-summon-1',
      documentNumber: 'PMPI-SP-20261213-011',
      schemaVersion: 3,
      category: 'surat-peringatan',
      status: 'submitted-locally',
      requestDate: '2026-12-13',
      createdAt: '2026-12-13T08:00:00.000Z',
      updatedAt: '2026-12-13T08:00:00.000Z',
      employee: {
        fullName: 'Budi Santoso',
        employeeNumber: 'PMPI-010',
        position: 'Staff Operasional',
        department: 'Operasional',
      },
      details: {
        typeCode: 'SP_2',
        incidentDate: '2026-12-12',
        requesterName: 'Hendra Gunawan',
        reason: 'Mengulangi keterlambatan hadir kerja selama 3 hari berturut-turut.',
        summonToHrga: true,
        summonScheduleNote: 'Maksimal 2 (dua) hari sejak tanggal terbit surat',
      },
    },
    categoryCatalog: getCatalogItem('surat-peringatan'),
    companyName,
    subtypeLabel: 'Surat Peringatan Kedua (SP 2)',
    workWeekSummary: 'Senin - Sabtu',
  });

  assert.equal(spSummonPdf.pageCount, 1);
  const spSummonText = await extractPdfText(spSummonPdf.bytes);
  assert.equal(spSummonText.includes('Pemanggilan Menghadap HRGA di Kantor'), true);
  assert.equal(
    spSummonText.includes('Wajib menghadap / dipanggil ke kantor bertemu HRGA'),
    true,
  );
  assert.equal(spSummonText.includes('Tidak perlu menghadap'), false);
  assert.equal(
    spSummonText.includes('Maksimal 2 (dua) hari sejak tanggal terbit surat'),
    true,
  );

  // When summonToHrga is false on SP, the summon section & negative text are completely omitted
  const spNoSummonPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'sp-nosummon-1',
      documentNumber: 'PMPI-SP-20261213-012',
      schemaVersion: 3,
      category: 'surat-peringatan',
      status: 'submitted-locally',
      requestDate: '2026-12-13',
      createdAt: '2026-12-13T08:00:00.000Z',
      updatedAt: '2026-12-13T08:00:00.000Z',
      employee: {
        fullName: 'Budi Santoso',
        employeeNumber: 'PMPI-010',
        position: 'Staff Operasional',
        department: 'Operasional',
      },
      details: {
        typeCode: 'SP_1',
        incidentDate: '2026-12-12',
        requesterName: 'Hendra Gunawan',
        reason: 'Terlambat hadir tanpa konfirmasi.',
        summonToHrga: false,
      },
    },
    categoryCatalog: getCatalogItem('surat-peringatan'),
    companyName,
    subtypeLabel: 'Surat Peringatan Pertama (SP 1)',
    workWeekSummary: 'Senin - Sabtu',
  });

  const spNoSummonText = await extractPdfText(spNoSummonPdf.bytes);
  assert.equal(spNoSummonText.includes('Pemanggilan Menghadap HRGA'), false);
  assert.equal(spNoSummonText.includes('Tidak perlu menghadap'), false);
});

test('generatePdfDocument menghasilkan Form Checklist Hasil Interview HR bertema PT PMPI dengan font Cambria dan isi evaluasi lengkap', async () => {
  const {
    buildDefaultInterviewCompensationItems,
    buildDefaultInterviewCriteriaItems,
    buildDefaultInterviewHandoverItems,
  } = await import('../features/documents/interview-checklist');

  const criteriaItems = buildDefaultInterviewCriteriaItems().map((item, idx) =>
    idx < 6
      ? { ...item, score: 'A' as const, note: 'Sesuai ekspektasi HR' }
      : idx < 10
        ? { ...item, score: 'B' as const, note: 'Konfirmasi lebih lanjut oleh User' }
        : item,
  );
  const compensationItems = buildDefaultInterviewCompensationItems().map((item) =>
    item.code === 'comp_expected_salary'
      ? { ...item, expectedValue: 'Rp 7.000.000', status: 'SESUAI' as const, note: 'Sesuai grade' }
      : item,
  );
  const handoverItems = buildDefaultInterviewHandoverItems();

  const interviewPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'int-1',
      documentNumber: 'PMPI-INT-20261213-001',
      schemaVersion: 3,
      category: 'checklist-interview',
      status: 'submitted-locally',
      requestDate: '2026-12-13',
      createdAt: '2026-12-13T08:00:00.000Z',
      updatedAt: '2026-12-13T08:00:00.000Z',
      employee: {
        fullName: 'RINA KARTIKA PUTRI',
        employeeNumber: '081290001122',
        position: 'Finance & Accounting Staff',
        department: 'Finance',
      },
      details: {
        typeCode: 'INTERVIEW_HR_STAFF',
        interviewMethod: 'Tatap Muka',
        lastCompany: 'PT Nusantara Logistik',
        lastPosition: 'Accounting Admin',
        candidateEducation: 'S1 Akuntansi · Jakarta Utara',
        interviewerName: 'RATNA DEWI PUSPITASARI',
        interviewerTitle: 'HR Recruitment',
        representativeName: 'MARIA DINI PRASETIO',
        representativeTitle: 'HRGA SPV',
        criteriaItems,
        compensationItems,
        handoverItems,
        hrRecommendation: 'RECOMMENDED',
        strengthsSummary: 'Komunikasi tertata dan kronologi pengalaman jelas.',
        clarificationNotes: 'Gali detail pengalaman tutup buku bulanan pada tahap User.',
        followUpNote: 'Jadwalkan Interview User minggu ini.',
      },
    },
    categoryCatalog: getCatalogItem('checklist-interview'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Interview HR - Staff / Admin',
    workWeekSummary: 'Senin - Sabtu',
  });

  assert.equal(isPdfMagicHeader(interviewPdf.bytes), true);
  assert.equal(pdfContainsAsciiText(interviewPdf.bytes, 'Times'), true);
  assert.ok(interviewPdf.pageCount >= 2);

  const text = await extractPdfText(interviewPdf.bytes);
  assert.equal(text.includes('FORM CHECKLIST HASIL INTERVIEW HR'), true);
  assert.equal(text.includes('PMPI-HRD-FRM-01-012'), true);
  assert.equal(text.includes('Rina Kartika Putri'), true);
  assert.equal(text.includes('RINA KARTIKA PUTRI'), false);
  assert.equal(text.includes('Ratna Dewi Puspitasari'), true);
  assert.equal(text.includes('Maria Dini Prasetio'), true);
  assert.equal(text.includes('Finance & Accounting Staff'), true);
  assert.equal(text.includes('Rp 7.000.000'), true);
  assert.equal(text.includes('Komunikasi tertata dan kronologi pengalaman jelas.'), true);
  assert.equal(text.includes('Hasil Penilaian'), true);
  assert.equal(text.includes('Kompensasi, Handover & Rekomendasi'), true);
  assert.equal(text.includes('Kompensasi, Benefit & Ketersediaan Bergabung'), true);
  assert.equal(text.includes('Poin Handover HR untuk Interview User'), true);
  assert.equal(text.includes('Ringkasan Pertimbangan & Rekomendasi Tahap HR'), true);
  assert.equal(text.includes('Pengesahan & Konfirmasi Handover HRGA'), true);
  assert.equal(text.includes('E. Kompensasi'), false);
  assert.equal(text.includes('F. Poin Handover'), false);
  assert.equal(text.includes('G. Ringkasan'), false);
  assert.equal(text.includes('H. Pengesahan'), false);
  assert.equal(text.includes('A = Baik / Sesuai'), true);
  assert.equal(text.includes('Ringkasan'), true);
  assert.equal(text.includes('A :'), true);
  assert.equal(text.includes('Terisi'), false);
  assert.equal(text.includes('Ringkasan Penilaian HR'), false);
  assert.equal(text.includes('N/A'), false);
  assert.equal(text.includes('3 = Baik / Sesuai'), false);
  assert.equal(text.includes('undefined') || text.includes('NaN'), false);
});

test('generatePdfDocument Surat Teguran memakai TTD gambar untuk Maria Dini (HRGA SPV) dan TTD QR untuk pejabat lain', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';
  const defaultPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'stg-qr-default',
      documentNumber: 'PMPI-STG-20261213-020',
      schemaVersion: 3,
      category: 'surat-teguran',
      status: 'submitted-locally',
      requestDate: '2026-12-13',
      createdAt: '2026-12-13T08:00:00.000Z',
      updatedAt: '2026-12-13T08:00:00.000Z',
      employee: {
        fullName: 'Deni Saputra',
        employeeNumber: 'PMPI-088',
        position: 'Staff Gudang',
        department: 'Logistik',
      },
      details: {
        typeCode: 'SURAT_TEGURAN',
        letterNumber: '020/ST/HRGA.PMPI/13.12/2026',
        incidentDate: '2026-12-12',
        violationSummary: 'Terlambat hadir tanpa konfirmasi.',
        representativeEmployeeNumber: '123456',
        representativeName: 'Maria Dini Prasetio',
        representativeTitle: 'HRGA SPV',
      },
    },
    categoryCatalog: getCatalogItem('surat-teguran'),
    companyName,
    subtypeLabel: 'Surat Teguran (Bertempo)',
    workWeekSummary: 'Senin - Sabtu',
  });

  assert.equal(isPdfMagicHeader(defaultPdf.bytes), true);
  assert.equal(defaultPdf.pageCount, 1);
  // Signature image (540x602) is embedded for Maria Dini HRGA SPV
  assert.equal(pdfContainsAsciiText(defaultPdf.bytes, '/Width 540'), true);
  assert.equal(pdfContainsAsciiText(defaultPdf.bytes, '/Height 602'), true);

  const text = await extractPdfText(defaultPdf.bytes);
  assert.equal(text.includes('SURAT TEGURAN'), true);
  assert.equal(text.includes('Maria Dini Prasetio'), true);
  assert.equal(text.includes('HRGA SPV'), true);
  assert.equal(text.includes('Diterbitkan oleh,'), true);
  assert.equal(text.includes('Diterima oleh Karyawan,'), false);

  const otherOfficialPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'stg-qr-other',
      documentNumber: 'PMPI-STG-20261213-021',
      schemaVersion: 3,
      category: 'surat-teguran',
      status: 'submitted-locally',
      requestDate: '2026-12-13',
      createdAt: '2026-12-13T08:00:00.000Z',
      updatedAt: '2026-12-13T08:00:00.000Z',
      employee: {
        fullName: 'Deni Saputra',
        employeeNumber: 'PMPI-088',
        position: 'Staff Gudang',
        department: 'Logistik',
      },
      details: {
        typeCode: 'SURAT_TEGURAN',
        letterNumber: '021/ST/HRGA.PMPI/13.12/2026',
        incidentDate: '2026-12-12',
        violationSummary: 'Terlambat hadir tanpa konfirmasi.',
        representativeEmployeeNumber: '150100002',
        representativeName: 'Hendra Gunawan',
        representativeTitle: 'Manajer Operasional',
      },
    },
    categoryCatalog: getCatalogItem('surat-teguran'),
    companyName,
    subtypeLabel: 'Surat Teguran (Bertempo)',
    workWeekSummary: 'Senin - Sabtu',
  });

  assert.equal(isPdfMagicHeader(otherOfficialPdf.bytes), true);
  assert.equal(pdfContainsAsciiText(otherOfficialPdf.bytes, '/Width 540'), false);
  const otherText = await extractPdfText(otherOfficialPdf.bytes);
  assert.equal(otherText.includes('Hendra Gunawan'), true);
  assert.equal(otherText.includes('Manajer Operasional'), true);
});

test('generatePdfDocument Surat Teguran multi-tanggal keterlambatan mencetak Lampiran Halaman 2 dan masa evaluasi cutoff bulan depan', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';
  const multiDatePdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'stg-multi-1',
      documentNumber: 'PMPI-STG-20261215-030',
      schemaVersion: 3,
      category: 'surat-teguran',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'Deni Saputra',
        employeeNumber: 'PMPI-088',
        position: 'Staff Gudang',
        department: 'Logistik',
      },
      details: {
        typeCode: 'SURAT_TEGURAN',
        letterNumber: '030/ST/HRGA.PMPI/15.12/2026',
        teguranTemplate: 'KETERLAMBATAN',
        incidentDate: '2026-12-07',
        includeAttachment: true,
        incidentEntries: [
          {
            date: '2026-12-07',
            scheduledTime: '08:00',
            actualTime: '08:30',
            lateMinutes: 30,
          },
          {
            date: '2026-12-09',
            scheduledTime: '08:00',
            actualTime: '08:45',
            lateMinutes: 45,
          },
          {
            date: '2026-12-12',
            scheduledTime: '08:00',
            actualTime: '08:20',
            lateMinutes: 20,
          },
        ],
        ruleReference: 'Peraturan Perusahaan & Ketentuan Jam Masuk Kerja',
        violationSummary:
          'Tercatat melakukan keterlambatan hadir masuk kerja sebanyak 3 kali dengan total akumulasi keterlambatan 95 menit (rincian tanggal dan waktu keterlambatan tercantum pada Lampiran Surat Teguran).',
        validityPeriod: 'Periode evaluasi selanjutnya (mulai cutoff bulan depan)',
        priorSpLevel: 'NONE',
      },
    },
    categoryCatalog: getCatalogItem('surat-teguran'),
    companyName,
    subtypeLabel: 'Surat Teguran (Bertempo)',
    workWeekSummary: 'Senin - Sabtu',
  });

  assert.equal(isPdfMagicHeader(multiDatePdf.bytes), true);
  assert.equal(multiDatePdf.pageCount, 2);

  const pages = await extractPdfPages(multiDatePdf.bytes);
  assert.equal(pages.length, 2);
  const page1Text = pages[0];
  const page2Text = pages[1];

  assert.equal(page1Text.includes('SURAT TEGURAN'), true);
  assert.equal(page1Text.includes('Lampiran'), true);
  assert.equal(
    page1Text.includes('1 (satu) berkas rincian keterlambatan masuk kerja'),
    true,
  );
  assert.equal(
    page1Text.includes('periode evaluasi selanjutnya (mulai cutoff bulan depan)'),
    true,
  );
  assert.equal(page1Text.includes('Konfirmasi & Tenggat'), false);
  assert.equal(page1Text.includes('Kewajiban Konfirmasi & Tenggat Waktu:'), false);

  // Halaman 2 (Lampiran): pure "Lampiran Detail Keterlambatan", tanpa kop surat, nomor surat, identitas karyawan, maupun TTD
  assert.equal(page2Text.includes('Lampiran Detail Keterlambatan'), true);
  assert.equal(page2Text.includes('LAMPIRAN SURAT TEGURAN'), false);
  assert.equal(page2Text.includes('RINCIAN KETERLAMBATAN MASUK KERJA'), false);
  assert.equal(page2Text.includes('PT. PUTRA MANDIRI PERKASA INDONESIA'), false);
  assert.equal(page2Text.includes('030/ST/HRGA.PMPI/15.12/2026'), false);
  assert.equal(page2Text.includes('NO. SURAT'), false);
  assert.equal(page2Text.includes('Deni Saputra'), false);
  assert.equal(page2Text.includes('PMPI-088'), false);
  assert.equal(page2Text.includes('Staff Gudang'), false);
  assert.equal(page2Text.includes('Diterbitkan oleh'), false);
  assert.equal(page2Text.includes('Maria Dini Prasetio'), false);
  assert.equal(page2Text.includes('08:30'), true);
  assert.equal(page2Text.includes('08:45'), true);
  assert.equal(page2Text.includes('95 menit'), true);
  assert.equal(page2Text.includes('Keterangan'), false);
  assert.equal(page2Text.includes('Total Kejadian Tercatat: 3 kali'), true);
  assert.equal(page2Text.includes('Total Akumulasi Keterlambatan: 95 menit'), true);
  assert.equal(page2Text.includes('Diterima oleh Karyawan,'), false);
  assert.equal(page2Text.includes('Paraf / Diterima Karyawan,'), false);

  // Pastikan bila employeeCode kosong & hanya ada NIK, NIK KTP tidak pernah dicetak sebagai ID Karyawan
  const nikOnlyTeguranPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'stg-no-nik-leak',
      documentNumber: 'PMPI-STG-20261215-031',
      schemaVersion: 3,
      category: 'surat-teguran',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'Budi Santoso',
        employeeNumber: '3275011508920004',
        position: 'Staff Gudang',
        department: 'Logistik',
      },
      details: {
        typeCode: 'SURAT_TEGURAN',
        letterNumber: '031/ST/HRGA.PMPI/15.12/2026',
        incidentDate: '2026-12-12',
        violationSummary: 'Tidak masuk tanpa keterangan.',
        employeeSnapshot: {
          employeeCode: '',
          nationalId: '3275011508920004',
        },
      },
    },
    categoryCatalog: getCatalogItem('surat-teguran'),
    companyName,
    subtypeLabel: 'Surat Teguran (Bertempo)',
    workWeekSummary: 'Senin - Sabtu',
  });
  const nikOnlyText = await extractPdfText(nikOnlyTeguranPdf.bytes);
  assert.equal(nikOnlyText.includes('Nama Lengkap'), true);
  assert.equal(nikOnlyText.includes('ID Karyawan'), true);
  assert.equal(nikOnlyText.includes('3275011508920004'), false);
});

test('generatePdfDocument Surat Perintah hanya memuat tanda tangan Pemberi Tugas, HRGA Manager, dan Director (tanpa Penerima Perintah)', async () => {
  const perintahPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'spt-oneway-1',
      documentNumber: 'PMPI-SPT-20261215-001',
      schemaVersion: 3,
      category: 'surat-perintah',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'Rina Kurnia',
        employeeNumber: 'PMPI-021',
        position: 'Staff Operasional',
        department: 'Operasional',
      },
      details: {
        typeCode: 'PERINTAH_TUGAS_LUAR',
        issuerName: 'HENDRA GUNAWAN',
        issuerTitle: 'Manajer Operasional',
        startDate: '2026-12-16',
        endDate: '2026-12-16',
        startTime: '08:00',
        endTime: '17:00',
        workingDays: 1,
        location: 'Gudang Cikarang',
        reason: 'Inspeksi aset gudang.',
      },
    },
    categoryCatalog: getCatalogItem('surat-perintah'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Surat Perintah Tugas Luar',
    workWeekSummary: 'Senin - Sabtu',
  });

  const text = await extractPdfText(perintahPdf.bytes);
  assert.equal(text.includes('Pemberi Tugas'), true);
  assert.equal(text.includes('HRGA Manager'), true);
  assert.equal(text.includes('Director'), true);
  assert.equal(text.includes('Penerima Perintah'), false);
});

test('generatePdfDocument menggunakan supervisorPosition dan supervisorName fallback saat isian atasan manual dikosongkan', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';

  const teguranPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'stg-auto-sup',
      documentNumber: 'PMPI-STG-20261215-099',
      schemaVersion: 3,
      category: 'surat-teguran',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'Dina Pratiwi',
        employeeNumber: 'PMPI-004',
        position: 'HR Personnel Staff',
        department: 'HRGA',
      },
      details: {
        typeCode: 'SURAT_TEGURAN',
        letterNumber: '099/ST/HRGA.PMPI/15.12/2026',
        incidentDate: '2026-12-14',
        violationSummary: 'Terlambat hadir kerja tanpa konfirmasi.',
        confirmationDeadline: '1x48 jam dari tanggal terbit surat',
      },
    },
    categoryCatalog: getCatalogItem('surat-teguran'),
    companyName,
    subtypeLabel: 'Surat Teguran (Bertempo)',
    workWeekSummary: 'Senin - Sabtu',
    supervisorPosition: 'HRGA SPV',
  });
  const teguranText = await extractPdfText(teguranPdf.bytes);
  assert.equal(teguranText.includes('Atasan Langsung (HRGA SPV) serta Bagian HRGA'), true);

  const cutiPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'cuti-auto-sup',
      documentNumber: 'PMPI-CUTI-20261215-099',
      schemaVersion: 3,
      category: 'permohonan-cuti',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'Dina Pratiwi',
        employeeNumber: 'PMPI-004',
        position: 'HR Personnel Staff',
        department: 'HRGA',
      },
      details: {
        typeCode: 'CUTI_TAHUNAN',
        startDate: '2026-12-20',
        endDate: '2026-12-21',
        workingDays: 2,
        reason: 'Keperluan keluarga.',
      },
    },
    categoryCatalog: getCatalogItem('permohonan-cuti'),
    companyName,
    subtypeLabel: 'Cuti Tahunan',
    workWeekSummary: 'Senin - Sabtu',
    supervisorName: 'Maria Dini Prasetio',
    supervisorPosition: 'HRGA SPV',
  });
  const cutiText = await extractPdfText(cutiPdf.bytes);
  assert.equal(cutiText.includes('Maria Dini Prasetio'), true);
  assert.equal(cutiText.includes('HRGA SPV'), true);
  assert.equal(cutiText.includes('Atasan Langsung'), false);

  const spPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'sp-auto-sup',
      documentNumber: 'PMPI-SP-20261215-099',
      schemaVersion: 3,
      category: 'surat-peringatan',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: {
        fullName: 'Dina Pratiwi',
        employeeNumber: 'PMPI-004',
        position: 'HR Personnel Staff',
        department: 'HRGA',
      },
      details: {
        typeCode: 'SP_1',
        incidentDate: '2026-12-14',
        requesterName: '',
        reason: 'Melanggar ketentuan kehadiran kerja.',
      },
    },
    categoryCatalog: getCatalogItem('surat-peringatan'),
    companyName,
    subtypeLabel: 'Surat Peringatan Pertama (SP 1)',
    workWeekSummary: 'Senin - Sabtu',
    supervisorName: 'Maria Dini Prasetio',
  });
  const spText = await extractPdfText(spPdf.bytes);
  assert.equal(spText.includes('Maria Dini Prasetio'), true);
});

async function extractPdfTextBoxes(bytes: Uint8Array): Promise<
  Array<{
    page: number;
    str: string;
    xMm: number;
    endXMm: number;
    yMm: number;
    fontName: string;
    fontSizePt: number;
  }>
> {
  const PT_TO_MM = 25.4 / 72;
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
  try {
    const boxes: Array<{
      page: number;
      str: string;
      xMm: number;
      endXMm: number;
      yMm: number;
      fontName: string;
      fontSizePt: number;
    }> = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      for (const item of content.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const xMm = item.transform[4] * PT_TO_MM;
        const yMm = item.transform[5] * PT_TO_MM;
        const widthMm = (item.width ?? 0) * PT_TO_MM;
        const fontSizePt = Math.hypot(item.transform[0], item.transform[1]);
        boxes.push({
          page: i,
          str: item.str,
          xMm,
          endXMm: xMm + widthMm,
          yMm,
          fontName: item.fontName,
          fontSizePt,
        });
      }
    }
    return boxes;
  } finally {
    await doc.cleanup();
  }
}

test('Semua Form PDF memakai standar margin binder kiri 4 cm (40 mm) dan kanan 3 cm (30 mm)', async () => {
  const { FORM_A4_LAYOUT } = await import('./pdf-layout');
  assert.equal(FORM_A4_LAYOUT.marginLeftMm, 40);
  assert.equal(FORM_A4_LAYOUT.marginRightMm, 30);
  assert.equal(FORM_A4_LAYOUT.contentWidthMm, 140);

  const companyName = 'PT Putra Mandiri Perkasa Indonesia';
  const baseEmployee = {
    fullName: 'Alvareza Hilka Pratama',
    employeeNumber: 'PMPI-033',
    position: 'HR Personnel Staff / HRGA',
    department: 'HRGA',
  };

  const formRequests: Array<{ label: string; request: SubmissionRequest; subtype: string }> = [
    {
      label: 'checklist-interview',
      subtype: 'Interview HR - Staff / Admin',
      request: {
        id: 'm-ci',
        documentNumber: 'PMPI-INT-20261215-001',
        schemaVersion: 3,
        category: 'checklist-interview',
        status: 'submitted-locally',
        requestDate: '2026-12-15',
        createdAt: '2026-12-15T08:00:00.000Z',
        updatedAt: '2026-12-15T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'INTERVIEW_HR_STAFF',
          interviewMethod: 'Tatap Muka',
          lastCompany: 'PT Maju Bersama',
          lastPosition: 'HRGA Admin',
          candidateEducation: 'S1 Psikologi / Jakarta Utara',
          interviewerName: 'Maria Dini Prasetio',
          interviewerTitle: 'HRGA SPV',
          representativeName: 'Maria Dini Prasetio',
          representativeTitle: 'HRGA SPV',
          criteriaItems: [],
          compensationItems: [],
          handoverItems: [],
          hrRecommendation: 'CONSIDERED',
          strengthsSummary: 'Komunikasi rapi dan memahami administrasi PKWT.',
          clarificationNotes: 'Perlu klarifikasi target waktu onboarding.',
          followUpNote: 'Jadwalkan interview user minggu ini.',
        },
      },
    },
    // izin-tidak-masuk-kerja menggunakan layout kotak penuh yang sama dengan permohonan-cuti (x=8..202)
    {
      label: 'izin-masuk-terlambat',
      subtype: 'Izin Masuk Terlambat',
      request: {
        id: 'm-imt',
        documentNumber: 'PMPI-IMT-20261215-001',
        schemaVersion: 3,
        category: 'izin-masuk-terlambat',
        status: 'submitted-locally',
        requestDate: '2026-12-15',
        createdAt: '2026-12-15T08:00:00.000Z',
        updatedAt: '2026-12-15T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'IZIN_TERLAMBAT',
          date: '2026-12-15',
          arrivalTime: '09:30',
          reason: 'Kendala lalu lintas di jalur tol dalam kota.',
          supervisorName: 'Maria Dini Prasetio',
        },
      },
    },
    {
      label: 'izin-keluar',
      subtype: 'Izin Keluar Dinas / Urusan Luar',
      request: {
        id: 'm-ik',
        documentNumber: 'PMPI-IK-20261215-001',
        schemaVersion: 3,
        category: 'izin-keluar',
        status: 'submitted-locally',
        requestDate: '2026-12-15',
        createdAt: '2026-12-15T08:00:00.000Z',
        updatedAt: '2026-12-15T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'IZIN_KELUAR_DINAS',
          date: '2026-12-15',
          startTime: '13:00',
          endTime: '16:00',
          destination: 'Kantor BPJS Ketenagakerjaan Jakarta Utara',
          reason: 'Pengurusan kepesertaan BPJS karyawan baru.',
          supervisorName: 'Maria Dini Prasetio',
        },
      },
    },
    {
      label: 'izin-sakit-regular',
      subtype: 'Izin Sakit (Dengan Surat Dokter)',
      request: {
        id: 'm-is',
        documentNumber: 'PMPI-IS-20261215-001',
        schemaVersion: 3,
        category: 'izin-sakit',
        status: 'submitted-locally',
        requestDate: '2026-12-15',
        createdAt: '2026-12-15T08:00:00.000Z',
        updatedAt: '2026-12-15T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'SAKIT_SURAT_DOKTER',
          approvalMode: 'with-supervisor',
          startDate: '2026-12-15',
          endDate: '2026-12-15',
          workingDays: 1,
          hasDoctorNote: true,
          isInpatient: false,
          reason: 'Demam tinggi dan disarankan istirahat oleh dokter.',
        },
      },
    },
    // izin-tidak-masuk-kerja menggunakan layout kotak penuh yang sama dengan permohonan-cuti (x=8..202)
    {
      label: 'pengajuan-tali-asih',
      subtype: 'Tali Asih Pernikahan',
      request: {
        id: 'm-ta',
        documentNumber: 'PMPI-TA-20261215-001',
        schemaVersion: 3,
        category: 'pengajuan-tali-asih',
        status: 'submitted-locally',
        requestDate: '2026-12-15',
        createdAt: '2026-12-15T08:00:00.000Z',
        updatedAt: '2026-12-15T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'TALI_ASIH_PERNIKAHAN',
          eventDate: '2026-12-12',
          recipientRelation: 'Karyawan ybs',
          requestedAmount: '500000',
          reason: 'Pengajuan tali asih pernikahan karyawan.',
          attachedDocs: ['BUKU_NIKAH', 'KTP_KK'],
        },
      },
    },
    {
      label: 'surat-perintah',
      subtype: 'Surat Perintah Tugas Luar',
      request: {
        id: 'm-spt',
        documentNumber: 'PMPI-SPT-20261215-001',
        schemaVersion: 3,
        category: 'surat-perintah',
        status: 'submitted-locally',
        requestDate: '2026-12-15',
        createdAt: '2026-12-15T08:00:00.000Z',
        updatedAt: '2026-12-15T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'PERINTAH_TUGAS_LUAR',
          issuerName: 'Hendra Gunawan',
          issuerTitle: 'Manajer Operasional',
          startDate: '2026-12-16',
          endDate: '2026-12-16',
          startTime: '08:00',
          endTime: '17:00',
          workingDays: 1,
          location: 'Gudang Cikarang',
          reason: 'Koordinasi aset dan operasional lapangan.',
        },
      },
    },
    {
      label: 'permohonan-tenaga-kerja',
      subtype: 'Permohonan Penambahan Karyawan',
      request: {
        id: 'm-ptk',
        documentNumber: 'PMPI-PTK-20261215-001',
        schemaVersion: 3,
        category: 'permohonan-tenaga-kerja',
        status: 'submitted-locally',
        requestDate: '2026-12-15',
        createdAt: '2026-12-15T08:00:00.000Z',
        updatedAt: '2026-12-15T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'PTK_PENAMBAHAN',
          targetDepartment: 'Operasional',
          division: 'Warehouse',
          requestedPosition: 'Staff Gudang',
          grade: 'G03',
          headcount: 2,
          targetJoinDate: '2027-01-05',
          employmentType: 'KONTRAK',
          isMpp: false,
          mppNote: 'Penambahan kapasitas proyek baru Q1',
          education: 'Minimal SMA/SMK Sederajat',
          experience: 'Minimal 1 tahun di gudang logistik',
          qualifications: 'Mampu mengoperasikan sistem WMS',
          skills: 'Inventory control, Microsoft Excel',
          reason: 'Peningkatan volume pengiriman awal tahun.',
        },
      },
    },
    {
      label: 'mutasi-demosi',
      subtype: 'Pengajuan Mutasi / Rotasi',
      request: {
        id: 'm-md',
        documentNumber: 'PMPI-MD-20261215-001',
        schemaVersion: 3,
        category: 'mutasi-demosi',
        status: 'submitted-locally',
        requestDate: '2026-12-15',
        createdAt: '2026-12-15T08:00:00.000Z',
        updatedAt: '2026-12-15T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'PENGAJUAN_MUTASI',
          employeeCategory: 'INTERNAL',
          currentSite: 'Sunter HO',
          newSite: 'Cikarang Hub',
          newDepartment: 'Operasional',
          newPosition: 'Koordinator Lapangan',
          effectiveDate: '2027-01-01',
          reason: 'Kebutuhan penguatan operasional cabang.',
          evaluationResult: 'Baik dan siap ditempatkan.',
        },
      },
    },
    {
      label: 'surat-peringatan',
      subtype: 'Surat Peringatan Pertama (SP 1)',
      request: {
        id: 'm-sp',
        documentNumber: 'PMPI-SP-20261215-001',
        schemaVersion: 3,
        category: 'surat-peringatan',
        status: 'submitted-locally',
        requestDate: '2026-12-15',
        createdAt: '2026-12-15T08:00:00.000Z',
        updatedAt: '2026-12-15T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'SP_1',
          incidentDate: '2026-12-14',
          requesterName: 'Maria Dini Prasetio',
          reason: 'Tidak hadir kerja tanpa pemberitahuan sebelumnya.',
          summonToHrga: true,
        },
      },
    },
  ];

  for (const item of formRequests) {
    const pdf = generatePdfDocument({
      kind: 'submission-document',
      request: item.request,
      categoryCatalog: getCatalogItem(item.request.category),
      companyName,
      subtypeLabel: item.subtype,
      workWeekSummary: 'Senin - Sabtu',
      supervisorName: 'Maria Dini Prasetio',
    });

    const boxes = await extractPdfTextBoxes(pdf.bytes);
    assert.ok(boxes.length > 0, `${item.label} should have rendered text`);

    const leftViolations = boxes.filter((b) => b.xMm < 39.2);
    const rightViolations = boxes.filter((b) => b.endXMm > 180.8);

    assert.deepEqual(
      leftViolations.map((v) => ({ p: v.page, x: Number(v.xMm.toFixed(1)), str: v.str })),
      [],
      `${item.label} melanggar margin kiri 4 cm (40 mm)`,
    );
    assert.deepEqual(
      rightViolations.map((v) => ({
        p: v.page,
        endX: Number(v.endXMm.toFixed(1)),
        str: v.str,
      })),
      [],
      `${item.label} melanggar batas margin kanan 3 cm (180 mm)`,
    );
  }
});

test('PDF memakai kota pembuatan dokumen kustom atau default Jakarta, dan meratakan tengah kota+tanggal untuk dokumen 2 penandatangan', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';
  const baseEmployee = {
    fullName: 'Alvareza Hilka Pratama',
    employeeNumber: 'PMPI-033',
    position: 'HR Personnel Staff',
    department: 'HRGA',
  };

  // 1. Default issueCity kosong -> memakai "Jakarta" & rata tengah untuk 2 penandatangan (standard form)
  const itmkDefaultPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'city-itmk-default',
      documentNumber: 'PMPI-ITMK-20261215-010',
      schemaVersion: 3,
      category: 'izin-tidak-masuk-kerja',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: baseEmployee,
      details: {
        typeCode: 'IZIN_TIDAK_MASUK_MANUAL',
        date: '2026-12-15',
        reason: 'Keperluan keluarga.',
      },
    },
    categoryCatalog: getCatalogItem('izin-tidak-masuk-kerja'),
    companyName,
    subtypeLabel: 'Alasan Manual (Isi Sendiri)',
    workWeekSummary: 'Senin - Sabtu',
  });
  const itmkDefaultBoxes = await extractPdfTextBoxes(itmkDefaultPdf.bytes);
  const itmkDefaultCityBox = itmkDefaultBoxes.find((b) =>
    b.str.includes('Jakarta, 15 Desember 2026'),
  );
  assert.ok(itmkDefaultCityBox, 'Default izin-tidak-masuk-kerja harus menampilkan Jakarta');
  assert.ok(
    Math.abs((itmkDefaultCityBox.xMm + itmkDefaultCityBox.endXMm) / 2 - 84) < 3,
    `Kota & tanggal izin-tidak-masuk-kerja harus berada di panel kiri kotak cuti/izin (centerX ~84, aktual ${(itmkDefaultCityBox.xMm + itmkDefaultCityBox.endXMm) / 2})`,
  );

  // 2. Custom issueCity pada dokumen 2 TTD (Umum, PKWT, PB Kompensasi, PB PHK, NDA, Interview)
  const twoSignerCases: Array<{
    label: string;
    expectedCenterX: number;
    expectedCityPrefix: string;
    request: SubmissionRequest;
    subtypeLabel: string;
  }> = [
    {
      label: 'pengajuan-tali-asih',
      expectedCenterX: 110,
      expectedCityPrefix: 'Bekasi, 15 Desember 2026',
      subtypeLabel: 'Hadiah Pernikahan',
      request: {
        id: 'city-ta-2',
        documentNumber: 'PMPI-TA-20261215-099',
        schemaVersion: 3,
        category: 'pengajuan-tali-asih',
        status: 'submitted-locally',
        requestDate: '2026-12-15',
        issueCity: 'Bekasi',
        createdAt: '2026-12-15T08:00:00.000Z',
        updatedAt: '2026-12-15T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'TALI_ASIH_PERNIKAHAN',
          eventDate: '2026-12-10',
          recipientRelation: 'Karyawan ybs',
          requestedAmount: 'Rp 1.000.000',
          reason: 'Pernikahan karyawan.',
        },
      },
    },
    {
      label: 'surat-pkwt',
      expectedCenterX: 105,
      expectedCityPrefix: 'Cikarang, 15 Desember 2026',
      subtypeLabel: 'PKWT Baru',
      request: {
        id: 'city-pkwt-2',
        documentNumber: 'PMPI-PKWT-20261215-099',
        schemaVersion: 3,
        category: 'surat-pkwt',
        status: 'submitted-locally',
        requestDate: '2026-12-15',
        issueCity: 'Cikarang',
        createdAt: '2026-12-15T08:00:00.000Z',
        updatedAt: '2026-12-15T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'PKWT_BARU',
          contractNumber: '099/PKWT-PMPI/XII/2026',
          startDate: '2026-12-15',
          endDate: '2027-06-14',
          representativeName: 'Maria Dini Prasetio',
          representativeTitle: 'HRGA SPV',
        },
      },
    },
    {
      label: 'pb-kompensasi',
      expectedCenterX: 105,
      expectedCityPrefix: 'Tangerang, 15 Desember 2026',
      subtypeLabel: 'PB Kompensasi',
      request: {
        id: 'city-pbk-2',
        documentNumber: 'PMPI-PBK-20261215-099',
        schemaVersion: 3,
        category: 'pb-kompensasi',
        status: 'submitted-locally',
        requestDate: '2026-12-15',
        issueCity: 'Tangerang',
        createdAt: '2026-12-15T08:00:00.000Z',
        updatedAt: '2026-12-15T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'PB_KOMPENSASI_PKWT',
          letterNumber: '099/PB-PMPI/XII/2026',
          effectiveDate: '2026-12-15',
          joinDate: '2025-12-15',
          pkwtNumber: '001/PKWT-PMPI/XII/2025',
          pkwtDate: '2025-12-15',
          compensationAmount: 'Rp 3.500.000',
          compensationSummary: 'Kompensasi berakhirnya PKWT.',
          representativeName: 'Maria Dini Prasetio',
          representativeTitle: 'HRGA SPV',
        },
      },
    },
    {
      label: 'surat-phk',
      expectedCenterX: 105,
      expectedCityPrefix: 'Semarang, 15 Desember 2026',
      subtypeLabel: 'PB PHK',
      request: {
        id: 'city-phk-2',
        documentNumber: 'PMPI-PHK-20261215-099',
        schemaVersion: 3,
        category: 'surat-phk',
        status: 'submitted-locally',
        requestDate: '2026-12-15',
        issueCity: 'Semarang',
        createdAt: '2026-12-15T08:00:00.000Z',
        updatedAt: '2026-12-15T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'PB_PHK_RESIGN',
          letterNumber: '099/PB-PHK/XII/2026',
          effectiveDate: '2026-12-15',
          joinDate: '2025-01-01',
          compensationSummary: 'Penyelesaian hak sesuai kesepakatan.',
          representativeName: 'Maria Dini Prasetio',
          representativeTitle: 'HRGA SPV',
        },
      },
    },
    {
      label: 'perjanjian-kerahasiaan',
      expectedCenterX: 105,
      expectedCityPrefix: 'Bandung, 15 Desember 2026',
      subtypeLabel: 'NDA Karyawan',
      request: {
        id: 'city-nda-2',
        documentNumber: 'PMPI-NDA-20261215-099',
        schemaVersion: 3,
        category: 'perjanjian-kerahasiaan',
        status: 'submitted-locally',
        requestDate: '2026-12-15',
        issueCity: 'Bandung',
        createdAt: '2026-12-15T08:00:00.000Z',
        updatedAt: '2026-12-15T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'NDA_KARYAWAN',
          letterNumber: '099/NDA-PMPI/XII/2026',
          effectiveDate: '2026-12-15',
          confidentialityScope: 'Data operasional & keuangan perusahaan',
          postEmploymentYears: '2',
          representativeName: 'Maria Dini Prasetio',
          representativeTitle: 'HRGA SPV',
        },
      },
    },
    {
      label: 'checklist-interview',
      expectedCenterX: 110,
      expectedCityPrefix: 'Medan, 15 Desember 2026',
      subtypeLabel: 'Checklist Interview HR Staff',
      request: {
        id: 'city-int-2',
        documentNumber: 'PMPI-INT-20261215-099',
        schemaVersion: 3,
        category: 'checklist-interview',
        status: 'submitted-locally',
        requestDate: '2026-12-15',
        issueCity: 'Medan',
        createdAt: '2026-12-15T08:00:00.000Z',
        updatedAt: '2026-12-15T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'INTERVIEW_HR_STAFF',
          interviewMethod: 'Tatap Muka',
          interviewerName: 'Ayu Wulandari',
          interviewerTitle: 'HR Recruitment',
          representativeName: 'Maria Dini Prasetio',
          representativeTitle: 'HRGA SPV',
          criteriaItems: [],
          compensationItems: [],
          handoverItems: [],
          hrRecommendation: 'RECOMMENDED',
        },
      },
    },
  ];

  for (const tc of twoSignerCases) {
    const pdf = generatePdfDocument({
      kind: 'submission-document',
      request: tc.request,
      categoryCatalog: getCatalogItem(tc.request.category),
      companyName,
      subtypeLabel: tc.subtypeLabel,
      workWeekSummary: 'Senin - Sabtu',
    });
    const boxes = await extractPdfTextBoxes(pdf.bytes);
    const cityBox = boxes.find((b) => b.str.includes(tc.expectedCityPrefix));
    assert.ok(cityBox, `${tc.label} harus menampilkan "${tc.expectedCityPrefix}"`);
    const actualCenterX = (cityBox.xMm + cityBox.endXMm) / 2;
    assert.ok(
      Math.abs(actualCenterX - tc.expectedCenterX) < 2,
      `${tc.label} kota & tanggal 2 TTD harus rata tengah (${tc.expectedCenterX} vs ${actualCenterX.toFixed(1)})`,
    );
  }

  // 3. Dokumen 3 penandatangan memakai kota kustom & tetap rata kanan
  const suratPerintahPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'city-spt-3',
      documentNumber: 'PMPI-SPT-20261215-099',
      schemaVersion: 3,
      category: 'surat-perintah',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      issueCity: 'Yogyakarta',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: baseEmployee,
      details: {
        typeCode: 'PERINTAH_TUGAS_LUAR',
        issuerName: 'Maria Dini Prasetio',
        issuerTitle: 'HRGA SPV',
        startDate: '2026-12-16',
        endDate: '2026-12-17',
        workingDays: 2,
        location: 'Cabang Yogyakarta',
        reason: 'Audit inventaris cabang.',
      },
    },
    categoryCatalog: getCatalogItem('surat-perintah'),
    companyName,
    subtypeLabel: 'Perintah Tugas Luar',
    workWeekSummary: 'Senin - Sabtu',
  });
  const sptBoxes = await extractPdfTextBoxes(suratPerintahPdf.bytes);
  const sptCityBox = sptBoxes.find((b) => b.str.includes('Yogyakarta, 15 Desember 2026'));
  assert.ok(sptCityBox, 'surat-perintah harus menampilkan kota kustom Yogyakarta');
  assert.ok(
    Math.abs(sptCityBox.endXMm - 180) < 2,
    `surat-perintah (3 TTD) harus tetap rata kanan (~180 vs ${sptCityBox.endXMm.toFixed(1)})`,
  );

  // 4. Custom issueCity pada 1-TTD HRGA (Offering, Pakta Integritas, Referensi, SK Kerja, Teguran, Surat Umum)
  const offeringPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'city-off-1',
      documentNumber: 'PMPI-OFF-20261215-099',
      schemaVersion: 3,
      category: 'surat-offering',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      issueCity: 'Palembang',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: baseEmployee,
      details: {
        typeCode: 'OFFERING_PKWT',
        targetJoinDate: '2027-01-05',
      },
    },
    categoryCatalog: getCatalogItem('surat-offering'),
    companyName,
    subtypeLabel: 'Offering PKWT',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(offeringPdf.pageCount, 2);
  const offeringText = await extractPdfText(offeringPdf.bytes);
  assert.equal(offeringText.includes('Palembang, 15 Desember 2026'), true);

  // 5. Surat Umum (tunggal 1 TTD): lokasi & tanggal harus di KIRI di atas Hormat kami (bukan kanan atas)
  const suratUmumSinglePdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'city-su-1',
      documentNumber: 'PMPI-UM-20261215-088',
      schemaVersion: 3,
      category: 'surat-umum',
      status: 'submitted-locally',
      requestDate: '2026-12-15',
      issueCity: 'Bandung',
      createdAt: '2026-12-15T08:00:00.000Z',
      updatedAt: '2026-12-15T08:00:00.000Z',
      employee: baseEmployee,
      details: {
        typeCode: 'SURAT_UMUM_EKSTERNAL',
        letterNumber: '088/IN/HGA.PMPI/15.12/2026',
        letterSubject: 'Undangan Rapat Koordinasi',
        attachmentLabel: '-',
        recipientName: 'Pimpinan Vendor Logistik',
        recipientAddress: 'Bandung',
        salutation: 'Dengan hormat,',
        bodyContent: 'Dengan ini kami mengundang Bapak/Ibu untuk menghadiri rapat koordinasi tahunan.',
        representativeName: 'Maria Dini Prasetio',
        representativeTitle: 'HRGA SPV',
      },
    },
    categoryCatalog: getCatalogItem('surat-umum'),
    companyName,
    subtypeLabel: 'Surat Umum Eksternal',
    workWeekSummary: 'Senin - Sabtu',
  });
  const suratUmumBoxes = await extractPdfTextBoxes(suratUmumSinglePdf.bytes);
  const suCityBox = suratUmumBoxes.find((b) => b.str.includes('Bandung, 15 Desember 2026'));
  assert.ok(suCityBox, 'surat-umum tunggal harus menampilkan kota dan tanggal');
  assert.ok(
    suCityBox.xMm < 40,
    `surat-umum tunggal (1 TTD) harus menempatkan kota+tanggal di kiri (~20mm vs ${suCityBox.xMm.toFixed(1)}mm)`,
  );
  const hormatKamiBox = suratUmumBoxes.find((b) => b.str.includes('Hormat kami'));
  assert.ok(hormatKamiBox, 'surat-umum harus memuat Hormat kami');
  assert.ok(
    Math.abs(suCityBox.yMm - hormatKamiBox.yMm) < 12,
    `kota+tanggal surat-umum tunggal berada tepat di atas Hormat kami (y=${suCityBox.yMm.toFixed(1)} vs ${hormatKamiBox.yMm.toFixed(1)})`,
  );
});

test('PDF memposisikan lokasi+TGL dan TTD di kiri saat tunggal (TTD atasan nonaktif), serta mendukung custom Menyetujui & Mengetahui pada Dokumen Umum', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';
  const baseEmployee = {
    fullName: 'Budi Santoso',
    employeeNumber: 'PMPI-010',
    position: 'Staff Operasional',
    department: 'Operasional',
  };

  // 1. Izin Tidak Masuk Kerja dengan seekbar TTD Atasan NONAKTIF (1 TTD / Tunggal -> rata kiri)
  const itmkSinglePdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'sig-itmk-single',
      documentNumber: 'PMPI/ITMK/2026/701',
      schemaVersion: 3,
      category: 'izin-tidak-masuk-kerja',
      status: 'submitted-locally',
      requestDate: '2026-12-16',
      issueCity: 'Surabaya',
      signatureConfig: {
        includeApproverSignature: false,
        includeAckSignature: false,
      },
      createdAt: '2026-12-16T08:00:00.000Z',
      updatedAt: '2026-12-16T08:00:00.000Z',
      employee: baseEmployee,
      details: {
        typeCode: 'IZIN_TIDAK_MASUK_MANUAL',
        date: '2026-12-21',
        reason: 'Acara keluarga.',
        supervisorName: 'Hendra Gunawan',
      },
    },
    categoryCatalog: getCatalogItem('izin-tidak-masuk-kerja'),
    companyName,
    subtypeLabel: 'Alasan Manual (Isi Sendiri)',
    workWeekSummary: 'Senin - Sabtu',
  });
  const itmkSingleText = await extractPdfText(itmkSinglePdf.bytes);
  assert.equal(itmkSingleText.includes('Hendra Gunawan'), false);
  assert.equal(itmkSingleText.includes('Persetujuan'), true);
  assert.equal(itmkSingleText.includes('(Nama Manager)'), true);

  const itmkSingleBoxes = await extractPdfTextBoxes(itmkSinglePdf.bytes);
  const singleCityBox = itmkSingleBoxes.find((b) => b.str.includes('Surabaya, 16 Desember 2026'));
  assert.ok(singleCityBox, 'izin-tidak-masuk-kerja tunggal harus menampilkan kota+tanggal');

  // 2. Izin Tidak Masuk Kerja dengan custom Menyetujui & Mengetahui aktif (3 TTD -> rata kanan)
  const itmkThreeSignersPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'sig-itmk-three',
      documentNumber: 'PMPI/ITMK/2026/702',
      schemaVersion: 3,
      category: 'izin-tidak-masuk-kerja',
      status: 'submitted-locally',
      requestDate: '2026-12-16',
      issueCity: 'Bekasi',
      signatureConfig: {
        includeApproverSignature: true,
        approverLabel: 'Disetujui oleh,',
        approverTitle: 'Operations Manager',
        approverName: 'Hendra Gunawan',
        includeAckSignature: true,
        ackLabel: 'Mengetahui,',
        ackTitle: 'HRGA Manager',
        ackName: 'Maria Dini Prasetio',
      },
      createdAt: '2026-12-16T08:00:00.000Z',
      updatedAt: '2026-12-16T08:00:00.000Z',
      employee: baseEmployee,
      details: {
        typeCode: 'IZIN_TIDAK_MASUK_MANUAL',
        date: '2026-12-21',
        reason: 'Acara keluarga.',
      },
    },
    categoryCatalog: getCatalogItem('izin-tidak-masuk-kerja'),
    companyName,
    subtypeLabel: 'Alasan Manual (Isi Sendiri)',
    workWeekSummary: 'Senin - Sabtu',
  });
  const itmkThreeText = await extractPdfText(itmkThreeSignersPdf.bytes);
  assert.equal(itmkThreeText.includes('Persetujuan'), true);
  assert.equal(itmkThreeText.includes('Operations Manager'), true);
  assert.equal(itmkThreeText.includes('Hendra Gunawan'), true);

  const itmkThreeBoxes = await extractPdfTextBoxes(itmkThreeSignersPdf.bytes);
  const threeCityBox = itmkThreeBoxes.find((b) => b.str.includes('Bekasi, 16 Desember 2026'));
  assert.ok(threeCityBox, 'izin-tidak-masuk-kerja harus menampilkan kota+tanggal di kotak');

  // 2b. Permohonan Cuti dengan includeApproverSignature: false -> Persetujuan tetap menampilkan (Nama Manager) kosong untuk tanda tangan basah
  const cutiNoApproverPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'sig-cuti-no-mgr',
      documentNumber: 'PMPI/CUTI/2026/709',
      schemaVersion: 3,
      category: 'permohonan-cuti',
      status: 'submitted-locally',
      requestDate: '2026-12-16',
      issueCity: 'Surabaya',
      signatureConfig: {
        includeApproverSignature: false,
        includeAckSignature: false,
      },
      createdAt: '2026-12-16T08:00:00.000Z',
      updatedAt: '2026-12-16T08:00:00.000Z',
      employee: baseEmployee,
      details: {
        typeCode: 'CUTI_TAHUNAN',
        startDate: '2026-12-21',
        endDate: '2026-12-22',
        workingDays: 2,
        reason: 'Acara keluarga.',
        supervisorName: 'Hendra Gunawan',
      },
    },
    categoryCatalog: getCatalogItem('permohonan-cuti'),
    companyName,
    subtypeLabel: 'Cuti Tahunan',
    workWeekSummary: 'Senin - Sabtu',
  });
  const cutiNoApproverText = await extractPdfText(cutiNoApproverPdf.bytes);
  assert.equal(cutiNoApproverText.includes('(Nama Manager)'), true);
  assert.equal(cutiNoApproverText.includes('Hendra Gunawan'), false);

  // 3. Surat Perintah hanya 2 TTD (Menyetujui dinonaktifkan, Mengetahui custom) -> rata tengah
  const sptTwoPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'sig-spt-two',
      documentNumber: 'PMPI/SPT/2026/703',
      schemaVersion: 3,
      category: 'surat-perintah',
      status: 'submitted-locally',
      requestDate: '2026-12-16',
      issueCity: 'Semarang',
      signatureConfig: {
        includeApproverSignature: false,
        includeAckSignature: true,
        ackTitle: 'HRGA SPV',
        ackName: 'Maria Dini Prasetio',
      },
      createdAt: '2026-12-16T08:00:00.000Z',
      updatedAt: '2026-12-16T08:00:00.000Z',
      employee: baseEmployee,
      details: {
        typeCode: 'PERINTAH_TUGAS_LUAR',
        issuerName: 'Hendra Gunawan',
        issuerTitle: 'Ops Lead',
        startDate: '2026-12-20',
        endDate: '2026-12-20',
        workingDays: 1,
        location: 'Semarang',
        reason: 'Audit cabang.',
      },
    },
    categoryCatalog: getCatalogItem('surat-perintah'),
    companyName,
    subtypeLabel: 'Perintah Tugas Luar',
    workWeekSummary: 'Senin - Sabtu',
  });
  const sptTwoText = await extractPdfText(sptTwoPdf.bytes);
  assert.equal(sptTwoText.includes('Mengetahui,'), true);
  assert.equal(sptTwoText.includes('HRGA SPV'), true);
  assert.equal(sptTwoText.includes('Maria Dini Prasetio'), true);
  assert.equal(sptTwoText.includes('Menyetujui,'), false);
  const sptTwoBoxes = await extractPdfTextBoxes(sptTwoPdf.bytes);
  const sptTwoCityBox = sptTwoBoxes.find((b) => b.str.includes('Semarang, 16 Desember 2026'));
  assert.ok(sptTwoCityBox);
  const sptTwoCenter = (sptTwoCityBox.xMm + sptTwoCityBox.endXMm) / 2;
  assert.ok(
    Math.abs(sptTwoCenter - 110) < 2,
    `surat-perintah 2 TTD harus meratakan kota+tanggal di tengah (~110 vs ${sptTwoCenter.toFixed(1)})`,
  );

  // 4. Surat Umum dengan tambahan Mengetahui (2 TTD) -> kota+tanggal pindah ke tengah
  const suratUmumTwoPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'sig-su-two',
      documentNumber: 'PMPI-UM-20261216-704',
      schemaVersion: 3,
      category: 'surat-umum',
      status: 'submitted-locally',
      requestDate: '2026-12-16',
      issueCity: 'Yogyakarta',
      signatureConfig: {
        includeApproverSignature: false,
        includeAckSignature: true,
        ackLabel: 'Mengetahui,',
        ackTitle: 'Director',
        ackName: 'Andi Wijaya',
      },
      createdAt: '2026-12-16T08:00:00.000Z',
      updatedAt: '2026-12-16T08:00:00.000Z',
      employee: baseEmployee,
      details: {
        typeCode: 'SURAT_UMUM_INTERNAL',
        letterNumber: '704/IN/HGA.PMPI/16.12/2026',
        letterSubject: 'Pemberitahuan Kebijakan',
        recipientName: 'Seluruh Karyawan',
        bodyContent: 'Berikut pemberitahuan kebijakan terbaru.',
        representativeName: 'Maria Dini Prasetio',
        representativeTitle: 'HRGA SPV',
      },
    },
    categoryCatalog: getCatalogItem('surat-umum'),
    companyName,
    subtypeLabel: 'Surat Umum Internal',
    workWeekSummary: 'Senin - Sabtu',
  });
  const suTwoBoxes = await extractPdfTextBoxes(suratUmumTwoPdf.bytes);
  const suTwoCityBox = suTwoBoxes.find((b) => b.str.includes('Yogyakarta, 16 Desember 2026'));
  assert.ok(suTwoCityBox);
  const suTwoCenter = (suTwoCityBox.xMm + suTwoCityBox.endXMm) / 2;
  assert.ok(
    Math.abs(suTwoCenter - 105) < 2,
    `surat-umum 2 TTD harus meratakan kota+tanggal di tengah (~105mm vs ${suTwoCenter.toFixed(1)}mm)`,
  );
  const suTwoText = await extractPdfText(suratUmumTwoPdf.bytes);
  assert.equal(suTwoText.includes('Andi Wijaya'), true);
});

test('Tembusan PDF menggunakan teks hitam normal (tidak abu/bold), poin menjorok rapi (~6mm, tidak terlalu jauh), dan berjarak lega dari TTD', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';

  // 1. Dokumen Umum (Izin Tidak Masuk Kerja, margin kiri 40mm)
  const itmkPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'tembusan-itmk',
      documentNumber: 'PMPI-ITMK-20261216-801',
      schemaVersion: 3,
      category: 'izin-tidak-masuk-kerja',
      status: 'submitted-locally',
      requestDate: '2026-12-16',
      issueCity: 'Jakarta',
      ccList: 'HRGA SPV Dept. HRGA',
      createdAt: '2026-12-16T08:00:00.000Z',
      updatedAt: '2026-12-16T08:00:00.000Z',
      employee: {
        fullName: 'Budi Santoso',
        employeeNumber: 'PMPI-010',
        position: 'Staff Operasional',
        department: 'Operasional',
      },
      details: {
        typeCode: 'IZIN_TIDAK_MASUK_MANUAL',
        date: '2026-12-21',
        reason: 'Keperluan keluarga.',
        supervisorName: 'Hendra Gunawan',
      },
    },
    categoryCatalog: getCatalogItem('izin-tidak-masuk-kerja'),
    companyName,
    subtypeLabel: 'Alasan Manual (Isi Sendiri)',
    workWeekSummary: 'Senin - Sabtu',
  });
  const itmkBoxes = await extractPdfTextBoxes(itmkPdf.bytes);
  const itmkNormalSample = itmkBoxes.find((b) => b.str.includes('Dept./ Bagian'));
  const itmkBoldSample = itmkBoxes.find((b) => b.str.includes('PERMOHONAN IZIN'));
  const itmkTembusanHeader = itmkBoxes.find((b) => b.str.includes('Tembusan :'));
  const itmkTembusanPoint = itmkBoxes.find((b) => b.str.includes('- HRGA SPV Dept. HRGA'));
  const itmkSignerName = itmkBoxes.find((b) => b.str.includes('(Budi Santoso)'));

  assert.ok(itmkNormalSample && itmkBoldSample);
  assert.ok(itmkTembusanHeader && itmkTembusanPoint && itmkSignerName);
  assert.equal(itmkTembusanHeader.fontName, itmkNormalSample.fontName);
  assert.equal(itmkTembusanPoint.fontName, itmkNormalSample.fontName);
  assert.notEqual(itmkTembusanHeader.fontName, itmkBoldSample.fontName);
  assert.ok(
    Math.abs(itmkTembusanHeader.xMm - 8) < 0.8,
    `Header Tembusan pada kotak izin harus di margin kiri kotak 8mm (aktual ${itmkTembusanHeader.xMm.toFixed(2)}mm)`,
  );
  assert.ok(
    Math.abs(itmkTembusanPoint.xMm - itmkTembusanHeader.xMm - 6) < 0.5,
    `Point Tembusan harus menjorok rapi ~6mm (aktual ${(itmkTembusanPoint.xMm - itmkTembusanHeader.xMm).toFixed(2)}mm)`,
  );
  assert.ok(itmkTembusanHeader.yMm < itmkSignerName.yMm, 'Tembusan berada di bawah kotak formulir izin');

  // 2. Surat Umum HRGA
  const suPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'tembusan-su',
      documentNumber: 'PMPI-UM-20261216-802',
      schemaVersion: 3,
      category: 'surat-umum',
      status: 'submitted-locally',
      requestDate: '2026-12-16',
      issueCity: 'Jakarta',
      createdAt: '2026-12-16T08:00:00.000Z',
      updatedAt: '2026-12-16T08:00:00.000Z',
      employee: {
        fullName: 'Maria Dini Prasetio',
        employeeNumber: 'PMPI-001',
        position: 'HRGA SPV',
        department: 'HRGA',
      },
      details: {
        typeCode: 'SURAT_UMUM_INTERNAL',
        letterNumber: '802/IN/HGA.PMPI/16.12/2026',
        letterSubject: 'Pemberitahuan Koordinasi',
        recipientName: 'Seluruh Kepala Divisi',
        bodyContent: 'Harap mengikuti rapat koordinasi mingguan.',
        ccList: 'Direktur PT PMPI\nArsip HRGA',
        representativeName: 'Maria Dini Prasetio',
        representativeTitle: 'HRGA SPV',
      },
    },
    categoryCatalog: getCatalogItem('surat-umum'),
    companyName,
    subtypeLabel: 'Surat Umum Internal',
    workWeekSummary: 'Senin - Sabtu',
  });
  const suBoxes = await extractPdfTextBoxes(suPdf.bytes);
  const suNormalSample = suBoxes.find((b) => b.str.includes('Dengan hormat'));
  const suBoldSample = suBoxes.find((b) => b.str.includes('Maria Dini Prasetio'));
  const suTembusanHeader = suBoxes.find((b) => b.str.includes('Tembusan :'));
  const suTembusanNum = suBoxes.find((b) => b.str === '1.');
  const suTembusanItem = suBoxes.find((b) => b.str.includes('Direktur'));
  const suRepTitle = suBoxes.find(
    (b) => b.str.includes('HRGA SPV') && b.yMm < (suBoldSample?.yMm ?? 999),
  );

  assert.ok(suNormalSample && suBoldSample);
  assert.ok(suTembusanHeader && suTembusanNum && suTembusanItem && suRepTitle);
  assert.equal(suTembusanHeader.fontName, suNormalSample.fontName);
  assert.equal(suTembusanNum.fontName, suNormalSample.fontName);
  assert.equal(suTembusanItem.fontName, suNormalSample.fontName);
  assert.notEqual(suTembusanHeader.fontName, suBoldSample.fontName);
  assert.ok(
    Math.abs(suTembusanHeader.xMm - 20) < 0.5,
    `Header Tembusan surat-umum di 20mm (aktual ${suTembusanHeader.xMm.toFixed(2)}mm)`,
  );
  assert.ok(
    Math.abs(suTembusanNum.xMm - suTembusanHeader.xMm - 6) < 0.5,
    `Nomor poin Tembusan surat-umum harus menjorok rapi ~6mm (aktual ${(suTembusanNum.xMm - suTembusanHeader.xMm).toFixed(2)}mm)`,
  );
  const suSigGapMm = suRepTitle.yMm - suTembusanHeader.yMm;
  assert.ok(
    suSigGapMm >= 15,
    `Tembusan surat-umum harus berjarak lega dari TTD (>= 15mm, aktual ${suSigGapMm.toFixed(1)}mm)`,
  );
});

test('Tembusan multi-baris ke bawah (Direksi, HRGA Departemen, dll) dirender rapi pada form izin, surat perintah, dan surat HRGA', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';
  const multiCc = 'Direksi\nHRGA Departemen\nArsip HRGA';

  const assertVerticalMultiTembusan = (
    boxes: Awaited<ReturnType<typeof extractPdfTextBoxes>>,
    label: string,
    expectedHeaderX: number,
  ) => {
    const header = boxes.find((b) => b.str.includes('Tembusan :'));
    const item1 = boxes.find((b) => b.str.includes('- Direksi'));
    const item2 = boxes.find((b) => b.str.includes('- HRGA Departemen'));
    const item3 = boxes.find((b) => b.str.includes('- Arsip HRGA'));

    assert.ok(header, `${label}: Header "Tembusan :" harus muncul`);
    assert.ok(item1, `${label}: Baris "- Direksi" harus muncul`);
    assert.ok(item2, `${label}: Baris "- HRGA Departemen" harus muncul`);
    assert.ok(item3, `${label}: Baris "- Arsip HRGA" harus muncul`);

    assert.ok(
      Math.abs(header.xMm - expectedHeaderX) < 0.6,
      `${label}: Header Tembusan di ${expectedHeaderX}mm (aktual ${header.xMm.toFixed(2)}mm)`,
    );
    for (const [idx, item] of [item1, item2, item3].entries()) {
      assert.ok(
        Math.abs(item.xMm - header.xMm - 6) < 0.6,
        `${label}: Item #${idx + 1} harus menjorok 6mm dari header (aktual ${(item.xMm - header.xMm).toFixed(2)}mm)`,
      );
    }
    assert.ok(
      header.yMm > item1.yMm && item1.yMm > item2.yMm && item2.yMm > item3.yMm,
      `${label}: Baris Tembusan harus tersusun berurutan ke bawah (${header.yMm.toFixed(1)} -> ${item1.yMm.toFixed(1)} -> ${item2.yMm.toFixed(1)} -> ${item3.yMm.toFixed(1)})`,
    );
  };

  // 1. Permohonan Cuti (boxed frame margin kiri 8mm)
  const cutiMultiPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'multi-tembusan-cuti',
      documentNumber: 'PMPI-CUTI-20261216-901',
      schemaVersion: 3,
      category: 'permohonan-cuti',
      status: 'submitted-locally',
      requestDate: '2026-12-16',
      issueCity: 'Jakarta',
      ccList: multiCc,
      createdAt: '2026-12-16T08:00:00.000Z',
      updatedAt: '2026-12-16T08:00:00.000Z',
      employee: {
        fullName: 'Budi Santoso',
        employeeNumber: 'PMPI-010',
        position: 'Staff Operasional',
        department: 'Operasional',
      },
      details: {
        typeCode: 'CUTI_TAHUNAN',
        startDate: '2026-12-21',
        endDate: '2026-12-22',
        workingDays: 2,
        reason: 'Keperluan keluarga.',
        supervisorName: 'Hendra Gunawan',
      },
    },
    categoryCatalog: getCatalogItem('permohonan-cuti'),
    companyName,
    subtypeLabel: 'Cuti Tahunan',
    workWeekSummary: 'Senin - Sabtu',
  });
  assertVerticalMultiTembusan(await extractPdfTextBoxes(cutiMultiPdf.bytes), 'permohonan-cuti', 8);

  // 2. Surat Perintah (Dokumen Umum box form)
  const sptMultiPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'multi-tembusan-spt',
      documentNumber: 'PMPI-SPT-20261216-902',
      schemaVersion: 3,
      category: 'surat-perintah',
      status: 'submitted-locally',
      requestDate: '2026-12-16',
      issueCity: 'Jakarta',
      ccList: multiCc,
      createdAt: '2026-12-16T08:00:00.000Z',
      updatedAt: '2026-12-16T08:00:00.000Z',
      employee: {
        fullName: 'Budi Santoso',
        employeeNumber: 'PMPI-010',
        position: 'Staff Operasional',
        department: 'Operasional',
      },
      details: {
        typeCode: 'PERINTAH_TUGAS_LUAR',
        issuerName: 'Hendra Gunawan',
        issuerTitle: 'Manajer Operasional',
        startDate: '2026-12-17',
        endDate: '2026-12-17',
        startTime: '08:00',
        endTime: '17:00',
        workingDays: 1,
        location: 'Gudang Cikarang',
        reason: 'Koordinasi operasional lapangan.',
      },
    },
    categoryCatalog: getCatalogItem('surat-perintah'),
    companyName,
    subtypeLabel: 'Surat Perintah Tugas Luar',
    workWeekSummary: 'Senin - Sabtu',
  });
  assertVerticalMultiTembusan(await extractPdfTextBoxes(sptMultiPdf.bytes), 'surat-perintah', 40);

  // 3. Surat Teguran (Surat HRGA resmi)
  const stgMultiPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'multi-tembusan-stg',
      documentNumber: 'PMPI-STG-20261216-903',
      schemaVersion: 3,
      category: 'surat-teguran',
      status: 'submitted-locally',
      requestDate: '2026-12-16',
      issueCity: 'Jakarta',
      ccList: multiCc,
      createdAt: '2026-12-16T08:00:00.000Z',
      updatedAt: '2026-12-16T08:00:00.000Z',
      employee: {
        fullName: 'Deni Saputra',
        employeeNumber: 'PMPI-088',
        position: 'Staff Gudang',
        department: 'Logistik',
      },
      details: {
        typeCode: 'SURAT_TEGURAN',
        letterNumber: '903/ST/HRGA.PMPI/16.12/2026',
        incidentDate: '2026-12-15',
        violationSummary: 'Terlambat hadir kerja tanpa konfirmasi kepada atasan.',
        directSupervisor: 'Kepala Gudang',
        confirmationDeadline: '1x48 jam dari tanggal terbit surat',
      },
    },
    categoryCatalog: getCatalogItem('surat-teguran'),
    companyName,
    subtypeLabel: 'Surat Teguran (Bertempo)',
    workWeekSummary: 'Senin - Sabtu',
  });
  assertVerticalMultiTembusan(await extractPdfTextBoxes(stgMultiPdf.bytes), 'surat-teguran', 20);
});

test('membangun PDF Surat Peringatan HRGA (SP 1/SP 2/SP 3) persis seperti format referensi PMPI dan mendukung penyesuaian penuh', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';
  const sp2Pdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'sp-hrga-ref-1',
      documentNumber: 'PMPI-SPH-20261126-034',
      schemaVersion: 3,
      category: 'surat-peringatan-hrga',
      status: 'submitted-locally',
      requestDate: '2026-11-26',
      issueCity: 'Jakarta',
      ccList: 'Atasan terkait',
      createdAt: '2026-11-26T08:00:00.000Z',
      updatedAt: '2026-11-26T08:00:00.000Z',
      employee: {
        fullName: 'Chandra Liauw',
        employeeNumber: '151230003',
        position: 'Sales Executive',
        department: 'Sales & Marketing',
      },
      details: {
        typeCode: 'SP_2',
        letterNumber: '034/SP/HGA.PMPI/26.11/2026',
        recipientNameOverride: 'CHANDRA LIAUW',
        recipientNik: '151230003',
        recipientSection: 'SALES & MARKETING',
        chronology:
          'Ybs tidak melakukan target kunjungan toko yang ditentukan oleh perusahaan, yaitu kunjungan 15 toko setiap harinya.',
        violationBasis: 'ketidakcapaian target kunjungan toko per harinya',
        rulePreset: 'PP_26_1U',
        ruleReference: 'Pasal 26 ayat 1U',
        ruleQuote:
          'Tidak mencapai atau tidak memenuhi kinerja yang ditetapkan oleh Perusahaan setelah pelaksanaan evaluasi dan tidak ada perbaikan.',
        validityPeriod: '6 (enam) bulan',
        issuerName: 'Sakiya Tiratana',
        issuerTitle: 'Sales Manager',
      },
    },
    categoryCatalog: getCatalogItem('surat-peringatan-hrga'),
    companyName,
    subtypeLabel: 'Surat Peringatan Kedua (SP 2)',
    workWeekSummary: 'Senin - Sabtu',
  });

  assert.equal(sp2Pdf.pageCount, 1);
  assert.equal(sp2Pdf.filename, 'Surat-Peringatan-SP-2-Chandra-Liauw-26-11-2026.pdf');

  const sp2Boxes = await extractPdfTextBoxes(sp2Pdf.bytes);
  const fullText = sp2Boxes.map((b) => b.str).join(' ').replace(/\s+/g, ' ');
  assert.match(fullText, /S\s*U\s*R\s*A\s*T\s+P\s*E\s*R\s*I\s*N\s*G\s*A\s*T\s*A\s*N/);
  assert.ok(fullText.includes('No. 034/SP/HGA.PMPI/26.11/2026'));
  assert.ok(fullText.includes('Kepada Yth,'));
  assert.ok(fullText.includes('CHANDRA LIAUW'));
  assert.ok(fullText.includes('151230003'));
  assert.ok(fullText.includes('SALES & MARKETING'));
  assert.ok(fullText.includes('Surat Peringatan Kedua (SP 2)'));
  assert.ok(fullText.includes('Peraturan Perusahaan Pasal 26 ayat 1U'));
  assert.ok(fullText.includes('6 (enam) bulan'));
  assert.ok(fullText.includes('Jakarta, 26 November 2026'));
  assert.ok(fullText.includes('Penerima SP'));
  assert.ok(fullText.includes('Dibuat oleh,'));
  assert.ok(fullText.includes('Tembusan'));
  assert.ok(fullText.includes('Atasan terkait'));
  assert.ok(fullText.includes('Chandra Liauw'));
  assert.ok(fullText.includes('Sakiya Tiratana'));
  assert.ok(fullText.includes('Sales Manager'));

  // Verify 3 columns share same header row baseline & tembusan sits at right
  const penerimaHeader = sp2Boxes.find((b) => b.str.includes('Penerima SP'));
  const dibuatHeader = sp2Boxes.find((b) => b.str.includes('Dibuat oleh,'));
  const tembusanHeader = sp2Boxes.find((b) => b.str.includes('Tembusan'));
  assert.ok(penerimaHeader);
  assert.ok(dibuatHeader);
  assert.ok(tembusanHeader);
  assert.ok(Math.abs(penerimaHeader.yMm - dibuatHeader.yMm) < 2);
  assert.ok(Math.abs(penerimaHeader.yMm - tembusanHeader.yMm) < 2);
  assert.ok(dibuatHeader.xMm > penerimaHeader.xMm);
  assert.ok(tembusanHeader.xMm > dibuatHeader.xMm);

  // Verify custom edits (custom SP prose label, custom validity, italicized chronology)
  const spCustomPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'sp-hrga-custom-2',
      documentNumber: 'PMPI-SPH-20261204-036',
      schemaVersion: 3,
      category: 'surat-peringatan-hrga',
      status: 'submitted-locally',
      requestDate: '2026-12-04',
      issueCity: 'Bekasi',
      ccList: 'Atasan terkait\nHRGA Departemen',
      createdAt: '2026-12-04T08:00:00.000Z',
      updatedAt: '2026-12-04T08:00:00.000Z',
      employee: {
        fullName: 'Yenni Kurniawati Rusli',
        employeeNumber: '151250009',
        position: 'AR Staff',
        department: 'Finance',
      },
      details: {
        typeCode: 'SP_1',
        letterNumber: '036/SP/HGA.PMPI/04.12/2026',
        chronology:
          'Ybs terlewat melakukan penagihan nota serta tidak konfirmasi ke *customer*.',
        violationBasis: 'kelalaian dalam menjalankan pekerjaannya',
        rulePreset: 'PP_26_1O',
        ruleReference: 'Pasal 26 ayat 1O',
        ruleQuote:
          'Ceroboh melakukan pekerjaan yang dapat menimbulkan kecelakaan kerja / bahaya bagi dirinya sendiri atau orang lain atau merugikan Perusahaan.',
        validityPeriod: '3 (tiga) bulan',
        issuerName: 'Ery Rachmawati',
        issuerTitle: 'FAT Manager',
      },
    },
    categoryCatalog: getCatalogItem('surat-peringatan-hrga'),
    companyName,
    subtypeLabel: 'Surat Peringatan Satu (SP 1)',
    workWeekSummary: 'Senin - Sabtu',
  });

  assert.equal(spCustomPdf.pageCount, 1);
  const spCustomText = (await extractPdfTextBoxes(spCustomPdf.bytes))
    .map((b) => b.str)
    .join(' ')
    .replace(/\s+/g, ' ');
  assert.ok(spCustomText.includes('036/SP/HGA.PMPI/04.12/2026'));
  assert.ok(spCustomText.includes('YENNI KURNIAWATI RUSLI'));
  assert.ok(spCustomText.includes('FINANCE'));
  assert.ok(spCustomText.includes('3 (tiga) bulan'));
  assert.ok(spCustomText.includes('Bekasi, 04 Desember 2026'));
  assert.ok(spCustomText.includes('Ery Rachmawati'));
  assert.ok(spCustomText.includes('FAT Manager'));
  assert.ok(spCustomText.includes('HRGA Departemen'));
});

test('abbreviates Finance, Accounting & Tax to F.A.T in rendered PDF documents without changing source data', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';
  const spFatPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'sp-hrga-fat-abbrev',
      documentNumber: 'PMPI-SPH-20261216-041',
      schemaVersion: 3,
      category: 'surat-peringatan-hrga',
      status: 'submitted-locally',
      requestDate: '2026-12-16',
      issueCity: 'Bekasi',
      ccList: 'Finance, Accounting & Tax\nHRGA Departemen',
      createdAt: '2026-12-16T08:00:00.000Z',
      updatedAt: '2026-12-16T08:00:00.000Z',
      employee: {
        fullName: 'Jeremy Khoe',
        employeeNumber: '151260026',
        position: 'Accounting Staff',
        department: 'Finance, Accounting & Tax',
      },
      details: {
        typeCode: 'SP_1',
        letterNumber: '041/SP/HGA.PMPI/16.12/2026',
        chronology: 'Ybs belum menyerahkan laporan rekonsiliasi tepat waktu.',
        violationBasis: 'kelalaian dalam menjalankan pekerjaannya',
        rulePreset: 'PP_26_1O',
        ruleReference: 'Pasal 26 ayat 1O',
        ruleQuote: 'Ceroboh melakukan pekerjaan yang merugikan Perusahaan.',
        validityPeriod: '3 (tiga) bulan',
        issuerName: 'Ery Rachmawati',
        issuerTitle: 'Finance, Accounting & Tax Manager',
      },
    },
    categoryCatalog: getCatalogItem('surat-peringatan-hrga'),
    companyName,
    subtypeLabel: 'Surat Peringatan Satu (SP 1)',
    workWeekSummary: 'Senin - Sabtu',
  });

  const spFatText = (await extractPdfTextBoxes(spFatPdf.bytes))
    .map((b) => b.str)
    .join(' ')
    .replace(/\s+/g, ' ');
  assert.ok(spFatText.includes('F.A.T'));
  assert.ok(spFatText.includes('F.A.T Manager'));
  assert.equal(/finance,\s*accounting/i.test(spFatText), false);

  const cutiFatPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'cuti-fat-abbrev',
      documentNumber: 'PMPI-CUTI-20261216-009',
      schemaVersion: 3,
      category: 'permohonan-cuti',
      status: 'submitted-locally',
      requestDate: '2026-12-16',
      issueCity: 'Bekasi',
      createdAt: '2026-12-16T08:00:00.000Z',
      updatedAt: '2026-12-16T08:00:00.000Z',
      employee: {
        fullName: 'Ery Rachmawati',
        employeeNumber: '151240003',
        position: 'Finance, Accounting & Tax Manager',
        department: 'Finance, Accounting & Tax',
      },
      details: {
        typeCode: 'cuti-tahunan',
        startDate: '2026-12-21',
        endDate: '2026-12-22',
        workingDays: 2,
        reason: 'Keperluan keluarga',
        contactDuringAbsence: '085602510058',
        handoverTo: 'Olivia',
        handoverNotes: 'Admin Finance Accounting Tax',
      },
    },
    categoryCatalog: getCatalogItem('permohonan-cuti'),
    companyName,
    subtypeLabel: 'Cuti Tahunan',
    workWeekSummary: 'Senin - Sabtu',
  });

  const cutiFatText = (await extractPdfTextBoxes(cutiFatPdf.bytes))
    .map((b) => b.str)
    .join(' ')
    .replace(/\s+/g, ' ');
  assert.ok(cutiFatText.includes('Ery Rachmawati'));
  assert.ok(cutiFatText.includes('F.A.T'));
  assert.ok(cutiFatText.includes('F.A.T Manager'));
  assert.equal(/finance,?\s*accounting/i.test(cutiFatText), false);
});

test('resolves Tax Staff direct supervisor and optional approver signatures to F.A.T Manager (Ery Rachmawati) in PDFs', async () => {
  const { resolveDefaultSupervisorPosition } = await import(
    '../features/documents/document-signature-config'
  );
  assert.equal(
    resolveDefaultSupervisorPosition('Tax Staff'),
    'Finance, Accounting & Tax Manager',
  );

  const companyName = 'PT Putra Mandiri Perkasa Indonesia';
  const deysiEmployee = {
    fullName: 'Deysi Fahrasandi',
    employeeNumber: '151250023',
    position: 'Tax Staff',
    department: 'Finance, Accounting & Tax',
  };

  const dispensasiSlots = getDocumentSignatureSlots({
    id: 'disp-tax-1',
    documentNumber: 'PMPI-DSP-20261217-001',
    schemaVersion: 3,
    category: 'dispensasi-karyawan',
    status: 'submitted-locally',
    requestDate: '2026-12-17',
    createdAt: '2026-12-17T08:00:00.000Z',
    updatedAt: '2026-12-17T08:00:00.000Z',
    employee: deysiEmployee,
    details: {
      typeCode: 'DISPENSASI_PULANG_CEPAT',
      date: '2026-12-17',
      actualOutTime: '15:00',
      reason: 'Keperluan pribadi.',
    },
  });
  assert.equal(dispensasiSlots[1]?.roleLabel, 'Menyetujui, Finance, Accounting & Tax Manager');
  assert.equal(dispensasiSlots[1]?.signerName, 'Ery Rachmawati');
  assert.equal(dispensasiSlots[2]?.roleLabel, 'Mengetahui, HRGA SPV');
  assert.equal(dispensasiSlots[2]?.signerName, 'Maria Dini Prasetio');

  const cutiTaxPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'cuti-tax-1',
      documentNumber: 'PMPI-CUTI-20261217-001',
      schemaVersion: 3,
      category: 'permohonan-cuti',
      status: 'submitted-locally',
      requestDate: '2026-12-17',
      createdAt: '2026-12-17T08:00:00.000Z',
      updatedAt: '2026-12-17T08:00:00.000Z',
      employee: deysiEmployee,
      details: {
        typeCode: 'CUTI_TAHUNAN',
        startDate: '2026-12-21',
        endDate: '2026-12-22',
        workingDays: 2,
        reason: 'Keperluan keluarga.',
      },
    },
    categoryCatalog: getCatalogItem('permohonan-cuti'),
    companyName,
    subtypeLabel: 'Cuti Tahunan',
    workWeekSummary: 'Senin - Sabtu',
    supervisorName: 'Ery Rachmawati',
  });
  const cutiTaxText = await extractPdfText(cutiTaxPdf.bytes);
  assert.equal(cutiTaxText.includes('F.A.T Manager'), true);
  assert.equal(cutiTaxText.includes('Ery Rachmawati'), true);
  assert.equal(cutiTaxText.includes('Tax SPV'), false);

  const teguranTaxPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'stg-tax-1',
      documentNumber: 'PMPI-STG-20261217-001',
      schemaVersion: 3,
      category: 'surat-teguran',
      status: 'submitted-locally',
      requestDate: '2026-12-17',
      createdAt: '2026-12-17T08:00:00.000Z',
      updatedAt: '2026-12-17T08:00:00.000Z',
      employee: deysiEmployee,
      signatureConfig: {
        includeApproverSignature: true,
      },
      details: {
        typeCode: 'SURAT_TEGURAN',
        letterNumber: '045/ST/HRGA.PMPI/17.12/2026',
        incidentDate: '2026-12-16',
        violationSummary: 'Keterlambatan pengiriman laporan pajak bulanan.',
      },
    },
    categoryCatalog: getCatalogItem('surat-teguran'),
    companyName,
    subtypeLabel: 'Surat Teguran (Bertempo)',
    workWeekSummary: 'Senin - Sabtu',
    supervisorName: 'Ery Rachmawati',
  });
  const teguranTaxText = await extractPdfText(teguranTaxPdf.bytes);
  assert.equal(teguranTaxText.includes('F.A.T Manager'), true);
  assert.equal(teguranTaxText.includes('Ery Rachmawati'), true);
  assert.equal(teguranTaxText.includes('Tax SPV'), false);
});

async function extractPdfSignatureBordersInBand(
  bytes: Uint8Array,
  pageNumber: number,
  minYMm: number,
  maxYMm: number,
): Promise<{ rects: number; verticalLines: number }> {
  const PT_TO_MM = 25.4 / 72;
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
  try {
    const page = await doc.getPage(pageNumber);
    const opList = await page.getOperatorList();
    let rects = 0;
    let verticalLines = 0;

    const inspectPath = (ops: number[], coords: number[]) => {
      let cIdx = 0;
      let curX = 0;
      let curY = 0;
      for (const op of ops) {
        if (op === pdfjs.OPS.moveTo) {
          curX = coords[cIdx++] * PT_TO_MM;
          curY = coords[cIdx++] * PT_TO_MM;
        } else if (op === pdfjs.OPS.lineTo) {
          const nx = coords[cIdx++] * PT_TO_MM;
          const ny = coords[cIdx++] * PT_TO_MM;
          const dx = Math.abs(nx - curX);
          const dy = Math.abs(ny - curY);
          const bandY = (curY + ny) / 2;
          if (dx < 0.6 && dy > 8 && bandY >= minYMm && bandY <= maxYMm) {
            verticalLines++;
          }
          curX = nx;
          curY = ny;
        } else if (op === pdfjs.OPS.rectangle) {
          cIdx++; // x
          const ry = coords[cIdx++] * PT_TO_MM;
          const rw = coords[cIdx++] * PT_TO_MM;
          const rh = Math.abs(coords[cIdx++] * PT_TO_MM);
          if (rw > 20 && rh > 8 && ry + rh >= minYMm && ry <= maxYMm) {
            rects++;
          }
        } else if (op === pdfjs.OPS.curveTo) {
          cIdx += 6;
        } else if (op === pdfjs.OPS.curveTo2 || op === pdfjs.OPS.curveTo3) {
          cIdx += 4;
        }
      }
    };

    for (let i = 0; i < opList.fnArray.length; i++) {
      const fn = opList.fnArray[i];
      const args = opList.argsArray[i];
      if (fn === pdfjs.OPS.constructPath && Array.isArray(args)) {
        const subOps = Array.isArray(args[0]) ? (args[0] as number[]) : [];
        const coords = args[1] ? Array.from(args[1] as ArrayLike<number>) : [];
        inspectPath(subOps, coords);
      } else if (fn === pdfjs.OPS.rectangle && Array.isArray(args) && args.length >= 4) {
        const ry = Number(args[1]) * PT_TO_MM;
        const rw = Number(args[2]) * PT_TO_MM;
        const rh = Math.abs(Number(args[3]) * PT_TO_MM);
        if (rw > 20 && rh > 8 && ry + rh >= minYMm && ry <= maxYMm) {
          rects++;
        }
      }
    }

    return { rects, verticalLines };
  } finally {
    await doc.cleanup();
  }
}

test('Semua dokumen 2 TTD (Umum & HRGA) membagi 2 kolom kiri-kanan tanpa border dan rata tengah horizontal di tiap kolom', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';
  const expectCentered = (
    boxes: Awaited<ReturnType<typeof extractPdfTextBoxes>>,
    needle: string,
    expectedCenterX: number,
    docLabel: string,
    pageFilter?: number,
    toleranceMm = 3.0,
  ) => {
    const matches = boxes.filter(
      (b) => (pageFilter == null || b.page === pageFilter) && b.str.includes(needle),
    );
    assert.ok(matches.length > 0, `${docLabel}: teks "${needle}" harus ditemukan`);
    const target = matches[matches.length - 1];
    const center = (target.xMm + target.endXMm) / 2;
    assert.ok(
      Math.abs(center - expectedCenterX) <= toleranceMm,
      `${docLabel}: "${needle}" harus center di ~${expectedCenterX.toFixed(1)}mm (aktual ${center.toFixed(1)}mm)`,
    );
    return target;
  };

  // 1. Dokumen Umum: Izin Tidak Masuk Kerja (2 TTD, margin 40..180 => center 75 & 145)
  const itmkTwoPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'two-col-itmk',
      documentNumber: 'PMPI-ITMK-20261217-101',
      schemaVersion: 3,
      category: 'izin-tidak-masuk-kerja',
      status: 'submitted-locally',
      requestDate: '2026-12-17',
      issueCity: 'Bekasi',
      createdAt: '2026-12-17T08:00:00.000Z',
      updatedAt: '2026-12-17T08:00:00.000Z',
      employee: {
        fullName: 'Budi Santoso',
        employeeNumber: 'PMPI-010',
        position: 'Staff Operasional',
        department: 'Operasional',
      },
      details: {
        typeCode: 'IZIN_TIDAK_MASUK_MANUAL',
        date: '2026-12-21',
        reason: 'Acara keluarga.',
      },
    },
    categoryCatalog: getCatalogItem('izin-tidak-masuk-kerja'),
    companyName,
    subtypeLabel: 'Alasan Manual (Isi Sendiri)',
    workWeekSummary: 'Senin - Sabtu',
    supervisorName: 'Hendra Gunawan',
    supervisorPosition: 'Operations Manager',
  });
  const itmkBoxes = await extractPdfTextBoxes(itmkTwoPdf.bytes);
  expectCentered(itmkBoxes, 'Persetujuan', (8 + 135) / 2, 'izin-tidak-masuk-kerja', 1);
  assert.ok(itmkBoxes.some((b) => b.str.includes('Budi Santoso')));
  assert.ok(itmkBoxes.some((b) => b.str.includes('Hendra Gunawan')));

  // 2. Dokumen Umum: Pengajuan Tali Asih (sebelumnya memakai kotak border untuk 2 TTD, kini tanpa border & center 75 / 145)
  const taliAsihPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'two-col-tali-asih',
      documentNumber: 'PMPI-TA-20261217-102',
      schemaVersion: 3,
      category: 'pengajuan-tali-asih',
      status: 'submitted-locally',
      requestDate: '2026-12-17',
      issueCity: 'Bekasi',
      createdAt: '2026-12-17T08:00:00.000Z',
      updatedAt: '2026-12-17T08:00:00.000Z',
      employee: {
        fullName: 'Siti Aminah',
        employeeNumber: 'PMPI-025',
        position: 'Admin Gudang',
        department: 'Logistik',
      },
      signatureConfig: {
        includeApproverSignature: true,
        approverLabel: 'Menyetujui,',
        approverTitle: 'Director',
        approverName: 'Andi Wijaya',
      },
      details: {
        typeCode: 'TALI_ASIH_PERNIKAHAN',
        eventDate: '2026-12-10',
        recipientRelation: 'Karyawan Bersangkutan',
        requestedAmount: '1000000',
        reason: 'Pengajuan tali asih pernikahan karyawan.',
      },
    },
    categoryCatalog: getCatalogItem('pengajuan-tali-asih'),
    companyName,
    subtypeLabel: 'Tali Asih Pernikahan',
    workWeekSummary: 'Senin - Sabtu',
  });
  const taBoxes = await extractPdfTextBoxes(taliAsihPdf.bytes);
  expectCentered(taBoxes, 'Dibuat oleh,', 75, 'pengajuan-tali-asih', 1);
  expectCentered(taBoxes, 'HRGA Manager', 75, 'pengajuan-tali-asih', 1);
  const taRightName = expectCentered(taBoxes, 'Andi Wijaya', 145, 'pengajuan-tali-asih', 1);
  expectCentered(taBoxes, 'Director', 145, 'pengajuan-tali-asih', 1);
  const taBorders = await extractPdfSignatureBordersInBand(
    taliAsihPdf.bytes,
    1,
    taRightName.yMm - 5,
    taRightName.yMm + 28,
  );
  assert.deepEqual(taBorders, { rects: 0, verticalLines: 0 });

  // 3. Dokumen HRGA Bilateral: Surat PKWT (margin 22..188 => center 63.5 & 146.5)
  const pkwtTwoPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'two-col-pkwt',
      documentNumber: 'PMPI-PKWT-20261217-103',
      schemaVersion: 3,
      category: 'surat-pkwt',
      status: 'submitted-locally',
      requestDate: '2026-12-17',
      createdAt: '2026-12-17T08:00:00.000Z',
      updatedAt: '2026-12-17T08:00:00.000Z',
      employee: {
        fullName: 'Kevin Pebie Ali',
        employeeNumber: 'PMPI-099',
        position: 'IT Staff',
        department: 'IT',
      },
      details: {
        typeCode: 'PKWT_BARU',
        contractNumber: '103/HRD-PKWT/PMPI/XII/2026',
        startDate: '2026-12-01',
        endDate: '2027-05-31',
        representativeName: 'Maria Dini Prasetio',
        representativeTitle: 'HRGA SPV',
      },
    },
    categoryCatalog: getCatalogItem('surat-pkwt'),
    companyName,
    subtypeLabel: 'PKWT Baru',
    workWeekSummary: 'Senin - Sabtu',
  });
  const pkwtBoxes = await extractPdfTextBoxes(pkwtTwoPdf.bytes);
  const lastPkwtPage = pkwtTwoPdf.pageCount;
  expectCentered(pkwtBoxes, 'PIHAK PERTAMA', 63.5, 'surat-pkwt', lastPkwtPage);
  const pkwtLeftName = expectCentered(pkwtBoxes, 'Maria Dini Prasetio', 63.5, 'surat-pkwt', lastPkwtPage);
  expectCentered(pkwtBoxes, 'PIHAK KEDUA', 146.5, 'surat-pkwt', lastPkwtPage);
  const pkwtRightName = expectCentered(pkwtBoxes, 'Kevin Pebie Ali', 146.5, 'surat-pkwt', lastPkwtPage);
  assert.ok(Math.abs(pkwtLeftName.yMm - pkwtRightName.yMm) < 0.8);
  const pkwtBorders = await extractPdfSignatureBordersInBand(
    pkwtTwoPdf.bytes,
    lastPkwtPage,
    pkwtLeftName.yMm - 5,
    pkwtLeftName.yMm + 28,
  );
  assert.deepEqual(pkwtBorders, { rects: 0, verticalLines: 0 });

  const pkwtNoExtraPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'pkwt-no-extra-or-cc',
      documentNumber: 'PMPI-PKWT-20261217-109',
      schemaVersion: 3,
      category: 'surat-pkwt',
      status: 'submitted-locally',
      requestDate: '2026-12-17',
      ccList: 'Direksi PT PMPI\nArsip HRGA',
      signatureConfig: {
        includeApproverSignature: true,
        approverLabel: 'Menyetujui,',
        approverTitle: 'Direktur',
        approverName: 'Ferry Dwicahya',
        includeAckSignature: true,
        ackLabel: 'Mengetahui,',
        ackTitle: 'HRGA Manager',
        ackName: 'Andi Wijaya',
      },
      createdAt: '2026-12-17T08:00:00.000Z',
      updatedAt: '2026-12-17T08:00:00.000Z',
      employee: {
        fullName: 'Kevin Pebie Ali',
        employeeNumber: 'PMPI-099',
        position: 'IT Staff',
        department: 'IT',
      },
      details: {
        typeCode: 'PKWT_BARU',
        contractNumber: '109/PKWT-PMPI/XII/2026',
        startDate: '2026-12-01',
        endDate: '2027-05-31',
        representativeName: 'Maria Dini Prasetio',
        representativeTitle: 'HRGA SPV',
      },
    },
    categoryCatalog: getCatalogItem('surat-pkwt'),
    companyName,
    subtypeLabel: 'PKWT Baru',
    workWeekSummary: 'Senin - Sabtu',
  });
  const pkwtNoExtraText = (await extractPdfTextBoxes(pkwtNoExtraPdf.bytes))
    .map((b) => b.str)
    .join(' ');
  assert.equal(pkwtNoExtraText.includes('Ferry Dwicahya'), false);
  assert.equal(pkwtNoExtraText.includes('Andi Wijaya'), false);
  assert.equal(/Tembusan/i.test(pkwtNoExtraText), false);

  // 4. Dokumen HRGA Bilateral: PB Kompensasi & Surat PHK (margin 20..190 => center 62.5 & 147.5)
  const pbTwoPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'two-col-pb',
      documentNumber: 'PMPI-PB-20261217-104',
      schemaVersion: 3,
      category: 'pb-kompensasi',
      status: 'submitted-locally',
      requestDate: '2026-12-17',
      createdAt: '2026-12-17T08:00:00.000Z',
      updatedAt: '2026-12-17T08:00:00.000Z',
      employee: {
        fullName: 'Achmad Syaihu',
        employeeNumber: 'PMPI-055',
        position: 'Operator Produksi',
        department: 'Operasional',
      },
      details: {
        typeCode: 'PB_KOMPENSASI_PKWT',
        letterNumber: '015/PB/HRD-PMPI/XII/2026',
        effectiveDate: '2026-12-31',
        compensationAmount: '2500000',
        representativeName: 'Maria Dini Prasetio',
        representativeTitle: 'HRGA SPV',
      },
    },
    categoryCatalog: getCatalogItem('pb-kompensasi'),
    companyName,
    subtypeLabel: 'PB Kompensasi PKWT',
    workWeekSummary: 'Senin - Sabtu',
  });
  const pbBoxes = await extractPdfTextBoxes(pbTwoPdf.bytes);
  expectCentered(pbBoxes, 'Pihak Pertama,', 62.5, 'pb-kompensasi', pbTwoPdf.pageCount);
  const pbLeftName = expectCentered(pbBoxes, 'Maria Dini Prasetio', 62.5, 'pb-kompensasi', pbTwoPdf.pageCount);
  expectCentered(pbBoxes, 'Pihak Kedua,', 147.5, 'pb-kompensasi', pbTwoPdf.pageCount);
  const pbRightName = expectCentered(pbBoxes, 'Achmad Syaihu', 147.5, 'pb-kompensasi', pbTwoPdf.pageCount);
  assert.ok(Math.abs(pbLeftName.yMm - pbRightName.yMm) < 0.8);

  // 5. Surat Teguran 2 TTD (margin 20..190 => center 62.5 & 147.5) vs 1 TTD (tetap kiri)
  const teguranTwoPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'two-col-stg',
      documentNumber: 'PMPI-STG-20261217-105',
      schemaVersion: 3,
      category: 'surat-teguran',
      status: 'submitted-locally',
      requestDate: '2026-12-17',
      issueCity: 'Bekasi',
      createdAt: '2026-12-17T08:00:00.000Z',
      updatedAt: '2026-12-17T08:00:00.000Z',
      employee: {
        fullName: 'Deysi Fahrasandi',
        employeeNumber: '151250023',
        position: 'Tax Staff',
        department: 'Finance, Accounting & Tax',
      },
      signatureConfig: {
        includeApproverSignature: true,
        approverLabel: 'Menyetujui,',
        approverTitle: 'F.A.T Manager',
        approverName: 'Ery Rachmawati',
      },
      details: {
        typeCode: 'SURAT_TEGURAN',
        letterNumber: '105/ST/HRGA.PMPI/17.12/2026',
        incidentDate: '2026-12-16',
        violationSummary: 'Keterlambatan laporan pajak bulanan.',
      },
    },
    categoryCatalog: getCatalogItem('surat-teguran'),
    companyName,
    subtypeLabel: 'Surat Teguran (Bertempo)',
    workWeekSummary: 'Senin - Sabtu',
  });
  const stgTwoBoxes = await extractPdfTextBoxes(teguranTwoPdf.bytes);
  expectCentered(stgTwoBoxes, 'Diterbitkan oleh,', 62.5, 'surat-teguran-2ttd', 1);
  const stgLeftName = expectCentered(stgTwoBoxes, 'Maria Dini Prasetio', 62.5, 'surat-teguran-2ttd', 1);
  expectCentered(stgTwoBoxes, 'Menyetujui,', 147.5, 'surat-teguran-2ttd', 1);
  const stgRightName = expectCentered(stgTwoBoxes, 'Ery Rachmawati', 147.5, 'surat-teguran-2ttd', 1);
  assert.ok(Math.abs(stgLeftName.yMm - stgRightName.yMm) < 0.8);
  const stgBorders = await extractPdfSignatureBordersInBand(
    teguranTwoPdf.bytes,
    1,
    stgLeftName.yMm - 5,
    stgLeftName.yMm + 30,
  );
  assert.deepEqual(stgBorders, { rects: 0, verticalLines: 0 });

  // 6. Surat Umum 2 TTD (margin 20..190 => center 62.5 & 147.5)
  const suTwoPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'two-col-su',
      documentNumber: 'PMPI-UM-20261217-106',
      schemaVersion: 3,
      category: 'surat-umum',
      status: 'submitted-locally',
      requestDate: '2026-12-17',
      issueCity: 'Bekasi',
      createdAt: '2026-12-17T08:00:00.000Z',
      updatedAt: '2026-12-17T08:00:00.000Z',
      employee: {
        fullName: 'Budi Santoso',
        employeeNumber: 'PMPI-010',
        position: 'Staff Operasional',
        department: 'Operasional',
      },
      signatureConfig: {
        includeApproverSignature: false,
        includeAckSignature: true,
        ackLabel: 'Mengetahui,',
        ackTitle: 'Director',
        ackName: 'Andi Wijaya',
      },
      details: {
        typeCode: 'SURAT_UMUM_INTERNAL',
        letterNumber: '106/IN/HGA.PMPI/17.12/2026',
        letterSubject: 'Pemberitahuan Jadwal',
        recipientName: 'Seluruh Karyawan',
        bodyContent: 'Dengan ini diberitahukan jadwal operasional akhir tahun.',
        representativeName: 'Maria Dini Prasetio',
        representativeTitle: 'HRGA SPV',
      },
    },
    categoryCatalog: getCatalogItem('surat-umum'),
    companyName,
    subtypeLabel: 'Surat Umum Internal',
    workWeekSummary: 'Senin - Sabtu',
  });
  const suBoxes = await extractPdfTextBoxes(suTwoPdf.bytes);
  expectCentered(suBoxes, 'Hormat kami,', 62.5, 'surat-umum-2ttd', 1);
  const suLeftName = expectCentered(suBoxes, 'Maria Dini Prasetio', 62.5, 'surat-umum-2ttd', 1);
  expectCentered(suBoxes, 'Mengetahui,', 147.5, 'surat-umum-2ttd', 1);
  const suRightName = expectCentered(suBoxes, 'Andi Wijaya', 147.5, 'surat-umum-2ttd', 1);
  assert.ok(Math.abs(suLeftName.yMm - suRightName.yMm) < 0.8);
});

test('Dispensasi presensi (manual & reguler) menggunakan spasi paragraf 1.5 (6mm), before 0 after 0, dan rata kanan-kiri (justify) hingga margin 180mm', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';
  const manualBlankPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'disp-spacing-manual',
      documentNumber: 'PMPI-DSP-20261217-201',
      schemaVersion: 3,
      category: 'dispensasi-karyawan',
      status: 'submitted-locally',
      requestDate: '2026-12-17',
      createdAt: '2026-12-17T08:00:00.000Z',
      updatedAt: '2026-12-17T08:00:00.000Z',
      employee: {
        fullName: '',
        employeeNumber: '',
        position: '',
        department: '',
      },
      details: {
        typeCode: 'DISPENSASI_MANUAL',
        date: '',
        reason: '',
        blankDocumentDate: true,
      },
    },
    categoryCatalog: getCatalogItem('dispensasi-karyawan'),
    companyName,
    subtypeLabel: 'Versi Manual (Print Kosong — Masuk & Pulang)',
    workWeekSummary: 'Senin - Sabtu',
  });

  const boxes = await extractPdfTextBoxes(manualBlankPdf.bytes);
  const groupLinesByY = (filtered: typeof boxes) => {
    const sorted = [...filtered].sort((a, b) => b.yMm - a.yMm || a.xMm - b.xMm);
    const lines: Array<{ yMm: number; xMm: number; endXMm: number; text: string }> = [];
    for (const box of sorted) {
      const existing = lines.find((line) => Math.abs(line.yMm - box.yMm) < 0.5);
      if (existing) {
        existing.xMm = Math.min(existing.xMm, box.xMm);
        existing.endXMm = Math.max(existing.endXMm, box.endXMm);
        existing.text = `${existing.text} ${box.str}`.trim();
      } else {
        lines.push({
          yMm: box.yMm,
          xMm: box.xMm,
          endXMm: box.endXMm,
          text: box.str,
        });
      }
    }
    return lines;
  };

  const allLines = groupLinesByY(boxes);
  const expectedLabels = [
    'PMPI-HRD-FRM-01-007',
    'Effective Date : 07 Desember 2026',
    'FORM PERMOHONAN DISPENSASI ABSENSI',
    'Nama Karyawan',
    'NIK',
    'Departemen/Divisi',
    'Jabatan',
    'Tanggal Pengajuan',
    'JENIS DISPENSASI',
    'Jam Masuk',
    'Jam Pulang',
    'Keterangan',
    'Dengan mengajukan dispensasi ini',
    'Diajukan oleh,',
    'Mengetahui,',
    'Menyetujui,',
    'Nama Karyawan',
    'Jabatan',
    'Maria Dini Prasetio',
    'HRGA SPV',
    'Dept. Manager',
  ];
  const joined = allLines.map((l) => l.text).join(' | ');
  assert.equal(joined.includes('FORM DISPENSASI ABSENSI KARYAWAN'), false);
  assert.equal(joined.includes('Keterangan/Alasan Pengajuan:'), false);
  assert.equal(joined.includes('Beri tanda centang'), false);
  assert.equal(joined.includes('Lampiran'), false);
  assert.equal(joined.includes('Lupa Melakukan Absensi Masuk/Pulang (ICC)'), false);
  assert.equal(joined.includes('Terlambat Masuk Kerja (LT)'), false);
  assert.equal(joined.includes('Pulang Lebih Awal (LE)'), false);
  for (const label of expectedLabels) {
    assert.ok(joined.includes(label), `Label "${label}" harus ada di PDF dispensasi: ${joined}`);
  }
  const manualJenisLine = allLines.find((l) => l.text.includes('JENIS DISPENSASI'));
  assert.ok(manualJenisLine);
  assert.ok(
    Math.abs((manualJenisLine.xMm + manualJenisLine.endXMm) / 2 - 105) < 1.5,
    `JENIS DISPENSASI pada template manual harus rata tengah (pusat aktual: ${(manualJenisLine.xMm + manualJenisLine.endXMm) / 2}mm)`,
  );
});

test('Form Permohonan Cuti PMPI-HRD-FRM-01-001 merender desain kotak resmi untuk Cuti Tahunan, Izin Dibayar (hk./k.), dan Izin Tidak Dibayar sesuai public/form-permohonan-cuti.pdf', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';
  const employee = {
    fullName: 'Dewi Anggraini',
    employeeNumber: '151260042',
    position: 'Finance Admin',
    department: 'Finance, Accounting & Tax',
  };

  // 1. Izin Dibayar Perusahaan dengan satuan kalender (k.)
  const izinDibayarPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'cuti-izin-dibayar-k',
      documentNumber: 'PMPI-CUTI-20261218-001',
      schemaVersion: 3,
      category: 'permohonan-cuti',
      status: 'submitted-locally',
      requestDate: '2026-12-18',
      issueCity: 'Jakarta',
      createdAt: '2026-12-18T08:00:00.000Z',
      updatedAt: '2026-12-18T08:00:00.000Z',
      employee,
      details: {
        typeCode: 'CUTI_PENTING',
        startDate: '2026-12-20',
        endDate: '2026-12-22',
        workingDays: 2,
        dayUnit: 'k',
        calendarDays: 3,
        reason: 'Pernikahan karyawan sesuai ketentuan perusahaan.',
        leaveEntitlementYear: '2026',
        leaveQuotaDays: '12',
        leaveTakenDays: '4',
        leaveRemainingDays: '8',
        supervisorName: 'Ery Rachmawati',
      },
    },
    categoryCatalog: getCatalogItem('permohonan-cuti'),
    companyName,
    subtypeLabel: 'Izin Dibayar Perusahaan',
    workWeekSummary: 'Senin - Sabtu',
  });
  const text1 = await extractPdfText(izinDibayarPdf.bytes);
  assert.equal(text1.includes('FORM'), true);
  assert.equal(text1.includes('PERMOHONAN CUTI DAN IZIN'), true);
  assert.equal(text1.includes('TIDAK MASUK KERJA'), true);
  assert.equal(text1.includes('Dept./ Bagian : F.A.T'), true);
  assert.equal(text1.includes('03 ( tiga ) k.'), true);
  assert.equal(text1.includes('dari tgl 20 Desember 2026 s/d tgl. 22 Desember 2026'), true);
  assert.equal(text1.includes('Generate by sistem Jpayroll'), true);
  assert.equal(text1.includes('2026 = 12 hk.'), true);
  assert.equal(text1.includes('2026 = 4 hk.'), true);
  assert.equal(text1.includes('2026 = 8 hk.'), true);
  assert.equal(text1.includes('KETERANGAN'), true);
  assert.equal(text1.includes('* Alasan izin/ cuti :'), true);
  assert.equal(text1.includes('Persetujuan'), true);
  assert.equal(text1.includes('(Dewi Anggraini)'), true);
  assert.equal(text1.includes('(Ery Rachmawati)'), true);
  assert.equal(text1.includes('PMPI-HRD-FRM-01-001'), true);
  assert.equal(text1.includes('Effective Date: 07 Desember 2025'), true);

  // 2. Izin Tidak Dibayar Perusahaan dengan hk.
  const izinUnpaidPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'cuti-izin-unpaid',
      documentNumber: 'PMPI-CUTI-20261218-002',
      schemaVersion: 3,
      category: 'permohonan-cuti',
      status: 'submitted-locally',
      requestDate: '2026-12-18',
      issueCity: 'Jakarta',
      createdAt: '2026-12-18T08:00:00.000Z',
      updatedAt: '2026-12-18T08:00:00.000Z',
      employee,
      details: {
        typeCode: 'CUTI_KHUSUS',
        startDate: '2026-12-23',
        endDate: '2026-12-24',
        workingDays: 2,
        dayUnit: 'hk',
        calendarDays: 2,
        reason: 'Keperluan mendesak keluarga (cuti di luar tanggungan).',
      },
    },
    categoryCatalog: getCatalogItem('permohonan-cuti'),
    companyName,
    subtypeLabel: 'Izin Tidak Dibayar Perusahaan',
    workWeekSummary: 'Senin - Sabtu',
  });
  const text2 = await extractPdfText(izinUnpaidPdf.bytes);
  assert.equal(text2.includes('02 ( dua ) hk.'), true);
  assert.equal(text2.includes('dari tgl 23 Desember 2026 s/d tgl. 24 Desember 2026'), true);
  assert.equal(text2.includes('(Nama Manager)'), true);

  const boxes2 = await extractPdfTextBoxes(izinUnpaidPdf.bytes);
  const codeBox = boxes2.find((b) => b.str.includes('PMPI-HRD-FRM-01-001'));
  assert.ok(codeBox, 'Kode PMPI-HRD-FRM-01-001 harus muncul di bawah kotak');
  const codeCenterX = (codeBox.xMm + codeBox.endXMm) / 2;
  assert.ok(
    Math.abs(codeCenterX - 105) < 2,
    `PMPI-HRD-FRM-01-001 harus rata tengah halaman (~105mm, aktual ${codeCenterX.toFixed(1)}mm)`,
  );

  // 3. Cuti Tahunan 1 hari -> hanya mengisi baris Cuti Tahunan (AL), TIDAK ikut mengisi Izin dibayar perusahaan
  const cutiTahunanSinglePdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'cuti-tahunan-1-hari',
      documentNumber: 'PMPI-CUTI-20261221-003',
      schemaVersion: 3,
      category: 'permohonan-cuti',
      status: 'submitted-locally',
      requestDate: '2026-12-21',
      issueCity: 'Jakarta',
      createdAt: '2026-12-21T08:00:00.000Z',
      updatedAt: '2026-12-21T08:00:00.000Z',
      employee,
      details: {
        typeCode: 'CUTI_TAHUNAN',
        startDate: '2026-12-21',
        endDate: '2026-12-21',
        workingDays: 1,
        dayUnit: 'hk',
        calendarDays: 1,
        reason: 'Keperluan pribadi.',
        leaveEntitlementYear: '2026',
        leaveQuotaDays: '12',
        leaveTakenDays: '4',
        leaveRemainingDays: '8',
      },
    },
    categoryCatalog: getCatalogItem('permohonan-cuti'),
    companyName,
    subtypeLabel: 'Cuti Tahunan',
    workWeekSummary: 'Senin - Sabtu',
  });
  const text3 = await extractPdfText(cutiTahunanSinglePdf.bytes);
  assert.equal(text3.includes('Jumlah cuti yang diminta : 01 ( satu ) hk.'), true);
  assert.equal(text3.includes('Izin dibayar perusahaan : .. ( ... ) hk./ k.'), true);
  assert.equal(text3.includes('Izin dibayar perusahaan : 01 ( satu ) hk.'), false);
  assert.equal(text3.includes('Pelaksanaan cuti tahunan : 21 Desember 2026'), true);
  assert.equal(text3.includes('Pelaksanaan izin dibayar : dari tgl.'), true);
  assert.equal(text3.includes('Pelaksanaan izin dibayar : 21 Desember 2026'), false);
  assert.equal(text3.includes('dari tgl 21 Desember 2026'), false);
  assert.equal(text3.includes('Pelaksanaan izin tidak dibayar : dari tgl.'), true);

  // 4. Cuti Tahunan non-berurutan (24-25 & 27 Desember 2026) -> 3 hari terpilih tanpa menghitung tanggal 26 & tanpa mengisi izin dibayar
  const cutiNonConsecutivePdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'cuti-tahunan-loncat',
      documentNumber: 'PMPI-CUTI-20261224-004',
      schemaVersion: 3,
      category: 'permohonan-cuti',
      status: 'submitted-locally',
      requestDate: '2026-12-21',
      issueCity: 'Jakarta',
      createdAt: '2026-12-21T08:00:00.000Z',
      updatedAt: '2026-12-21T08:00:00.000Z',
      employee,
      details: {
        typeCode: 'CUTI_TAHUNAN',
        startDate: '2026-12-24',
        endDate: '2026-12-27',
        leaveDates: ['2026-12-24', '2026-12-25', '2026-12-27'],
        workingDays: 2,
        dayUnit: 'hk',
        calendarDays: 3,
        reason: 'Cuti terpisah keperluan keluarga.',
      },
    },
    categoryCatalog: getCatalogItem('permohonan-cuti'),
    companyName,
    subtypeLabel: 'Cuti Tahunan',
    workWeekSummary: 'Senin - Sabtu',
  });
  const text4 = await extractPdfText(cutiNonConsecutivePdf.bytes);
  assert.equal(text4.includes('Jumlah cuti yang diminta : 02 ( dua ) hk.'), true);
  assert.equal(text4.includes('Pelaksanaan cuti tahunan : 24 s/d 25 & 27 Desember 2026'), true);
  assert.equal(text4.includes('Pelaksanaan izin dibayar : dari tgl.'), true);
  assert.equal(text4.includes('Pelaksanaan izin dibayar : 24 s/d 25 & 27 Desember 2026'), false);
  assert.equal(text4.includes('dari tgl 24 Desember 2026'), false);

  // 5. SL005 (Kematian Keluarga Inti, maks 2 hari) menuliskan 3 tanggal (17, 18, 19 Des 2026)
  // -> Jumlah cuti yang diminta = '-', Izin dibayar = 02 hk. (17 s/d 18 Des), Izin tidak dibayar = 01 hk. (19 Des)
  const kematianThreeDaysPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'cuti-sl005-weekend',
      documentNumber: 'PMPI-CUTI-20261228-005',
      schemaVersion: 3,
      category: 'permohonan-cuti',
      status: 'submitted-locally',
      requestDate: '2026-12-28',
      issueCity: 'Jakarta',
      createdAt: '2026-12-28T08:00:00.000Z',
      updatedAt: '2026-12-28T08:00:00.000Z',
      employee,
      details: {
        typeCode: 'CUTI_PENTING',
        absenceCode: 'SL005',
        startDate: '2026-12-17',
        endDate: '2026-12-19',
        leaveDates: ['2026-12-17', '2026-12-18', '2026-12-19'],
        workingDays: 2,
        dayUnit: 'hk',
        calendarDays: 3,
        reason: 'Kematian keluarga inti.',
      },
    },
    categoryCatalog: getCatalogItem('permohonan-cuti'),
    companyName,
    subtypeLabel: 'Izin Dibayar Perusahaan',
    workWeek: [1, 2, 3, 4, 5],
    holidays: [],
    workWeekSummary: 'Senin–Jumat',
  });
  const text5 = await extractPdfText(kematianThreeDaysPdf.bytes);
  assert.equal(text5.includes('Jumlah cuti yang diminta : -'), true);
  assert.equal(text5.includes('Izin dibayar perusahaan : 02 ( dua ) hk.'), true);
  assert.equal(text5.includes('Izin tidak dibayar perusahaan : 01 ( satu ) hk.'), true);
  assert.equal(text5.includes('Pelaksanaan izin dibayar : dari tgl 17 Desember 2026 s/d tgl. 18 Desember 2026'), true);
  assert.equal(text5.includes('Pelaksanaan izin tidak dibayar : 19 Desember 2026'), true);

  // 6. SL005 memilih 5 tanggal (21 s/d 25 Des 2026) -> 21-22 masuk izin dibayar (02 hk.), 23-25 masuk izin tidak dibayar (03 hk.)
  const kematianFiveDaysPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'cuti-sl005-autosplit',
      documentNumber: 'PMPI-CUTI-20261228-006',
      schemaVersion: 3,
      category: 'permohonan-cuti',
      status: 'submitted-locally',
      requestDate: '2026-12-28',
      issueCity: 'Jakarta',
      createdAt: '2026-12-28T08:00:00.000Z',
      updatedAt: '2026-12-28T08:00:00.000Z',
      employee,
      details: {
        typeCode: 'CUTI_PENTING',
        absenceCode: 'SL005',
        startDate: '2026-12-21',
        endDate: '2026-12-25',
        leaveDates: ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'],
        workingDays: 5,
        dayUnit: 'hk',
        calendarDays: 5,
        reason: 'Kematian keluarga inti.',
      },
    },
    categoryCatalog: getCatalogItem('permohonan-cuti'),
    companyName,
    subtypeLabel: 'Izin Dibayar Perusahaan',
    workWeek: [1, 2, 3, 4, 5],
    holidays: [],
    workWeekSummary: 'Senin–Jumat',
  });
  const text6 = await extractPdfText(kematianFiveDaysPdf.bytes);
  assert.equal(text6.includes('Jumlah cuti yang diminta : -'), true);
  assert.equal(text6.includes('Izin dibayar perusahaan : 02 ( dua ) hk.'), true);
  assert.equal(text6.includes('Izin tidak dibayar perusahaan : 03 ( tiga ) hk.'), true);
  assert.equal(text6.includes('Pelaksanaan izin dibayar : dari tgl 21 Desember 2026 s/d tgl. 22 Desember 2026'), true);
  assert.equal(text6.includes('Pelaksanaan izin tidak dibayar : dari tgl 23 Desember 2026 s/d tgl. 25 Desember 2026'), true);
});

test('Aturan posisi TTD (kiri, tengah, kanan) menyelaraskan kota, tanggal, dan tanda tangan secara konsisten di semua dokumen', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';
  const baseEmployee = {
    fullName: 'Budi Santoso',
    employeeNumber: 'PMPI-007',
    position: 'Staff Operasional',
    department: 'Operasional',
  };

  const findLast = (
    boxes: Awaited<ReturnType<typeof extractPdfTextBoxes>>,
    needle: string,
    pageFilter?: number,
  ) => {
    const matches = boxes.filter(
      (b) => (pageFilter == null || b.page === pageFilter) && b.str.includes(needle),
    );
    assert.ok(matches.length > 0, `Teks "${needle}" harus ditemukan`);
    return matches[matches.length - 1];
  };

  // 1. Surat Umum (1 TTD, margin 20..190, center 105): left / center / right
  for (const alignment of ['left', 'center', 'right'] as const) {
    const pdf = generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: `align-umum-${alignment}`,
        documentNumber: `PMPI/UM/${alignment.toUpperCase()}/001`,
        schemaVersion: 3,
        category: 'surat-umum',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        issueCity: 'Jakarta',
        signatureConfig: { signatureAlignment: alignment },
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'SURAT_UMUM_MANUAL',
          letterSubject: 'Pengumuman',
          recipientName: 'Seluruh Karyawan',
          bodyContent: 'Isi pengumuman resmi perusahaan.',
        },
      },
      categoryCatalog: getCatalogItem('surat-umum'),
      companyName,
      subtypeLabel: 'Surat Umum',
      workWeekSummary: 'Senin - Sabtu',
    });
    const boxes = await extractPdfTextBoxes(pdf.bytes);
    const cityBox = findLast(boxes, 'Jakarta, 23 Desember 2026');
    const headerBox = findLast(boxes, 'Hormat kami,');
    if (alignment === 'left') {
      assert.ok(Math.abs(cityBox.xMm - 20) < 2.5, `surat-umum left city x=${cityBox.xMm}`);
      assert.ok(Math.abs(headerBox.xMm - 20) < 2.5, `surat-umum left header x=${headerBox.xMm}`);
    } else if (alignment === 'center') {
      const cityCenter = (cityBox.xMm + cityBox.endXMm) / 2;
      const headerCenter = (headerBox.xMm + headerBox.endXMm) / 2;
      assert.ok(Math.abs(cityCenter - 105) < 2.5, `surat-umum center city c=${cityCenter}`);
      assert.ok(Math.abs(headerCenter - 105) < 2.5, `surat-umum center header c=${headerCenter}`);
    } else {
      assert.ok(Math.abs(cityBox.endXMm - 190) < 2.5, `surat-umum right city end=${cityBox.endXMm}`);
      assert.ok(Math.abs(headerBox.endXMm - 190) < 2.5, `surat-umum right header end=${headerBox.endXMm}`);
    }
  }

  // 2. Izin Tidak Masuk Kerja (2 TTD, margin 40..180, center 110): right & left
  for (const alignment of ['left', 'right'] as const) {
    const pdf = generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: `align-itmk-${alignment}`,
        documentNumber: `PMPI/ITMK/${alignment.toUpperCase()}/002`,
        schemaVersion: 3,
        category: 'izin-tidak-masuk-kerja',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        issueCity: 'Bekasi',
        signatureConfig: { signatureAlignment: alignment },
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'IZIN_TIDAK_MASUK_MANUAL',
          date: '2026-12-24',
          reason: 'Keperluan keluarga.',
        },
      },
      categoryCatalog: getCatalogItem('izin-tidak-masuk-kerja'),
      companyName,
      subtypeLabel: 'Alasan Manual',
      workWeekSummary: 'Senin - Sabtu',
      supervisorName: 'Hendra Gunawan',
      supervisorPosition: 'Operations Manager',
    });
    const boxes = await extractPdfTextBoxes(pdf.bytes);
    const cityBox = findLast(boxes, 'Bekasi, 23 Desember 2026');
    const empBox = findLast(boxes, '(Budi Santoso)');
    const mgrBox = findLast(boxes, '(Hendra Gunawan)');
    if (alignment === 'left') {
      assert.ok(Math.abs(cityBox.xMm - 30) < 2.5, `itmk left city x=${cityBox.xMm}`);
      assert.ok(Math.abs(empBox.xMm - 30) < 2.5, `itmk left emp x=${empBox.xMm}`);
      assert.ok(mgrBox.xMm < 25, `itmk left mgr x=${mgrBox.xMm}`);
    } else {
      assert.ok(Math.abs(cityBox.endXMm - 132) < 2.5, `itmk right city end=${cityBox.endXMm}`);
      assert.ok(Math.abs(empBox.endXMm - 132) < 2.5, `itmk right emp end=${empBox.endXMm}`);
      assert.ok(Math.abs(mgrBox.endXMm - 132) < 2.5, `itmk right mgr end=${mgrBox.endXMm}`);
    }
  }

  // 3. Surat Perintah (3 TTD boxed, margin 40..180): left alignment moves city & columns left
  const sptLeftPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'align-spt-left',
      documentNumber: 'PMPI/SPT/LEFT/003',
      schemaVersion: 3,
      category: 'surat-perintah',
      status: 'submitted-locally',
      requestDate: '2026-12-23',
      issueCity: 'Surabaya',
      signatureConfig: { signatureAlignment: 'left' },
      createdAt: '2026-12-23T08:00:00.000Z',
      updatedAt: '2026-12-23T08:00:00.000Z',
      employee: baseEmployee,
      details: {
        typeCode: 'PERINTAH_TUGAS_LUAR',
        issuerName: 'Hendra Gunawan',
        issuerTitle: 'Ops Lead',
        startDate: '2026-12-24',
        endDate: '2026-12-25',
        workingDays: 2,
        location: 'Sidoarjo',
        reason: 'Kunjungan klien.',
      },
    },
    categoryCatalog: getCatalogItem('surat-perintah'),
    companyName,
    subtypeLabel: 'Perintah Tugas Luar',
    workWeekSummary: 'Senin - Sabtu',
  });
  const sptLeftBoxes = await extractPdfTextBoxes(sptLeftPdf.bytes);
  const sptCity = findLast(sptLeftBoxes, 'Surabaya, 23 Desember 2026');
  const sptHeader = findLast(sptLeftBoxes, 'Pemberi Tugas,');
  assert.ok(Math.abs(sptCity.xMm - 40) < 2.5, `spt left city x=${sptCity.xMm}`);
  assert.ok(Math.abs(sptHeader.xMm - 43) < 2.5, `spt left header x=${sptHeader.xMm}`);

  // 4. Lupa Absen (single signature): right alignment moves Mengetahui Atasan to the right
  const lupaRightPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'align-lupa-right',
      documentNumber: 'PMPI/LA/RIGHT/004',
      schemaVersion: 3,
      category: 'lupa-absen',
      status: 'submitted-locally',
      requestDate: '2026-12-23',
      issueCity: 'Jakarta',
      signatureConfig: { signatureAlignment: 'right' },
      createdAt: '2026-12-23T08:00:00.000Z',
      updatedAt: '2026-12-23T08:00:00.000Z',
      employee: baseEmployee,
      details: {
        typeCode: 'LUPA_ABSEN_MASUK',
        date: '2026-12-23',
        supervisorTitle: 'Operations Manager',
        reason: 'Lupa absen masuk.',
      },
    },
    categoryCatalog: getCatalogItem('lupa-absen'),
    companyName,
    subtypeLabel: 'Lupa Absen Masuk',
    workWeekSummary: 'Senin - Sabtu',
  });
  const lupaRightBoxes = await extractPdfTextBoxes(lupaRightPdf.bytes);
  const lupaHeader = findLast(lupaRightBoxes, 'Mengetahui Atasan');
  assert.ok(
    Math.abs(lupaHeader.endXMm - 199.5) < 2.5,
    `lupa-absen right Mengetahui Atasan end=${lupaHeader.endXMm}`,
  );

  // 5. Surat PKWT (2 TTD tanpa border, margin 22..188, tengah 105): left sejajar kota & rata kanan flush
  for (const alignment of ['left', 'right'] as const) {
    const pkwtAlignPdf = generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: `align-pkwt-${alignment}`,
        documentNumber: `PMPI/PKWT/${alignment.toUpperCase()}/005`,
        schemaVersion: 3,
        category: 'surat-pkwt',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        issueCity: 'Jakarta',
        signatureConfig: { signatureAlignment: alignment },
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: {
          ...baseEmployee,
          fullName: 'Kevin Pebie Ali',
        },
        details: {
          typeCode: 'PKWT_BARU',
          contractNumber: `005/HRD-PKWT/PMPI/XII/2026`,
          startDate: '2026-12-01',
          endDate: '2027-05-31',
          representativeName: 'Maria Dini Prasetio',
          representativeTitle: 'HRGA SPV',
        },
      },
      categoryCatalog: getCatalogItem('surat-pkwt'),
      companyName,
      subtypeLabel: 'PKWT Baru',
      workWeekSummary: 'Senin - Sabtu',
    });
    const pkwtAlignBoxes = await extractPdfTextBoxes(pkwtAlignPdf.bytes);
    const pkwtPage = pkwtAlignPdf.pageCount;
    const pkwtCity = findLast(pkwtAlignBoxes, 'Jakarta', pkwtPage);
    const p1Header = findLast(pkwtAlignBoxes, 'PIHAK PERTAMA', pkwtPage);
    const p1Name = findLast(pkwtAlignBoxes, 'Maria Dini Prasetio', pkwtPage);
    const p1Role = findLast(pkwtAlignBoxes, 'HRGA SPV', pkwtPage);
    const p2Header = findLast(pkwtAlignBoxes, 'PIHAK KEDUA', pkwtPage);
    if (alignment === 'left') {
      assert.ok(Math.abs(p1Header.xMm - pkwtCity.xMm) < 0.8, `pkwt left PIHAK PERTAMA (${p1Header.xMm}) harus sejajar kota (${pkwtCity.xMm})`);
      assert.ok(Math.abs(p1Name.xMm - pkwtCity.xMm) < 0.8, `pkwt left nama (${p1Name.xMm}) harus sejajar kota (${pkwtCity.xMm})`);
      assert.ok(Math.abs(p1Role.xMm - pkwtCity.xMm) < 0.8, `pkwt left jabatan (${p1Role.xMm}) harus sejajar kota (${pkwtCity.xMm})`);
      assert.ok(Math.abs(p2Header.xMm - 105) < 1.2, `pkwt left PIHAK KEDUA (${p2Header.xMm}) harus di tengah kolom 105mm`);
    } else {
      assert.ok(Math.abs(p2Header.endXMm - pkwtCity.endXMm) < 0.8, `pkwt right PIHAK KEDUA end (${p2Header.endXMm}) harus sejajar kota end (${pkwtCity.endXMm})`);
      assert.ok(Math.abs(p1Header.endXMm - 105) < 1.2, `pkwt right PIHAK PERTAMA end (${p1Header.endXMm}) harus di batas kolom tengah 105mm`);
    }
  }
});

test('Semua dokumen dengan TTD memiliki jarak seimbang yang cukup untuk meterai tanpa terlalu tinggi', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';
  const baseEmployee = {
    employeeNumber: 'PMPI-099',
    fullName: 'Budi Santoso',
    position: 'Staff Operasional',
    department: 'Operasional',
    joinDate: '2024-01-10',
  };
  const findLast = (
    boxes: Awaited<ReturnType<typeof extractPdfTextBoxes>>,
    text: string,
  ) => {
    const matches = boxes.filter((b) => b.str.includes(text));
    assert.ok(matches.length > 0, `Teks "${text}" tidak ditemukan di PDF`);
    return matches[matches.length - 1];
  };
  const assertGap = async (
    label: string,
    pdf: ReturnType<typeof generatePdfDocument>,
    headerText: string,
    lowerText: string,
    options?: {
      minDeltaMm?: number;
      maxDeltaMm?: number;
      expectedPageCount?: number;
      forbiddenText?: string;
    },
  ) => {
    if (options?.expectedPageCount !== undefined) {
      assert.equal(
        pdf.pageCount,
        options.expectedPageCount,
        `${label} pageCount=${pdf.pageCount} (expected ${options.expectedPageCount})`,
      );
    }
    const boxes = await extractPdfTextBoxes(pdf.bytes);
    if (options?.forbiddenText) {
      assert.ok(
        !boxes.some((b) => b.str.includes(options.forbiddenText!)),
        `${label} tidak boleh mengandung "${options.forbiddenText}"`,
      );
    }
    const header = findLast(boxes, headerText);
    const lower = findLast(boxes, lowerText);
    assert.equal(header.page, lower.page, `${label}: header & lower harus di halaman sama`);
    const deltaMm = Math.abs(lower.yMm - header.yMm);
    const minDeltaMm = options?.minDeltaMm ?? 25;
    assert.ok(
      deltaMm >= minDeltaMm,
      `${label}: jarak TTD (${deltaMm.toFixed(2)} mm) kurang dari ${minDeltaMm} mm`,
    );
    if (options?.maxDeltaMm !== undefined) {
      assert.ok(
        deltaMm <= options.maxDeltaMm,
        `${label}: jarak TTD (${deltaMm.toFixed(2)} mm) terlalu jauh (> ${options.maxDeltaMm} mm)`,
      );
    }
  };

  // Unit check auto-scaling helper for signature images
  const wideSig = fitSignatureVisualToMeteraiSlot({
    naturalWidth: 2.2,
    naturalHeight: 1,
    maxWidthMm: 80,
  });
  assert.ok(wideSig.heightMm >= 19 && wideSig.heightMm <= 21, `wideSig height=${wideSig.heightMm}`);
  assert.ok(wideSig.widthMm <= 80, `wideSig width=${wideSig.widthMm}`);

  const narrowColSig = fitSignatureVisualToMeteraiSlot({
    naturalWidth: 2.5,
    naturalHeight: 1,
    maxWidthMm: 45,
  });
  assert.ok(Math.abs(narrowColSig.widthMm - 45) < 0.01, `narrowColSig width=${narrowColSig.widthMm}`);
  assert.ok(Math.abs(narrowColSig.heightMm - 18) < 0.01, `narrowColSig height=${narrowColSig.heightMm}`);

  // 1. PB Kompensasi (1 halaman, tanpa Halaman 1 dari 1)
  await assertGap(
    'pb-kompensasi',
    generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: 'm-pbk',
        documentNumber: '001/PB/PMPI/XII/2026',
        schemaVersion: 3,
        category: 'pb-kompensasi',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'PB_KOMPENSASI_PKWT',
          letterNumber: '001/PB/PMPI/XII/2026',
          joinDate: '2025-01-01',
          effectiveDate: '2025-12-31',
          pkwtNumber: '012/PKWT/PMPI/I/2025',
          pkwtDate: '2025-01-01',
          compensationAmount: '5000000',
        },
      },
      categoryCatalog: getCatalogItem('pb-kompensasi'),
      companyName,
      subtypeLabel: 'PB Kompensasi PKWT',
      workWeekSummary: 'Senin - Sabtu',
    }),
    'Pihak Kedua,',
    'Budi Santoso',
    { minDeltaMm: 25, maxDeltaMm: 30, expectedPageCount: 1, forbiddenText: 'Halaman 1 dari 1' },
  );

  // 2. Surat PHK (1 halaman, tanpa Halaman 1 dari 1)
  await assertGap(
    'surat-phk',
    generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: 'm-phk',
        documentNumber: '002/PB-PHK/PMPI/XII/2026',
        schemaVersion: 3,
        category: 'surat-phk',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'PHK_KESEPAKATAN',
          letterNumber: '002/PB-PHK/PMPI/XII/2026',
          effectiveDate: '2026-12-31',
          pkwtNumber: '051/PKWT-PMPI/XII/2025',
          pkwtDate: '2025-12-23',
        },
      },
      categoryCatalog: getCatalogItem('surat-phk'),
      companyName,
      subtypeLabel: 'PHK Efisiensi',
      workWeekSummary: 'Senin - Sabtu',
    }),
    'Pihak Kedua,',
    'Budi Santoso',
    { minDeltaMm: 25, maxDeltaMm: 30, expectedPageCount: 1, forbiddenText: 'Halaman 1 dari 1' },
  );

  // 3. Surat Referensi Kerja (1 halaman)
  await assertGap(
    'surat-referensi',
    generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: 'm-ref',
        documentNumber: '003/REF/PMPI/XII/2026',
        schemaVersion: 3,
        category: 'surat-referensi',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'REFERENSI_PAKLARING',
          letterNumber: '003/REF/PMPI/XII/2026',
          joinDate: '2024-01-10',
          endDate: '2026-12-20',
          reason: 'Mengundurkan diri secara baik-baik.',
          representativeName: 'Hendra Gunawan',
          representativeTitle: 'HRGA Manager',
        },
      },
      categoryCatalog: getCatalogItem('surat-referensi'),
      companyName,
      subtypeLabel: 'Referensi Resign',
      workWeekSummary: 'Senin - Sabtu',
    }),
    companyName,
    'Hendra Gunawan',
    { minDeltaMm: 25, maxDeltaMm: 30, expectedPageCount: 1 },
  );

  // 4. Surat Teguran (single signer image + QR)
  await assertGap(
    'surat-teguran',
    generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: 'm-teguran',
        documentNumber: '004/ST/PMPI/XII/2026',
        schemaVersion: 3,
        category: 'surat-teguran',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'SURAT_TEGURAN',
          letterNumber: '004/ST/PMPI/XII/2026',
          incidentDate: '2026-12-20',
          ruleReference: 'Peraturan Perusahaan Bab IV',
          violationSummary: 'Terlambat hadir lebih dari 30 menit.',
          correctiveExpectation: 'Hadir tepat waktu sesuai jadwal.',
          representativeName: 'Maria Dini Prasetio',
          representativeTitle: 'HRGA SPV',
        },
      },
      categoryCatalog: getCatalogItem('surat-teguran'),
      companyName,
      subtypeLabel: 'Teguran Terlambat Masuk',
      workWeekSummary: 'Senin - Sabtu',
    }),
    'Diterbitkan oleh,',
    'Maria Dini Prasetio',
    { minDeltaMm: 25, maxDeltaMm: 30, expectedPageCount: 1 },
  );

  // 5. Surat Peringatan HRGA (1 halaman)
  await assertGap(
    'surat-peringatan-hrga',
    generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: 'm-sp',
        documentNumber: '005/SP1/PMPI/XII/2026',
        schemaVersion: 3,
        category: 'surat-peringatan-hrga',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'SP_1',
          letterNumber: '005/SP1/PMPI/XII/2026',
          chronology: 'Tidak mengikuti prosedur kerja yang berlaku.',
          violationBasis: 'pelanggaran prosedur kerja',
          ruleReference: 'Peraturan Perusahaan Bab IV',
          issuerName: 'Hendra Gunawan',
          issuerTitle: 'Operations Manager',
        },
      },
      categoryCatalog: getCatalogItem('surat-peringatan-hrga'),
      companyName,
      subtypeLabel: 'SP 1',
      workWeekSummary: 'Senin - Sabtu',
    }),
    'Penerima SP',
    'Budi Santoso',
    { minDeltaMm: 25, maxDeltaMm: 30, expectedPageCount: 1 },
  );

  // 6. Surat Umum
  await assertGap(
    'surat-umum',
    generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: 'm-su',
        documentNumber: '006/SU/PMPI/XII/2026',
        schemaVersion: 3,
        category: 'surat-umum',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'SURAT_UMUM_EKSTERNAL',
          letterNumber: '006/SU/PMPI/XII/2026',
          letterSubject: 'Pemberitahuan Jadwal',
          recipientName: 'Pimpinan Unit Operasional',
          bodyContent: 'Dengan hormat, kami sampaikan informasi jadwal operasional.',
          representativeName: 'Hendra Gunawan',
          representativeTitle: 'HRGA Manager',
        },
      },
      categoryCatalog: getCatalogItem('surat-umum'),
      companyName,
      subtypeLabel: 'Surat Umum',
      workWeekSummary: 'Senin - Sabtu',
    }),
    companyName,
    'Hendra Gunawan',
    { minDeltaMm: 25, maxDeltaMm: 30, expectedPageCount: 1 },
  );

  // 7. Lupa Absen (1 halaman, signature rule above supervisor title)
  await assertGap(
    'lupa-absen',
    generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: 'm-la',
        documentNumber: '007/LA/PMPI/XII/2026',
        schemaVersion: 3,
        category: 'lupa-absen',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'LUPA_ABSEN_MASUK',
          date: '2026-12-23',
          supervisorTitle: 'Operations Manager',
          reason: 'Lupa absen masuk.',
        },
      },
      categoryCatalog: getCatalogItem('lupa-absen'),
      companyName,
      subtypeLabel: 'Lupa Absen Masuk',
      workWeekSummary: 'Senin - Sabtu',
    }),
    'Mengetahui Atasan',
    'Operations Manager',
    { minDeltaMm: 25, maxDeltaMm: 31, expectedPageCount: 1 },
  );

  // 8. Form Permohonan Cuti (1 halaman, both employee & Persetujuan slots)
  const cutiPdf = generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'm-cuti',
      documentNumber: '008/CUTI/PMPI/XII/2026',
      schemaVersion: 3,
      category: 'permohonan-cuti',
      status: 'submitted-locally',
      requestDate: '2026-12-23',
      createdAt: '2026-12-23T08:00:00.000Z',
      updatedAt: '2026-12-23T08:00:00.000Z',
      employee: baseEmployee,
      details: {
        typeCode: 'CUTI_TAHUNAN',
        startDate: '2026-12-28',
        endDate: '2026-12-29',
        workingDays: 2,
        reason: 'Keperluan keluarga.',
      },
    },
    categoryCatalog: getCatalogItem('permohonan-cuti'),
    companyName,
    subtypeLabel: 'Cuti Tahunan',
    workWeekSummary: 'Senin - Sabtu',
    supervisorName: 'Hendra Gunawan',
    supervisorPosition: 'Operations Manager',
  });
  await assertGap('permohonan-cuti employee', cutiPdf, 'Jakarta, 23 Desember 2026', '(Budi Santoso)', {
    minDeltaMm: 25,
    maxDeltaMm: 31,
    expectedPageCount: 1,
  });
  await assertGap('permohonan-cuti persetujuan', cutiPdf, 'Persetujuan', '(Hendra Gunawan)', {
    minDeltaMm: 25,
    maxDeltaMm: 32,
    expectedPageCount: 1,
  });

  // 9. Form Dispensasi Karyawan (1 halaman)
  await assertGap(
    'dispensasi-karyawan',
    generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: 'm-dispen',
        documentNumber: '009/DISP/PMPI/XII/2026',
        schemaVersion: 3,
        category: 'dispensasi-karyawan',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'DISPENSASI_TERLAMBAT_DATANG',
          date: '2026-12-23',
          actualInTime: '09:00',
          reason: 'Kendala perjalanan.',
        },
      },
      categoryCatalog: getCatalogItem('dispensasi-karyawan'),
      companyName,
      subtypeLabel: 'Terlambat Datang',
      workWeekSummary: 'Senin - Sabtu',
    }),
    'Diajukan oleh,',
    'Budi Santoso',
    { minDeltaMm: 25, maxDeltaMm: 30, expectedPageCount: 1 },
  );

  // 10. Surat Perintah (3 TTD boxed)
  await assertGap(
    'surat-perintah-boxed',
    generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: 'm-spt',
        documentNumber: '010/SPT/PMPI/XII/2026',
        schemaVersion: 3,
        category: 'surat-perintah',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'PERINTAH_TUGAS_LUAR',
          issuerName: 'Hendra Gunawan',
          issuerTitle: 'Ops Lead',
          startDate: '2026-12-24',
          endDate: '2026-12-25',
          workingDays: 2,
          location: 'Sidoarjo',
          reason: 'Kunjungan klien.',
        },
      },
      categoryCatalog: getCatalogItem('surat-perintah'),
      companyName,
      subtypeLabel: 'Perintah Tugas Luar',
      workWeekSummary: 'Senin - Sabtu',
    }),
    'Pemberi Tugas,',
    '( Hendra Gunawan )',
    { minDeltaMm: 25, maxDeltaMm: 31, expectedPageCount: 1 },
  );

  // 11. Daily Report
  await assertGap(
    'daily-report',
    generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: 'm-dr',
        documentNumber: '011/DR/PMPI/XII/2026',
        schemaVersion: 3,
        category: 'daily-report',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'DAILY_REPORT_HARIAN',
          reportDate: '2026-12-23',
          entries: [
            {
              code: 'DR-1',
              label: 'Rekap absensi harian',
              status: 'SELESAI',
            },
          ],
        },
      },
      categoryCatalog: getCatalogItem('daily-report'),
      companyName,
      subtypeLabel: 'Daily Report Harian',
      workWeekSummary: 'Senin - Sabtu',
    }),
    'Dilaporkan Oleh (PIC HRD),',
    'Budi Santoso',
    { minDeltaMm: 25, maxDeltaMm: 30, expectedPageCount: 1 },
  );

  // 12. Notulensi
  await assertGap(
    'notulensi',
    generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: 'm-not',
        documentNumber: '012/NOT/PMPI/XII/2026',
        schemaVersion: 3,
        category: 'notulensi',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: baseEmployee,
        details: {
          typeCode: 'NOTULENSI_RAPAT',
          title: 'Koordinasi Akhir Tahun',
          eventDate: '2026-12-23',
          startTime: '09:00',
          endTime: '10:30',
          location: 'Ruang Meeting',
          meetingMedia: 'Tatap Muka',
          participants: [],
          discussionItems: [{ id: 'd1', topic: 'Evaluasi', notes: 'Berjalan lancar.' }],
          actionItems: [],
        },
      },
      categoryCatalog: getCatalogItem('notulensi'),
      companyName,
      subtypeLabel: 'Notulensi Rapat',
      workWeekSummary: 'Senin - Sabtu',
    }),
    'Notulis / Penyusun,',
    'Budi Santoso',
    { minDeltaMm: 25, maxDeltaMm: 30, expectedPageCount: 1 },
  );
});

test('pb-pengakhiran renders 3 pages matching reference layout with Habis Kontrak and Resign clauses', async () => {
  const baseReq = {
    id: 'pbp-test-1',
    documentNumber: '064/PK/HGA.PMPI/21.12/2026',
    schemaVersion: 3 as const,
    category: 'pb-pengakhiran' as const,
    status: 'submitted-locally' as const,
    requestDate: '2026-12-21',
    issueCity: 'Jakarta',
    createdAt: '2026-12-21T08:00:00.000Z',
    updatedAt: '2026-12-21T08:00:00.000Z',
    employee: {
      fullName: 'Surya Hazidin',
      employeeNumber: '3173061207890003',
      position: 'Staff Operasional',
      department: 'Operasional',
    },
  };

  // Habis Kontrak
  const habisRes = await generatePdfDocument({
    kind: 'submission-document',
    request: {
      ...baseReq,
      details: {
        typeCode: 'PB_PENGAKHIRAN_HABIS_KONTRAK',
        letterNumber: '064/PK/HGA.PMPI/21.12/2026',
        effectiveDate: '2026-12-21',
        representativeName: 'Maria Dini Prasetio',
        representativeTitle: 'HRGA SUPERVISOR',
      },
    },
    categoryCatalog: getCatalogItem('pb-pengakhiran'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Habis Kontrak (PKWT Berakhir)',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(habisRes.pageCount, 2);
  const habisPages = await extractPdfPages(habisRes.bytes);
  assert.equal(habisPages.length, 2);
  assert.ok(habisPages[0].includes('PERJANJIAN BERSAMA'));
  assert.ok(habisPages[0].includes('064/PK/HGA.PMPI/21.12/2026'));
  assert.ok(habisPages[0].includes('Tentang Pemutusan Hubungan Kerja'));
  assert.ok(habisPages[0].includes('telah berakhir masa kontrak kerja'));
  assert.ok(habisPages[0].includes('Halaman 1 dari 2'));
  assert.ok(habisPages[1].includes('PASAL 1'));
  assert.ok(habisPages[1].includes('PASAL 4'));
  assert.ok(habisPages[1].includes('Jakarta, 21 Desember 2026'));
  assert.ok(habisPages[1].includes('Maria Dini Prasetio'));
  assert.ok(habisPages[1].includes('Surya Hazidin'));
  assert.ok(habisPages[1].includes('Halaman 2 dari 2'));

  // Resign
  const resignRes = await generatePdfDocument({
    kind: 'submission-document',
    request: {
      ...baseReq,
      id: 'pbp-test-2',
      details: {
        typeCode: 'PB_PENGAKHIRAN_RESIGN',
        letterNumber: '065/PK/HGA.PMPI/21.12/2026',
        effectiveDate: '2026-12-21',
        representativeName: 'Maria Dini Prasetio',
        representativeTitle: 'HRGA SUPERVISOR',
      },
    },
    categoryCatalog: getCatalogItem('pb-pengakhiran'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Pengunduran Diri / Resign',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(resignRes.pageCount, 2);
  const resignPages = await extractPdfPages(resignRes.bytes);
  assert.ok(resignPages[0].includes('mengundurkan diri atas kemauan sendiri'));
  assert.ok(resignPages[1].includes('mengundurkan diri atas kemauan sendiri'));
  assert.ok(!resignPages[0].includes('telah berakhir masa kontrak kerja'));

  // Signature gap on page 2 >= meterai Rp 10.000 and Page 1 & 2 margins = 3 cm (30 mm)
  const p1Boxes = (await extractPdfTextBoxes(habisRes.bytes)).filter((b) => b.page === 1);
  const p1TitleBox = p1Boxes.find((b) => b.str.includes('PERJANJIAN BERSAMA'));
  assert.ok(p1TitleBox, 'Expected title on Page 1');
  const p1TopMm = 297 - p1TitleBox.yMm;
  assert.ok(
    Math.abs(p1TopMm - 30) < 1.5,
    `Expected Page 1 top margin ~30mm (3 cm), got ${p1TopMm.toFixed(2)}mm`,
  );
  const p1BodyLowestY = Math.max(
    ...p1Boxes.filter((b) => 297 - b.yMm < 275).map((b) => 297 - b.yMm),
  );
  assert.ok(
    p1BodyLowestY <= 267,
    `Expected Page 1 lowest body text <= 267mm (>= 30mm bottom margin), got ${p1BodyLowestY.toFixed(2)}mm`,
  );
  const p1Footer = p1Boxes.find((b) => b.str.includes('Halaman'));
  assert.ok(p1Footer && 297 - p1Footer.yMm >= 280, 'Expected Page 1 footer inside bottom margin');

  const p2Boxes = (await extractPdfTextBoxes(habisRes.bytes)).filter((b) => b.page === 2);
  const pasal1Box = p2Boxes.find((b) => b.str === 'PASAL 1');
  assert.ok(pasal1Box, 'Expected PASAL 1 on Page 2');
  const topDistMm = 297 - pasal1Box.yMm;
  assert.ok(
    Math.abs(topDistMm - 30) < 1.5,
    `Expected Page 2 top margin ~30mm (3 cm), got ${topDistMm.toFixed(2)}mm`,
  );
  const p2BodyLowestY = Math.max(
    ...p2Boxes.filter((b) => 297 - b.yMm < 275).map((b) => 297 - b.yMm),
  );
  assert.ok(
    p2BodyLowestY <= 267,
    `Expected Page 2 lowest body text <= 267mm (>= 30mm bottom margin), got ${p2BodyLowestY.toFixed(2)}mm`,
  );
  const p1LabelMatches = p2Boxes.filter((b) => b.str.includes('Pihak Pertama'));
  const p1Label = p1LabelMatches[p1LabelMatches.length - 1];
  const p1Name = p2Boxes.find((b) => b.str.includes('Maria Dini Prasetio'));
  assert.ok(p1Label && p1Name);
  const gapMm = p1Label.yMm - p1Name.yMm;
  assert.ok(
    gapMm >= 25 && gapMm <= 30,
    `Expected PB Pengakhiran balanced signature gap 25-30mm, got ${gapMm.toFixed(2)}mm`,
  );
});

test('risalah-bipartite renders 3 pages with Daftar Hadir and switches Habis Kontrak vs Resign clauses', async () => {
  const baseReq = {
    id: 'rbt-test-1',
    documentNumber: '064/PK/HGA.PMPI/21.12/2026',
    schemaVersion: 3 as const,
    category: 'risalah-bipartite' as const,
    status: 'submitted-locally' as const,
    requestDate: '2026-12-21',
    issueCity: 'Jakarta',
    createdAt: '2026-12-21T08:00:00.000Z',
    updatedAt: '2026-12-21T08:00:00.000Z',
    employee: {
      fullName: 'Surya Hazidin',
      employeeNumber: '3173061207890003',
      position: 'Staff Operasional',
      department: 'Operasional',
    },
  };

  const habisRes = await generatePdfDocument({
    kind: 'submission-document',
    request: {
      ...baseReq,
      details: {
        typeCode: 'BIPARTITE_HABIS_KONTRAK',
        effectiveDate: '2026-12-21',
        meetingTime: '11:00 WIB – selesai',
        meetingPlace: 'PT Putra Mandiri Perkasa Indonesia',
        meetingAgenda: 'Perundingan Bipartit',
        representativeName: 'Maria Dini Prasetio',
        representativeTitle: 'HRGA SUPERVISOR',
      },
    },
    categoryCatalog: getCatalogItem('risalah-bipartite'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Habis Kontrak (PKWT Berakhir)',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(habisRes.pageCount, 3);
  const pages = await extractPdfPages(habisRes.bytes);
  assert.ok(pages[0].includes('RISALAH PERUNDINGAN BIPARTIT'));
  assert.ok(pages[0].includes('SENIN'));
  assert.ok(pages[0].includes('DUA PULUH SATU'));
  assert.ok(pages[0].includes('telah berakhir masa kontrak kerja'));
  assert.ok(pages[1].includes('PENDIRIAN AKHIR PARA PIHAK'));
  assert.ok(pages[2].includes('DAFTAR HADIR'));
  assert.ok(pages[2].includes('MARIA DINI PRASETIO'));
  assert.ok(pages[2].includes('SURYA HAZIDIN'));
  assert.ok(pages[2].includes('PIHAK PERTAMA'));
  assert.ok(pages[2].includes('PIHAK KEDUA'));

  // Resign variant
  const resignRes = await generatePdfDocument({
    kind: 'submission-document',
    request: {
      ...baseReq,
      id: 'rbt-test-2',
      details: {
        typeCode: 'BIPARTITE_RESIGN',
        effectiveDate: '2026-12-21',
        representativeName: 'Maria Dini Prasetio',
        representativeTitle: 'HRGA SUPERVISOR',
      },
    },
    categoryCatalog: getCatalogItem('risalah-bipartite'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Pengunduran Diri / Resign',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(resignRes.pageCount, 3);
  const rPages = await extractPdfPages(resignRes.bytes);
  assert.ok(rPages[0].includes('mengundurkan diri atas kemauan sendiri'));
  assert.ok(rPages[1].includes('mengundurkan diri atas kemauan sendiri'));

  // Verify Page 1 party roster has no "1." prefix on names/dots, aligns centered under headers,
  // places dots ~20mm below headers, and vertically centers names between header and dots
  const allBoxes = await extractPdfTextBoxes(habisRes.bytes);
  const p1Boxes = allBoxes.filter((b) => b.page === 1);
  const mariaBox = p1Boxes.find((b) => b.str.includes('MARIA DINI PRASETIO'));
  const suryaBoxes = p1Boxes.filter((b) => b.str.includes('SURYA HAZIDIN'));
  const ttdHeaders = p1Boxes.filter((b) => b.str.includes('Tanda tangan')).sort((a, b) => a.yMm - b.yMm);
  const dotLines = p1Boxes.filter((b) => b.str.includes('..........')).sort((a, b) => a.yMm - b.yMm);
  assert.equal(ttdHeaders.length, 2, 'Expected 2 Tanda tangan headers on Page 1');
  assert.equal(dotLines.length, 2, 'Expected 2 dotted signature lines on Page 1');
  assert.ok(!dotLines.some((b) => b.str.includes('1.')), 'Expected dotted signature lines without "1." prefix');
  const suryaBox = suryaBoxes.find((b) => ttdHeaders.some((h) => Math.abs(b.yMm - h.yMm) < 18));
  assert.ok(mariaBox && suryaBox, 'Expected party names on Page 1');
  assert.ok(!p1Boxes.some((b) => b.str === '1.' && Math.abs(b.yMm - mariaBox.yMm) < 2), 'Expected no 1. next to MARIA DINI PRASETIO');
  assert.ok(!p1Boxes.some((b) => b.str === '1.' && Math.abs(b.yMm - suryaBox.yMm) < 2), 'Expected no 1. next to SURYA HAZIDIN');
  const partyNames = [mariaBox, suryaBox].sort((a, b) => a.yMm - b.yMm);
  for (let i = 0; i < 2; i += 1) {
    const headerCenter = (ttdHeaders[i].xMm + ttdHeaders[i].endXMm) / 2;
    const dotsCenter = (dotLines[i].xMm + dotLines[i].endXMm) / 2;
    assert.ok(Math.abs(headerCenter - dotsCenter) < 2.5, `Expected dots centered under Tanda tangan (header=${headerCenter.toFixed(1)}, dots=${dotsCenter.toFixed(1)})`);
    const gapY = Math.abs(dotLines[i].yMm - ttdHeaders[i].yMm);
    assert.ok(gapY >= 18 && gapY <= 22, `Expected ~20mm gap between Tanda tangan and dots (got ${gapY.toFixed(1)}mm)`);
    const midY = (ttdHeaders[i].yMm + dotLines[i].yMm) / 2;
    assert.ok(Math.abs(partyNames[i].yMm - midY) < 2.5, `Expected name vertically centered between header and dots (name=${partyNames[i].yMm.toFixed(1)}, mid=${midY.toFixed(1)})`);
  }

  // Verify zig-zag signature markers on page 3 (TANDA TANGAN column starts at x=138mm)
  const p3Boxes = allBoxes.filter((b) => b.page === 3);
  const sig1 = p3Boxes.find((b) => b.str === '1.' && b.xMm > 130);
  const sig2 = p3Boxes.find((b) => b.str === '2.' && b.xMm > 130);
  assert.ok(sig1 && sig2, 'Expected signature markers 1. and 2. inside TANDA TANGAN column');
  assert.ok(sig2.xMm > sig1.xMm + 10, `Expected zig-zag indent (sig2.xMm=${sig2.xMm} > sig1.xMm=${sig1.xMm})`);

  // Verify 3 cm (30 mm) top and bottom margins across Pages 1-3 above page number footer
  for (const pageNum of [1, 2, 3]) {
    const pageBoxes = allBoxes.filter((b) => b.page === pageNum);
    const bodyBoxes = pageBoxes.filter((b) => 297 - b.yMm < 275);
    const topMm = Math.min(...bodyBoxes.map((b) => 297 - b.yMm));
    const lowestBodyMm = Math.max(...bodyBoxes.map((b) => 297 - b.yMm));
    assert.ok(
      Math.abs(topMm - 30) < 1.5,
      `Expected Risalah Page ${pageNum} top margin ~30mm, got ${topMm.toFixed(2)}mm`,
    );
    assert.ok(
      lowestBodyMm <= 267,
      `Expected Risalah Page ${pageNum} bottom margin >= 30mm (maxY=${lowestBodyMm.toFixed(2)}mm)`,
    );
  }
});

test('surat-pengunduran-diri renders cleanly without kop surat and preserves meterai gap', async () => {
  const res = await generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'res-test-1',
      documentNumber: 'PMPI-RES-20261221-001',
      schemaVersion: 3,
      category: 'surat-pengunduran-diri',
      status: 'submitted-locally',
      requestDate: '2026-12-21',
      issueCity: 'Jakarta',
      createdAt: '2026-12-21T08:00:00.000Z',
      updatedAt: '2026-12-21T08:00:00.000Z',
      employee: {
        fullName: 'Surya Hazidin',
        employeeNumber: '123456',
        position: 'Staff Operasional',
        department: 'Operasional',
      },
      details: {
        typeCode: 'RESIGN_ATAS_KEMAUAN_SENDIRI',
        recipientTitle: 'HRGA Department / Pimpinan',
        effectiveDate: '2027-01-21',
        reason: 'melanjutkan studi',
      },
    },
    categoryCatalog: getCatalogItem('surat-pengunduran-diri'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Pengunduran Diri Atas Kemauan Sendiri',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(res.pageCount, 1);
  const pages = await extractPdfPages(res.bytes);
  assert.ok(pages[0].includes('SURAT PENGUNDURAN DIRI'));
  assert.ok(pages[0].includes('Perihal : Surat Pengunduran Diri'));
  assert.ok(pages[0].includes('21 Januari 2027'));
  assert.ok(pages[0].includes('melanjutkan studi'));
  assert.ok(pages[0].includes('Hormat saya,'));
  assert.ok(pages[0].includes('Surya Hazidin'));
  // Ensure NO kop surat address/phone header
  assert.ok(!pages[0].includes('Telp: (021) 65310892'));

  const boxes = (await extractPdfTextBoxes(res.bytes)).filter((b) => b.page === 1);
  const titleBox = boxes.find((b) => b.str === 'SURAT PENGUNDURAN DIRI');
  assert.ok(titleBox, 'Expected centered uppercase title SURAT PENGUNDURAN DIRI');
  const titleCenterX = (titleBox.xMm + titleBox.endXMm) / 2;
  assert.ok(Math.abs(titleCenterX - 105) < 2, `Expected title centered on A4 (got center=${titleCenterX.toFixed(1)}mm)`);
  const topMm = 297 - titleBox.yMm;
  const lowestY = Math.max(...boxes.map((b) => 297 - b.yMm));
  assert.ok(Math.abs(topMm - 30) < 1.5, `Expected 30mm top margin, got ${topMm.toFixed(2)}mm`);
  assert.ok(lowestY <= 267, `Expected >= 30mm bottom margin (maxY=${lowestY.toFixed(2)}mm)`);
  const hormat = boxes.find((b) => b.str.includes('Hormat saya'));
  const signer = boxes.filter((b) => b.str.includes('Surya Hazidin')).at(-1);
  assert.ok(hormat && signer);
  const gapMm = hormat.yMm - signer.yMm;
  assert.ok(
    gapMm >= 25 && gapMm <= 30,
    `Expected resign balanced signature gap 25-30mm, got ${gapMm.toFixed(2)}mm`,
  );
});

test('custom fontFamily applies genuine Times, Cambria, Helvetica, Arial Narrow, or Courier across documents without leaking default state', async () => {
  type TestFont = 'times' | 'cambria' | 'helvetica' | 'sans-narrow' | 'courier';
  const makeRequest = (fontFamily?: TestFont) => ({
    id: `font-test-${fontFamily ?? 'default'}`,
    documentNumber: '064/PK/HGA.PMPI/21.12/2026',
    schemaVersion: 3 as const,
    category: 'pb-pengakhiran' as const,
    status: 'submitted-locally' as const,
    requestDate: '2026-12-21',
    issueCity: 'Jakarta',
    ...(fontFamily ? { fontFamily } : {}),
    createdAt: '2026-12-21T08:00:00.000Z',
    updatedAt: '2026-12-21T08:00:00.000Z',
    employee: {
      fullName: 'Surya Hazidin',
      employeeNumber: '3173061207890003',
      position: 'Staff Operasional',
      department: 'Operasional',
    },
    details: {
      typeCode: 'PB_PENGAKHIRAN_HABIS_KONTRAK' as const,
      letterNumber: '064/PK/HGA.PMPI/21.12/2026',
      effectiveDate: '2026-12-21',
      representativeName: 'Maria Dini Prasetio',
      representativeTitle: 'HRGA SUPERVISOR',
    },
  });

  const expectations: Array<{
    font: TestFont;
    expectedPdfFontPrefix: string;
  }> = [
    { font: 'times', expectedPdfFontPrefix: 'Times' },
    { font: 'cambria', expectedPdfFontPrefix: 'Cambria' },
    { font: 'helvetica', expectedPdfFontPrefix: 'Helvetica' },
    { font: 'sans-narrow', expectedPdfFontPrefix: 'ArialNarrow' },
    { font: 'courier', expectedPdfFontPrefix: 'Courier' },
  ];

  const byteLengths: Record<string, number> = {};
  for (const { font, expectedPdfFontPrefix } of expectations) {
    const res = await generatePdfDocument({
      kind: 'submission-document',
      request: makeRequest(font),
      categoryCatalog: getCatalogItem('pb-pengakhiran'),
      companyName: 'PT Putra Mandiri Perkasa Indonesia',
      subtypeLabel: 'Habis Kontrak (PKWT Berakhir)',
      workWeekSummary: 'Senin - Sabtu',
    });
    byteLengths[font] = res.bytes.byteLength;
    const rawLatin = new TextDecoder('latin1').decode(res.bytes);
    assert.ok(
      rawLatin.includes(expectedPdfFontPrefix),
      `Expected PDF bytes for fontFamily="${font}" to reference ${expectedPdfFontPrefix}`,
    );
  }

  // Standard built-in fonts must not embed Cambria TTF payload
  assert.ok(byteLengths.times < byteLengths.cambria);
  assert.ok(byteLengths.helvetica < byteLengths.cambria);
  assert.ok(byteLengths.courier < byteLengths.cambria);

  // Subsequent default call must revert cleanly back to Times New Roman
  const defaultRes = await generatePdfDocument({
    kind: 'submission-document',
    request: makeRequest(undefined),
    categoryCatalog: getCatalogItem('pb-pengakhiran'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Habis Kontrak (PKWT Berakhir)',
    workWeekSummary: 'Senin - Sabtu',
  });
  const defaultRaw = new TextDecoder('latin1').decode(defaultRes.bytes);
  assert.ok(defaultRaw.includes('Times'), 'Expected default PDF to use Times New Roman font');

  // Table-based document (surat-teguran / permohonan-cuti) also renders cleanly with Helvetica
  const cutiRes = await generatePdfDocument({
    kind: 'submission-document',
    request: {
      id: 'cuti-font-test',
      documentNumber: 'PMPI-CUTI-001',
      schemaVersion: 3,
      category: 'permohonan-cuti',
      status: 'submitted-locally',
      requestDate: '2026-12-21',
      issueCity: 'Jakarta',
      fontFamily: 'helvetica',
      createdAt: '2026-12-21T08:00:00.000Z',
      updatedAt: '2026-12-21T08:00:00.000Z',
      employee: {
        fullName: 'Surya Hazidin',
        employeeNumber: '123456',
        position: 'Staff Operasional',
        department: 'Operasional',
      },
      details: {
        typeCode: 'CUTI_TAHUNAN',
        startDate: '2026-12-22',
        endDate: '2026-12-23',
        workingDays: 2,
        reason: 'Keperluan keluarga',
      },
    },
    categoryCatalog: getCatalogItem('permohonan-cuti'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Cuti Tahunan',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.ok(new TextDecoder('latin1').decode(cutiRes.bytes).includes('Helvetica'));
});

test('Official documents enforce 3 cm (30 mm) top and bottom default margins cleanly above footers', async () => {
  const baseReq = {
    documentNumber: '064/PK/HGA.PMPI/21.12/2026',
    schemaVersion: 3 as const,
    status: 'submitted-locally' as const,
    requestDate: '2026-12-21',
    issueCity: 'Jakarta',
    createdAt: '2026-12-21T08:00:00.000Z',
    updatedAt: '2026-12-21T08:00:00.000Z',
    employee: {
      fullName: 'Surya Hazidin',
      employeeNumber: '3173061207890003',
      position: 'Staff Operasional',
      department: 'Operasional',
    },
  };

  // Multi-page Surat Umum: Page 1 body <= 267mm (>= 30mm bottom margin above footer) and Page 2 starts at ~30mm
  const longUmum = await generatePdfDocument({
    kind: 'submission-document',
    request: {
      ...baseReq,
      id: 'margin-umum-1',
      category: 'surat-umum',
      details: {
        typeCode: 'SURAT_UMUM_EKSTERNAL' as const,
        letterSubject: 'Surat Pengumuman Resmi',
        recipientName: 'Manajer Klinik Medika',
        bodyContent: Array.from(
          { length: 18 },
          (_, i) =>
            `Paragraf ${i + 1} memuat ketentuan operasional resmi perusahaan yang harus diperhatikan seluruh departemen terkait dengan tertib administrasi dan kepatuhan jadwal.`,
        ).join('\n\n'),
      },
    },
    categoryCatalog: getCatalogItem('surat-umum'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'Surat Umum',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.ok(longUmum.pageCount >= 2, 'Expected multi-page Surat Umum');
  const umumBoxes = await extractPdfTextBoxes(longUmum.bytes);
  const uP1Body = umumBoxes.filter((b) => b.page === 1 && !/^Halaman \d+/.test(b.str) && 297 - b.yMm < 275);
  const uP1MaxY = Math.max(...uP1Body.map((b) => 297 - b.yMm));
  assert.ok(uP1MaxY <= 267, `Expected Surat Umum P1 maxY <= 267mm, got ${uP1MaxY.toFixed(2)}mm`);
  const uP2Body = umumBoxes.filter((b) => b.page === 2 && !/^Halaman \d+/.test(b.str) && 297 - b.yMm < 275);
  const uP2TopY = Math.min(...uP2Body.map((b) => 297 - b.yMm));
  assert.ok(Math.abs(uP2TopY - 30) < 1.5, `Expected Surat Umum P2 top ~30mm, got ${uP2TopY.toFixed(2)}mm`);

  // PKWT & Perjanjian Kerahasiaan: all pages start ~30mm and stay <= 267mm above Paraf/Halaman footers
  const pkwt = await generatePdfDocument({
    kind: 'submission-document',
    request: {
      ...baseReq,
      id: 'margin-pkwt-1',
      category: 'surat-pkwt',
      details: {
        typeCode: 'PKWT_BARU' as const,
        startDate: '2026-01-01',
        endDate: '2026-12-31',
      },
    },
    categoryCatalog: getCatalogItem('surat-pkwt'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'PKWT',
    workWeekSummary: 'Senin - Sabtu',
  });
  const pkwtBoxes = await extractPdfTextBoxes(pkwt.bytes);
  for (let p = 1; p <= pkwt.pageCount; p += 1) {
    const body = pkwtBoxes.filter(
      (b) => b.page === p && !/^Paraf Pihak/.test(b.str) && !/^Halaman \d+/.test(b.str) && 297 - b.yMm < 270,
    );
    const topY = Math.min(...body.map((b) => 297 - b.yMm));
    const maxY = Math.max(...body.map((b) => 297 - b.yMm));
    assert.ok(Math.abs(topY - 30) < 1.5, `Expected PKWT P${p} top ~30mm, got ${topY.toFixed(2)}mm`);
    assert.ok(maxY <= 267, `Expected PKWT P${p} bottom margin >= 30mm (maxY=${maxY.toFixed(2)}mm)`);
  }

  // PB Kompensasi fits on 1 page with 30mm top and >= 30mm bottom margin
  const kompensasi = await generatePdfDocument({
    kind: 'submission-document',
    request: {
      ...baseReq,
      id: 'margin-pbkomp-1',
      category: 'pb-kompensasi',
      details: {
        typeCode: 'PB_KOMPENSASI_PKWT' as const,
        joinDate: '2026-01-01',
        effectiveDate: '2026-12-31',
        compensationAmount: '2500000',
        representativeName: 'Maria Dini Prasetio',
        representativeTitle: 'HRGA Supervisor',
      },
    },
    categoryCatalog: getCatalogItem('pb-kompensasi'),
    companyName: 'PT Putra Mandiri Perkasa Indonesia',
    subtypeLabel: 'PB Kompensasi',
    workWeekSummary: 'Senin - Sabtu',
  });
  assert.equal(kompensasi.pageCount, 1);
  const kompBoxes = await extractPdfTextBoxes(kompensasi.bytes);
  const kompTop = Math.min(...kompBoxes.map((b) => 297 - b.yMm));
  const kompMax = Math.max(...kompBoxes.map((b) => 297 - b.yMm));
  assert.ok(Math.abs(kompTop - 30) < 1.5, `Expected PB Kompensasi top ~30mm, got ${kompTop.toFixed(2)}mm`);
  assert.ok(kompMax <= 267, `Expected PB Kompensasi maxY <= 267mm, got ${kompMax.toFixed(2)}mm`);
});

async function countPdfPaintedImagesOnPage(
  bytes: Uint8Array,
  pageNumber = 1,
): Promise<number> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
  try {
    const page = await doc.getPage(pageNumber);
    const opList = await page.getOperatorList();
    let count = 0;
    for (const fn of opList.fnArray) {
      if (
        fn === pdfjs.OPS.paintImageXObject ||
        fn === pdfjs.OPS.paintInlineImageXObject ||
        fn === pdfjs.OPS.paintImageMaskXObject
      ) {
        count += 1;
      }
    }
    return count;
  } finally {
    await doc.cleanup();
  }
}

test('permohonan-cuti dan izin-tidak-masuk-kerja merender TTD Pemohon dan TTD Menyetujui (PNG maupun JPEG) di PDF sesuai posisi alignment', async () => {
  const companyName = 'PT Putra Mandiri Perkasa Indonesia';
  const samplePngSig =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const samplePngSig2 =
    'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

  const baseEmp = {
    fullName: 'Budi Santoso',
    employeeNumber: 'PMPI-010',
    position: 'Staff Operasional',
    department: 'Operasional',
  };

  for (const align of ['left', 'center', 'right'] as const) {
    const cutiWithoutSig = generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: `cuti-no-sig-${align}`,
        documentNumber: '001/CUTI/PMPI/XII/2026',
        schemaVersion: 3,
        category: 'permohonan-cuti',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: baseEmp,
        signatureConfig: { signatureAlignment: align, includeApproverSignature: true },
        details: {
          typeCode: 'CUTI_TAHUNAN',
          startDate: '2026-12-28',
          endDate: '2026-12-29',
          workingDays: 2,
          reason: 'Acara keluarga.',
          supervisorName: 'Hendra Gunawan',
        },
      },
      categoryCatalog: getCatalogItem('permohonan-cuti'),
      companyName,
      subtypeLabel: 'Cuti Tahunan',
      workWeekSummary: 'Senin - Sabtu',
    });

    const cutiWithBothSigs = generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: `cuti-both-sig-${align}`,
        documentNumber: '001/CUTI/PMPI/XII/2026',
        schemaVersion: 3,
        category: 'permohonan-cuti',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: baseEmp,
        signatureConfig: {
          signatureAlignment: align,
          includeApproverSignature: true,
          approverName: 'Hendra Gunawan',
          approverTitle: 'Operations Manager',
          approverSignatureDataUrl: samplePngSig2,
          approverSignatureWidth: 4,
          approverSignatureHeight: 2,
        },
        details: {
          typeCode: 'CUTI_TAHUNAN',
          startDate: '2026-12-28',
          endDate: '2026-12-29',
          workingDays: 2,
          reason: 'Acara keluarga.',
          supervisorName: 'Hendra Gunawan',
          employeeSignatureDataUrl: samplePngSig,
          employeeSignatureWidth: 2,
          employeeSignatureHeight: 2,
        },
      },
      categoryCatalog: getCatalogItem('permohonan-cuti'),
      companyName,
      subtypeLabel: 'Cuti Tahunan',
      workWeekSummary: 'Senin - Sabtu',
    });

    assert.equal(await countPdfPaintedImagesOnPage(cutiWithoutSig.bytes, 1), 1);
    assert.equal(
      await countPdfPaintedImagesOnPage(cutiWithBothSigs.bytes, 1),
      3,
      `permohonan-cuti (${align}) harus melukis 1 logo + 2 tanda tangan = 3 gambar di halaman 1`,
    );

    const itmkWithoutSig = generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: `itmk-no-sig-${align}`,
        documentNumber: '002/ITMK/PMPI/XII/2026',
        schemaVersion: 3,
        category: 'izin-tidak-masuk-kerja',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: baseEmp,
        signatureConfig: { signatureAlignment: align, includeApproverSignature: true },
        details: {
          typeCode: 'IZIN_TIDAK_MASUK_MANUAL',
          date: '2026-12-28',
          reason: 'Keperluan mendadak.',
          supervisorName: 'Hendra Gunawan',
        },
      },
      categoryCatalog: getCatalogItem('izin-tidak-masuk-kerja'),
      companyName,
      subtypeLabel: 'Alasan Manual',
      workWeekSummary: 'Senin - Sabtu',
    });

    const itmkWithBothSigs = generatePdfDocument({
      kind: 'submission-document',
      request: {
        id: `itmk-both-sig-${align}`,
        documentNumber: '002/ITMK/PMPI/XII/2026',
        schemaVersion: 3,
        category: 'izin-tidak-masuk-kerja',
        status: 'submitted-locally',
        requestDate: '2026-12-23',
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:00:00.000Z',
        employee: baseEmp,
        signatureConfig: {
          signatureAlignment: align,
          includeApproverSignature: true,
          approverName: 'Hendra Gunawan',
          approverTitle: 'Operations Manager',
          approverSignatureDataUrl: samplePngSig2,
          approverSignatureWidth: 4,
          approverSignatureHeight: 2,
        },
        details: {
          typeCode: 'IZIN_TIDAK_MASUK_MANUAL',
          date: '2026-12-28',
          reason: 'Keperluan mendadak.',
          supervisorName: 'Hendra Gunawan',
          employeeSignatureDataUrl: samplePngSig,
          employeeSignatureWidth: 2,
          employeeSignatureHeight: 2,
        },
      },
      categoryCatalog: getCatalogItem('izin-tidak-masuk-kerja'),
      companyName,
      subtypeLabel: 'Alasan Manual',
      workWeekSummary: 'Senin - Sabtu',
    });

    assert.equal(await countPdfPaintedImagesOnPage(itmkWithoutSig.bytes, 1), 1);
    assert.equal(
      await countPdfPaintedImagesOnPage(itmkWithBothSigs.bytes, 1),
      3,
      `izin-tidak-masuk-kerja (${align}) harus melukis 1 logo + 2 tanda tangan = 3 gambar di halaman 1`,
    );
  }
});
