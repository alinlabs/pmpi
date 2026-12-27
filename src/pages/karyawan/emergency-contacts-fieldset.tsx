import { useId } from 'react';
import { FormField, PhoneInput, TextInput } from '../../components/form-field';
import { FormSectionCard } from '../../components/form-section-card';

export interface EmergencyContactDraft {
  relationship: string;
  fullName: string;
  phoneNumber: string;
}

export type EmergencyContactFieldKey = 'relationship' | 'fullName' | 'phoneNumber';

export type EmergencyContactFieldErrors = Partial<Record<EmergencyContactFieldKey, string>>;

export type EmergencyContactTuple<T> = [T, T, T];

export function createEmptyEmergencyContactDraft(): EmergencyContactDraft {
  return {
    relationship: '',
    fullName: '',
    phoneNumber: '',
  };
}

export function createEmptyEmergencyContactsTuple(): EmergencyContactTuple<EmergencyContactDraft> {
  return [
    createEmptyEmergencyContactDraft(),
    createEmptyEmergencyContactDraft(),
    createEmptyEmergencyContactDraft(),
  ];
}

export interface EmergencyContactsFieldsetProps {
  title?: string;
  contacts: EmergencyContactTuple<EmergencyContactDraft>;
  errors: EmergencyContactTuple<EmergencyContactFieldErrors>;
  disabled?: boolean;
  onChangeContact: (
    index: 0 | 1 | 2,
    field: EmergencyContactFieldKey,
    value: string,
  ) => void;
}

function EmergencyContactRow({
  index,
  contact,
  errors,
  disabled,
  onChangeContact,
}: {
  index: 0 | 1 | 2;
  contact: EmergencyContactDraft;
  errors: EmergencyContactFieldErrors;
  disabled: boolean;
  onChangeContact: (
    index: 0 | 1 | 2,
    field: EmergencyContactFieldKey,
    value: string,
  ) => void;
}) {
  const relationshipId = useId();
  const fullNameId = useId();
  const phoneNumberId = useId();
  const contactNumber = index + 1;

  return (
    <div className="rounded-lg border border-border-base bg-surface-subtle/50 p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">
          Kontak Darurat {contactNumber}
        </h3>
        <span className="text-xs text-ink-muted tabular-nums">
          {contactNumber} dari 3
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <FormField
          id={relationshipId}
          label={`Hubungan (Kontak ${contactNumber})`}
          error={errors.relationship}
        >
          <TextInput
            id={relationshipId}
            value={contact.relationship}
            hasError={Boolean(errors.relationship)}
            disabled={disabled}
            autoComplete="off"
            onChange={(event) =>
              onChangeContact(index, 'relationship', event.target.value)
            }
          />
        </FormField>

        <FormField
          id={fullNameId}
          label={`Nama Lengkap (Kontak ${contactNumber})`}
          error={errors.fullName}
        >
          <TextInput
            id={fullNameId}
            value={contact.fullName}
            hasError={Boolean(errors.fullName)}
            disabled={disabled}
            autoComplete="off"
            onChange={(event) =>
              onChangeContact(index, 'fullName', event.target.value)
            }
          />
        </FormField>

        <FormField
          id={phoneNumberId}
          label={`Nomor Telepon (Kontak ${contactNumber})`}
          error={errors.phoneNumber}
        >
          <PhoneInput
            id={phoneNumberId}
            value={contact.phoneNumber}
            hasError={Boolean(errors.phoneNumber)}
            disabled={disabled}
            autoComplete="off"
            onValueChange={(formatted) =>
              onChangeContact(index, 'phoneNumber', formatted)
            }
          />
        </FormField>
      </div>
    </div>
  );
}

export function EmergencyContactsFieldset({
  title = 'Kontak Darurat',
  contacts,
  errors,
  disabled = false,
  onChangeContact,
}: EmergencyContactsFieldsetProps) {
  const indices: readonly (0 | 1 | 2)[] = [0, 1, 2];

  return (
    <FormSectionCard
      title={title}
      bodyClassName="space-y-5"
    >
      <div className="space-y-4">
        {indices.map((idx) => (
          <EmergencyContactRow
            key={idx}
            index={idx}
            contact={contacts[idx]}
            errors={errors[idx]}
            disabled={disabled}
            onChangeContact={onChangeContact}
          />
        ))}
      </div>
    </FormSectionCard>
  );
}
