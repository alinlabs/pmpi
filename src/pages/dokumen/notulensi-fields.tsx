import {
  ArrowDown,
  ArrowUp,
  CheckSquare,
  ClipboardList,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '../../components/button';
import {
  FormField,
  SelectInput,
  TextArea,
  TextInput,
  type ComboboxOption,
} from '../../components/form-field';
import { ToggleSwitch } from '../../components/toggle-switch';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import {
  calculateNotulensiSummary,
  createEmptyNotulensiActionItem,
  createEmptyNotulensiDiscussion,
  createEmptyNotulensiParticipant,
  getNotulensiLabels,
  NOTULENSI_ACTION_STATUS_OPTIONS,
  NOTULENSI_ATTENDANCE_OPTIONS,
  NOTULENSI_MEDIA_OPTIONS,
  NOTULENSI_ROLE_SUGGESTIONS,
  type NotulensiActionItem,
  type NotulensiActionStatus,
  type NotulensiAttendanceStatus,
  type NotulensiDiscussionItem,
  type NotulensiMeetingMedia,
  type NotulensiParticipantItem,
} from '../../features/documents/notulensi';
import { formatContractPersonName } from '../../features/employees/employee-proper-case';
import type { DocumentFieldErrors, DocumentFormValues } from './document-form-helpers';

export interface NotulensiFieldsProps {
  values: DocumentFormValues;
  errors: DocumentFieldErrors;
  employees?: readonly EmployeeRecord[];
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
}

export function NotulensiFields({
  values,
  errors,
  employees = [],
  onFieldChange,
}: NotulensiFieldsProps) {
  const [selectedParticipantEmployeeId, setSelectedParticipantEmployeeId] = useState('');

  const labels = useMemo(() => getNotulensiLabels(values.typeCode), [values.typeCode]);
  const participants = values.notulensiParticipants;
  const discussions = values.notulensiDiscussions;
  const actionItems = values.notulensiActionItems;

  const summary = useMemo(
    () =>
      calculateNotulensiSummary({
        participants,
        discussionItems: discussions,
        actionItems,
      }),
    [participants, discussions, actionItems],
  );

  const employeeOptions = useMemo<ComboboxOption[]>(() => {
    const addedNames = new Set(
      participants.map((p) => p.name.trim().toLowerCase()).filter(Boolean),
    );
    return employees
      .slice()
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id-ID'))
      .map((emp) => {
        const cleanName = formatContractPersonName(emp.fullName);
        const alreadyAdded = addedNames.has(cleanName.toLowerCase());
        return {
          value: emp.id,
          label: alreadyAdded ? `${cleanName} (sudah ditambahkan)` : cleanName,
          trailingText: emp.position?.trim() || emp.department?.trim() || undefined,
          keywords: [emp.fullName, emp.employeeCode, emp.position, emp.department]
            .filter(Boolean)
            .join(' '),
        };
      });
  }, [employees, participants]);

  const picSuggestions = useMemo(() => {
    const names = new Set<string>();
    for (const p of participants) {
      if (p.name.trim()) names.add(p.name.trim());
    }
    for (const emp of employees) {
      if (emp.fullName.trim()) names.add(formatContractPersonName(emp.fullName));
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'id-ID'));
  }, [participants, employees]);

  function handleAddParticipantFromEmployee(employeeId: string) {
    if (!employeeId) return;
    const emp = employees.find((item) => item.id === employeeId);
    if (!emp) return;
    const cleanName = formatContractPersonName(emp.fullName);
    const next = [
      ...participants,
      createEmptyNotulensiParticipant({
        name: cleanName,
        position: emp.position?.trim() ?? '',
        department: emp.department?.trim() ?? '',
        role: labels.isBeritaAcara ? 'Pihak Terkait' : 'Peserta',
        attendanceStatus: 'HADIR',
      }),
    ];
    onFieldChange('notulensiParticipants', next);
    setSelectedParticipantEmployeeId('');
  }

  function handleAddManualParticipant() {
    onFieldChange('notulensiParticipants', [
      ...participants,
      createEmptyNotulensiParticipant({
        role: labels.isBeritaAcara ? 'Saksi' : 'Peserta',
      }),
    ]);
  }

  function handleUpdateParticipant(
    id: string,
    patch: Partial<Omit<NotulensiParticipantItem, 'id'>>,
  ) {
    onFieldChange(
      'notulensiParticipants',
      participants.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  function handleRemoveParticipant(id: string) {
    onFieldChange(
      'notulensiParticipants',
      participants.filter((item) => item.id !== id),
    );
  }

  function handleAddDiscussion() {
    onFieldChange('notulensiDiscussions', [
      ...discussions,
      createEmptyNotulensiDiscussion(),
    ]);
  }

  function handleUpdateDiscussion(
    id: string,
    patch: Partial<Omit<NotulensiDiscussionItem, 'id'>>,
  ) {
    onFieldChange(
      'notulensiDiscussions',
      discussions.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  function handleRemoveDiscussion(id: string) {
    if (discussions.length <= 1) {
      onFieldChange('notulensiDiscussions', [createEmptyNotulensiDiscussion()]);
      return;
    }
    onFieldChange(
      'notulensiDiscussions',
      discussions.filter((item) => item.id !== id),
    );
  }

  function handleMoveDiscussion(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= discussions.length) return;
    const copy = [...discussions];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onFieldChange('notulensiDiscussions', copy);
  }

  function handleAddActionItem() {
    onFieldChange('notulensiActionItems', [
      ...actionItems,
      createEmptyNotulensiActionItem(),
    ]);
  }

  function handleUpdateActionItem(
    id: string,
    patch: Partial<Omit<NotulensiActionItem, 'id'>>,
  ) {
    onFieldChange(
      'notulensiActionItems',
      actionItems.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  function handleRemoveActionItem(id: string) {
    onFieldChange(
      'notulensiActionItems',
      actionItems.filter((item) => item.id !== id),
    );
  }

  return (
    <div className="space-y-6">
      {/* Contextual Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-base bg-surface-subtle px-4 py-3 text-xs">
        <div className="space-y-0.5 min-w-0">
          <p className="font-semibold text-ink">{labels.subtypeShortLabel}</p>
          <p className="text-ink-secondary">{labels.pdfSubtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-secondary tabular-nums">
          <span>
            <strong className="text-ink">{summary.totalParticipants}</strong> peserta
            {summary.totalParticipants > 0 ? ` (${summary.hadirCount} hadir)` : ''}
          </span>
          <span>
            <strong className="text-ink">{summary.totalDiscussions}</strong> poin{' '}
            {labels.isBeritaAcara ? 'uraian' : 'bahasan'}
          </span>
          <span>
            <strong className="text-ink">{summary.totalActions}</strong> tindak lanjut
          </span>
        </div>
      </div>

      {/* A. Identitas & Waktu */}
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
          <FormField
            id="doc-notulensi-title"
            label={labels.titleLabel}
            required
            error={errors.notulensiTitle}
            className="sm:col-span-2"
          >
            <TextInput
              id="doc-notulensi-title"
              name="notulensiTitle"
              value={values.notulensiTitle}
              placeholder={labels.titlePlaceholder}
              onChange={(event) => onFieldChange('notulensiTitle', event.target.value)}
              hasError={Boolean(errors.notulensiTitle)}
              required
            />
          </FormField>

          <FormField
            id="doc-notulensi-letter-number"
            label="Nomor Dokumen / BA"
            optionalText="opsional"
            helperText="Isi bila dokumen memiliki nomor surat/berita acara internal. Jika kosong, hanya menampilkan nomor referensi lokal."
            error={errors.letterNumber}
          >
            <TextInput
              id="doc-notulensi-letter-number"
              name="letterNumber"
              value={values.letterNumber}
              placeholder="Contoh: 001/BA-HRGA/XII/2026"
              onChange={(event) => onFieldChange('letterNumber', event.target.value)}
              hasError={Boolean(errors.letterNumber)}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
          <FormField
            id="doc-notulensi-event-date"
            label={labels.dateLabel}
            required
            error={errors.eventDate}
          >
            <TextInput
              id="doc-notulensi-event-date"
              name="eventDate"
              type="date"
              value={values.eventDate}
              onChange={(event) => onFieldChange('eventDate', event.target.value)}
              hasError={Boolean(errors.eventDate)}
              className="tabular-nums"
              required
            />
          </FormField>

          <FormField
            id="doc-notulensi-start-time"
            label="Jam Mulai (WIB)"
            optionalText="opsional"
            error={errors.startTime}
          >
            <TextInput
              id="doc-notulensi-start-time"
              name="startTime"
              type="time"
              value={values.startTime}
              onChange={(event) => onFieldChange('startTime', event.target.value)}
              hasError={Boolean(errors.startTime)}
              className="tabular-nums"
            />
          </FormField>

          <FormField
            id="doc-notulensi-end-time"
            label="Jam Selesai (WIB)"
            optionalText="opsional"
            helperText="Kosongkan untuk mencetak 's.d. Selesai'."
            error={errors.endTime}
          >
            <TextInput
              id="doc-notulensi-end-time"
              name="endTime"
              type="time"
              value={values.endTime}
              onChange={(event) => onFieldChange('endTime', event.target.value)}
              hasError={Boolean(errors.endTime)}
              className="tabular-nums"
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
          <FormField
            id="doc-notulensi-media"
            label="Media / Format"
            error={errors.notulensiMedia}
          >
            <SelectInput
              id="doc-notulensi-media"
              name="notulensiMedia"
              value={values.notulensiMedia}
              onChange={(event) =>
                onFieldChange('notulensiMedia', event.target.value as NotulensiMeetingMedia)
              }
            >
              {NOTULENSI_MEDIA_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField
            id="doc-notulensi-location"
            label={labels.locationLabel}
            optionalText="opsional"
            error={errors.location}
          >
            <TextInput
              id="doc-notulensi-location"
              name="location"
              value={values.location}
              placeholder={labels.locationPlaceholder}
              onChange={(event) => onFieldChange('location', event.target.value)}
              hasError={Boolean(errors.location)}
            />
          </FormField>

          <FormField
            id="doc-notulensi-dept"
            label="Departemen / Unit Terkait"
            optionalText="opsional"
            error={errors.notulensiDepartmentUnit}
          >
            <TextInput
              id="doc-notulensi-dept"
              name="notulensiDepartmentUnit"
              value={values.notulensiDepartmentUnit}
              placeholder="Contoh: HRGA & Operasional"
              onChange={(event) =>
                onFieldChange('notulensiDepartmentUnit', event.target.value)
              }
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <FormField
            id="doc-notulensi-chairperson"
            label={labels.chairpersonLabel}
            optionalText="opsional"
            helperText="Jika kosong pada PDF, otomatis mengambil nama Pimpinan / Peninjau dari bagian atas."
          >
            <TextInput
              id="doc-notulensi-chairperson"
              name="notulensiChairperson"
              value={values.notulensiChairperson}
              placeholder={labels.chairpersonPlaceholder}
              onChange={(event) =>
                onFieldChange('notulensiChairperson', event.target.value)
              }
            />
          </FormField>

          <FormField
            id="doc-notulensi-reference"
            label="Dasar / Referensi Terkait"
            optionalText="opsional"
          >
            <TextInput
              id="doc-notulensi-reference"
              name="notulensiReferenceContext"
              value={values.notulensiReferenceContext}
              placeholder="Contoh: Undangan rapat / Laporan harian / Surat No. ..."
              onChange={(event) =>
                onFieldChange('notulensiReferenceContext', event.target.value)
              }
            />
          </FormField>
        </div>

        <FormField
          id="doc-notulensi-background"
          label={labels.backgroundLabel}
          optionalText="opsional"
        >
          <TextArea
            id="doc-notulensi-background"
            name="notulensiBackground"
            minLines={2}
            maxLines={6}
            value={values.notulensiBackground}
            placeholder={labels.backgroundPlaceholder}
            onChange={(event) => onFieldChange('notulensiBackground', event.target.value)}
          />
        </FormField>
      </div>

      {/* B. Daftar Hadir / Pihak Terlibat */}
      <div className="space-y-3 pt-4 border-t border-border-base/70">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Users className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
              <span>{labels.participantsSectionTitle}</span>
            </h3>
            <p className="text-xs text-ink-secondary">{labels.participantsSectionHint}</p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="notulensi-add-participant-manual"
            onClick={handleAddManualParticipant}
            className="shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tambah Manual</span>
          </Button>
        </div>

        {employees.length > 0 ? (
          <div className="max-w-md">
            <label htmlFor="doc-notulensi-pick-employee" className="sr-only">
              Pilih karyawan dari database untuk ditambahkan ke daftar hadir
            </label>
            <SelectInput
              id="doc-notulensi-pick-employee"
              value={selectedParticipantEmployeeId}
              options={employeeOptions}
              placeholder="Pilih karyawan dari database untuk ditambahkan..."
              searchPlaceholder="Cari nama, NIK, atau jabatan..."
              emptyText="Karyawan tidak ditemukan."
              onValueChange={handleAddParticipantFromEmployee}
              clearable
            />
          </div>
        ) : null}

        <datalist id="notulensi-role-suggestions">
          {NOTULENSI_ROLE_SUGGESTIONS.map((role) => (
            <option key={role} value={role} />
          ))}
        </datalist>

        {participants.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border-strong bg-surface-subtle/50 px-4 py-4 text-xs text-ink-secondary">
            Belum ada daftar hadir ditambahkan. Pilih karyawan di atas atau klik{' '}
            <strong className="text-ink">Tambah Manual</strong> (opsional).
          </div>
        ) : (
          <div className="space-y-2.5" data-testid="notulensi-participants-list">
            {participants.map((person, index) => (
              <div
                key={person.id}
                className="rounded-lg border border-border-base bg-surface-subtle/40 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink-secondary tabular-nums">
                    Peserta #{index + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveParticipant(person.id)}
                    aria-label={`Hapus peserta ${index + 1}${person.name ? ` (${person.name})` : ''}`}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-ink-muted hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Hapus</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
                  <div className="lg:col-span-3">
                    <label
                      htmlFor={`np-name-${person.id}`}
                      className="block text-[11px] font-medium text-ink-secondary mb-1"
                    >
                      Nama Lengkap
                    </label>
                    <TextInput
                      id={`np-name-${person.id}`}
                      value={person.name}
                      placeholder="Nama peserta / saksi"
                      onChange={(event) =>
                        handleUpdateParticipant(person.id, { name: event.target.value })
                      }
                      className="min-h-[38px] text-xs"
                    />
                  </div>
                  <div className="lg:col-span-3">
                    <label
                      htmlFor={`np-pos-${person.id}`}
                      className="block text-[11px] font-medium text-ink-secondary mb-1"
                    >
                      Jabatan
                    </label>
                    <TextInput
                      id={`np-pos-${person.id}`}
                      value={person.position ?? ''}
                      placeholder="Jabatan"
                      onChange={(event) =>
                        handleUpdateParticipant(person.id, { position: event.target.value })
                      }
                      className="min-h-[38px] text-xs"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label
                      htmlFor={`np-dept-${person.id}`}
                      className="block text-[11px] font-medium text-ink-secondary mb-1"
                    >
                      Unit / Dept
                    </label>
                    <TextInput
                      id={`np-dept-${person.id}`}
                      value={person.department ?? ''}
                      placeholder="Unit / Dept"
                      onChange={(event) =>
                        handleUpdateParticipant(person.id, { department: event.target.value })
                      }
                      className="min-h-[38px] text-xs"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label
                      htmlFor={`np-role-${person.id}`}
                      className="block text-[11px] font-medium text-ink-secondary mb-1"
                    >
                      Peran
                    </label>
                    <TextInput
                      id={`np-role-${person.id}`}
                      list="notulensi-role-suggestions"
                      value={person.role ?? ''}
                      placeholder="Peserta / Saksi"
                      onChange={(event) =>
                        handleUpdateParticipant(person.id, { role: event.target.value })
                      }
                      className="min-h-[38px] text-xs"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label
                      htmlFor={`np-status-${person.id}`}
                      className="block text-[11px] font-medium text-ink-secondary mb-1"
                    >
                      Kehadiran
                    </label>
                    <select
                      id={`np-status-${person.id}`}
                      value={person.attendanceStatus}
                      onChange={(event) =>
                        handleUpdateParticipant(person.id, {
                          attendanceStatus: event.target.value as NotulensiAttendanceStatus,
                        })
                      }
                      className="w-full min-h-[38px] rounded-lg border border-border-strong bg-surface px-2.5 text-xs text-ink focus:outline-none focus:border-brand"
                    >
                      {NOTULENSI_ATTENDANCE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-lg border border-border-base bg-surface-subtle px-3.5 py-2.5">
          <div className="space-y-0.5">
            <label
              htmlFor="doc-notulensi-participant-sign"
              className="block text-xs font-semibold text-ink cursor-pointer"
            >
              Kolom Paraf Peserta pada PDF
            </label>
            <p className="text-[11px] text-ink-secondary leading-snug">
              Menambahkan kolom kosong &ldquo;Paraf&rdquo; pada tabel daftar hadir untuk tanda
              tangan basah saat dicetak.
            </p>
          </div>
          <ToggleSwitch
            id="doc-notulensi-participant-sign"
            testId="notulensi-show-participant-signatures"
            checked={values.notulensiShowParticipantSignatures}
            onCheckedChange={(checked) =>
              onFieldChange('notulensiShowParticipantSignatures', checked)
            }
            ariaLabel="Sertakan kolom paraf peserta pada PDF"
            onLabel="Sertakan Paraf"
            offLabel="Tanpa Paraf"
            className="shrink-0"
          />
        </div>
      </div>

      {/* C. Pokok Bahasan / Kronologi & Keputusan */}
      <div className="space-y-3 pt-4 border-t border-border-base/70">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
              <span>{labels.discussionSectionTitle}</span>
            </h3>
            <p className="text-xs text-ink-secondary">{labels.discussionSectionHint}</p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="notulensi-add-discussion"
            onClick={handleAddDiscussion}
            className="shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tambah Poin</span>
          </Button>
        </div>

        {errors.notulensiDiscussions ? (
          <p role="alert" className="text-xs text-danger">
            {errors.notulensiDiscussions}
          </p>
        ) : null}

        <div className="space-y-3" data-testid="notulensi-discussions-list">
          {discussions.map((item, index) => (
            <div
              key={item.id}
              className="rounded-lg border border-border-base bg-surface overflow-hidden"
            >
              <div className="flex items-center justify-between gap-2 bg-surface-subtle border-b border-border-base px-3.5 py-2">
                <span className="text-xs font-semibold text-ink tabular-nums">
                  {labels.isBeritaAcara ? `Uraian #${index + 1}` : `Poin #${index + 1}`}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => handleMoveDiscussion(index, -1)}
                    aria-label={`Pindahkan poin ${index + 1} ke atas`}
                    className="p-1 rounded text-ink-muted hover:text-ink hover:bg-surface disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={index === discussions.length - 1}
                    onClick={() => handleMoveDiscussion(index, 1)}
                    aria-label={`Pindahkan poin ${index + 1} ke bawah`}
                    className="p-1 rounded text-ink-muted hover:text-ink hover:bg-surface disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveDiscussion(item.id)}
                    aria-label={`Hapus poin ${index + 1}${item.topic ? ` (${item.topic})` : ''}`}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-ink-muted hover:text-danger hover:bg-danger-soft cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Hapus</span>
                  </button>
                </div>
              </div>

              <div className="p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                  <FormField
                    id={`nd-topic-${item.id}`}
                    label={labels.topicLabel}
                    className="sm:col-span-2"
                  >
                    <TextInput
                      id={`nd-topic-${item.id}`}
                      value={item.topic}
                      placeholder={labels.topicPlaceholder}
                      onChange={(event) =>
                        handleUpdateDiscussion(item.id, { topic: event.target.value })
                      }
                    />
                  </FormField>
                  <FormField
                    id={`nd-speaker-${item.id}`}
                    label={labels.speakerLabel}
                    optionalText="opsional"
                  >
                    <TextInput
                      id={`nd-speaker-${item.id}`}
                      list="notulensi-pic-suggestions"
                      value={item.speaker ?? ''}
                      placeholder={labels.speakerPlaceholder}
                      onChange={(event) =>
                        handleUpdateDiscussion(item.id, { speaker: event.target.value })
                      }
                    />
                  </FormField>
                </div>

                <FormField id={`nd-notes-${item.id}`} label={labels.notesLabel}>
                  <TextArea
                    id={`nd-notes-${item.id}`}
                    minLines={2}
                    maxLines={8}
                    value={item.notes}
                    placeholder={labels.notesPlaceholder}
                    onChange={(event) =>
                      handleUpdateDiscussion(item.id, { notes: event.target.value })
                    }
                  />
                </FormField>

                <FormField
                  id={`nd-decision-${item.id}`}
                  label={labels.decisionLabel}
                  optionalText="opsional"
                >
                  <TextArea
                    id={`nd-decision-${item.id}`}
                    minLines={1}
                    maxLines={5}
                    value={item.decision ?? ''}
                    placeholder={labels.decisionPlaceholder}
                    onChange={(event) =>
                      handleUpdateDiscussion(item.id, { decision: event.target.value })
                    }
                  />
                </FormField>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* D. Kesimpulan & Catatan Penutup */}
      <div className="pt-4 border-t border-border-base/70">
        <FormField
          id="doc-notulensi-conclusion"
          label={labels.conclusionLabel}
          optionalText="opsional"
          error={errors.notulensiConclusion}
        >
          <TextArea
            id="doc-notulensi-conclusion"
            name="notulensiConclusion"
            minLines={2}
            maxLines={6}
            value={values.notulensiConclusion}
            placeholder={labels.conclusionPlaceholder}
            onChange={(event) => onFieldChange('notulensiConclusion', event.target.value)}
          />
        </FormField>
      </div>

      {/* E. Rencana Tindak Lanjut (Action Items) */}
      <div className="space-y-3 pt-4 border-t border-border-base/70">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
              <span>Rencana Tindak Lanjut (Action Items)</span>
            </h3>
            <p className="text-xs text-ink-secondary">
              Catat penugasan lanjutan, penanggung jawab (PIC), target tanggal, dan status
              penyelesaiannya (opsional).
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="notulensi-add-action"
            onClick={handleAddActionItem}
            className="shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tambah Tindak Lanjut</span>
          </Button>
        </div>

        <datalist id="notulensi-pic-suggestions">
          {picSuggestions.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>

        {actionItems.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border-strong bg-surface-subtle/50 px-4 py-3.5 text-xs text-ink-secondary">
            Belum ada rencana tindak lanjut. Klik{' '}
            <strong className="text-ink">Tambah Tindak Lanjut</strong> bila ada tugas yang perlu
            dipantau setelah rapat atau kejadian.
          </div>
        ) : (
          <div className="space-y-2.5" data-testid="notulensi-actions-list">
            {actionItems.map((action, index) => (
              <div
                key={action.id}
                className="rounded-lg border border-border-base bg-surface-subtle/40 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink-secondary tabular-nums">
                    Tindak Lanjut #{index + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveActionItem(action.id)}
                    aria-label={`Hapus tindak lanjut ${index + 1}`}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-ink-muted hover:text-danger hover:bg-danger-soft cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Hapus</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-start">
                  <div className="sm:col-span-2 lg:col-span-5">
                    <label
                      htmlFor={`na-task-${action.id}`}
                      className="block text-[11px] font-medium text-ink-secondary mb-1"
                    >
                      Uraian Tindak Lanjut
                    </label>
                    <TextInput
                      id={`na-task-${action.id}`}
                      value={action.task}
                      placeholder="Contoh: Kirim memo penyesuaian jadwal ke seluruh kepala shift"
                      onChange={(event) =>
                        handleUpdateActionItem(action.id, { task: event.target.value })
                      }
                      className="min-h-[38px] text-xs"
                    />
                  </div>
                  <div className="lg:col-span-3">
                    <label
                      htmlFor={`na-pic-${action.id}`}
                      className="block text-[11px] font-medium text-ink-secondary mb-1"
                    >
                      PIC / Penanggung Jawab
                    </label>
                    <TextInput
                      id={`na-pic-${action.id}`}
                      list="notulensi-pic-suggestions"
                      value={action.pic}
                      placeholder="Nama PIC / unit"
                      onChange={(event) =>
                        handleUpdateActionItem(action.id, { pic: event.target.value })
                      }
                      className="min-h-[38px] text-xs"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label
                      htmlFor={`na-due-${action.id}`}
                      className="block text-[11px] font-medium text-ink-secondary mb-1"
                    >
                      Target Tanggal
                    </label>
                    <TextInput
                      id={`na-due-${action.id}`}
                      type="date"
                      value={action.dueDate ?? ''}
                      onChange={(event) =>
                        handleUpdateActionItem(action.id, { dueDate: event.target.value })
                      }
                      className="min-h-[38px] text-xs tabular-nums"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label
                      htmlFor={`na-status-${action.id}`}
                      className="block text-[11px] font-medium text-ink-secondary mb-1"
                    >
                      Status
                    </label>
                    <select
                      id={`na-status-${action.id}`}
                      value={action.status}
                      onChange={(event) =>
                        handleUpdateActionItem(action.id, {
                          status: event.target.value as NotulensiActionStatus,
                        })
                      }
                      className="w-full min-h-[38px] rounded-lg border border-border-strong bg-surface px-2.5 text-xs text-ink focus:outline-none focus:border-brand"
                    >
                      {NOTULENSI_ACTION_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* F. Lampiran / Referensi Bukti */}
      <div className="pt-4 border-t border-border-base/70">
        <FormField
          id="doc-notulensi-attachment"
          label="Lampiran / Referensi Bukti Pendukung"
          optionalText="opsional"
          error={errors.attachmentNote}
        >
          <TextArea
            id="doc-notulensi-attachment"
            name="attachmentNote"
            minLines={1}
            maxLines={4}
            value={values.attachmentNote}
            placeholder="Contoh: Foto dokumentasi ruang rapat, rekap absensi, tangkapan layar CCTV, atau salinan surat terkait."
            onChange={(event) => onFieldChange('attachmentNote', event.target.value)}
          />
        </FormField>
      </div>
    </div>
  );
}
