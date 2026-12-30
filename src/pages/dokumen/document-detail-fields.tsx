import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import type { SubmissionCategory, SubmissionSubtype } from '../../data/schemas/submission-type-schema';
import type { PbCompensationCalculation } from '../../features/documents/hrga-legal-helpers';
import type { OfficialLetterNumberParts } from '../../features/documents/hrga-letter-number';
import type { WorkingDayCalculationResult } from '../../features/leave-requests/leave-day-calculator';
import type { TimeDurationResult } from '../../lib/time-range';
import type { DocumentFieldErrors, DocumentFormValues } from './document-form-helpers';
import { HrgaDetailFields } from './hrga-detail-fields';
import type { LetterNumberSegmentKey } from './letter-number-input';
import { UmumAdminFields } from './umum-admin-fields';
import { UmumAttendanceFields } from './umum-attendance-fields';

export interface DocumentDetailFieldsProps {
  category: SubmissionCategory;
  subtypes?: readonly SubmissionSubtype[];
  values: DocumentFormValues;
  errors: DocumentFieldErrors;
  selectedSubtype: SubmissionSubtype | null;
  dayCalculation: WorkingDayCalculationResult;
  timeCalculation: TimeDurationResult | null;
  workWeek?: readonly number[];
  holidays?: readonly string[];
  workWeekSummary: string;
  holidaysCount: number;
  selectedEmployeeRecord?: EmployeeRecord | null;
  employees?: readonly EmployeeRecord[];
  existingDocuments?: readonly SubmissionRequest[];
  autoLetterParts?: OfficialLetterNumberParts;
  letterFormatCustomized?: boolean;
  onOpenLetterFormatSettings?: () => void;
  onLetterSegmentChange?: (segment: LetterNumberSegmentKey, value: string) => void;
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
  onPatchFields?: (patch: Partial<DocumentFormValues>) => void;
  onStartDateChange: (nextStart: string) => void;
  onEndDateChange?: (nextEnd: string) => void;
  onPkwtDurationChange?: (nextDuration: string) => void;
  pbCompensationCalc?: PbCompensationCalculation | null;
  pbCompensationCustom?: boolean;
  onRecalculatePbCompensation?: () => void;
  onChecklistItemChange?: (
    code: string,
    patch: { checked?: boolean; note?: string },
  ) => void;
  onToggleAllChecklist?: (checked: boolean) => void;
  onOpenPdfPreview?: () => void;
  onResetDispensasiManual?: () => void;
}

export function DocumentDetailFields(props: DocumentDetailFieldsProps) {
  return (
    <div className="space-y-4">
      <HrgaDetailFields
        category={props.category}
        subtypes={props.subtypes}
        values={props.values}
        errors={props.errors}
        workWeek={props.workWeek}
        holidays={props.holidays}
        selectedEmployeeRecord={props.selectedEmployeeRecord}
        employees={props.employees}
        existingDocuments={props.existingDocuments}
        autoLetterParts={props.autoLetterParts}
        letterFormatCustomized={props.letterFormatCustomized}
        onOpenLetterFormatSettings={props.onOpenLetterFormatSettings}
        onLetterSegmentChange={props.onLetterSegmentChange}
        onFieldChange={props.onFieldChange}
        onPatchFields={props.onPatchFields}
        onStartDateChange={props.onStartDateChange}
        onEndDateChange={props.onEndDateChange}
        onPkwtDurationChange={props.onPkwtDurationChange}
        pbCompensationCalc={props.pbCompensationCalc}
        pbCompensationCustom={props.pbCompensationCustom}
        onRecalculatePbCompensation={props.onRecalculatePbCompensation}
        onChecklistItemChange={props.onChecklistItemChange}
        onToggleAllChecklist={props.onToggleAllChecklist}
      />
      <UmumAttendanceFields
        category={props.category}
        subtypes={props.subtypes}
        values={props.values}
        errors={props.errors}
        selectedSubtype={props.selectedSubtype}
        dayCalculation={props.dayCalculation}
        timeCalculation={props.timeCalculation}
        workWeek={props.workWeek}
        holidays={props.holidays}
        workWeekSummary={props.workWeekSummary}
        holidaysCount={props.holidaysCount}
        employees={props.employees}
        onFieldChange={props.onFieldChange}
        onPatchFields={props.onPatchFields}
        onStartDateChange={props.onStartDateChange}
        onOpenPdfPreview={props.onOpenPdfPreview}
        onResetDispensasiManual={props.onResetDispensasiManual}
      />
      <UmumAdminFields
        category={props.category}
        values={props.values}
        errors={props.errors}
        dayCalculation={props.dayCalculation}
        onFieldChange={props.onFieldChange}
        onStartDateChange={props.onStartDateChange}
      />
    </div>
  );
}
