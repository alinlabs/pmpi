import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatContractPersonName,
  formatProperAddressDetail,
  formatProperEmail,
  formatProperPersonName,
  formatProperPosition,
  formatProperRegionName,
  isAllUpperCaseText,
  normalizeDepartmentName,
  normalizeEmployeeRecordCasing,
  simplifyCityName,
  simplifyProvinceName,
} from './employee-proper-case.ts';

test('formatProperPersonName formats uppercase Indonesian names cleanly while preserving mixed case', () => {
  assert.equal(formatProperPersonName('SUMIATI SULAIMAN'), 'Sumiati Sulaiman');
  assert.equal(formatProperPersonName('JEREMI KHOE'), 'Jeremi Khoe');
  assert.equal(formatProperPersonName('ANISA AL-MAS'), 'Anisa Al-Mas');
  assert.equal(
    formatProperPersonName('GRAZIANA FLORA HELLENA LETTE L'),
    'Graziana Flora Hellena Lette L',
  );
  assert.equal(formatProperPersonName('BUDI, SANTOSO'), 'Budi, Santoso');
  assert.equal(formatProperPersonName('Maria dAngelo'), 'Maria dAngelo');
});

test('formatContractPersonName normalizes uppercase and stray uppercase contract names while preserving titles and mixed case', () => {
  assert.equal(formatContractPersonName('KEVIN PEBIE ALI'), 'Kevin Pebie Ali');
  assert.equal(formatContractPersonName('kevin pebie ali'), 'Kevin Pebie Ali');
  assert.equal(formatContractPersonName('Kevin PEBIE ALI'), 'Kevin Pebie Ali');
  assert.equal(formatContractPersonName('bUDI sANTOSO'), 'Budi Santoso');
  assert.equal(formatContractPersonName('ANISA AL-MAS'), 'Anisa Al-Mas');
  assert.equal(formatContractPersonName("D'ANGELO"), "D'Angelo");
  assert.equal(
    formatContractPersonName('GRAZIANA FLORA HELLENA LETTE L'),
    'Graziana Flora Hellena Lette L',
  );
  assert.equal(
    formatContractPersonName('MARIA DINI PRASETIO, S.T., M.M.'),
    'Maria Dini Prasetio, S.T., M.M.',
  );
  assert.equal(
    formatContractPersonName('BUDI SANTOSO, S.KOM., M.B.A.'),
    'Budi Santoso, S.Kom., M.B.A.',
  );
  assert.equal(formatContractPersonName('DR. H. AHMAD FAUZI, S.H.'), 'Dr. H. Ahmad Fauzi, S.H.');
  assert.equal(formatContractPersonName('BUDI SANTOSO III'), 'Budi Santoso III');
  assert.equal(formatContractPersonName('Maria dAngelo'), 'Maria dAngelo');
  assert.equal(formatContractPersonName('Maria van der Berg'), 'Maria van der Berg');
  assert.equal(formatContractPersonName('Ferry Dwicahya Ksatria'), 'Ferry Dwicahya Ksatria');
});

test('formatProperRegionName formats cities and preserves DKI/Kab. acronyms', () => {
  assert.equal(formatProperRegionName('JAKARTA TIMUR'), 'Jakarta Timur');
  assert.equal(formatProperRegionName('KAB SEMARANG'), 'Kab. Semarang');
  assert.equal(formatProperRegionName('DKI JAKARTA'), 'DKI Jakarta');
  assert.equal(formatProperRegionName('KOTA BANDAR LAMPUNG'), 'Kota Bandar Lampung');
  assert.equal(
    formatProperRegionName('Daerah Khusus Ibukota Jakarta'),
    'Daerah Khusus Ibukota Jakarta',
  );
  assert.equal(simplifyProvinceName('Daerah Khusus Ibukota Jakarta'), 'DKI Jakarta');
  assert.equal(simplifyProvinceName('DKI JAKARTA'), 'DKI Jakarta');
  assert.equal(simplifyProvinceName('Provinsi DKI Jakarta'), 'DKI Jakarta');
  assert.equal(simplifyProvinceName('Daerah Istimewa Yogyakarta'), 'DIY Yogyakarta');
  assert.equal(simplifyProvinceName('DI Yogyakarta'), 'DIY Yogyakarta');
  assert.equal(simplifyProvinceName('Nanggroe Aceh Darussalam'), 'Aceh');
  assert.equal(simplifyCityName('Kota Administrasi Jakarta Pusat'), 'Jakarta Pusat');
  assert.equal(simplifyCityName('KOTA ADMINISTRASI JAKARTA UTARA'), 'Jakarta Utara');
  assert.equal(simplifyCityName('Kota Jakarta Selatan'), 'Jakarta Selatan');
  assert.equal(simplifyCityName('Kabupaten Administrasi Kepulauan Seribu'), 'Kepulauan Seribu');
  assert.equal(simplifyCityName('Kabupaten Administrasi Kepulauan'), 'Kepulauan Seribu');
  assert.equal(simplifyCityName('Kota Bandar Lampung'), 'Kota Bandar Lampung');
  assert.equal(simplifyCityName('Kabupaten Bekasi'), 'Kabupaten Bekasi');
});

test('formatProperPosition preserves corporate acronyms and formatting', () => {
  assert.equal(formatProperPosition('AR STAFF'), 'AR Staff');
  assert.equal(formatProperPosition('SPV HRGA'), 'SPV HRGA');
  assert.equal(formatProperPosition('IT DEVELOPMENT STAFF'), 'IT Development Staff');
  assert.equal(
    formatProperPosition('FINANCE AND ACCOUNTING MANAGER'),
    'Finance and Accounting Manager',
  );
  assert.equal(
    formatProperPosition('FINANCE, ACCOUNTING & TAX MANAGER'),
    'Finance, Accounting & Tax Manager',
  );
  assert.equal(formatProperPosition('AP AND CASHIER STAFF'), 'AP and Cashier Staff');
  assert.equal(formatProperPosition('ADMIN E-COMMERCE'), 'Admin E-Commerce');
  assert.equal(formatProperPosition('ADMIN SALES MO'), 'Admin Sales MO');
  assert.equal(formatProperPosition('SUPERVISOR AREA 01'), 'Supervisor Area 01');
  assert.equal(formatProperPosition('SALES JAKPUS JAKTIM JAKUT'), 'Sales Jakpus Jaktim Jakut');
  assert.equal(formatProperPosition('Tax Staff'), 'Tax Staff');
});

test('formatProperAddressDetail formats street prefixes, Roman numerals, block codes, and RT/RW neatly', () => {
  assert.equal(
    formatProperAddressDetail('JL BATU PANDAN SUTRA/ 12A, RT 03 RW 11'),
    'Jl. Batu Pandan Sutra/ 12A, RT 03 RW 11',
  );
  assert.equal(
    formatProperAddressDetail('LARANGAN JAMBE RT006/RW002'),
    'Larangan Jambe RT 006/RW 002',
  );
  assert.equal(
    formatProperAddressDetail('JL. AMPERA I NO 51, RT 02/ RW 09'),
    'Jl. Ampera I No. 51, RT 02/RW 09',
  );
  assert.equal(
    formatProperAddressDetail('JL. LAGOA TRS GG. II B2/17'),
    'Jl. Lagoa Trs Gg. II B2/17',
  );
  assert.equal(
    formatProperAddressDetail(
      'PERUM TAMAN WALET BLOK GW-12/6 RT.003 RW. 014 KEL. SINDANG SARI KEC. PASAR KEMIS KAB. TANGERANG PROV. BANTEN',
    ),
    'Perum Taman Walet Blok GW-12/6 RT 003 RW 014 Kel. Sindang Sari Kec. Pasar Kemis Kab. Tangerang Prov. Banten',
  );
  assert.equal(
    formatProperAddressDetail(
      'KOMP.GBA-I BLOK. C 204 RT. 005 RW. 013 KEL. BOJONGSOANG KEC. BOJONGSOANG KAB. BANDUNG PROV. JAWA BARAT',
    ),
    'Komp. GBA-I Blok C 204 RT 005 RW 013 Kel. Bojongsoang Kec. Bojongsoang Kab. Bandung Prov. Jawa Barat',
  );
  assert.equal(
    formatProperAddressDetail('JLN. PAPANGGO IIC NO 7'),
    'Jln. Papanggo IIC No. 7',
  );
  assert.equal(
    formatProperAddressDetail('JL. MERDEKA; NO. 10 "BLOK A"'),
    'Jl. Merdeka; No. 10 "Blok A"',
  );
  assert.equal(
    formatProperAddressDetail('Kampung Bulak No. 4'),
    'Kampung Bulak No. 4',
  );
});

test('normalizeEmployeeRecordCasing normalizes full employee object and emails', () => {
  assert.equal(isAllUpperCaseText('SUMIATI SULAIMAN'), true);
  assert.equal(isAllUpperCaseText('Sumiati Sulaiman'), false);
  assert.equal(formatProperEmail('  MELINGDEXTONE@GMAIL.COM '), 'melingdextone@gmail.com');

  const normalized = normalizeEmployeeRecordCasing({
    fullName: 'SUMIATI SULAIMAN',
    birthPlace: 'JAKARTA',
    email: 'MELINGDEXTONE@GMAIL.COM',
    position: 'AR STAFF',
    department: 'Finance, Accounting & TAX',
    ktpAddress: {
      province: 'Daerah Khusus Ibukota Jakarta',
      city: 'Kota Administrasi Jakarta Timur',
      district: 'PULOGADUNG',
      village: 'KAYU PUTIH',
      rt: '',
      rw: '',
      detail: 'JL BATU PANDAN SUTRA/ 12A, RT 03 RW 11',
      postalCode: '',
    },
    domicileAddress: {
      province: 'Daerah Istimewa Yogyakarta',
      city: 'Kabupaten Administrasi Kepulauan Seribu',
      district: '',
      village: '',
      rt: '',
      rw: '',
      detail: '',
      postalCode: '',
    },
    emergencyContacts: [
      {
        relationship: 'SUAMI',
        fullName: 'BUDI SULAIMAN',
        phoneNumber: '081234567890',
      },
    ],
  });

  assert.equal(normalizeDepartmentName('Finance, Accounting & TAX'), 'Finance, Accounting & Tax');
  assert.equal(normalized.fullName, 'Sumiati Sulaiman');
  assert.equal(normalized.birthPlace, 'Jakarta');
  assert.equal(normalized.email, 'melingdextone@gmail.com');
  assert.equal(normalized.position, 'AR Staff');
  assert.equal(normalized.department, 'Finance, Accounting & Tax');
  assert.equal(normalized.ktpAddress?.province, 'DKI Jakarta');
  assert.equal(normalized.ktpAddress?.city, 'Jakarta Timur');
  assert.equal(normalized.ktpAddress?.district, 'Pulogadung');
  assert.equal(normalized.ktpAddress?.village, 'Kayu Putih');
  assert.equal(normalized.domicileAddress?.province, 'DIY Yogyakarta');
  assert.equal(normalized.domicileAddress?.city, 'Kepulauan Seribu');
  assert.equal(
    normalized.ktpAddress?.detail,
    'Jl. Batu Pandan Sutra/ 12A, RT 03 RW 11',
  );
  assert.equal(normalized.emergencyContacts?.[0].relationship, 'Suami');
  assert.equal(normalized.emergencyContacts?.[0].fullName, 'Budi Sulaiman');
});

test('normalizeDepartmentName canonicalizes Finance/FAT variants without altering unrelated departments', () => {
  const variants = [
    'Finance',
    'FINANCE',
    'Finance & Accounting',
    'Finance and Accounting',
    'Finance Accounting',
    'Finance Accounting Tax',
    'Finance Accounting & Tax',
    'Finance, Accounting & TAX',
    'Finance,Accounting&Tax',
    'Finance, Accounting, & Tax',
    'Finance, Accounting and Tax',
    'Finance, Accounting, and Tax',
    'Finance, Accounting dan Tax',
    'FAT',
    'F.A.T',
    'F.A.T.',
  ];
  for (const variant of variants) {
    assert.equal(
      normalizeDepartmentName(variant),
      'Finance, Accounting & Tax',
      `variant="${variant}"`,
    );
  }
  assert.equal(normalizeDepartmentName('Keuangan'), 'Keuangan');
  assert.equal(normalizeDepartmentName('HRGA'), 'HRGA');
  assert.equal(normalizeDepartmentName('   '), '');
});
