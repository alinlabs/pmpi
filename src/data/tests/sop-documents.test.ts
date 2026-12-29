import { describe, expect, it } from 'vitest';
import { isRegulatedSopDepartment } from '../../features/organization/direksi-policy';
import rawDepartments from '../json/departments.json';
import rawSopDocuments from '../json/sop-documents.json';
import { departmentCatalogSchema } from '../schemas/department-schema';
import { sopCatalogSchema } from '../schemas/sop-document-schema';

describe('sop-documents.json', () => {
  it('lolos validasi schema Zod dan memiliki id serta slug yang unik', () => {
    const parsed = sopCatalogSchema.parse(rawSopDocuments);
    const ids = parsed.items.map((item) => item.id);
    const slugs = parsed.items.map((item) => item.slug);

    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.items.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('memisahkan Aturan Umum (scope general) dan SOP Divisi (scope department) tanpa menyertakan Direksi', () => {
    const departments = departmentCatalogSchema.parse(rawDepartments).items;
    const regulatedDepartments = departments.filter((dept) => isRegulatedSopDepartment(dept.code));
    const validRegulatedCodes = new Set(regulatedDepartments.map((dept) => dept.code));
    const docs = sopCatalogSchema.parse(rawSopDocuments).items;

    const generalDocs = docs.filter((doc) => doc.scope === 'general');
    const departmentDocs = docs.filter((doc) => doc.scope === 'department');

    expect(generalDocs.length).toBeGreaterThanOrEqual(2);
    for (const doc of generalDocs) {
      expect(doc.departmentCodes).toEqual([]);
    }

    expect(departmentDocs.length).toBeGreaterThanOrEqual(regulatedDepartments.length);
    for (const doc of departmentDocs) {
      expect(doc.departmentCodes.length).toBeGreaterThanOrEqual(1);
      for (const deptCode of doc.departmentCodes) {
        expect(validRegulatedCodes.has(deptCode)).toBe(true);
      }
    }

    for (const dept of departments) {
      const matchingDocs = departmentDocs.filter((doc) => doc.departmentCodes.includes(dept.code));
      if (isRegulatedSopDepartment(dept.code)) {
        expect(matchingDocs.length).toBeGreaterThanOrEqual(1);
      } else {
        expect(matchingDocs).toEqual([]);
      }
    }
  });

  it('memastikan seluruh dokumen awal berstatus proposed-draft dan metadata pengesahan masih kosong', () => {
    const parsed = sopCatalogSchema.parse(rawSopDocuments);

    for (const item of parsed.items) {
      expect(item.contentStatus).toBe('proposed-draft');
      expect(item.documentNumber).toBeNull();
      expect(item.effectiveDate).toBeNull();
      expect(item.contentSections.length).toBeGreaterThan(0);
      if (item.asset) {
        expect(item.asset.type).toBe('pdf');
        expect(item.asset.path.startsWith('/assets/sop/')).toBe(true);
      }
    }
  });

  it('menolak aturan umum yang mencantumkan departmentCodes atau SOP divisi tanpa departmentCodes', () => {
    const firstGeneral = rawSopDocuments.items.find((item) => item.scope === 'general');
    const firstDept = rawSopDocuments.items.find((item) => item.scope === 'department');

    expect(firstGeneral).toBeDefined();
    expect(firstDept).toBeDefined();

    const invalidGeneral = {
      ...rawSopDocuments,
      items: [{ ...firstGeneral, departmentCodes: ['SLS'] }],
    };
    const invalidDept = {
      ...rawSopDocuments,
      items: [{ ...firstDept, departmentCodes: [] }],
    };

    expect(sopCatalogSchema.safeParse(invalidGeneral).success).toBe(false);
    expect(sopCatalogSchema.safeParse(invalidDept).success).toBe(false);
  });

  it('menolak asset PDF lintas origin atau traversal path', () => {
    const first = rawSopDocuments.items[0];
    const crossOrigin = {
      ...rawSopDocuments,
      items: [{ ...first, asset: { type: 'pdf', path: 'https://example.com/file.pdf' } }],
    };
    const traversal = {
      ...rawSopDocuments,
      items: [{ ...first, asset: { type: 'pdf', path: '/assets/sop/../secret.pdf' } }],
    };

    expect(sopCatalogSchema.safeParse(crossOrigin).success).toBe(false);
    expect(sopCatalogSchema.safeParse(traversal).success).toBe(false);
  });
});
