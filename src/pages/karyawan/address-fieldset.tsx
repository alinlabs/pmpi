import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { FormField, SelectInput, TextArea, TextInput } from '../../components/form-field';
import { FormSectionCard } from '../../components/form-section-card';
import {
  findMatchingCity,
  findMatchingDistrict,
  findMatchingProvince,
  findMatchingVillage,
  getCandidateProvinceIdsForCity,
} from '../../features/employees/indonesia-region-matcher';
import { indonesiaRegionService } from '../../features/employees/indonesia-region-service';
import { CoordinateFields } from './coordinate-fields';
import { useCascadingRegions } from './use-cascading-regions';

export interface AddressDraft {
  provinceCode: string;
  province: string;
  cityCode: string;
  city: string;
  districtCode: string;
  district: string;
  villageCode: string;
  village: string;
  rt: string;
  rw: string;
  detail: string;
  postalCode: string;
  latitudeText: string;
  longitudeText: string;
}

export type AddressFieldErrorKey =
  | 'province'
  | 'city'
  | 'district'
  | 'village'
  | 'rt'
  | 'rw'
  | 'detail'
  | 'postalCode'
  | 'latitude'
  | 'longitude';

export type AddressFieldErrors = Partial<Record<AddressFieldErrorKey, string>>;

export interface AddressFieldsetProps {
  title: string;
  value: AddressDraft;
  onChange: (updater: (prev: AddressDraft) => AddressDraft) => void;
  onAutoHydrate?: (updater: (prev: AddressDraft) => AddressDraft) => void;
  errors: AddressFieldErrors;
  onClearError: (field: AddressFieldErrorKey) => void;
  disabled?: boolean;
  withCoordinates?: boolean;
  headerExtra?: ReactNode;
}

const PRESERVED_TEXT_PREFIX = '__PRESERVED__:';

export function createEmptyAddressDraft(): AddressDraft {
  return {
    provinceCode: '',
    province: '',
    cityCode: '',
    city: '',
    districtCode: '',
    district: '',
    villageCode: '',
    village: '',
    rt: '',
    rw: '',
    detail: '',
    postalCode: '',
    latitudeText: '',
    longitudeText: '',
  };
}

export function AddressFieldset({
  title,
  value,
  onChange,
  onAutoHydrate,
  errors,
  onClearError,
  disabled = false,
  withCoordinates = false,
  headerExtra,
}: AddressFieldsetProps) {
  const provinceId = useId();
  const cityId = useId();
  const districtId = useId();
  const villageId = useId();
  const rtId = useId();
  const rwId = useId();
  const postalCodeId = useId();
  const detailId = useId();

  const {
    provinces,
    cities,
    districts,
    villages,
    loadingProvinces,
    loadingCities,
    loadingDistricts,
    loadingVillages,
    regionError,
  } = useCascadingRegions({
    provinceCode: value.provinceCode,
    cityCode: value.cityCode,
    districtCode: value.districtCode,
  });

  const hydrateAddress = onAutoHydrate ?? onChange;
  const [loadingPostal, setLoadingPostal] = useState(false);
  const [manualMode, setManualMode] = useState(false);

  const attemptedResolveRef = useRef<{
    provinceKey: string;
    cityKey: string;
    districtKey: string;
    villageKey: string;
  }>({
    provinceKey: '',
    cityKey: '',
    districtKey: '',
    villageKey: '',
  });

  useEffect(() => {
    if (manualMode || provinces.length === 0 || value.provinceCode) return;

    const provText = value.province.trim();
    const cityText = value.city.trim();
    if (!provText && !cityText) return;

    const resolveKey = `${provText}|${cityText}`;
    if (attemptedResolveRef.current.provinceKey === resolveKey) return;
    attemptedResolveRef.current.provinceKey = resolveKey;

    if (provText) {
      const matched = findMatchingProvince(provText, provinces);
      if (matched) {
        hydrateAddress((prev) =>
          prev.provinceCode
            ? prev
            : {
                ...prev,
                provinceCode: matched.id,
                province: matched.name,
              },
        );
      }
      return;
    }

    let cancelled = false;
    const candidateIds = getCandidateProvinceIdsForCity(cityText, provinces);
    void (async () => {
      for (const candidateProvId of candidateIds) {
        if (cancelled) return;
        try {
          const candidateCities = await indonesiaRegionService.listCities(candidateProvId);
          if (cancelled) return;
          const matchedCity = findMatchingCity(cityText, candidateCities);
          if (matchedCity) {
            const matchedProv = provinces.find((item) => item.id === candidateProvId);
            hydrateAddress((prev) =>
              prev.provinceCode
                ? prev
                : {
                    ...prev,
                    provinceCode: matchedProv?.id ?? candidateProvId,
                    province: matchedProv?.name ?? prev.province,
                    cityCode: prev.cityCode || matchedCity.id,
                    city: matchedCity.name,
                  },
            );
            return;
          }
        } catch {
          // Continue checking remaining candidate provinces
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    manualMode,
    provinces,
    value.provinceCode,
    value.province,
    value.city,
    hydrateAddress,
  ]);

  useEffect(() => {
    if (
      manualMode ||
      !value.provinceCode ||
      value.cityCode ||
      !value.city.trim() ||
      cities.length === 0
    ) {
      return;
    }

    const resolveKey = `${value.provinceCode}|${value.city.trim()}`;
    if (attemptedResolveRef.current.cityKey === resolveKey) return;
    attemptedResolveRef.current.cityKey = resolveKey;

    const matched = findMatchingCity(value.city, cities);
    if (matched) {
      hydrateAddress((prev) =>
        prev.cityCode
          ? prev
          : {
              ...prev,
              cityCode: matched.id,
              city: matched.name,
            },
      );
    }
  }, [manualMode, value.provinceCode, value.cityCode, value.city, cities, hydrateAddress]);

  useEffect(() => {
    if (
      manualMode ||
      !value.cityCode ||
      value.districtCode ||
      !value.district.trim() ||
      districts.length === 0
    ) {
      return;
    }

    const resolveKey = `${value.cityCode}|${value.district.trim()}`;
    if (attemptedResolveRef.current.districtKey === resolveKey) return;
    attemptedResolveRef.current.districtKey = resolveKey;

    const matched = findMatchingDistrict(value.district, districts);
    if (matched) {
      hydrateAddress((prev) =>
        prev.districtCode
          ? prev
          : {
              ...prev,
              districtCode: matched.id,
              district: matched.name,
            },
      );
    }
  }, [
    manualMode,
    value.cityCode,
    value.districtCode,
    value.district,
    districts,
    hydrateAddress,
  ]);

  useEffect(() => {
    if (
      manualMode ||
      !value.districtCode ||
      value.villageCode ||
      !value.village.trim() ||
      villages.length === 0
    ) {
      return;
    }

    const resolveKey = `${value.districtCode}|${value.village.trim()}`;
    if (attemptedResolveRef.current.villageKey === resolveKey) return;
    attemptedResolveRef.current.villageKey = resolveKey;

    const matched = findMatchingVillage(value.village, villages);
    if (matched) {
      hydrateAddress((prev) =>
        prev.villageCode
          ? prev
          : {
              ...prev,
              villageCode: matched.id,
              village: matched.name,
            },
      );
    }
  }, [
    manualMode,
    value.districtCode,
    value.villageCode,
    value.village,
    villages,
    hydrateAddress,
  ]);

  const selectedVillage = useMemo(
    () => villages.find((item) => item.id === value.villageCode) ?? null,
    [villages, value.villageCode],
  );

  const lastAutoCoordVillageRef = useRef<string>('');

  useEffect(() => {
    if (
      !withCoordinates ||
      !selectedVillage ||
      selectedVillage.latitude === undefined ||
      selectedVillage.longitude === undefined
    ) {
      return;
    }
    if (
      lastAutoCoordVillageRef.current !== selectedVillage.id &&
      !value.latitudeText.trim() &&
      !value.longitudeText.trim()
    ) {
      lastAutoCoordVillageRef.current = selectedVillage.id;
      onClearError('latitude');
      onClearError('longitude');
      onChange((prev) => ({
        ...prev,
        latitudeText: selectedVillage.latitude!.toFixed(6),
        longitudeText: selectedVillage.longitude!.toFixed(6),
      }));
    }
  }, [
    withCoordinates,
    selectedVillage,
    value.latitudeText,
    value.longitudeText,
    onChange,
    onClearError,
  ]);

  const hasVillageCoordinates = Boolean(
    selectedVillage?.latitude !== undefined && selectedVillage?.longitude !== undefined,
  );

  function handleSelectProvince(provinceCode: string) {
    if (provinceCode.startsWith(PRESERVED_TEXT_PREFIX)) return;
    const matched = provinces.find((item) => item.id === provinceCode);
    onClearError('province');
    onChange((prev) => ({
      ...prev,
      provinceCode,
      province: matched?.name ?? '',
      cityCode: '',
      city: '',
      districtCode: '',
      district: '',
      villageCode: '',
      village: '',
      postalCode: '',
    }));
  }

  function handleSelectCity(cityCode: string) {
    if (cityCode.startsWith(PRESERVED_TEXT_PREFIX)) return;
    const matched = cities.find((item) => item.id === cityCode);
    onClearError('city');
    onChange((prev) => ({
      ...prev,
      cityCode,
      city: matched?.name ?? '',
      districtCode: '',
      district: '',
      villageCode: '',
      village: '',
      postalCode: '',
    }));
  }

  function handleSelectDistrict(districtCode: string) {
    if (districtCode.startsWith(PRESERVED_TEXT_PREFIX)) return;
    const matched = districts.find((item) => item.id === districtCode);
    onClearError('district');
    onChange((prev) => ({
      ...prev,
      districtCode,
      district: matched?.name ?? '',
      villageCode: '',
      village: '',
      postalCode: '',
    }));
  }

  async function handleSelectVillage(villageCode: string) {
    if (villageCode.startsWith(PRESERVED_TEXT_PREFIX)) return;
    const matched = villages.find((item) => item.id === villageCode);
    onClearError('village');

    onChange((prev) => {
      const next: AddressDraft = {
        ...prev,
        villageCode,
        village: matched?.name ?? '',
      };
      if (
        withCoordinates &&
        matched?.latitude !== undefined &&
        matched?.longitude !== undefined
      ) {
        next.latitudeText = matched.latitude.toFixed(6);
        next.longitudeText = matched.longitude.toFixed(6);
      }
      return next;
    });

    if (withCoordinates && matched?.latitude !== undefined) {
      lastAutoCoordVillageRef.current = villageCode;
      onClearError('latitude');
      onClearError('longitude');
    }

    if (!villageCode) {
      onChange((prev) => ({ ...prev, postalCode: '' }));
      return;
    }

    setLoadingPostal(true);
    try {
      const foundPostal = await indonesiaRegionService.lookupPostalCode(villageCode);
      if (foundPostal) {
        onClearError('postalCode');
        onChange((prev) =>
          prev.villageCode === villageCode ? { ...prev, postalCode: foundPostal } : prev,
        );
      }
    } finally {
      setLoadingPostal(false);
    }
  }

  function handleApplyVillageCoordinates() {
    if (
      selectedVillage?.latitude === undefined ||
      selectedVillage?.longitude === undefined
    ) {
      return;
    }
    onClearError('latitude');
    onClearError('longitude');
    onChange((prev) => ({
      ...prev,
      latitudeText: selectedVillage.latitude!.toFixed(6),
      longitudeText: selectedVillage.longitude!.toFixed(6),
    }));
  }

  return (
    <FormSectionCard
      as="fieldset"
      title={title}
      bodyClassName="space-y-5"
      headerExtra={
        <>
          {headerExtra}
          <button
            type="button"
            disabled={disabled}
            onClick={() => setManualMode((prev) => !prev)}
            className="text-xs font-medium text-brand hover:underline disabled:opacity-50 cursor-pointer"
          >
            {manualMode ? 'Gunakan daftar wilayah otomatis' : 'Isi wilayah manual'}
          </button>
        </>
      }
    >

      {regionError ? (
        <p className="text-xs text-ink-secondary bg-surface-subtle border border-border-base rounded-md px-3 py-2">
          {regionError}
        </p>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <FormField id={provinceId} label="Provinsi" error={errors.province}>
          {manualMode ? (
            <TextInput
              id={provinceId}
              disabled={disabled}
              value={value.province}
              hasError={Boolean(errors.province)}
              onChange={(event) => {
                onClearError('province');
                onChange((prev) => ({
                  ...prev,
                  provinceCode: '',
                  province: event.target.value,
                }));
              }}
            />
          ) : (
            (() => {
              const preservedProvVal =
                !value.provinceCode && value.province.trim()
                  ? `${PRESERVED_TEXT_PREFIX}${value.province.trim()}`
                  : '';
              const hasCodeInList = Boolean(
                value.provinceCode && provinces.some((item) => item.id === value.provinceCode),
              );
              return (
                <SelectInput
                  id={provinceId}
                  disabled={disabled || loadingProvinces}
                  value={value.provinceCode || preservedProvVal}
                  hasError={Boolean(errors.province)}
                  placeholder=""
                  searchPlaceholder=""
                  onChange={(event) => handleSelectProvince(event.target.value)}
                >
                  <option value="" disabled />
                  {preservedProvVal ? (
                    <option value={preservedProvVal}>{value.province.trim()}</option>
                  ) : null}
                  {value.provinceCode && !hasCodeInList ? (
                    <option value={value.provinceCode}>
                      {value.province.trim() || value.provinceCode}
                    </option>
                  ) : null}
                  {provinces.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </SelectInput>
              );
            })()
          )}
        </FormField>

        <FormField id={cityId} label="Kota" error={errors.city}>
          {manualMode ? (
            <TextInput
              id={cityId}
              disabled={disabled}
              value={value.city}
              hasError={Boolean(errors.city)}
              onChange={(event) => {
                onClearError('city');
                onChange((prev) => ({
                  ...prev,
                  cityCode: '',
                  city: event.target.value,
                }));
              }}
            />
          ) : (
            (() => {
              const preservedCityVal =
                !value.cityCode && value.city.trim()
                  ? `${PRESERVED_TEXT_PREFIX}${value.city.trim()}`
                  : '';
              const hasCodeInList = Boolean(
                value.cityCode && cities.some((item) => item.id === value.cityCode),
              );
              return (
                <SelectInput
                  id={cityId}
                  disabled={disabled || loadingCities || (!value.provinceCode && !preservedCityVal)}
                  value={value.cityCode || preservedCityVal}
                  hasError={Boolean(errors.city)}
                  placeholder=""
                  searchPlaceholder=""
                  onChange={(event) => handleSelectCity(event.target.value)}
                >
                  <option value="" disabled />
                  {preservedCityVal ? (
                    <option value={preservedCityVal}>{value.city.trim()}</option>
                  ) : null}
                  {value.cityCode && !hasCodeInList ? (
                    <option value={value.cityCode}>
                      {value.city.trim() || value.cityCode}
                    </option>
                  ) : null}
                  {cities.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </SelectInput>
              );
            })()
          )}
        </FormField>

        <FormField id={districtId} label="Kecamatan" error={errors.district}>
          {manualMode ? (
            <TextInput
              id={districtId}
              disabled={disabled}
              value={value.district}
              hasError={Boolean(errors.district)}
              onChange={(event) => {
                onClearError('district');
                onChange((prev) => ({
                  ...prev,
                  districtCode: '',
                  district: event.target.value,
                }));
              }}
            />
          ) : (
            (() => {
              const preservedDistrictVal =
                !value.districtCode && value.district.trim()
                  ? `${PRESERVED_TEXT_PREFIX}${value.district.trim()}`
                  : '';
              const hasCodeInList = Boolean(
                value.districtCode && districts.some((item) => item.id === value.districtCode),
              );
              return (
                <SelectInput
                  id={districtId}
                  disabled={
                    disabled || loadingDistricts || (!value.cityCode && !preservedDistrictVal)
                  }
                  value={value.districtCode || preservedDistrictVal}
                  hasError={Boolean(errors.district)}
                  placeholder=""
                  searchPlaceholder=""
                  onChange={(event) => handleSelectDistrict(event.target.value)}
                >
                  <option value="" disabled />
                  {preservedDistrictVal ? (
                    <option value={preservedDistrictVal}>{value.district.trim()}</option>
                  ) : null}
                  {value.districtCode && !hasCodeInList ? (
                    <option value={value.districtCode}>
                      {value.district.trim() || value.districtCode}
                    </option>
                  ) : null}
                  {districts.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </SelectInput>
              );
            })()
          )}
        </FormField>

        <FormField id={villageId} label="Desa" error={errors.village}>
          {manualMode ? (
            <TextInput
              id={villageId}
              disabled={disabled}
              value={value.village}
              hasError={Boolean(errors.village)}
              onChange={(event) => {
                onClearError('village');
                onChange((prev) => ({
                  ...prev,
                  villageCode: '',
                  village: event.target.value,
                }));
              }}
            />
          ) : (
            (() => {
              const preservedVillageVal =
                !value.villageCode && value.village.trim()
                  ? `${PRESERVED_TEXT_PREFIX}${value.village.trim()}`
                  : '';
              const hasCodeInList = Boolean(
                value.villageCode && villages.some((item) => item.id === value.villageCode),
              );
              return (
                <SelectInput
                  id={villageId}
                  disabled={
                    disabled || loadingVillages || (!value.districtCode && !preservedVillageVal)
                  }
                  value={value.villageCode || preservedVillageVal}
                  hasError={Boolean(errors.village)}
                  placeholder=""
                  searchPlaceholder=""
                  onChange={(event) => void handleSelectVillage(event.target.value)}
                >
                  <option value="" disabled />
                  {preservedVillageVal ? (
                    <option value={preservedVillageVal}>{value.village.trim()}</option>
                  ) : null}
                  {value.villageCode && !hasCodeInList ? (
                    <option value={value.villageCode}>
                      {value.village.trim() || value.villageCode}
                    </option>
                  ) : null}
                  {villages.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </SelectInput>
              );
            })()
          )}
        </FormField>
      </div>

      <div className="grid grid-cols-3 gap-3.5">
        <FormField id={rtId} label="RT" error={errors.rt}>
          <TextInput
            id={rtId}
            disabled={disabled}
            value={value.rt}
            hasError={Boolean(errors.rt)}
            inputMode="numeric"
            maxLength={5}
            onChange={(event) => {
              onClearError('rt');
              onChange((prev) => ({ ...prev, rt: event.target.value }));
            }}
          />
        </FormField>

        <FormField id={rwId} label="RW" error={errors.rw}>
          <TextInput
            id={rwId}
            disabled={disabled}
            value={value.rw}
            hasError={Boolean(errors.rw)}
            inputMode="numeric"
            maxLength={5}
            onChange={(event) => {
              onClearError('rw');
              onChange((prev) => ({ ...prev, rw: event.target.value }));
            }}
          />
        </FormField>

        <FormField
          id={postalCodeId}
          label="Kode Pos"
          optionalText={loadingPostal ? 'Mencari...' : undefined}
          helperText="Terisi otomatis berdasarkan kelurahan/desa jika tersedia."
          error={errors.postalCode}
        >
          <TextInput
            id={postalCodeId}
            disabled={disabled}
            value={value.postalCode}
            hasError={Boolean(errors.postalCode)}
            inputMode="numeric"
            maxLength={5}
            onChange={(event) => {
              onClearError('postalCode');
              onChange((prev) => ({ ...prev, postalCode: event.target.value }));
            }}
          />
        </FormField>
      </div>

      <FormField
        id={detailId}
        label="Detail"
        helperText="Isi manual nama jalan, gang, blok, nomor rumah, atau kampung."
        error={errors.detail}
      >
        <TextArea
          id={detailId}
          disabled={disabled}
          value={value.detail}
          hasError={Boolean(errors.detail)}
          onChange={(event) => {
            onClearError('detail');
            onChange((prev) => ({ ...prev, detail: event.target.value }));
          }}
        />
      </FormField>

      {withCoordinates ? (
        <CoordinateFields
          latitudeText={value.latitudeText}
          longitudeText={value.longitudeText}
          latitudeError={errors.latitude}
          longitudeError={errors.longitude}
          disabled={disabled}
          hasVillageCoordinates={hasVillageCoordinates}
          onChangeCoordinates={(latText, lngText) =>
            onChange((prev) => ({
              ...prev,
              latitudeText: latText,
              longitudeText: lngText,
            }))
          }
          onApplyVillageCoordinates={handleApplyVillageCoordinates}
          onClearError={onClearError}
        />
      ) : null}
    </FormSectionCard>
  );
}
