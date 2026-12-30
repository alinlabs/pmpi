import { Mail, MapPin, Pencil, Trash2, User } from 'lucide-react';
import { type ReactNode, useId, useRef } from 'react';
import { Button } from '../../components/button';
import { FORM_CARD_GRADIENT_LINE_CLASS } from '../../components/form-section-card';
import { Modal, ModalHeader } from '../../components/modal';
import { WhatsAppIcon } from '../../components/whatsapp-icon';
import type { Department } from '../../data/schemas/department-schema';
import {
  isEmployeeActive,
  type EmployeeAddress,
  type EmployeeRecord,
} from '../../data/schemas/employee-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';
import {
  isCatalogDepartment,
  isCatalogJobRole,
} from './employee-form-mapper';
import {
  buildAddressMapsHref,
  buildMailtoHref,
  buildWhatsAppHref,
  formatBankAccountDisplay,
  formatBasicSalaryIdr,
  formatDependentsLabel,
  formatEducationScoreLabel,
  formatEmployeeActiveLabel,
  formatEmployeeCategoryLabel,
  formatEmploymentStatusLabel,
} from '../../features/employees/employee-service';
import {
  formatAddressSummary,
  formatCoordinatesLabel,
} from '../../features/employees/indonesia-region-service';
import { formatNpwpDisplay } from '../../features/employees/npwp-format';
import { formatIndonesianPhoneDisplay } from '../../features/employees/phone-format';
import { resolveEmployeeDirectSupervisorDetails } from '../../features/documents/document-employee-resolver';
import {
  requiresSpecificDirectSupervisor,
  resolveDirectSupervisorForPosition,
} from '../../features/organization/org-hierarchy';
import { formatDateOnlyId } from '../../lib/date-only';

export interface EmployeeDetailDialogProps {
  employee: EmployeeRecord | null;
  departments?: readonly Department[];
  jobRoles?: readonly JobRole[];
  employees?: readonly EmployeeRecord[];
  onClose: () => void;
  onEdit: (employee: EmployeeRecord) => void;
  onRequestDelete: (employee: EmployeeRecord) => void;
}

function GrayIconCardLink({
  href,
  ariaLabel,
  disabledAriaLabel,
  title,
  disabledTitle,
  external = true,
  children,
}: {
  href: string | null;
  ariaLabel: string;
  disabledAriaLabel: string;
  title: string;
  disabledTitle: string;
  external?: boolean;
  children: ReactNode;
}) {
  if (href) {
    return (
      <a
        href={href}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        aria-label={ariaLabel}
        title={title}
        className="w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-lg border border-border-base bg-surface shadow-[0_1px_2px_rgba(23,32,51,0.05)] text-ink-secondary hover:bg-surface-subtle hover:border-border-strong hover:text-ink transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        {children}
      </a>
    );
  }

  return (
    <button
      type="button"
      disabled
      aria-label={disabledAriaLabel}
      title={disabledTitle}
      className="w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-lg border border-border-base bg-surface-subtle text-ink-muted opacity-40 cursor-not-allowed"
    >
      {children}
    </button>
  );
}

type AddressWithOptionalCoordinates = EmployeeAddress & {
  coordinates?: { latitude: number; longitude: number } | null;
};

function hasRenderableAddress(address?: AddressWithOptionalCoordinates): boolean {
  if (!address) return false;
  return Boolean(
    address.province.trim() ||
      address.city.trim() ||
      address.district.trim() ||
      address.village.trim() ||
      address.rt.trim() ||
      address.rw.trim() ||
      address.detail.trim() ||
      address.postalCode.trim() ||
      address.coordinates,
  );
}

function formatRtRwLabel(rt: string, rw: string): string {
  const cleanRt = rt.trim();
  const cleanRw = rw.trim();
  if (!cleanRt && !cleanRw) return '—';
  const rtText = cleanRt ? `RT ${cleanRt.padStart(3, '0')}` : 'RT —';
  const rwText = cleanRw ? `RW ${cleanRw.padStart(3, '0')}` : 'RW —';
  return `${rtText} / ${rwText}`;
}

function AddressDetailsGrid({
  address,
  showCoordinates = false,
  mapsAriaLabel,
  mapsDisabledAriaLabel,
  mapsDisabledTitle,
}: {
  address?: AddressWithOptionalCoordinates;
  showCoordinates?: boolean;
  mapsAriaLabel: string;
  mapsDisabledAriaLabel: string;
  mapsDisabledTitle: string;
}) {
  if (!address || !hasRenderableAddress(address)) {
    return <p className="text-sm text-ink-muted">Alamat belum dilengkapi.</p>;
  }

  const mapsHref = buildAddressMapsHref(address);
  const addressSummary = formatAddressSummary(address);

  return (
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-sm">
      <div>
        <dt className="text-xs text-ink-muted">Provinsi</dt>
        <dd className="text-ink">{address.province || '—'}</dd>
      </div>
      <div>
        <dt className="text-xs text-ink-muted">Kota</dt>
        <dd className="text-ink">{address.city || '—'}</dd>
      </div>
      <div>
        <dt className="text-xs text-ink-muted">Kecamatan</dt>
        <dd className="text-ink">{address.district || '—'}</dd>
      </div>
      <div>
        <dt className="text-xs text-ink-muted">Desa</dt>
        <dd className="text-ink">{address.village || '—'}</dd>
      </div>
      <div>
        <dt className="text-xs text-ink-muted">RT / RW</dt>
        <dd className="text-ink tabular-nums">
          {formatRtRwLabel(address.rt, address.rw)}
        </dd>
      </div>
      <div>
        <dt className="text-xs text-ink-muted">Kode Pos</dt>
        <dd className="text-ink tabular-nums">{address.postalCode || '—'}</dd>
      </div>
      {showCoordinates ? (
        <>
          <div className="min-w-0">
            <dt className="text-xs text-ink-muted">Detail</dt>
            <dd className="text-ink [overflow-wrap:anywhere]">{address.detail || '—'}</dd>
          </div>
          <div className="flex items-center justify-between gap-3 min-w-0">
            <div className="min-w-0 flex-1">
              <dt className="text-xs text-ink-muted">Koordinat (Latitude, Longitude)</dt>
              <dd className="text-ink tabular-nums [overflow-wrap:anywhere]">
                {formatCoordinatesLabel(address.coordinates)}
              </dd>
            </div>
            <GrayIconCardLink
              href={mapsHref}
              ariaLabel={mapsAriaLabel}
              disabledAriaLabel={mapsDisabledAriaLabel}
              title={`Lokasi: ${addressSummary}`}
              disabledTitle={mapsDisabledTitle}
            >
              <MapPin className="w-4 h-4" aria-hidden="true" />
            </GrayIconCardLink>
          </div>
        </>
      ) : (
        <div className="sm:col-span-2 flex items-center justify-between gap-4 min-w-0">
          <div className="min-w-0 flex-1">
            <dt className="text-xs text-ink-muted">Detail</dt>
            <dd className="text-ink [overflow-wrap:anywhere]">{address.detail || '—'}</dd>
          </div>
          <GrayIconCardLink
            href={mapsHref}
            ariaLabel={mapsAriaLabel}
            disabledAriaLabel={mapsDisabledAriaLabel}
            title={`Lokasi: ${addressSummary}`}
            disabledTitle={mapsDisabledTitle}
          >
            <MapPin className="w-4 h-4" aria-hidden="true" />
          </GrayIconCardLink>
        </div>
      )}
    </dl>
  );
}

function DetailSectionHeader({ title }: { title: string }) {
  return (
    <div className="space-y-2.5">
      <div
        aria-hidden="true"
        className={`${FORM_CARD_GRADIENT_LINE_CLASS} rounded-full`}
      />
      <h3 className="text-xs font-bold uppercase tracking-wide text-ink">
        {title}
      </h3>
    </div>
  );
}

export function EmployeeDetailDialog({
  employee: employeeProp,
  departments = [],
  jobRoles = [],
  employees = [],
  onClose,
  onEdit,
  onRequestDelete,
}: EmployeeDetailDialogProps) {
  const titleId = useId();
  const lastEmployeeRef = useRef<EmployeeRecord | null>(null);
  if (employeeProp) {
    lastEmployeeRef.current = employeeProp;
  }
  const employee = employeeProp ?? lastEmployeeRef.current;

  if (!employee) {
    return null;
  }

  const whatsappHref = buildWhatsAppHref(employee.whatsappNumber);
  const formattedWhatsapp = formatIndonesianPhoneDisplay(employee.whatsappNumber);
  const emailHref = buildMailtoHref(employee.email);

  const supervisorResolution = resolveDirectSupervisorForPosition({
    positionTitle: employee.position,
    departmentName: employee.department,
    roles: jobRoles,
    employees: employees.filter((item) => item.id !== employee.id),
  });

  const supervisorDetails = resolveEmployeeDirectSupervisorDetails({
    employee,
    employees,
    jobRoles,
  });

  const needsSpecificSupervisor = requiresSpecificDirectSupervisor(supervisorResolution);

  const resolvedSupervisorPosition =
    supervisorDetails.supervisorPosition ||
    supervisorResolution.supervisorPosition ||
    employee.directSupervisorPosition ||
    null;

  const headerSubtitle =
    [
      employee.employeeCode,
      employee.nationalId ? `NIK ${employee.nationalId}` : '',
    ]
      .filter(Boolean)
      .join(' · ') || 'Identitas belum dilengkapi';

  return (
    <Modal
      open={Boolean(employeeProp)}
      onClose={onClose}
      size="lg"
      titleId={titleId}
      header={
        <ModalHeader
          titleId={titleId}
          title={employee.fullName}
          subtitle={headerSubtitle}
          onClose={onClose}
          closeAriaLabel="Tutup detail karyawan"
          leading={
            <div
              aria-hidden="true"
              title="Indikator foto profil"
              className="w-11 h-11 aspect-square shrink-0 rounded-lg border border-border-base bg-surface-subtle flex items-center justify-center text-ink-muted shadow-[inset_0_1px_2px_rgba(23,32,51,0.04)]"
            >
              <User className="w-5 h-5" />
            </div>
          }
        />
      }
      footer={
        <div className="flex items-center justify-between gap-2.5">
          <Button
            variant="tertiary"
            onClick={() => {
              onClose();
              onRequestDelete(employee);
            }}
            className="text-danger hover:bg-danger-soft hover:text-danger"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            <span>Hapus</span>
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              onClose();
              onEdit(employee);
            }}
          >
            <Pencil className="w-4 h-4" aria-hidden="true" />
            <span>Ubah Data</span>
          </Button>
        </div>
      }
    >
          <section aria-label="Identitas Karyawan" className="space-y-3">
            <DetailSectionHeader title="Identitas" />
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-sm">
              <div>
                <dt className="text-xs text-ink-muted">ID Karyawan</dt>
                <dd className="text-ink tabular-nums">
                  {employee.employeeCode || 'Belum dilengkapi'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Finger ID</dt>
                <dd className="text-ink tabular-nums">
                  {employee.fingerId || 'Belum dilengkapi'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">NIK</dt>
                <dd className="text-ink tabular-nums">
                  {employee.nationalId || 'Belum dilengkapi'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">NPWP</dt>
                <dd className="text-ink tabular-nums">
                  {employee.taxId ? formatNpwpDisplay(employee.taxId) : 'Belum dilengkapi'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Kota NPWP</dt>
                <dd className="text-ink [overflow-wrap:anywhere]">
                  {employee.taxIdCity || 'Belum dilengkapi'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Tempat Lahir</dt>
                <dd className="text-ink [overflow-wrap:anywhere]">
                  {employee.birthPlace || 'Belum dilengkapi'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Tanggal Lahir</dt>
                <dd className="text-ink tabular-nums">
                  {employee.birthDate
                    ? formatDateOnlyId(employee.birthDate)
                    : 'Belum dilengkapi'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Jenis Kelamin</dt>
                <dd className="text-ink">
                  {employee.gender || 'Belum dilengkapi'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Agama</dt>
                <dd className="text-ink">
                  {employee.religion || 'Belum dilengkapi'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Tingkat Pendidikan</dt>
                <dd className="text-ink">
                  {employee.educationLevel || 'Belum dilengkapi'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Nilai Rata-Rata / GPA</dt>
                <dd className="text-ink tabular-nums">
                  {formatEducationScoreLabel(
                    employee.educationLevel,
                    employee.educationScore,
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Status Pernikahan</dt>
                <dd className="text-ink">
                  {employee.maritalStatus || 'Belum dilengkapi'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Tanggungan</dt>
                <dd className="text-ink tabular-nums">
                  {formatDependentsLabel(employee.dependentsCount)}
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-label="Posisi & Status Kerja"
            className="space-y-3"
          >
            <DetailSectionHeader title="Posisi & Status Kerja" />
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-sm">
              <div>
                <dt className="text-xs text-ink-muted">Departemen</dt>
                <dd className="text-ink">
                  {employee.department || 'Belum dilengkapi'}
                  {departments.length > 0 &&
                  employee.department.trim() &&
                  !isCatalogDepartment(employee.department, departments) ? (
                    <span className="block text-xs text-ink-muted">
                      Kategori: Departemen baru
                    </span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Jabatan</dt>
                <dd className="text-ink">
                  {employee.position || 'Belum dilengkapi'}
                  {jobRoles.length > 0 &&
                  employee.position.trim() &&
                  !isCatalogJobRole(employee.position, jobRoles) ? (
                    <span className="block text-xs text-ink-muted">
                      Kategori: Jabatan baru
                    </span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Grade</dt>
                <dd className="text-ink tabular-nums">
                  {employee.grade || 'Belum dilengkapi'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Status Kontrak</dt>
                <dd className="text-ink">
                  {formatEmploymentStatusLabel(employee.employmentStatus)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Kategori</dt>
                <dd className="text-ink">
                  {formatEmployeeCategoryLabel(employee.category)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Status Keaktifan</dt>
                <dd
                  className={
                    isEmployeeActive(employee)
                      ? 'text-ink font-medium'
                      : 'text-danger font-semibold'
                  }
                >
                  {formatEmployeeActiveLabel(employee.isActive)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Nomor Rekening</dt>
                <dd className="text-ink tabular-nums [overflow-wrap:anywhere]">
                  {formatBankAccountDisplay(employee.bankAccountNumber)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Gaji Pokok</dt>
                <dd className="text-ink tabular-nums">
                  {formatBasicSalaryIdr(employee.basicSalary)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Atasan Langsung</dt>
                <dd className="text-ink [overflow-wrap:anywhere]">
                  {supervisorResolution.status === 'top-level'
                    ? 'Puncak Struktur Organisasi (Tidak ada atasan langsung)'
                    : resolvedSupervisorPosition || 'Belum dipetakan pada struktur standar'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Nama Atasan</dt>
                <dd className="text-ink [overflow-wrap:anywhere]">
                  {supervisorResolution.status === 'top-level'
                    ? '—'
                    : needsSpecificSupervisor
                      ? supervisorDetails.supervisorName
                        ? supervisorDetails.supervisorEmployee?.employeeCode
                          ? `${supervisorDetails.supervisorName} (${supervisorDetails.supervisorEmployee.employeeCode})`
                          : supervisorDetails.supervisorName
                        : 'Belum dipilih (khusus posisi Sales)'
                      : supervisorDetails.supervisorName
                        ? supervisorDetails.supervisorName
                        : supervisorResolution.assignedSupervisors.length > 0
                          ? supervisorResolution.assignedSupervisors
                              .map((s) => s.fullName)
                              .join(', ')
                          : resolvedSupervisorPosition
                            ? 'Belum ada pejabat terdaftar'
                            : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">No Referensi</dt>
                <dd className="text-ink tabular-nums [overflow-wrap:anywhere]">
                  {employee.referenceNumber || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Tanggal Mulai Bergabung</dt>
                <dd className="text-ink tabular-nums">
                  {employee.joinDate
                    ? formatDateOnlyId(employee.joinDate)
                    : 'Belum dilengkapi'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">
                  {employee.employmentStatus === 'tetap'
                    ? 'Tanggal Mulai Status'
                    : 'Tanggal Mulai Kontrak'}
                </dt>
                <dd className="text-ink tabular-nums">
                  {employee.employmentStartDate
                    ? formatDateOnlyId(employee.employmentStartDate)
                    : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Tanggal Berakhir Kontrak</dt>
                <dd className="text-ink tabular-nums">
                  {employee.employmentStatus === 'tetap'
                    ? '—'
                    : employee.employmentEndDate
                      ? formatDateOnlyId(employee.employmentEndDate)
                      : 'Belum dilengkapi'}
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-label="Kontak"
            className="space-y-3"
          >
            <DetailSectionHeader title="Kontak" />
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3 min-w-0">
                <div className="min-w-0 flex-1">
                  <dt className="text-xs text-ink-muted">WhatsApp</dt>
                  <dd
                    className="text-ink tabular-nums truncate"
                    title={formattedWhatsapp || undefined}
                  >
                    {formattedWhatsapp || 'Belum dilengkapi'}
                  </dd>
                </div>
                <GrayIconCardLink
                  href={whatsappHref}
                  ariaLabel={`WhatsApp ${employee.fullName}`}
                  disabledAriaLabel={`WhatsApp ${employee.fullName} belum dilengkapi`}
                  title={`WhatsApp: ${formattedWhatsapp}`}
                  disabledTitle="Nomor WhatsApp belum dilengkapi"
                >
                  <WhatsAppIcon className="w-4 h-4" />
                </GrayIconCardLink>
              </div>
              <div className="flex items-center justify-between gap-3 min-w-0">
                <div className="min-w-0 flex-1">
                  <dt className="text-xs text-ink-muted">Email</dt>
                  <dd
                    className="text-ink truncate"
                    title={employee.email || undefined}
                  >
                    {employee.email || 'Belum dilengkapi'}
                  </dd>
                </div>
                <GrayIconCardLink
                  href={emailHref}
                  external={false}
                  ariaLabel={`Email ${employee.fullName}`}
                  disabledAriaLabel={`Email ${employee.fullName} belum dilengkapi`}
                  title={`Email: ${employee.email}`}
                  disabledTitle="Email belum dilengkapi"
                >
                  <Mail className="w-4 h-4" aria-hidden="true" />
                </GrayIconCardLink>
              </div>
            </dl>
          </section>

          <section
            aria-label="Alamat KTP"
            className="space-y-3"
          >
            <DetailSectionHeader title="Alamat KTP" />
            <AddressDetailsGrid
              address={employee.ktpAddress}
              mapsAriaLabel={`Lokasi KTP ${employee.fullName}`}
              mapsDisabledAriaLabel={`Lokasi KTP ${employee.fullName} belum dilengkapi`}
              mapsDisabledTitle="Alamat KTP belum dilengkapi"
            />
          </section>

          <section
            aria-label="Alamat Domisili"
            className="space-y-3"
          >
            <DetailSectionHeader title="Alamat Domisili" />
            <AddressDetailsGrid
              address={employee.domicileAddress}
              showCoordinates
              mapsAriaLabel={`Lokasi domisili ${employee.fullName}`}
              mapsDisabledAriaLabel={`Lokasi domisili ${employee.fullName} belum dilengkapi`}
              mapsDisabledTitle="Alamat domisili belum dilengkapi"
            />
          </section>

          <section
            aria-label="Kontak Darurat"
            className="space-y-3"
          >
            <DetailSectionHeader
              title={`Kontak Darurat (${employee.emergencyContacts?.length ?? 0})`}
            />
            {employee.emergencyContacts && employee.emergencyContacts.length > 0 ? (
              <dl className="divide-y divide-border-base">
                {employee.emergencyContacts.map((contact, idx) => {
                  const whatsappHref = buildWhatsAppHref(contact.phoneNumber);
                  const formattedEmergencyPhone = formatIndonesianPhoneDisplay(
                    contact.phoneNumber,
                  );
                  return (
                    <div
                      key={`${idx}-${contact.fullName}-${contact.phoneNumber}`}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0 flex-1 grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-2 text-sm">
                        <div>
                          <dt className="text-xs text-ink-muted">
                            Hubungan (Kontak {idx + 1})
                          </dt>
                          <dd className="text-ink [overflow-wrap:anywhere]">
                            {contact.relationship || '—'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-ink-muted">Nama Lengkap</dt>
                          <dd className="text-ink [overflow-wrap:anywhere]">
                            {contact.fullName || '—'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-ink-muted">Nomor Telepon</dt>
                          <dd
                            className="text-ink tabular-nums [overflow-wrap:anywhere]"
                            title={formattedEmergencyPhone || undefined}
                          >
                            {formattedEmergencyPhone || '—'}
                          </dd>
                        </div>
                      </div>
                      {whatsappHref ? (
                        <a
                          href={whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`WhatsApp ${contact.fullName || `Kontak Darurat ${idx + 1}`}`}
                          title={`WhatsApp: ${formattedEmergencyPhone}`}
                          className="w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-lg border border-border-base bg-surface shadow-[0_1px_2px_rgba(23,32,51,0.05)] text-ink-secondary hover:bg-surface-subtle hover:border-border-strong hover:text-ink transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                        >
                          <WhatsAppIcon className="w-4 h-4" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled
                          aria-label={`WhatsApp ${contact.fullName || `Kontak Darurat ${idx + 1}`} belum dilengkapi`}
                          title="Nomor WhatsApp belum dilengkapi"
                          className="w-8 h-8 shrink-0 inline-flex items-center justify-center rounded-lg border border-border-base bg-surface-subtle text-ink-muted opacity-40 cursor-not-allowed"
                        >
                          <WhatsAppIcon className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </dl>
            ) : (
              <p className="text-sm text-ink-muted">Kontak darurat belum dilengkapi.</p>
            )}
          </section>
    </Modal>
  );
}
