import { FileCheck2, RotateCcw } from 'lucide-react';
import { useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { Button } from '../../../components/button';
import { FormField, SelectInput, TextArea, TextInput } from '../../../components/form-field';
import {
  FORM_CARD_GRADIENT_LINE_CLASS,
  FORM_CARD_TITLE_CLASS,
  FORM_SECTION_CARD_SHELL_CLASS,
  FormSectionCard,
} from '../../../components/form-section-card';
import {
  createKpiRecordInputSchema,
  type CreateKpiRecordInput,
  type KpiPeriodType,
  type KpiRecordEntry,
  type KpiScoringInputMode,
} from '../../../data/schemas/kpi-record-schema';
import { evaluateKpiRecord } from '../../../features/kpi/kpi-calculator';
import { formatRating5Id, KpiScoringModeSwitch } from './kpi-rating-input';
import { KpiRecordEntryGroup, type EditableKpiEntryState } from './kpi-record-section';

export interface KpiRecordFormHandle {
  submitForPreview: () => CreateKpiRecordInput | null;
}

export interface KpiRecordFormProps {
  ref?: Ref<KpiRecordFormHandle>;
  initialValues: CreateKpiRecordInput;
  onPreview: (input: CreateKpiRecordInput) => void;
  onReset: () => void;
}

function toEditableEntries(entries: readonly KpiRecordEntry[]): EditableKpiEntryState[] {
  return entries.map((entry) => ({
    ...entry,
    targetInput: entry.targetValue === null ? '' : String(entry.targetValue),
    actualInput: entry.actualValue === null ? '' : String(entry.actualValue),
    ratingScore: entry.ratingScore ?? null,
  }));
}

function resolveInitialInputMode(initialValues: CreateKpiRecordInput): KpiScoringInputMode {
  if (initialValues.inputMode) {
    return initialValues.inputMode;
  }
  const hasLegacyActual =
    initialValues.generalEntries.some(
      (entry) => entry.actualValue !== null && (entry.ratingScore ?? null) === null,
    ) ||
    initialValues.roleEntries.some(
      (entry) => entry.actualValue !== null && (entry.ratingScore ?? null) === null,
    );
  return hasLegacyActual ? 'target-actual' : 'rating-scale';
}

function parseOptionalNumber(raw: string): { ok: true; value: number | null } | { ok: false } {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { ok: true, value: null };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) {
    return { ok: false };
  }
  return { ok: true, value: num };
}

function formatScoreDisplay(value: number | null): string {
  if (value === null) return '—';
  return value.toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function KpiRecordForm({ ref, initialValues, onPreview, onReset }: KpiRecordFormProps) {
  const [fullName, setFullName] = useState(initialValues.employee.fullName);
  const [employeeNumber, setEmployeeNumber] = useState(initialValues.employee.employeeNumber);
  const [evaluatorName, setEvaluatorName] = useState(initialValues.employee.evaluatorName);
  const [evaluatorTitle, setEvaluatorTitle] = useState(initialValues.employee.evaluatorTitle);
  const [periodType, setPeriodType] = useState<KpiPeriodType>(
    initialValues.period.periodType,
  );
  const [periodLabel, setPeriodLabel] = useState(initialValues.period.periodLabel);
  const [evaluationDate, setEvaluationDate] = useState(initialValues.period.evaluationDate);
  const [generalEntries, setGeneralEntries] = useState<EditableKpiEntryState[]>(() =>
    toEditableEntries(initialValues.generalEntries),
  );
  const [roleEntries, setRoleEntries] = useState<EditableKpiEntryState[]>(() =>
    toEditableEntries(initialValues.roleEntries),
  );
  const [inputMode, setInputMode] = useState<KpiScoringInputMode>(() =>
    resolveInitialInputMode(initialValues),
  );
  const [summaryNotes, setSummaryNotes] = useState(initialValues.summaryNotes);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const errorBannerRef = useRef<HTMLDivElement | null>(null);

  const isRatingMode = inputMode === 'rating-scale' || inputMode === 'seekbar';

  const livePayload = useMemo(() => {
    const mapEntries = (items: readonly EditableKpiEntryState[]): KpiRecordEntry[] =>
      items.map((item) => {
        const parsedTarget = parseOptionalNumber(item.targetInput);
        const parsedActual = parseOptionalNumber(item.actualInput);
        return {
          code: item.code,
          title: item.title,
          unit: item.unit,
          direction: item.direction,
          frequency: item.frequency,
          weight: item.weight,
          dataSource: item.dataSource,
          targetValue: parsedTarget.ok ? parsedTarget.value : null,
          actualValue: parsedActual.ok ? parsedActual.value : null,
          ratingScore: item.ratingScore,
          notes: item.notes,
        };
      });

    return {
      generalEntries: mapEntries(generalEntries),
      roleEntries: mapEntries(roleEntries),
    };
  }, [generalEntries, roleEntries]);

  const evaluation = useMemo(
    () =>
      evaluateKpiRecord({
        generalEntries: livePayload.generalEntries,
        roleEntries: livePayload.roleEntries,
        generalSharePercent: initialValues.composition.generalSharePercent,
        scoringMethod: isRatingMode ? 'rating' : 'target-actual',
      }),
    [livePayload, initialValues.composition.generalSharePercent, isRatingMode],
  );

  function updateEntry(
    section: 'general' | 'role',
    index: number,
    patch: Partial<EditableKpiEntryState>,
  ) {
    const updater = (prev: EditableKpiEntryState[]) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item));
    if (section === 'general') {
      setGeneralEntries(updater);
    } else {
      setRoleEntries(updater);
    }
  }

  function showValidationError(message: string) {
    setErrorMessage(message);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        errorBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  }

  function validateAndBuildInput(): CreateKpiRecordInput | null {
    setErrorMessage(null);

    const convertSection = (
      items: readonly EditableKpiEntryState[],
      sectionLabel: string,
    ): { ok: true; entries: KpiRecordEntry[] } | { ok: false; message: string } => {
      const converted: KpiRecordEntry[] = [];
      for (const item of items) {
        const parsedTarget = parseOptionalNumber(item.targetInput);
        if (!parsedTarget.ok) {
          return {
            ok: false,
            message: `Target pada ${sectionLabel} "${item.title}" harus berupa angka 0 atau lebih.`,
          };
        }
        const parsedActual = parseOptionalNumber(item.actualInput);
        if (!parsedActual.ok) {
          return {
            ok: false,
            message: `Realisasi pada ${sectionLabel} "${item.title}" harus berupa angka 0 atau lebih.`,
          };
        }
        converted.push({
          code: item.code,
          title: item.title,
          unit: item.unit,
          direction: item.direction,
          frequency: item.frequency,
          weight: item.weight,
          dataSource: item.dataSource,
          targetValue: parsedTarget.value,
          actualValue: parsedActual.value,
          ratingScore: item.ratingScore,
          notes: item.notes.trim(),
        });
      }
      return { ok: true, entries: converted };
    };

    const generalConverted = convertSection(generalEntries, 'KPI Umum');
    if (!generalConverted.ok) {
      showValidationError(generalConverted.message);
      return null;
    }

    const roleConverted = convertSection(roleEntries, 'KPI Khusus Posisi');
    if (!roleConverted.ok) {
      showValidationError(roleConverted.message);
      return null;
    }

    const candidateInput: CreateKpiRecordInput = {
      status: 'finalized',
      inputMode,
      roleCode: initialValues.roleCode,
      roleSlug: initialValues.roleSlug,
      roleTitle: initialValues.roleTitle,
      departmentCode: initialValues.departmentCode,
      departmentName: initialValues.departmentName,
      employee: {
        fullName: fullName.trim(),
        employeeNumber: employeeNumber.trim(),
        evaluatorName: evaluatorName.trim(),
        evaluatorTitle: evaluatorTitle.trim(),
      },
      period: {
        periodType,
        periodLabel: periodLabel.trim(),
        evaluationDate,
      },
      composition: initialValues.composition,
      generalEntries: generalConverted.entries,
      roleEntries: roleConverted.entries,
      summaryNotes: summaryNotes.trim(),
    };

    const parsed = createKpiRecordInputSchema.safeParse(candidateInput);
    if (!parsed.success) {
      showValidationError(
        parsed.error.issues[0]?.message ??
          'Periksa kembali kolom penilaian KPI yang belum lengkap.',
      );
      return null;
    }

    return parsed.data;
  }

  useImperativeHandle(ref, () => ({
    submitForPreview: validateAndBuildInput,
  }));

  function handlePreviewSubmit() {
    const validInput = validateAndBuildInput();
    if (validInput) {
      onPreview(validInput);
    }
  }

  const displayedTotal100 = evaluation.isFullyEvaluated
    ? evaluation.finalScore
    : evaluation.provisionalTotalScore;
  const displayedRating5 = evaluation.isFullyEvaluated
    ? evaluation.finalRating5
    : evaluation.provisionalRating5;

  return (
    <div className="space-y-6">
      {/* Live Composite Score Strip */}
      <section
        aria-label="Ringkasan nilai KPI staff"
        className="bg-surface border border-border-base rounded-lg p-5 sm:p-6"
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-ink-muted">
              Formulir Penilaian Record KPI — {initialValues.roleTitle}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-ink">
              Skor KPI Staff:{' '}
              <span className="tabular-nums">{formatScoreDisplay(displayedTotal100)}</span> / 100
              <span className="mx-2 text-ink-muted font-normal">·</span>
              <span className="tabular-nums text-brand">
                {formatRating5Id(displayedRating5)} / 5
              </span>
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Predikat: <span className="font-semibold text-ink">{evaluation.predicateLabel}</span>
            </p>
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 lg:pt-0 border-t lg:border-t-0 border-border-base text-xs tabular-nums">
            {evaluation.generalSharePercent > 0 ? (
              <div>
                <dt className="text-ink-muted">
                  KPI Umum ({evaluation.generalSharePercent}%)
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink">
                  {formatScoreDisplay(evaluation.generalContribution)} /{' '}
                  {evaluation.generalSharePercent}
                </dd>
              </div>
            ) : null}
            <div>
              <dt className="text-ink-muted">
                KPI Posisi ({evaluation.roleSharePercent}%)
              </dt>
              <dd className="mt-0.5 text-sm font-semibold text-ink">
                {formatScoreDisplay(evaluation.roleContribution)} / {evaluation.roleSharePercent}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">Kelengkapan</dt>
              <dd className="mt-0.5 text-sm font-semibold text-ink">
                {evaluation.general.evaluatedCount + evaluation.role.evaluatedCount} /{' '}
                {evaluation.general.totalCount + evaluation.role.totalCount} indikator
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {errorMessage ? (
        <div
          ref={errorBannerRef}
          role="alert"
          className="rounded-lg bg-danger-soft border border-danger px-4 py-3 text-sm text-danger leading-relaxed"
        >
          {errorMessage}
        </div>
      ) : null}

      {/* Employee & Evaluation Period */}
      <FormSectionCard
        title="I. Identitas Penilaian & Periode"
        ariaLabel="Identitas karyawan dan periode penilaian"
      >

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField id="kpi-rec-name" label="Nama Lengkap Karyawan" required>
            <TextInput
              id="kpi-rec-name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="Nama lengkap karyawan yang dinilai"
              required
            />
          </FormField>

          <FormField
            id="kpi-rec-nik"
            label="NIK / ID Karyawan"
            optionalText="opsional"
          >
            <TextInput
              id="kpi-rec-nik"
              value={employeeNumber}
              onChange={(event) => setEmployeeNumber(event.target.value)}
              placeholder="Contoh: PMPI-0142"
              className="tabular-nums"
            />
          </FormField>

          <FormField id="kpi-rec-evaluator" label="Nama Penilai" required>
            <TextInput
              id="kpi-rec-evaluator"
              value={evaluatorName}
              onChange={(event) => setEvaluatorName(event.target.value)}
              placeholder="Nama penilai kinerja"
              required
            />
          </FormField>

          <FormField
            id="kpi-rec-evaluator-title"
            label="Jabatan Penilai"
            optionalText="opsional"
          >
            <TextInput
              id="kpi-rec-evaluator-title"
              value={evaluatorTitle}
              onChange={(event) => setEvaluatorTitle(event.target.value)}
              placeholder="Contoh: Manajer Operasional / HRD"
            />
          </FormField>

          <FormField id="kpi-rec-period-type" label="Jenis Periode" required>
            <SelectInput
              id="kpi-rec-period-type"
              value={periodType}
              onChange={(event) => setPeriodType(event.target.value as KpiPeriodType)}
            >
              <option value="monthly">Bulanan</option>
              <option value="quarterly">Triwulanan</option>
              <option value="annual">Tahunan</option>
            </SelectInput>
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              id="kpi-rec-period-label"
              label="Periode Penilaian"
              required
              helperText="Misal: Desember 2026 atau Triwulan IV 2026"
            >
              <TextInput
                id="kpi-rec-period-label"
                value={periodLabel}
                onChange={(event) => setPeriodLabel(event.target.value)}
                required
              />
            </FormField>

            <FormField id="kpi-rec-eval-date" label="Tanggal Penilaian" required>
              <TextInput
                id="kpi-rec-eval-date"
                type="date"
                value={evaluationDate}
                onChange={(event) => setEvaluationDate(event.target.value)}
                className="tabular-nums"
                required
              />
            </FormField>
          </div>
        </div>
      </FormSectionCard>

      {/* Input Mode Switcher */}
      <KpiScoringModeSwitch value={inputMode} onChange={setInputMode} />

      {/* Unified KPI Evaluation Card (General 40% + Position 60% = 100%) */}
      <section
        aria-label="Penilaian KPI gabungan staff"
        className={FORM_SECTION_CARD_SHELL_CLASS}
      >
        <div
          aria-hidden="true"
          data-testid="form-card-gradient-line"
          className={FORM_CARD_GRADIENT_LINE_CLASS}
        />
        <div className="divide-y divide-border-base">
          <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className={FORM_CARD_TITLE_CLASS}>
              II. Penilaian Skor KPI Staff ({initialValues.roleTitle})
            </h2>
          </div>
          <div className="text-left sm:text-right text-xs tabular-nums">
            <p className="font-semibold text-ink">
              Total Sementara: {formatScoreDisplay(displayedTotal100)} / 100
            </p>
            <p className="text-brand font-semibold">
              Setara Rating: {formatRating5Id(displayedRating5)} / 5
            </p>
          </div>
        </div>

        {evaluation.generalSharePercent > 0 && generalEntries.length > 0 ? (
          <KpiRecordEntryGroup
            section="general"
            groupTitle={`Bagian A · KPI Umum Perusahaan — Standar HRD (${evaluation.generalSharePercent}%)`}
            groupSubtitle="Kedisiplinan, tata tertib, budaya kerja, dan kepatuhan standar perusahaan."
            sharePercent={evaluation.generalSharePercent}
            contributionScore={evaluation.generalContribution}
            inputMode={inputMode}
            entries={generalEntries}
            sectionEvaluation={evaluation.general}
            onUpdateEntry={(index, patch) => updateEntry('general', index, patch)}
          />
        ) : null}

        <KpiRecordEntryGroup
          section="role"
          groupTitle={
            evaluation.generalSharePercent > 0 && generalEntries.length > 0
              ? `Bagian B · KPI Khusus Posisi ${initialValues.roleTitle} (${evaluation.roleSharePercent}%)`
              : `KPI Khusus Posisi ${initialValues.roleTitle} (${evaluation.roleSharePercent}%)`
          }
          groupSubtitle="Indikator operasional dan pencapaian utama sesuai tanggung jawab posisi ini."
          sharePercent={evaluation.roleSharePercent}
          contributionScore={evaluation.roleContribution}
          inputMode={inputMode}
          entries={roleEntries}
          sectionEvaluation={evaluation.role}
          onUpdateEntry={(index, patch) => updateEntry('role', index, patch)}
        />
        </div>
      </section>

      {/* Summary Notes */}
      <FormSectionCard
        title="III. Catatan Evaluasi"
        ariaLabel="Catatan evaluasi keseluruhan"
        bodyClassName="space-y-3"
      >
        <FormField
          id="kpi-rec-summary-notes"
          label="Catatan Evaluasi & Rencana Tindak Lanjut"
          optionalText="opsional"
          helperText="Akan dicetak di bawah tabel penilaian sebagai ringkasan evaluasi atau arahan pembinaan."
        >
          <TextArea
            id="kpi-rec-summary-notes"
            rows={3}
            value={summaryNotes}
            onChange={(event) => setSummaryNotes(event.target.value)}
            placeholder="Tuliskan apresiasi capaian, area perbaikan, atau rencana tindak lanjut periode berikutnya..."
          />
        </FormField>
      </FormSectionCard>

      {/* Actions */}
      <div className="bg-surface border border-border-base rounded-lg px-5 py-4 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
        <Button type="button" variant="secondary" onClick={onReset}>
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          <span>Reset Formulir</span>
        </Button>

        <Button type="button" variant="primary" onClick={handlePreviewSubmit}>
          <FileCheck2 className="w-4 h-4" aria-hidden="true" />
          <span>Buat Pratinjau Cetak</span>
        </Button>
      </div>
    </div>
  );
}
