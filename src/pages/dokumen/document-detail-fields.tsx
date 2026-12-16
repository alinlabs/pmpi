import type { EmployeeRecord } from '../../data/schemas/employee-schema';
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
  values: DocumentFormValues;
  errors: DocumentFieldErrors;
  selectedSubtype: SubmissionSubtype | null;
  dayCalculation: WorkingDayCalculationResult;
  timeCalculation: TimeDurationResult | null;
  workWeekSummary: string;
  holidaysCount: number;
  selectedEmployeeRecord?: EmployeeRecord | null;
  autoLetterParts?: OfficialLetterNumberParts;
  letterFormatCustomized?: boolean;
  onOpenLetterFormatSettings?: () => void;
  onLetterSegmentChange?: (segment: LetterNumberSegmentKey, value: string) => void;
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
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
}

export function DocumentDetailFields(props: DocumentDetailFieldsProps) {
  return (
    <div className="space-y-4">
      <HrgaDetailFields
        category={props.category}
        values={props.values}
        errors={props.errors}
        selectedEmployeeRecord={props.selectedEmployeeRecord}
        autoLetterParts={props.autoLetterParts}
        letterFormatCustomized={props.letterFormatCustomized}
        onOpenLetterFormatSettings={props.onOpenLetterFormatSettings}
        onLetterSegmentChange={props.onLetterSegmentChange}
        onFieldChange={props.onFieldChange}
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
        values={props.values}
        errors={props.errors}
        selectedSubtype={props.selectedSubtype}
        dayCalculation={props.dayCalculation}
        timeCalculation={props.timeCalculation}
        workWeekSummary={props.workWeekSummary}
        holidaysCount={props.holidaysCount}
        onFieldChange={props.onFieldChange}
        onStartDateChange={props.onStartDateChange}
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
