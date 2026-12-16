import { FormField, TextInput } from '../../components/form-field';
import { ToggleSwitch } from '../../components/toggle-switch';
import { HRGA_SUMMON_TIMING_PRESETS } from '../../features/documents/hrga-summon-helpers';

export interface HrgaSummonSeekbarProps {
  summonToHrga: boolean;
  summonScheduleNote: string;
  onToggleChange: (nextValue: boolean) => void;
  onScheduleNoteChange: (nextValue: string) => void;
  scheduleError?: string;
}

export function HrgaSummonSeekbar({
  summonToHrga,
  summonScheduleNote,
  onToggleChange,
  onScheduleNoteChange,
  scheduleError,
}: HrgaSummonSeekbarProps) {
  const normalizedNote = summonScheduleNote.trim();

  function handleToggle(nextValue: boolean) {
    onToggleChange(nextValue);
    if (nextValue && !normalizedNote) {
      onScheduleNoteChange(HRGA_SUMMON_TIMING_PRESETS[0].value);
    }
  }

  return (
    <div
      data-testid="hrga-summon-seekbar-card"
      className={`rounded-lg border px-4 py-3.5 space-y-3 transition-colors duration-150 ${
        summonToHrga
          ? 'border-brand bg-brand-soft/35'
          : 'border-border-base bg-surface-subtle/60'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <label
            htmlFor="doc-summon-to-hrga"
            className="block text-sm font-medium text-ink cursor-pointer"
          >
            Pemanggilan Menghadap HRGA di Kantor
          </label>
          <p className="text-xs text-ink-secondary leading-relaxed">
            {summonToHrga
              ? 'Karyawan wajib menghadap / dipanggil ke kantor bertemu Bagian HRGA sesuai batas waktu di bawah.'
              : 'Aktifkan seekbar bila karyawan dipanggil menghadap ke kantor bertemu Bagian HRGA.'}
          </p>
        </div>

        <ToggleSwitch
          id="doc-summon-to-hrga"
          testId="doc-summon-hrga-switch"
          ariaLabel="Pemanggilan Menghadap HRGA di Kantor"
          checked={summonToHrga}
          onCheckedChange={handleToggle}
          onLabel="Dipanggil Menghadap"
          offLabel="Tidak Dipanggil"
          showStatusText
          className="shrink-0"
        />
      </div>

      {summonToHrga ? (
        <div className="pt-3 border-t border-border-base/80 space-y-3">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-ink-secondary">
              Pilih Ketentuan Waktu Menghadap (atau ubah manual di bawah)
            </span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Preset batas waktu menghadap HRGA">
              {HRGA_SUMMON_TIMING_PRESETS.map((preset) => {
                const isSelected = normalizedNote === preset.value;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`summon-preset-${preset.id}`}
                    aria-pressed={isSelected}
                    onClick={() => onScheduleNoteChange(preset.value)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-md border text-xs font-medium transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? 'border-brand bg-brand text-white'
                        : 'border-border-base bg-surface text-ink-secondary hover:text-ink hover:bg-surface-subtle'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <FormField
            id="doc-summon-schedule-note"
            label="Kapan Harus Menghadap / Jadwal & Tempat HRGA"
            optionalText="dapat disesuaikan"
            helperText="Misalnya 1x48 jam dari tanggal terbit surat, maksimal 2 hari, atau cantumkan hari, tanggal, jam, dan lokasi pertemuan."
            error={scheduleError}
          >
            <TextInput
              id="doc-summon-schedule-note"
              value={summonScheduleNote}
              onChange={(event) => onScheduleNoteChange(event.target.value)}
              hasError={Boolean(scheduleError)}
              placeholder="Contoh: 1x48 jam dari tanggal terbit surat / Senin, 14 Des 2026 pukul 10.00 WIB di Ruang HRGA"
            />
          </FormField>
        </div>
      ) : null}
    </div>
  );
}
