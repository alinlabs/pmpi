import { useEffect, useState } from 'react';
import {
  indonesiaRegionService,
  type RegionItem,
} from '../../features/employees/indonesia-region-service';

export interface UseCascadingRegionsParams {
  provinceCode: string;
  cityCode: string;
  districtCode: string;
}

export function useCascadingRegions({
  provinceCode,
  cityCode,
  districtCode,
}: UseCascadingRegionsParams) {
  const [provinces, setProvinces] = useState<RegionItem[]>([]);
  const [cities, setCities] = useState<RegionItem[]>([]);
  const [districts, setDistricts] = useState<RegionItem[]>([]);
  const [villages, setVillages] = useState<RegionItem[]>([]);

  const [loadingProvinces, setLoadingProvinces] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [loadingVillages, setLoadingVillages] = useState(false);
  const [regionError, setRegionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingProvinces(true);
    setRegionError(null);
    indonesiaRegionService
      .listProvinces()
      .then((list) => {
        if (!cancelled) setProvinces(list);
      })
      .catch(() => {
        if (!cancelled) {
          setRegionError('Daftar wilayah daring tidak terjangkau. Gunakan pengisian manual.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingProvinces(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!provinceCode) {
      setCities([]);
      return;
    }
    let cancelled = false;
    setLoadingCities(true);
    indonesiaRegionService
      .listCities(provinceCode)
      .then((list) => {
        if (!cancelled) setCities(list);
      })
      .catch(() => {
        if (!cancelled) setCities([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingCities(false);
      });
    return () => {
      cancelled = true;
    };
  }, [provinceCode]);

  useEffect(() => {
    if (!cityCode) {
      setDistricts([]);
      return;
    }
    let cancelled = false;
    setLoadingDistricts(true);
    indonesiaRegionService
      .listDistricts(cityCode)
      .then((list) => {
        if (!cancelled) setDistricts(list);
      })
      .catch(() => {
        if (!cancelled) setDistricts([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingDistricts(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cityCode]);

  useEffect(() => {
    if (!districtCode) {
      setVillages([]);
      return;
    }
    let cancelled = false;
    setLoadingVillages(true);
    indonesiaRegionService
      .listVillages(districtCode)
      .then((list) => {
        if (!cancelled) setVillages(list);
      })
      .catch(() => {
        if (!cancelled) setVillages([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingVillages(false);
      });
    return () => {
      cancelled = true;
    };
  }, [districtCode]);

  return {
    provinces,
    cities,
    districts,
    villages,
    loadingProvinces,
    loadingCities,
    loadingDistricts,
    loadingVillages,
    regionError,
  };
}
