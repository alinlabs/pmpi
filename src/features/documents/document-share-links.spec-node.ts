import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDocumentManagementPath,
  buildDocumentPublicFormPath,
  buildDocumentShareLinks,
} from './document-share-links.ts';

test('builds canonical management and public form paths for HRGA and Umum documents', () => {
  assert.equal(buildDocumentManagementPath('surat-pkwt'), '/dokumen/perjanjian-kerja');
  assert.equal(buildDocumentPublicFormPath('surat-pkwt'), '/form/perjanjian-kerja');
  assert.equal(
    buildDocumentPublicFormPath('surat-pkwt', { hostname: 'form.pmpi.my.id' }),
    '/perjanjian-kerja',
  );

  assert.equal(buildDocumentManagementPath('surat-offering'), '/dokumen/offering-letter');
  assert.equal(buildDocumentPublicFormPath('surat-offering'), '/form/offering-letter');
  assert.equal(
    buildDocumentPublicFormPath('surat-offering', { hostname: 'form.pmpi.my.id' }),
    '/offering-letter',
  );

  assert.equal(buildDocumentManagementPath('pakta-integritas'), '/dokumen/pakta-integritas');
  assert.equal(buildDocumentPublicFormPath('pakta-integritas'), '/form/pakta-integritas');

  assert.equal(buildDocumentManagementPath('permohonan-cuti'), '/dokumen/permohonan-cuti');
  assert.equal(buildDocumentPublicFormPath('permohonan-cuti'), '/form/permohonan-cuti');
});

test('builds adaptive URLs on Vercel, localhost, and AI Studio preview origins', () => {
  const vercelLinks = buildDocumentShareLinks(
    'pakta-integritas',
    'https://mypmpi.vercel.app///',
  );
  assert.equal(
    vercelLinks.managementUrl,
    'https://mypmpi.vercel.app/dokumen/pakta-integritas',
  );
  assert.equal(
    vercelLinks.publicFormUrl,
    'https://mypmpi.vercel.app/form/pakta-integritas',
  );

  const devLinks = buildDocumentShareLinks(
    'dispensasi-karyawan',
    'https://ais-dev-example.asia-east1.run.app',
  );
  assert.equal(
    devLinks.managementUrl,
    'https://ais-dev-example.asia-east1.run.app/dokumen/dispensasi-karyawan',
  );
  assert.equal(
    devLinks.publicFormUrl,
    'https://ais-dev-example.asia-east1.run.app/form/dispensasi-karyawan',
  );
});

test('builds subdomain URLs (hrga.pmpi.my.id & form.pmpi.my.id) on custom domain', () => {
  for (const origin of [
    'https://hrga.pmpi.my.id',
    'https://form.pmpi.my.id',
    'https://pmpi.my.id',
    'https://www.pmpi.my.id',
    'https://esign.pmpi.my.id',
  ]) {
    const links = buildDocumentShareLinks('surat-pkwt', origin);
    assert.equal(links.managementPath, '/dokumen/perjanjian-kerja');
    assert.equal(links.publicFormPath, '/perjanjian-kerja');
    assert.equal(
      links.managementUrl,
      'https://hrga.pmpi.my.id/dokumen/perjanjian-kerja',
    );
    assert.equal(
      links.publicFormUrl,
      'https://form.pmpi.my.id/perjanjian-kerja',
    );
  }
});
