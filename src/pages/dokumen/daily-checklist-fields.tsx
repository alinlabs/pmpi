import {
  CalendarCheck2,
  CheckSquare,
  LayoutTemplate,
  Plus,
  RectangleHorizontal,
  RectangleVertical,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '../../components/button';
import { Combobox } from '../../components/custom-select';
import { FormField, TextArea, TextInput } from '../../components/form-field';
import { ToggleSwitch } from '../../components/toggle-switch';
import {
  addDailyChecklistTask,
  buildDefaultDailyChecklistTasks,
  calculateDailyChecklistSummaryByRange,
  countInclusiveRangeDays,
  DEFAULT_DAILY_CHECKLIST_CATEGORIES,
  formatDailyChecklistOrientationLabel,
  formatDailyChecklistRangeLabel,
  getDaysInDateRange,
  getMonthDateBounds,
  MAX_DAILY_CHECKLIST_RANGE_DAYS,
  mergeDailyChecklistTasksForRange,
  removeDailyChecklistTask,
  resolveDailyChecklistPdfOrientation,
  resolveTaskCheckedDatesForRange,
  setDailyChecklistRowDates,
  toggleDailyChecklistDate,
  toggleDailyChecklistDateColumn,
  updateDailyChecklistTask,
  type DailyChecklistPdfOrientationSetting,
  type DailyChecklistTaskItem,
} from '../../features/documents/daily-checklist';
import { compareDateOnly, getTodayDateOnly, isValidDateOnly } from '../../lib/date-only';
import type { DocumentFieldErrors, DocumentFormValues } from './document-form-helpers';

export interface DailyChecklistFieldsProps {
  values: DocumentFormValues;
  errors: DocumentFieldErrors;
  workWeek?: readonly number[];
  holidays?: readonly string[];
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
}

export function DailyChecklistFields({
  values,
  errors,
  workWeek = [1, 2, 3, 4, 5, 6],
  holidays = [],
  onFieldChange,
}: DailyChecklistFieldsProps) {
  const [newTaskLabel, setNewTaskLabel] = useState('');
  const [newTaskCategory, setNewTaskCategory] = useState<string>(
    DEFAULT_DAILY_CHECKLIST_CATEGORIES[0],
  );
  const [showNotesEditor, setShowNotesEditor] = useState(false);

  const todayIso = getTodayDateOnly('Asia/Jakarta');
  const fallbackBounds = useMemo(
    () => getMonthDateBounds(values.dailyPeriodMonth || todayIso.slice(0, 7)),
    [values.dailyPeriodMonth, todayIso],
  );
  const startDate = values.startDate || fallbackBounds.startDate;
  const endDate = values.endDate || fallbackBounds.endDate;

  const spanDays = useMemo(
    () =>
      isValidDateOnly(startDate) && isValidDateOnly(endDate)
        ? countInclusiveRangeDays(startDate, endDate)
        : 0,
    [startDate, endDate],
  );
  const hasValidRange =
    isValidDateOnly(startDate) &&
    isValidDateOnly(endDate) &&
    compareDateOnly(startDate, endDate) <= 0 &&
    spanDays <= MAX_DAILY_CHECKLIST_RANGE_DAYS;

  const includeSunday = Boolean(values.dailyIncludeSunday);
  const effectiveWorkWeek = useMemo(
    () => (workWeek.includes(6) ? workWeek : [...workWeek, 6]),
    [workWeek],
  );

  const calendarDays = useMemo(
    () =>
      hasValidRange
        ? getDaysInDateRange(
            startDate,
            endDate,
            effectiveWorkWeek,
            holidays,
            MAX_DAILY_CHECKLIST_RANGE_DAYS,
            includeSunday,
          )
        : [],
    [hasValidRange, startDate, endDate, effectiveWorkWeek, holidays, includeSunday],
  );
  const workingDateIsos = useMemo(
    () => calendarDays.filter((item) => item.isWorkingDay).map((item) => item.dateIso),
    [calendarDays],
  );
  const tasks = useMemo(
    () =>
      hasValidRange
        ? mergeDailyChecklistTasksForRange(values.dailyChecklistTasks, startDate, endDate)
        : mergeDailyChecklistTasksForRange(
            values.dailyChecklistTasks,
            fallbackBounds.startDate,
            fallbackBounds.endDate,
          ),
    [
      hasValidRange,
      values.dailyChecklistTasks,
      startDate,
      endDate,
      fallbackBounds.startDate,
      fallbackBounds.endDate,
    ],
  );
  const summary = useMemo(
    () =>
      hasValidRange
        ? calculateDailyChecklistSummaryByRange(
            tasks,
            startDate,
            endDate,
            effectiveWorkWeek,
            holidays,
            includeSunday,
          )
        : calculateDailyChecklistSummaryByRange(
            tasks,
            fallbackBounds.startDate,
            fallbackBounds.endDate,
            effectiveWorkWeek,
            holidays,
            includeSunday,
          ),
    [
      hasValidRange,
      tasks,
      startDate,
      endDate,
      effectiveWorkWeek,
      holidays,
      includeSunday,
      fallbackBounds.startDate,
      fallbackBounds.endDate,
    ],
  );

  const todayInRange = useMemo(
    () => calendarDays.find((item) => item.dateIso === todayIso) ?? null,
    [calendarDays, todayIso],
  );

  const orientationDecision = useMemo(
    () =>
      resolveDailyChecklistPdfOrientation({
        setting: values.dailyPdfOrientation,
        dayCount: calendarDays.length,
        tasks,
      }),
    [values.dailyPdfOrientation, calendarDays.length, tasks],
  );
  const resolvedOrientationLabel = formatDailyChecklistOrientationLabel(
    orientationDecision.resolved,
  );

  function commitTasks(nextTasks: DailyChecklistTaskItem[]) {
    onFieldChange('dailyChecklistTasks', nextTasks);
  }

  function handleRangeStartChange(nextStart: string) {
    onFieldChange('startDate', nextStart);
    if (isValidDateOnly(nextStart)) {
      onFieldChange('dailyPeriodMonth', nextStart.slice(0, 7));
      const nextEnd =
        endDate && compareDateOnly(endDate, nextStart) < 0 ? nextStart : endDate;
      if (nextEnd !== endDate) {
        onFieldChange('endDate', nextEnd);
      }
      if (
        isValidDateOnly(nextEnd) &&
        compareDateOnly(nextStart, nextEnd) <= 0 &&
        countInclusiveRangeDays(nextStart, nextEnd) <= MAX_DAILY_CHECKLIST_RANGE_DAYS
      ) {
        commitTasks(mergeDailyChecklistTasksForRange(tasks, nextStart, nextEnd));
      }
    }
  }

  function handleRangeEndChange(nextEnd: string) {
    onFieldChange('endDate', nextEnd);
    if (
      isValidDateOnly(startDate) &&
      isValidDateOnly(nextEnd) &&
      compareDateOnly(startDate, nextEnd) <= 0 &&
      countInclusiveRangeDays(startDate, nextEnd) <= MAX_DAILY_CHECKLIST_RANGE_DAYS
    ) {
      commitTasks(mergeDailyChecklistTasksForRange(tasks, startDate, nextEnd));
    }
  }

  function handleToggleCell(code: string, dateIso: string) {
    commitTasks(toggleDailyChecklistDate(tasks, code, dateIso, startDate, endDate));
  }

  function handleToggleColumn(dateIso: string) {
    commitTasks(
      toggleDailyChecklistDateColumn(tasks, dateIso, startDate, endDate),
    );
  }

  function handleFillTaskWorkingDays(item: DailyChecklistTaskItem) {
    const resolvedDates = resolveTaskCheckedDatesForRange(item, calendarDays);
    const workingCount = workingDateIsos.filter((d) =>
      resolvedDates.includes(d),
    ).length;
    const allWorkingChecked =
      workingDateIsos.length > 0 && workingCount === workingDateIsos.length;
    commitTasks(
      setDailyChecklistRowDates(
        tasks,
        item.code,
        workingDateIsos,
        !allWorkingChecked,
        startDate,
        endDate,
      ),
    );
  }

  function handleAddTask() {
    const trimmed = newTaskLabel.trim();
    if (!trimmed) return;
    commitTasks(addDailyChecklistTask(tasks, trimmed, newTaskCategory));
    setNewTaskLabel('');
  }

  function handleResetChecklist() {
    commitTasks(buildDefaultDailyChecklistTasks());
  }

  const rangeLabel = hasValidRange
    ? formatDailyChecklistRangeLabel(startDate, endDate)
    : 'Rentang tanggal belum valid';
  const shortRangeLabel = hasValidRange
    ? formatDailyChecklistRangeLabel(startDate, endDate, true)
    : '—';

  return (
    <div className="space-y-5">
      {/* Date Range & Document Date */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
        <FormField
          id="doc-daily-start-date"
          label="Tanggal Awal"
          required
          helperText={
            hasValidRange
              ? `Menampilkan ${calendarDays.length} hari${includeSunday ? ' (termasuk Minggu)' : ' (tanpa Minggu)'} · ${summary.workingDaysCount} hari kerja efektif.`
              : undefined
          }
          error={errors.startDate}
        >
          <TextInput
            id="doc-daily-start-date"
            name="startDate"
            type="date"
            value={values.startDate}
            onChange={(event) => handleRangeStartChange(event.target.value)}
            hasError={Boolean(errors.startDate)}
            className="min-h-[44px] tabular-nums"
            required
          />
        </FormField>

        <FormField
          id="doc-daily-end-date"
          label="Tanggal Akhir"
          required
          helperText={`Maksimal ${MAX_DAILY_CHECKLIST_RANGE_DAYS} hari per lembar checklist.`}
          error={errors.endDate}
        >
          <TextInput
            id="doc-daily-end-date"
            name="endDate"
            type="date"
            value={values.endDate}
            min={values.startDate || undefined}
            onChange={(event) => handleRangeEndChange(event.target.value)}
            hasError={Boolean(errors.endDate)}
            className="min-h-[44px] tabular-nums"
            required
          />
        </FormField>

        <FormField
          id="doc-request-date"
          label="Tanggal Dokumen"
          required
          helperText="Tanggal pencetakan / pengesahan lembar checklist."
          error={errors.requestDate}
        >
          <TextInput
            id="doc-request-date"
            name="requestDate"
            type="date"
            value={values.requestDate}
            onChange={(event) => onFieldChange('requestDate', event.target.value)}
            hasError={Boolean(errors.requestDate)}
            className="min-h-[44px] tabular-nums"
            required
          />
        </FormField>
      </div>

      {/* Print & Calendar Settings */}
      <div className="rounded-lg border border-border-base bg-surface-subtle space-y-1">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 px-3.5 py-2.5">
          <div className="space-y-0.5">
            <label
              htmlFor="doc-daily-include-sunday"
              className="block text-xs font-semibold text-ink cursor-pointer"
            >
              Tanggal Libur (Hari Minggu)
            </label>
            <p className="text-[11px] text-ink-secondary leading-snug">
              Hari libur hanya berlaku untuk hari <strong>Minggu</strong> (hari Sabtu tetap masuk).{' '}
              {includeSunday
                ? 'Seekbar aktif: hari Minggu ikut tampil dan dicetak ke PDF.'
                : 'Seekbar nonaktif: hari Minggu disembunyikan dan tidak ikut dicetak ke PDF.'}
            </p>
          </div>
          <ToggleSwitch
            id="doc-daily-include-sunday"
            testId="daily-checklist-include-sunday"
            checked={includeSunday}
            onCheckedChange={(nextChecked) => onFieldChange('dailyIncludeSunday', nextChecked)}
            ariaLabel="Masukkan tanggal libur hari Minggu"
            onLabel="Aktif (Minggu Dicetak)"
            offLabel="Nonaktif (Tanpa Minggu)"
            className="shrink-0"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 px-3.5 py-2.5">
          <div className="space-y-0.5 min-w-0">
            <p id="doc-daily-orientation-label" className="text-xs font-semibold text-ink">
              Orientasi Cetak PDF
            </p>
            <p
              data-testid="daily-checklist-orientation-hint"
              className={`text-[11px] leading-snug ${
                orientationDecision.setting === 'portrait' &&
                orientationDecision.isTooDenseForPortrait
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-ink-secondary'
              }`}
            >
              {!hasValidRange ? (
                'Pilih rentang tanggal yang valid untuk menentukan orientasi cetak terbaik.'
              ) : orientationDecision.setting === 'auto' ? (
                orientationDecision.resolved === 'portrait' ? (
                  <>
                    Otomatis: <strong>A4 Portrait</strong> — {orientationDecision.dayCount} kolom
                    hari nyaman dicetak tegak (otomatis beralih ke Landscape jika melebihi{' '}
                    {orientationDecision.maxPortraitDays} kolom).
                  </>
                ) : (
                  <>
                    Otomatis: <strong>A4 Landscape</strong> — {orientationDecision.dayCount} kolom
                    hari terlalu padat untuk Portrait, dialihkan agar tabel tetap lega.
                  </>
                )
              ) : orientationDecision.setting === 'portrait' &&
                orientationDecision.isTooDenseForPortrait ? (
                <>
                  Manual: <strong>A4 Portrait</strong> — {orientationDecision.dayCount} kolom hari
                  cukup padat di posisi tegak. Pilih <strong>Auto</strong> atau{' '}
                  <strong>Landscape</strong> agar hasil cetak lebih lega.
                </>
              ) : (
                <>
                  Manual: lembar checklist selalu dicetak dalam ukuran{' '}
                  <strong>{resolvedOrientationLabel}</strong>.
                </>
              )}
            </p>
          </div>
          <div
            role="group"
            aria-labelledby="doc-daily-orientation-label"
            className="grid grid-cols-3 sm:inline-flex w-full sm:w-auto shrink-0 rounded-lg border border-border-base bg-surface p-0.5"
          >
            {(
              [
                { value: 'auto', label: 'Auto', Icon: LayoutTemplate },
                { value: 'portrait', label: 'Portrait', Icon: RectangleVertical },
                { value: 'landscape', label: 'Landscape', Icon: RectangleHorizontal },
              ] as const
            ).map(({ value, label, Icon }) => {
              const isSelected = orientationDecision.setting === value;
              return (
                <button
                  key={value}
                  type="button"
                  data-testid={`daily-checklist-orientation-${value}`}
                  aria-pressed={isSelected}
                  onClick={() =>
                    onFieldChange(
                      'dailyPdfOrientation',
                      value as DailyChecklistPdfOrientationSetting,
                    )
                  }
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-md transition-colors duration-150 cursor-pointer ${
                    isSelected
                      ? 'bg-[#1d4ed8] text-white shadow-xs'
                      : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quick Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
          <CalendarCheck2 className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
          <span>
            Klik kotak tanggal untuk mencentang harian, atau klik nomor tanggal di header tabel
            untuk menandai 1 hari penuh.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {todayInRange ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-testid="daily-checklist-mark-today"
              onClick={() => handleToggleColumn(todayInRange.dateIso)}
              className="!h-8 !min-h-[32px] text-xs"
            >
              <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tandai Tgl {todayInRange.day}</span>
            </Button>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowNotesEditor((prev) => !prev)}
            className="!h-8 !min-h-[32px] text-xs"
          >
            <span>{showNotesEditor ? 'Tutup Catatan Item' : 'Catatan per Item'}</span>
          </Button>
          <Button
            type="button"
            variant="tertiary"
            size="sm"
            onClick={handleResetChecklist}
            className="!h-8 !min-h-[32px] text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Daftar Bawaan</span>
          </Button>
        </div>
      </div>

      {errors.dailyChecklistTasks ? (
        <p role="alert" className="text-xs text-danger">
          {errors.dailyChecklistTasks}
        </p>
      ) : null}

      {!hasValidRange ? (
        <div
          role="alert"
          className="rounded-lg border border-danger/35 bg-danger-soft px-4 py-3 text-xs text-danger"
        >
          {spanDays > MAX_DAILY_CHECKLIST_RANGE_DAYS
            ? `Rentang tanggal saat ini ${spanDays} hari. Pilih maksimal ${MAX_DAILY_CHECKLIST_RANGE_DAYS} hari agar tabel checklist tampil utuh.`
            : 'Pastikan Tanggal Awal dan Tanggal Akhir valid serta Tanggal Akhir tidak lebih awal dari Tanggal Awal.'}
        </div>
      ) : (
        /* Date-Range Matrix Grid */
        <div className="rounded-lg border border-border-base bg-surface overflow-hidden">
          <div className="overflow-x-auto">
            <table
              className="w-full border-collapse text-xs"
              aria-label={`Matriks Checklist Daily HRD periode ${rangeLabel}`}
              data-testid="daily-checklist-matrix"
            >
              <thead>
                <tr className="bg-[#1d4ed8] text-white">
                  <th
                    scope="col"
                    rowSpan={2}
                    className="sticky left-0 z-20 w-9 min-w-[36px] bg-[#1d4ed8] border-r border-b border-[#1e40af] px-1.5 py-2 text-center font-semibold"
                  >
                    No
                  </th>
                  <th
                    scope="col"
                    rowSpan={2}
                    className="sticky left-9 z-20 min-w-[200px] sm:min-w-[275px] bg-[#1d4ed8] border-r border-b border-[#1e40af] px-2.5 py-2 text-left font-semibold"
                  >
                    Pekerjaan Harian HRD ({shortRangeLabel})
                  </th>
                  {calendarDays.map((dayInfo) => {
                    const isToday = dayInfo.dateIso === todayIso;
                    const headerBg = isToday
                      ? 'bg-[#1e3a8a]'
                      : !dayInfo.isWorkingDay
                        ? 'bg-[#2563eb]/90 text-white/85'
                        : 'bg-[#1d4ed8]';
                    return (
                      <th
                        key={`wd-${dayInfo.dateIso}`}
                        scope="col"
                        className={`min-w-[32px] w-8 px-0.5 pt-1.5 pb-0.5 text-center border-r border-[#1e40af] font-medium text-[10px] leading-none ${headerBg}`}
                        title={`${dayInfo.weekdayShort}, ${dayInfo.dateIso}${dayInfo.isHoliday ? ' (Hari Libur)' : dayInfo.isSunday ? ' (Minggu)' : ''}`}
                      >
                        {dayInfo.weekdayInitial}
                      </th>
                    );
                  })}
                  <th
                    scope="col"
                    rowSpan={2}
                    className="w-[84px] min-w-[84px] bg-[#1d4ed8] border-b border-[#1e40af] px-1.5 py-2 text-center font-semibold"
                  >
                    Aksi
                  </th>
                </tr>
                <tr className="bg-[#1d4ed8] text-white">
                  {calendarDays.map((dayInfo) => {
                    const isToday = dayInfo.dateIso === todayIso;
                    const colCount = summary.perDateCount[dayInfo.dateIso] ?? 0;
                    const allMarked = tasks.length > 0 && colCount === tasks.length;
                    const headerBg = isToday
                      ? 'bg-[#1e3a8a] underline'
                      : !dayInfo.isWorkingDay
                        ? 'bg-[#2563eb]/90 text-white/85'
                        : 'bg-[#1d4ed8]';
                    return (
                      <th
                        key={`day-${dayInfo.dateIso}`}
                        scope="col"
                        className={`min-w-[32px] w-8 px-0.5 pb-1.5 pt-0.5 text-center border-r border-b border-[#1e40af] ${headerBg}`}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleColumn(dayInfo.dateIso)}
                          title={
                            allMarked
                              ? `Kosongkan semua centang ${dayInfo.dateIso}`
                              : `Centang semua tugas ${dayInfo.dateIso}`
                          }
                          aria-label={`Tandai semua pekerjaan tanggal ${dayInfo.day} (${dayInfo.dateIso})`}
                          className="w-full h-5 inline-flex items-center justify-center rounded font-semibold text-[11px] tabular-nums hover:bg-white/20 cursor-pointer"
                        >
                          {dayInfo.day}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-base">
                {tasks.map((item, idx) => {
                  const checkedDates = resolveTaskCheckedDatesForRange(item, calendarDays);
                  const checkedSet = new Set(checkedDates);
                  const rowCount = checkedSet.size;
                  return (
                    <tr
                      key={item.code}
                      className="group hover:bg-surface-subtle/60 transition-colors duration-100"
                    >
                      <td className="sticky left-0 z-10 bg-surface group-hover:bg-surface-subtle border-r border-border-base px-1.5 py-3 text-center text-ink-muted tabular-nums align-middle">
                        {idx + 1}
                      </td>
                      <td className="sticky left-9 z-10 bg-surface group-hover:bg-surface-subtle border-r border-border-base px-3 py-3 align-middle">
                        <div className="space-y-1">
                          <TextArea
                            value={item.label}
                            minLines={1}
                            maxLines={4}
                            aria-label={`Nama pekerjaan baris ${idx + 1}`}
                            onChange={(event) =>
                              commitTasks(
                                updateDailyChecklistTask(tasks, item.code, {
                                  label: event.target.value,
                                }),
                              )
                            }
                            className="!min-h-0 !bg-transparent !text-[13px] !font-medium !text-ink !px-1 !py-0.5 !leading-snug !border-transparent focus:!border-border-base focus:!bg-surface-subtle !rounded"
                          />
                          {showNotesEditor ? (
                            <input
                              type="text"
                              value={item.note ?? ''}
                              placeholder="Catatan kendala / progres item..."
                              aria-label={`Catatan untuk ${item.label}`}
                              onChange={(event) =>
                                commitTasks(
                                  updateDailyChecklistTask(tasks, item.code, {
                                    note: event.target.value,
                                  }),
                                )
                              }
                              className="w-full bg-surface-subtle text-[11px] text-ink-secondary rounded px-2 py-1 border border-border-base focus:outline-none focus:border-brand"
                            />
                          ) : null}
                        </div>
                      </td>

                      {calendarDays.map((dayInfo) => {
                        const isChecked = checkedSet.has(dayInfo.dateIso);
                        const isToday = dayInfo.dateIso === todayIso;
                        const cellBg = isChecked
                          ? 'bg-brand-soft/40'
                          : !dayInfo.isWorkingDay
                            ? 'bg-surface-subtle/90'
                            : isToday
                              ? 'bg-brand-soft/15'
                              : '';

                        return (
                          <td
                            key={`${item.code}-${dayInfo.dateIso}`}
                            className={`border-r border-border-base p-0 text-center align-middle ${cellBg}`}
                          >
                            <label
                              htmlFor={`dly-${item.code}-${dayInfo.dateIso}`}
                              className="flex items-center justify-center w-full min-h-[52px] cursor-pointer hover:bg-brand-soft/30"
                              title={`${item.label} — ${dayInfo.dateIso}`}
                            >
                              <input
                                id={`dly-${item.code}-${dayInfo.dateIso}`}
                                type="checkbox"
                                checked={isChecked}
                                aria-label={`${item.label} tanggal ${dayInfo.day} (${dayInfo.dateIso})`}
                                onChange={() => handleToggleCell(item.code, dayInfo.dateIso)}
                                className="w-4 h-4 rounded border-border-strong accent-brand cursor-pointer"
                              />
                            </label>
                          </td>
                        );
                      })}

                      <td className="px-1.5 py-2.5 text-center align-middle">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleFillTaskWorkingDays(item)}
                            title="Centang / kosongkan seluruh hari kerja efektif pada periode ini"
                            className="px-1.5 py-1 rounded border border-border-base bg-surface text-[11px] font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle cursor-pointer"
                          >
                            Kerja
                          </button>
                          {tasks.length > 1 ? (
                            <button
                              type="button"
                              onClick={() => commitTasks(removeDailyChecklistTask(tasks, item.code))}
                              aria-label={`Hapus item ${item.label}`}
                              title="Hapus item pekerjaan"
                              className="p-1 rounded text-ink-muted hover:text-danger hover:bg-danger-soft cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Custom Task */}
      <div className="rounded-lg border border-border-base bg-surface-subtle p-3.5 space-y-2.5">
        <p className="text-xs font-semibold text-ink">
          Tambah Aktivitas Harian HRD Tambahan (Opsional)
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_200px_auto] gap-2.5 items-end">
          <div>
            <label htmlFor="doc-daily-new-task-label" className="sr-only">
              Nama aktivitas harian baru
            </label>
            <TextInput
              id="doc-daily-new-task-label"
              value={newTaskLabel}
              placeholder="Contoh: Follow Up Jadwal Interview Kandidat / Cek Absen Driver"
              onChange={(event) => setNewTaskLabel(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  handleAddTask();
                }
              }}
              className="min-h-[40px]"
            />
          </div>
          <div>
            <label htmlFor="doc-daily-new-task-category" className="sr-only">
              Kategori aktivitas
            </label>
            <Combobox
              id="doc-daily-new-task-category"
              value={newTaskCategory}
              options={[
                ...DEFAULT_DAILY_CHECKLIST_CATEGORIES.map((cat) => ({
                  value: cat,
                  label: cat,
                })),
                { value: 'Operasional Khusus', label: 'Operasional Khusus' },
              ]}
              allowCustomValue
              placeholder="Pilih kategori..."
              searchPlaceholder="Pilih atau ketik kategori..."
              onValueChange={(nextCategory) => setNewTaskCategory(nextCategory)}
              className="min-h-[40px] text-xs"
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="daily-checklist-add-task"
            disabled={!newTaskLabel.trim()}
            onClick={handleAddTask}
            className="!min-h-[40px]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Tambah Baris</span>
          </Button>
        </div>
      </div>

      {/* General Notes */}
      <FormField
        id="doc-daily-notes"
        label="Catatan & Evaluasi Bulanan HRD"
        optionalText="opsional"
        helperText="Ringkasan kendala absensi, follow up penting, atau catatan supervisi selama periode berjalan."
        error={errors.notes}
      >
        <TextArea
          id="doc-daily-notes"
          name="notes"
          minLines={2}
          maxLines={5}
          value={values.notes}
          placeholder="Contoh: Seluruh clock in/out periode berjalan telah direkonsiliasi; follow up perpanjangan PKWT area operasional selesai."
          onChange={(event) => onFieldChange('notes', event.target.value)}
          hasError={Boolean(errors.notes)}
        />
      </FormField>

      <div className="rounded-lg border border-border-base bg-surface-subtle px-4 py-3 text-xs text-ink-secondary leading-relaxed">
        Format PDF Checklist Daily saat ini akan dicetak dalam ukuran{' '}
        <strong>{resolvedOrientationLabel}</strong> (
        {orientationDecision.setting === 'auto' ? 'mode otomatis' : 'pilihan manual'}) agar seluruh
        kolom tanggal ({shortRangeLabel}) serta rincian pekerjaan harian HRD terbaca rapi. Setelah
        disimpan, Anda dapat langsung menekan <strong>Buat Daily Report</strong> untuk menyusun
        laporan berpenjabaran detail dari checklist ini.
      </div>
    </div>
  );
}
