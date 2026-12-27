import { LocateFixed, MapPin } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '../../components/button';
import { FormField, TextInput } from '../../components/form-field';

export interface CoordinateFieldsProps {
  latitudeText: string;
  longitudeText: string;
  latitudeError?: string;
  longitudeError?: string;
  disabled?: boolean;
  hasVillageCoordinates: boolean;
  onChangeCoordinates: (latitudeText: string, longitudeText: string) => void;
  onApplyVillageCoordinates: () => void;
  onClearError: (field: 'latitude' | 'longitude') => void;
}

export function CoordinateFields({
  latitudeText,
  longitudeText,
  latitudeError,
  longitudeError,
  disabled = false,
  hasVillageCoordinates,
  onChangeCoordinates,
  onApplyVillageCoordinates,
  onClearError,
}: CoordinateFieldsProps) {
  const latitudeId = useId();
  const longitudeId = useId();
  const [locating, setLocating] = useState(false);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);

  function handleUseDeviceLocation() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus('Browser pada perangkat ini tidak mendukung deteksi lokasi.');
      return;
    }
    setLocating(true);
    setGeoStatus(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        onClearError('latitude');
        onClearError('longitude');
        onChangeCoordinates(
          position.coords.latitude.toFixed(6),
          position.coords.longitude.toFixed(6),
        );
        setGeoStatus('Koordinat lokasi perangkat berhasil diambil.');
      },
      () => {
        setLocating(false);
        setGeoStatus('Izin lokasi ditolak atau koordinat perangkat tidak tersedia.');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  return (
    <div className="pt-3 border-t border-border-base space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-semibold text-ink-secondary">
          Koordinat Domisili (Latitude &amp; Longitude)
        </span>
        <div className="flex items-center gap-2 flex-wrap">
          {hasVillageCoordinates ? (
            <Button
              variant="tertiary"
              size="sm"
              disabled={disabled}
              onClick={() => {
                setGeoStatus('Koordinat titik desa/kelurahan diterapkan.');
                onApplyVillageCoordinates();
              }}
            >
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ambil Titik Desa</span>
            </Button>
          ) : null}
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            loading={locating}
            onClick={handleUseDeviceLocation}
          >
            <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Gunakan Lokasi Perangkat</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <FormField id={latitudeId} label="Latitude" error={latitudeError}>
          <TextInput
            id={latitudeId}
            disabled={disabled}
            value={latitudeText}
            hasError={Boolean(latitudeError)}
            inputMode="decimal"
            className="tabular-nums"
            onChange={(event) => {
              onClearError('latitude');
              onChangeCoordinates(event.target.value, longitudeText);
            }}
          />
        </FormField>

        <FormField id={longitudeId} label="Longitude" error={longitudeError}>
          <TextInput
            id={longitudeId}
            disabled={disabled}
            value={longitudeText}
            hasError={Boolean(longitudeError)}
            inputMode="decimal"
            className="tabular-nums"
            onChange={(event) => {
              onClearError('longitude');
              onChangeCoordinates(latitudeText, event.target.value);
            }}
          />
        </FormField>
      </div>

      {geoStatus ? <p className="text-xs text-ink-secondary">{geoStatus}</p> : null}
    </div>
  );
}
