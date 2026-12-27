import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findMatchingCity,
  findMatchingDistrict,
  findMatchingProvince,
  findMatchingVillage,
  getCandidateProvinceIdsForCity,
} from './indonesia-region-matcher';
import type { RegionItem } from './indonesia-region-service';

const SAMPLE_PROVINCES: RegionItem[] = [
  { id: '18', name: 'Lampung' },
  { id: '31', name: 'DKI Jakarta' },
  { id: '32', name: 'Jawa Barat' },
  { id: '33', name: 'Jawa Tengah' },
  { id: '34', name: 'DIY Yogyakarta' },
  { id: '35', name: 'Jawa Timur' },
  { id: '36', name: 'Banten' },
  { id: '73', name: 'Sulawesi Selatan' },
];

const SAMPLE_WEST_JAVA_CITIES: RegionItem[] = [
  { id: '3201', name: 'Kab. Bogor' },
  { id: '3204', name: 'Kab. Bandung' },
  { id: '3212', name: 'Kab. Indramayu' },
  { id: '3214', name: 'Kab. Purwakarta' },
  { id: '3215', name: 'Kab. Karawang' },
  { id: '3216', name: 'Kab. Bekasi' },
  { id: '3271', name: 'Kota Bogor' },
  { id: '3273', name: 'Kota Bandung' },
  { id: '3275', name: 'Kota Bekasi' },
  { id: '3276', name: 'Kota Depok' },
];

const SAMPLE_JAKARTA_CITIES: RegionItem[] = [
  { id: '3101', name: 'Kepulauan Seribu' },
  { id: '3171', name: 'Jakarta Selatan' },
  { id: '3172', name: 'Jakarta Timur' },
  { id: '3173', name: 'Jakarta Pusat' },
  { id: '3174', name: 'Jakarta Barat' },
  { id: '3175', name: 'Jakarta Utara' },
];

test('findMatchingProvince resolves simplified and full Indonesian province names', () => {
  assert.equal(findMatchingProvince('DKI Jakarta', SAMPLE_PROVINCES)?.id, '31');
  assert.equal(
    findMatchingProvince('Daerah Khusus Ibukota Jakarta', SAMPLE_PROVINCES)?.id,
    '31',
  );
  assert.equal(findMatchingProvince('Jawa Barat', SAMPLE_PROVINCES)?.id, '32');
  assert.equal(findMatchingProvince('Yogyakarta', SAMPLE_PROVINCES)?.id, '34');
  assert.equal(findMatchingProvince('', SAMPLE_PROVINCES), null);
});

test('findMatchingCity disambiguates Kab vs Kota correctly for legacy address text', () => {
  assert.equal(findMatchingCity('Indramayu', SAMPLE_WEST_JAVA_CITIES)?.id, '3212');
  assert.equal(findMatchingCity('Bekasi', SAMPLE_WEST_JAVA_CITIES)?.id, '3216');
  assert.equal(findMatchingCity('Kota Bekasi', SAMPLE_WEST_JAVA_CITIES)?.id, '3275');
  assert.equal(findMatchingCity('Bogor', SAMPLE_WEST_JAVA_CITIES)?.id, '3201');
  assert.equal(findMatchingCity('Kota Bogor', SAMPLE_WEST_JAVA_CITIES)?.id, '3271');
  assert.equal(findMatchingCity('Kota Depok', SAMPLE_WEST_JAVA_CITIES)?.id, '3276');
  assert.equal(findMatchingCity('Jakarta Timur', SAMPLE_JAKARTA_CITIES)?.id, '3172');
});

test('findMatchingDistrict and findMatchingVillage ignore prefixes and spacing differences', () => {
  const districts: RegionItem[] = [
    { id: '317202', name: 'Pulogadung' },
    { id: '327508', name: 'Pondok Gede' },
  ];
  const villages: RegionItem[] = [
    { id: '3172021001', name: 'Kayu Putih' },
    { id: '3212082001', name: 'Larangan Jambe' },
  ];

  assert.equal(findMatchingDistrict('Kec. Pulogadung', districts)?.id, '317202');
  assert.equal(findMatchingDistrict('Pondokgede', districts)?.id, '327508');
  assert.equal(findMatchingVillage('Kayuputih', villages)?.id, '3172021001');
  assert.equal(findMatchingVillage('Larangan Jambe', villages)?.id, '3212082001');
});

test('getCandidateProvinceIdsForCity prioritizes likely province first', () => {
  assert.equal(getCandidateProvinceIdsForCity('Jakarta Timur', SAMPLE_PROVINCES)[0], '31');
  assert.equal(getCandidateProvinceIdsForCity('Indramayu', SAMPLE_PROVINCES)[0], '32');
  assert.equal(getCandidateProvinceIdsForCity('Tangerang', SAMPLE_PROVINCES)[0], '36');
  assert.equal(
    getCandidateProvinceIdsForCity('Kota Bandar Lampung', SAMPLE_PROVINCES)[0],
    '18',
  );
  assert.equal(
    getCandidateProvinceIdsForCity('Kota Makassar', SAMPLE_PROVINCES)[0],
    '73',
  );
});
