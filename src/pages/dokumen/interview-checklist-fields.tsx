import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  FormField,
  SelectInput,
  TextArea,
  TextInput,
} from '../../components/form-field';
import { FORM_SECTION_CARD_SHELL_CLASS } from '../../components/form-section-card';
import {
  INTERVIEW_COMPENSATION_DEFINITIONS,
  INTERVIEW_COMPENSATION_STATUS_OPTIONS,
  INTERVIEW_METHOD_OPTIONS,
  INTERVIEW_RECOMMENDATION_OPTIONS,
  INTERVIEW_SCORE_OPTIONS,
  INTERVIEW_SECTIONS,
  buildDefaultInterviewCriteriaItems,
  calculateInterviewScoreSummary,
  mergeInterviewCompensationItems,
  mergeInterviewCriteriaItems,
  mergeInterviewHandoverItems,
  type InterviewCompensationStatus,
  type InterviewHrRecommendation,
  type InterviewMethod,
  type InterviewScoreValue,
} from '../../features/documents/interview-checklist';
import type { DocumentFieldErrors, DocumentFormValues } from './document-form-helpers';

export interface InterviewChecklistFieldsProps {
  values: DocumentFormValues;
  errors: DocumentFieldErrors;
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
}

function getScoreActiveClasses(score: Exclude<InterviewScoreValue, ''>): string {
  switch (score) {
    case 'A':
      return 'bg-[#1d4ed8] border-[#1d4ed8] text-white font-semibold';
    case 'B':
      return 'bg-[#eff6ff] border-[#2563eb] text-[#1d4ed8] font-semibold';
    case 'C':
      return 'bg-danger-soft border-danger text-danger font-semibold';
  }
}

export function InterviewChecklistContextFields({
  values,
  errors,
  onFieldChange,
}: InterviewChecklistFieldsProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
      <FormField
        id="doc-interview-method"
        label="Metode Interview"
        error={errors.interviewMethod}
      >
        <SelectInput
          id="doc-interview-method"
          value={values.interviewMethod}
          onChange={(event) =>
            onFieldChange('interviewMethod', event.target.value as InterviewMethod)
          }
        >
          {INTERVIEW_METHOD_OPTIONS.map((method) => (
            <option key={method} value={method}>
              {method}
            </option>
          ))}
        </SelectInput>
      </FormField>

      <FormField
        id="doc-last-company"
        label="Perusahaan Terakhir"
        optionalText="opsional"
        error={errors.lastCompany}
      >
        <TextInput
          id="doc-last-company"
          value={values.lastCompany}
          placeholder="Mis. PT Sumber Makmur Logistik"
          onChange={(event) => onFieldChange('lastCompany', event.target.value)}
        />
      </FormField>

      <FormField
        id="doc-last-position"
        label="Jabatan Terakhir"
        optionalText="opsional"
        error={errors.lastPosition}
      >
        <TextInput
          id="doc-last-position"
          value={values.lastPosition}
          placeholder="Mis. Admin Operasional / Supervisor"
          onChange={(event) => onFieldChange('lastPosition', event.target.value)}
        />
      </FormField>

      <FormField
        id="doc-candidate-education"
        label="Pendidikan & Domisili Singkat"
        optionalText="opsional"
        error={errors.candidateEducation}
      >
        <TextInput
          id="doc-candidate-education"
          value={values.candidateEducation}
          placeholder="Mis. S1 Manajemen · Jakarta Utara"
          onChange={(event) => onFieldChange('candidateEducation', event.target.value)}
        />
      </FormField>
    </div>
  );
}

function InterviewDividerBanner({ title }: { title: string }) {
  return (
    <section
      aria-label={title}
      className="w-full rounded-lg bg-[#1d4ed8] px-5 py-3.5 text-center"
    >
      <h2 className="text-[14pt] font-bold leading-snug text-white">
        {title}
      </h2>
    </section>
  );
}

export function InterviewChecklistSectionsCards({
  values,
  errors,
  onFieldChange,
}: InterviewChecklistFieldsProps) {
  const [newHandoverTopic, setNewHandoverTopic] = useState('');

  const criteriaItems = mergeInterviewCriteriaItems(values.interviewCriteriaItems);
  const overallSummary = calculateInterviewScoreSummary(criteriaItems);
  const compensationItems = mergeInterviewCompensationItems(
    values.interviewCompensationItems,
  );
  const handoverItems = mergeInterviewHandoverItems(values.interviewHandoverItems);

  function handleResetScores() {
    onFieldChange('interviewCriteriaItems', buildDefaultInterviewCriteriaItems());
  }

  function handleCriterionChange(
    code: string,
    patch: { score?: InterviewScoreValue; note?: string },
  ) {
    const next = criteriaItems.map((item) => {
      if (item.code !== code) return item;
      const toggledScore =
        patch.score !== undefined
          ? item.score === patch.score
            ? ''
            : patch.score
          : item.score;
      return {
        ...item,
        score: toggledScore,
        ...(patch.note !== undefined ? { note: patch.note } : {}),
      };
    });
    onFieldChange('interviewCriteriaItems', next);
  }

  function handleCompensationChange(
    code: string,
    patch: {
      expectedValue?: string;
      status?: InterviewCompensationStatus;
      note?: string;
    },
  ) {
    const next = compensationItems.map((item) =>
      item.code === code
        ? {
            ...item,
            ...(patch.expectedValue !== undefined
              ? { expectedValue: patch.expectedValue }
              : {}),
            ...(patch.status !== undefined ? { status: patch.status } : {}),
            ...(patch.note !== undefined ? { note: patch.note } : {}),
          }
        : item,
    );
    onFieldChange('interviewCompensationItems', next);
  }

  function handleHandoverToggle(code: string, checked: boolean) {
    onFieldChange(
      'interviewHandoverItems',
      handoverItems.map((item) =>
        item.code === code ? { ...item, checked } : item,
      ),
    );
  }

  function handleHandoverNoteChange(code: string, note: string) {
    onFieldChange(
      'interviewHandoverItems',
      handoverItems.map((item) => (item.code === code ? { ...item, note } : item)),
    );
  }

  function handleHandoverRemove(code: string) {
    const next = handoverItems.filter((item) => item.code !== code);
    if (next.length > 0) {
      onFieldChange('interviewHandoverItems', next);
    }
  }

  function handleAddHandoverTopic() {
    const clean = newHandoverTopic.trim();
    if (!clean) return;
    const nextCode = `ho_custom_${Date.now()}`;
    onFieldChange('interviewHandoverItems', [
      ...handoverItems,
      { code: nextCode, label: clean, checked: true, note: '' },
    ]);
    setNewHandoverTopic('');
  }

  return (
    <>
      {/* Connected Card: Hasil Penilaian + Ringkasan & Skala Penilaian HR */}
      <section
        aria-label="Hasil Penilaian dan Ringkasan"
        className="relative min-w-0 w-full bg-surface border border-[#1d4ed8] rounded-lg overflow-hidden"
      >
        <div className="bg-[#1d4ed8] px-5 py-3.5 text-center">
          <h2 className="text-[14pt] font-bold leading-snug text-white">
            Hasil Penilaian
          </h2>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <div className="relative flex flex-col sm:flex-row items-center justify-center gap-2 min-h-[30px]">
            <h3 className="text-sm font-semibold text-ink text-center">
              Ringkasan
            </h3>
            <button
              type="button"
              onClick={handleResetScores}
              className="sm:absolute sm:right-0 sm:top-1/2 sm:-translate-y-1/2 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-border-base bg-surface text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors duration-150 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Kosongkan Nilai</span>
            </button>
          </div>

          <div className="overflow-hidden rounded-md border border-[#1d4ed8]/30">
            <table
              aria-label="Ringkasan Jumlah Nilai A, B, dan C"
              className="w-full table-fixed border-collapse text-center"
            >
              <thead>
                <tr className="bg-[#eff6ff] border-b border-[#1d4ed8]/25">
                  <th
                    scope="col"
                    className="py-2 px-3 text-xs font-bold text-[#1d4ed8] border-r border-[#1d4ed8]/20"
                  >
                    A
                  </th>
                  <th
                    scope="col"
                    className="py-2 px-3 text-xs font-bold text-[#1d4ed8] border-r border-[#1d4ed8]/20"
                  >
                    B
                  </th>
                  <th
                    scope="col"
                    className="py-2 px-3 text-xs font-bold text-[#1d4ed8]"
                  >
                    C
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-surface">
                  <td className="py-2.5 px-3 text-base font-bold text-ink tabular-nums border-r border-[#1d4ed8]/20">
                    {overallSummary.countA}
                  </td>
                  <td className="py-2.5 px-3 text-base font-bold text-ink tabular-nums border-r border-[#1d4ed8]/20">
                    {overallSummary.countB}
                  </td>
                  <td className="py-2.5 px-3 text-base font-bold text-ink tabular-nums">
                    {overallSummary.countC}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <p className="text-center text-xs font-normal text-ink-secondary leading-relaxed">
            A = Baik / Sesuai &nbsp;|&nbsp; B = Cukup / Perlu Pendalaman &nbsp;|&nbsp; C = Kurang / Belum Sesuai
          </p>
        </div>
      </section>

      {/* Sections A - D: Separate Top-Level Evaluation Cards */}
      {INTERVIEW_SECTIONS.map((section) => {
        const sectionItems = criteriaItems.filter(
          (item) => item.section === section.key,
        );
        const sectionSummary = calculateInterviewScoreSummary(sectionItems);

        return (
          <section
            key={section.key}
            aria-label={section.title}
            className={FORM_SECTION_CARD_SHELL_CLASS}
          >
            <div className="bg-[#1d4ed8] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-white">{section.title}</h3>
              </div>
              <span className="text-xs font-medium text-white tabular-nums whitespace-nowrap">
                {`A : ${sectionSummary.countA} · B : ${sectionSummary.countB} · C : ${sectionSummary.countC}`}
              </span>
            </div>

            <div className="divide-y divide-border-base">
              {sectionItems.map((item, idx) => (
                <div
                  key={item.code}
                  className="px-5 py-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-start hover:bg-surface-subtle/40 transition-colors duration-150"
                >
                  <div className="lg:col-span-5 flex items-start gap-2.5 pt-0.5">
                    <span className="text-xs font-medium text-ink-muted tabular-nums min-w-[20px] pt-0.5">
                      {idx + 1}.
                    </span>
                    <p className="text-sm text-ink leading-snug">{item.label}</p>
                  </div>

                  <div
                    className="lg:col-span-3 flex items-center gap-1.5"
                    role="group"
                    aria-label={`Skor ${item.label}`}
                  >
                    {INTERVIEW_SCORE_OPTIONS.map((opt) => {
                      const isSelected = item.score === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={isSelected}
                          title={`${opt.shortLabel} — ${opt.label}`}
                          onClick={() =>
                            handleCriterionChange(item.code, { score: opt.value })
                          }
                          className={`min-h-[40px] min-w-[42px] px-2.5 rounded-md border text-xs transition-colors duration-150 cursor-pointer tabular-nums ${
                            isSelected
                              ? getScoreActiveClasses(opt.value)
                              : 'bg-surface border-border-base text-ink-secondary hover:text-ink hover:bg-surface-subtle'
                          }`}
                        >
                          {opt.shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  <div className="lg:col-span-4">
                    <TextInput
                      id={`int-note-${item.code}`}
                      value={item.note ?? ''}
                      aria-label={`Catatan untuk ${item.label}`}
                      placeholder="Catatan HR (opsional)..."
                      onChange={(event) =>
                        handleCriterionChange(item.code, { note: event.target.value })
                      }
                      className="min-h-[40px] text-xs sm:text-sm"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })}

      {/* Divider Banner: Kompensasi, Handover & Rekomendasi */}
      <InterviewDividerBanner title="Kompensasi, Handover & Rekomendasi" />

      {/* Compensation, Benefit & Availability Card */}
      <section
        aria-label="Keselarasan Kompensasi, Benefit & Ketersediaan"
        className={FORM_SECTION_CARD_SHELL_CLASS}
      >
        <div className="bg-[#1d4ed8] text-white px-5 py-3.5">
          <h3 className="text-sm font-semibold text-white">
            Keselarasan Kompensasi, Benefit &amp; Ketersediaan
          </h3>
        </div>

        <div className="divide-y divide-border-base">
          {compensationItems.map((item, idx) => {
            const def = INTERVIEW_COMPENSATION_DEFINITIONS.find(
              (d) => d.code === item.code,
            );
            return (
              <div
                key={item.code}
                className="px-5 py-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-start"
              >
                <div className="lg:col-span-3 flex items-start gap-2 pt-2">
                  <span className="text-xs font-medium text-ink-muted tabular-nums min-w-[18px]">
                    {idx + 1}.
                  </span>
                  <span className="text-sm font-medium text-ink leading-snug">
                    {item.label}
                  </span>
                </div>

                <div className="lg:col-span-3">
                  <TextInput
                    id={`comp-val-${item.code}`}
                    value={item.expectedValue ?? ''}
                    aria-label={`Nilai / info ${item.label}`}
                    placeholder={def?.placeholder ?? 'Isian kandidat...'}
                    onChange={(event) =>
                      handleCompensationChange(item.code, {
                        expectedValue: event.target.value,
                      })
                    }
                    className="min-h-[40px] text-xs sm:text-sm"
                  />
                </div>

                <div className="lg:col-span-3">
                  <SelectInput
                    id={`comp-status-${item.code}`}
                    value={item.status}
                    aria-label={`Status ${item.label}`}
                    onChange={(event) =>
                      handleCompensationChange(item.code, {
                        status: event.target.value as InterviewCompensationStatus,
                      })
                    }
                    className="min-h-[40px] text-xs sm:text-sm"
                  >
                    <option value="">Status keselarasan...</option>
                    {INTERVIEW_COMPENSATION_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </SelectInput>
                </div>

                <div className="lg:col-span-3">
                  <TextInput
                    id={`comp-note-${item.code}`}
                    value={item.note ?? ''}
                    aria-label={`Catatan ${item.label}`}
                    placeholder="Catatan HR (opsional)..."
                    onChange={(event) =>
                      handleCompensationChange(item.code, { note: event.target.value })
                    }
                    className="min-h-[40px] text-xs sm:text-sm"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* HR-to-User Handover Checklist Card */}
      <section
        aria-label="Poin Handover HR untuk Pendalaman Interview User"
        className={FORM_SECTION_CARD_SHELL_CLASS}
      >
        <div className="bg-[#1d4ed8] text-white px-5 py-3.5">
          <h3 className="text-sm font-semibold text-white">
            Poin Handover HR untuk Pendalaman Interview User
          </h3>
        </div>

        <div className="divide-y divide-border-base">
          {handoverItems.map((item) => (
            <div
              key={item.code}
              className="px-5 py-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
            >
              <div className="lg:col-span-6 flex items-start gap-2.5">
                <input
                  id={`ho-check-${item.code}`}
                  type="checkbox"
                  checked={item.checked}
                  onChange={(event) =>
                    handleHandoverToggle(item.code, event.target.checked)
                  }
                  className="mt-1 w-4 h-4 rounded border-border-strong accent-brand cursor-pointer shrink-0"
                />
                <label
                  htmlFor={`ho-check-${item.code}`}
                  className="text-sm text-ink leading-snug cursor-pointer"
                >
                  {item.label}
                </label>
              </div>

              <div className="lg:col-span-5">
                <TextInput
                  id={`ho-note-${item.code}`}
                  value={item.note ?? ''}
                  aria-label={`Catatan handover ${item.label}`}
                  placeholder="Catatan tambahan untuk User..."
                  onChange={(event) =>
                    handleHandoverNoteChange(item.code, event.target.value)
                  }
                  className="min-h-[40px] text-xs sm:text-sm"
                />
              </div>

              <div className="lg:col-span-1 flex justify-end">
                {handoverItems.length > 1 ? (
                  <button
                    type="button"
                    aria-label={`Hapus poin ${item.label}`}
                    onClick={() => handleHandoverRemove(item.code)}
                    className="p-2 rounded-md text-ink-muted hover:text-danger hover:bg-danger-soft transition-colors duration-150 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-border-base bg-surface-subtle px-5 py-3 flex flex-col sm:flex-row gap-2">
          <TextInput
            id="doc-new-handover-topic"
            value={newHandoverTopic}
            aria-label="Tambah poin handover baru untuk User"
            placeholder="Tambah poin pendalaman khusus untuk User (opsional)..."
            onChange={(event) => setNewHandoverTopic(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                handleAddHandoverTopic();
              }
            }}
            className="min-h-[40px] text-sm"
          />
          <button
            type="button"
            onClick={handleAddHandoverTopic}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] rounded-lg border border-border-base bg-surface text-xs font-medium text-ink hover:bg-brand-soft/40 hover:border-brand transition-colors duration-150 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tambah Poin</span>
          </button>
        </div>
      </section>

      {/* HR Recommendation & Qualitative Considerations Card */}
      <section
        aria-label="Ringkasan Pertimbangan & Rekomendasi Hasil Interview HR"
        className={FORM_SECTION_CARD_SHELL_CLASS}
      >
        <div className="bg-[#1d4ed8] text-white px-5 py-3.5">
          <h3 className="text-sm font-semibold text-white">
            Ringkasan Pertimbangan &amp; Rekomendasi Hasil Interview HR
          </h3>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-medium text-ink-secondary">
              Keputusan Rekomendasi Tahap HR
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {INTERVIEW_RECOMMENDATION_OPTIONS.map((opt) => {
                const selected = values.hrRecommendation === opt.value;
                return (
                  <label
                    key={opt.value}
                    htmlFor={`rec-${opt.value}`}
                    className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors duration-150 ${
                      selected
                        ? 'border-brand bg-brand-soft/45'
                        : 'border-border-base bg-surface hover:bg-surface-subtle'
                    }`}
                  >
                    <input
                      id={`rec-${opt.value}`}
                      type="radio"
                      name="hrRecommendation"
                      value={opt.value}
                      checked={selected}
                      onChange={() =>
                        onFieldChange(
                          'hrRecommendation',
                          opt.value as InterviewHrRecommendation,
                        )
                      }
                      className="mt-0.5 w-4 h-4 accent-brand cursor-pointer shrink-0"
                    />
                    <span className="space-y-0.5">
                      <span className="block text-sm font-medium text-ink leading-snug">
                        {opt.shortLabel}
                      </span>
                      <span className="block text-xs text-ink-secondary leading-relaxed">
                        {opt.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              id="doc-strengths-summary"
              label="Kelebihan Utama & Nilai Tambah Kandidat"
              optionalText="opsional"
              error={errors.strengthsSummary}
            >
              <TextArea
                id="doc-strengths-summary"
                rows={3}
                value={values.strengthsSummary}
                placeholder="Mis. Komunikasi terstruktur, riwayat kerja stabil, paham koordinasi operasional, dan siap ditempatkan."
                onChange={(event) => onFieldChange('strengthsSummary', event.target.value)}
              />
            </FormField>

            <FormField
              id="doc-clarification-notes"
              label="Hal Perlu Perhatian / Klarifikasi HRGA & User"
              optionalText="opsional"
              error={errors.clarificationNotes}
            >
              <TextArea
                id="doc-clarification-notes"
                rows={3}
                value={values.clarificationNotes}
                placeholder="Mis. Ekspektasi gaji sedikit di atas anggaran; perlu validasi pengalaman supervisi saat interview User."
                onChange={(event) =>
                  onFieldChange('clarificationNotes', event.target.value)
                }
              />
            </FormField>
          </div>

          <FormField
            id="doc-follow-up-note"
            label="Rencana Tindak Lanjut / Alur Seleksi Berikutnya"
            optionalText="opsional"
            error={errors.followUpNote}
          >
            <TextInput
              id="doc-follow-up-note"
              value={values.followUpNote}
              placeholder="Mis. Jadwalkan Interview User dengan Kepala Departemen Operasional pada pekan ini."
              onChange={(event) => onFieldChange('followUpNote', event.target.value)}
            />
          </FormField>
        </div>
      </section>
    </>
  );
}

export function InterviewChecklistFields({
  values,
  errors,
  onFieldChange,
}: InterviewChecklistFieldsProps) {
  return (
    <div className="space-y-6">
      <InterviewChecklistContextFields
        values={values}
        errors={errors}
        onFieldChange={onFieldChange}
      />
      <InterviewChecklistSectionsCards
        values={values}
        errors={errors}
        onFieldChange={onFieldChange}
      />
    </div>
  );
}
