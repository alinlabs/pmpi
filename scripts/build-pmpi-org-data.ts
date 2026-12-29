import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { departmentCatalogSchema } from '../src/data/schemas/department-schema';
import { jobRoleCatalogSchema, type JobRole } from '../src/data/schemas/job-role-schema';
import { kpiCatalogSchema, type KpiDefinition } from '../src/data/schemas/kpi-definition-schema';
import { sopCatalogSchema, type SopDocument } from '../src/data/schemas/sop-document-schema';
import { ROLES_DIREKSI_PA_HRGA } from './org-data/roles-direksi-pa-hrga';
import { ROLES_FAT } from './org-data/roles-fat';
import { ROLES_LOG_IT } from './org-data/roles-log-it';
import { ROLES_OPS_SLS } from './org-data/roles-ops-sls';
import type { RoleSeedSpec } from './org-data/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const JSON_DIR = path.resolve(__dirname, '../src/data/json');

function readJson<T>(filename: string): T {
  const fullPath = path.join(JSON_DIR, filename);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
}

function writeJson(filename: string, data: unknown): void {
  const fullPath = path.join(JSON_DIR, filename);
  fs.writeFileSync(fullPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function buildNewDivisionSops(): SopDocument[] {
  return [
    {
      id: 'sop-dir-tinjauan-manajemen',
      slug: 'pengambilan-keputusan-dan-tinjauan-manajemen',
      title: 'Tinjauan Kinerja Manajemen dan Pengesahan Strategis',
      category: 'Direksi',
      scope: 'department',
      departmentCodes: ['DIR'],
      summary:
        'SOP Direksi untuk penyelenggaraan rapat tinjauan kinerja bulanan lintas divisi, penetapan target tahunan, serta mekanisme pengesahan kebijakan dan anggaran.',
      documentNumber: null,
      revision: null,
      effectiveDate: null,
      owner: null,
      contentStatus: 'proposed-draft',
      asset: null,
      contentSections: [
        {
          heading: '1. Tujuan',
          paragraphs: [
            'Menjamin setiap keputusan strategis, persetujuan anggaran di atas batas wewenang divisi, dan evaluasi kinerja perusahaan berjalan terarah dan terdokumentasi.',
          ],
        },
        {
          heading: '2. Tahapan Tinjauan Manajemen (Usulan)',
          orderedSteps: [
            'Personal Assistant menghimpun laporan kinerja bulanan dari seluruh Manager dan Supervisor paling lambat tiga hari kerja sebelum rapat tinjauan manajemen.',
            'Direktur meninjau realisasi pendapatan, arus kas, piutang, persediaan, operasional, IT, dan kepatuhan SDM/Legal bersama pimpinan departemen.',
            'Keputusan strategis dan target korektif dituangkan dalam daftar disposisi resmi dengan penanggung jawab serta batas waktu penyelesaian yang jelas.',
          ],
        },
      ],
    },
    {
      id: 'sop-pa-agenda-disposisi-direksi',
      slug: 'pengelolaan-agenda-notulensi-dan-disposisi-direksi',
      title: 'Pengelolaan Agenda, Notulensi, dan Disposisi Direksi',
      category: 'Personal Assistant',
      scope: 'department',
      departmentCodes: ['PA'],
      summary:
        'SOP departemen Personal Assistant untuk penjadwalan agenda Direktur, penyusunan notulensi rapat pimpinan, distribusi disposisi, dan pengarsipan korespondensi eksekutif.',
      documentNumber: null,
      revision: null,
      effectiveDate: null,
      owner: null,
      contentStatus: 'proposed-draft',
      asset: null,
      contentSections: [
        {
          heading: '1. Tujuan',
          paragraphs: [
            'Memastikan waktu dan agenda kerja Direktur terkoordinasi tertib serta seluruh arahan pimpinan terdokumentasi dan terpantau tindak lanjutnya hingga tuntas.',
          ],
        },
        {
          heading: '2. Tahapan Prosedur (Usulan)',
          orderedSteps: [
            'Konfirmasi setiap permohonan rapat internal maupun eksternal terhadap jadwal utama Direktur sebelum menerbitkan undangan final.',
            'Catat ringkasan keputusan, penanggung jawab, dan tenggat pada notulensi rapat maksimal 1×24 jam setelah pertemuan selesai.',
            'Perbarui log pemantauan disposisi mingguan dan laporkan item mendekati tenggat kepada Direktur.',
          ],
        },
      ],
    },
    {
      id: 'sop-it-dukungan-keamanan-sistem',
      slug: 'layanan-dukungan-it-backup-dan-keamanan-akses',
      title: 'Layanan Dukungan Teknis, Cadangan Data, dan Keamanan Akses IT',
      category: 'IT',
      scope: 'department',
      departmentCodes: ['IT'],
      summary:
        'SOP departemen IT untuk penanganan tiket gangguan pengguna, pencadangan data berkala, pengelolaan hak akses karyawan masuk/keluar, serta kendali rilis aplikasi internal.',
      documentNumber: null,
      revision: null,
      effectiveDate: null,
      owner: null,
      contentStatus: 'proposed-draft',
      asset: null,
      contentSections: [
        {
          heading: '1. Tujuan',
          paragraphs: [
            'Menjaga kelancaran operasional perangkat kerja, jaringan, aplikasi bisnis, serta keamanan dan ketersediaan data perusahaan di seluruh departemen.',
          ],
        },
        {
          heading: '2. Tahapan Prosedur (Usulan)',
          orderedSteps: [
            'Setiap permintaan perbaikan perangkat, jaringan, atau aplikasi dicatat pada tiket layanan IT berdasarkan tingkat dampak operasional.',
            'IT Staff melaksanakan penanganan teknis harian dan eskalasi gangguan server atau aplikasi kepada IT SPV dan IT Development.',
            'Lakukan pencadangan (backup) data inti terjadwal serta nonaktifkan seluruh akun akses sistem segera setelah menerima pemberitahuan karyawan keluar dari HRGA.',
          ],
        },
      ],
    },
  ];
}

function updateSopCatalog(rawSop: unknown): SopDocument[] {
  const parsed = sopCatalogSchema.parse(rawSop);

  const migrated = parsed.items.map((doc): SopDocument => {
    if (doc.scope === 'general') {
      return doc;
    }

    const mappedDeptCodes = doc.departmentCodes.map((code) => {
      if (code === 'PRC') return 'OPS';
      if (code === 'WH') return 'LOG';
      if (code === 'FIN') return 'FAT';
      return code;
    });

    const primaryDept = mappedDeptCodes[0];
    let nextCategory = doc.category;
    let nextSummary = doc.summary;

    if (primaryDept === 'SLS') {
      nextCategory = 'Sales';
      nextSummary = doc.summary.replace('departemen Penjualan', 'departemen Sales');
    } else if (primaryDept === 'OPS') {
      nextCategory = 'Operation';
      nextSummary = doc.summary
        .replace('departemen Operasional', 'departemen Operation')
        .replace('departemen Pembelian', 'koordinasi Operation dan pengadaan');
    } else if (primaryDept === 'LOG') {
      nextCategory = 'Distribution Logistic';
      nextSummary = doc.summary.replace('departemen Logistik & Gudang', 'departemen Distribution Logistic');
    } else if (primaryDept === 'FAT') {
      nextCategory = 'Finance, Accounting & Tax';
      nextSummary = doc.summary.replace('departemen Keuangan', 'departemen Finance, Accounting & Tax');
    } else if (primaryDept === 'HRGA') {
      nextCategory = 'HRGA';
      nextSummary = doc.summary.replace('departemen SDM & Umum', 'departemen HRGA');
    }

    return {
      ...doc,
      category: nextCategory,
      departmentCodes: Array.from(new Set(mappedDeptCodes)),
      summary: nextSummary,
    };
  });

  const existingIds = new Set(migrated.map((d) => d.id));
  for (const extra of buildNewDivisionSops()) {
    if (!existingIds.has(extra.id)) {
      migrated.push(extra);
    }
  }

  return migrated;
}

function main() {
  const departmentsCatalog = departmentCatalogSchema.parse(readJson('departments.json'));
  const deptByCode = new Map(departmentsCatalog.items.map((d) => [d.code, d]));

  const allSeedRoles: RoleSeedSpec[] = [
    ...ROLES_DIREKSI_PA_HRGA,
    ...ROLES_FAT,
    ...ROLES_LOG_IT,
    ...ROLES_OPS_SLS,
  ];

  const jobRoles: JobRole[] = allSeedRoles.map((seed) => {
    const dept = deptByCode.get(seed.departmentCode);
    if (!dept) {
      throw new Error(`Departemen tidak ditemukan untuk kode: ${seed.departmentCode} (role ${seed.code})`);
    }
    return {
      code: seed.code,
      slug: seed.slug,
      title: seed.title,
      departmentCode: seed.departmentCode,
      department: dept.name,
      reportsToRoleCode: seed.reportsToRoleCode,
      hierarchyOrder: seed.hierarchyOrder,
      purpose: seed.purpose,
      responsibilities: seed.responsibilities,
      recurringActivities: seed.recurringActivities,
      authority: seed.authority,
      coordination: {
        internal: seed.internalCoordination,
        ...(seed.externalCoordination.length > 0 ? { external: seed.externalCoordination } : {}),
      },
      requirements: seed.requirements,
      deliverables: seed.deliverables,
      contentStatus: 'proposed-draft',
    };
  });

  const validatedRoles = jobRoleCatalogSchema.parse({
    schemaVersion: 1,
    items: jobRoles,
  });

  const kpiItems: KpiDefinition[] = [];
  for (const seed of allSeedRoles) {
    const cleanCode = seed.code.replace(/[^A-Z0-9]/g, '');
    const weightSum = seed.kpis.reduce((sum, item) => sum + item.weight, 0);
    if (weightSum !== 60) {
      throw new Error(`Total bobot KPI untuk ${seed.code} (${seed.title}) adalah ${weightSum}, seharusnya 60.`);
    }
    seed.kpis.forEach((kpi, index) => {
      const kpiCode = `KPI-${cleanCode}-${String(index + 1).padStart(2, '0')}`;
      kpiItems.push({
        code: kpiCode,
        title: kpi.title,
        outcome: kpi.outcome,
        unit: kpi.unit,
        direction: kpi.direction,
        formulaDescription: kpi.formulaDescription,
        formulaKey: kpi.unit === '%' ? 'percentage-ratio' : 'direct-value',
        suggestedTarget: kpi.unit === '%' ? null : 0,
        frequency: kpi.frequency,
        weight: kpi.weight,
        dataSource: kpi.dataSource,
        roleCodes: [seed.code],
        contentStatus: 'proposed-draft',
      });
    });
  }

  const validatedKpis = kpiCatalogSchema.parse({
    schemaVersion: 1,
    items: kpiItems,
  });

  const updatedSops = updateSopCatalog(readJson('sop-documents.json'));
  const validatedSops = sopCatalogSchema.parse({
    schemaVersion: 1,
    items: updatedSops,
  });

  writeJson('job-roles.json', validatedRoles);
  writeJson('kpi-definitions.json', validatedKpis);
  writeJson('sop-documents.json', validatedSops);

  console.log(
    `Generated ${departmentsCatalog.items.length} departments, ${validatedRoles.items.length} job roles, ${validatedKpis.items.length} KPIs, and ${validatedSops.items.length} SOP documents.`,
  );
}

main();
