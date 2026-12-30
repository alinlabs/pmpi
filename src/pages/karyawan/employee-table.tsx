import { Mail, MapPin, MoreVertical, Pencil, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { FloatingPopover } from '../../components/floating-popover';
import { WhatsAppIcon } from '../../components/whatsapp-icon';
import {
  isEmployeeActive,
  type EmployeeRecord,
} from '../../data/schemas/employee-schema';
import {
  buildDomicileMapsHref,
  buildMailtoHref,
  buildWhatsAppHref,
  formatEmployeeActiveLabel,
  formatEmployeeCategoryLabel,
  formatEmploymentStatusLabel,
  formatEmploymentStatusShortLabel,
} from '../../features/employees/employee-service';
import { formatAddressSummary } from '../../features/employees/indonesia-region-service';
import { formatIndonesianPhoneDisplay } from '../../features/employees/phone-format';
import { formatDateOnlyIdShort } from '../../lib/date-only';

export interface EmployeeTableProps {
  items: readonly EmployeeRecord[];
  onView: (employee: EmployeeRecord) => void;
  onEdit: (employee: EmployeeRecord) => void;
  onRequestDelete: (employee: EmployeeRecord) => void;
}

function formatJoinDateShort(employee: EmployeeRecord): string {
  return employee.joinDate ? formatDateOnlyIdShort(employee.joinDate) : '—';
}

function formatStartDateShort(employee: EmployeeRecord): string {
  return employee.employmentStartDate
    ? formatDateOnlyIdShort(employee.employmentStartDate)
    : '—';
}

function formatEndDateShort(employee: EmployeeRecord): string {
  if (employee.employmentStatus === 'tetap') {
    return '—';
  }
  return employee.employmentEndDate
    ? formatDateOnlyIdShort(employee.employmentEndDate)
    : 'Belum dilengkapi';
}

function EmploymentStatusBadge({ employee }: { employee: EmployeeRecord }) {
  const shortLabel = formatEmploymentStatusShortLabel(employee.employmentStatus);
  const toneClass =
    employee.employmentStatus === 'tetap'
      ? 'bg-[#013CD1] text-white border border-[#013CD1]'
      : employee.employmentStatus === 'kontrak'
        ? 'bg-[#F40202] text-white border border-[#F40202]'
        : 'bg-surface-subtle text-ink-muted border border-border-base';

  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold leading-tight ${toneClass}`}
    >
      {shortLabel}
    </span>
  );
}

interface RowActionMenuProps {
  employee: EmployeeRecord;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onEdit: (employee: EmployeeRecord) => void;
  onRequestDelete: (employee: EmployeeRecord) => void;
}

function RowActionMenu({
  employee,
  isOpen,
  onToggle,
  onClose,
  onEdit,
  onRequestDelete,
}: RowActionMenuProps) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  return (
    <div
      className="inline-flex justify-end"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Aksi untuk ${employee.fullName}`}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
        className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${
          isOpen
            ? 'bg-surface-subtle text-ink'
            : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
        }`}
      >
        <MoreVertical className="w-4 h-4" aria-hidden="true" />
      </button>

      <FloatingPopover
        open={isOpen}
        anchorRef={buttonRef}
        onClose={onClose}
        align="end"
        minWidth={148}
        maxWidth={176}
        estimatedHeight={96}
        className="p-1.5"
      >
        <div role="menu" aria-label={`Menu aksi ${employee.fullName}`} className="space-y-0.5">
          <button
            type="button"
            role="menuitem"
            onClick={(event) => {
              event.stopPropagation();
              onClose();
              onEdit(employee);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-ink hover:bg-surface-subtle transition-colors duration-150 cursor-pointer text-left"
          >
            <Pencil className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={(event) => {
              event.stopPropagation();
              onClose();
              onRequestDelete(employee);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-danger hover:bg-danger-soft transition-colors duration-150 cursor-pointer text-left"
          >
            <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Hapus</span>
          </button>
        </div>
      </FloatingPopover>
    </div>
  );
}

function ContactAddressButtons({
  employee,
  compact = true,
}: {
  employee: EmployeeRecord;
  compact?: boolean;
}) {
  const whatsappHref = buildWhatsAppHref(employee.whatsappNumber);
  const formattedWhatsapp = formatIndonesianPhoneDisplay(employee.whatsappNumber);
  const emailHref = buildMailtoHref(employee.email);
  const locationHref = buildDomicileMapsHref(employee.domicileAddress);
  const addressSummary = formatAddressSummary(employee.domicileAddress);

  const sizeClass = compact ? 'w-8 h-8' : 'w-9 h-9';
  const baseCardClass = `${sizeClass} inline-flex items-center justify-center rounded-lg border transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring`;
  const enabledCardClass =
    'bg-surface border-border-base shadow-[0_1px_2px_rgba(23,32,51,0.05)] text-ink-secondary hover:bg-surface-subtle hover:border-border-strong hover:text-ink';
  const disabledCardClass =
    'bg-surface-subtle border-border-base text-ink-muted opacity-40 cursor-not-allowed';

  return (
    <div
      className="inline-flex items-center gap-1.5"
      onClick={(event) => event.stopPropagation()}
    >
      {whatsappHref ? (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`WhatsApp ${employee.fullName}`}
          title={`WhatsApp: ${formattedWhatsapp}`}
          onClick={(event) => event.stopPropagation()}
          className={`${baseCardClass} ${enabledCardClass}`}
        >
          <WhatsAppIcon className="w-4 h-4" />
        </a>
      ) : (
        <button
          type="button"
          disabled
          aria-label={`WhatsApp ${employee.fullName} belum dilengkapi`}
          title="Nomor WhatsApp belum dilengkapi"
          onClick={(event) => event.stopPropagation()}
          className={`${baseCardClass} ${disabledCardClass}`}
        >
          <WhatsAppIcon className="w-4 h-4" />
        </button>
      )}

      {emailHref ? (
        <a
          href={emailHref}
          aria-label={`Email ${employee.fullName}`}
          title={`Email: ${employee.email}`}
          onClick={(event) => event.stopPropagation()}
          className={`${baseCardClass} ${enabledCardClass}`}
        >
          <Mail className="w-4 h-4" aria-hidden="true" />
        </a>
      ) : (
        <button
          type="button"
          disabled
          aria-label={`Email ${employee.fullName} belum dilengkapi`}
          title="Email belum dilengkapi"
          onClick={(event) => event.stopPropagation()}
          className={`${baseCardClass} ${disabledCardClass}`}
        >
          <Mail className="w-4 h-4" aria-hidden="true" />
        </button>
      )}

      {locationHref ? (
        <a
          href={locationHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Lokasi domisili ${employee.fullName}`}
          title={`Lokasi: ${addressSummary}`}
          onClick={(event) => event.stopPropagation()}
          className={`${baseCardClass} ${enabledCardClass}`}
        >
          <MapPin className="w-4 h-4" aria-hidden="true" />
        </a>
      ) : (
        <button
          type="button"
          disabled
          aria-label={`Lokasi domisili ${employee.fullName} belum dilengkapi`}
          title="Alamat domisili belum dilengkapi"
          onClick={(event) => event.stopPropagation()}
          className={`${baseCardClass} ${disabledCardClass}`}
        >
          <MapPin className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function EmployeeTable({
  items,
  onView,
  onEdit,
  onRequestDelete,
}: EmployeeTableProps) {
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);

  return (
    <>
      {/* Desktop / Tablet Table */}
      <div className="hidden md:block bg-surface border border-border-base rounded-lg overflow-x-auto overflow-y-hidden">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="border-b border-border-base bg-surface-subtle text-xs font-semibold text-ink-secondary">
              <th scope="col" className="px-3.5 py-3">
                Nama
              </th>
              <th scope="col" className="px-3 py-3">
                Jabatan &amp; Departemen
              </th>
              <th scope="col" className="px-3 py-3 whitespace-nowrap">
                Status Kontrak
              </th>
              <th scope="col" className="px-3 py-3 whitespace-nowrap">
                Kategori
              </th>
              <th scope="col" className="px-3 py-3 whitespace-nowrap">
                Bergabung
              </th>
              <th scope="col" className="px-3 py-3 whitespace-nowrap">
                Mulai Kontrak
              </th>
              <th scope="col" className="px-3 py-3 whitespace-nowrap">
                Berakhir Kontrak
              </th>
              <th scope="col" className="px-3 py-3 whitespace-nowrap">
                Kontak &amp; Alamat
              </th>
              <th scope="col" className="px-3.5 py-3 text-right whitespace-nowrap">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-base">
            {items.map((employee) => {
              const desktopMenuKey = `desktop:${employee.id}`;
              const active = isEmployeeActive(employee);
              return (
                <tr
                  key={employee.id}
                  onClick={() => onView(employee)}
                  className={`hover:bg-surface-subtle transition-colors duration-150 cursor-pointer ${
                    active ? '' : 'bg-surface-subtle/40'
                  }`}
                >
                  <td className="px-3.5 py-3.5 align-top">
                    <button
                      type="button"
                      aria-label={`Lihat detail ${employee.fullName}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onView(employee);
                      }}
                      className={`text-left font-semibold hover:text-brand hover:underline cursor-pointer ${
                        active ? 'text-ink' : 'text-ink-secondary'
                      }`}
                    >
                      {employee.fullName}
                    </button>
                    {employee.employeeCode || employee.grade ? (
                      <p className="text-xs text-ink-secondary tabular-nums mt-0.5">
                        {[employee.employeeCode, employee.grade].filter(Boolean).join(' · ')}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-3 py-3.5 align-top">
                    <p className={employee.position ? 'text-ink' : 'text-ink-muted'}>
                      {employee.position || 'Belum dilengkapi'}
                    </p>
                    <p className="text-xs text-ink-secondary mt-0.5">
                      {employee.department || '—'}
                    </p>
                  </td>
                  <td className="px-3 py-3.5 align-top whitespace-nowrap">
                    <div className="space-y-0.5">
                      <EmploymentStatusBadge employee={employee} />
                      {!active ? (
                        <p className="text-[11px] font-semibold text-danger">
                          {formatEmployeeActiveLabel(employee.isActive)}
                        </p>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 align-top whitespace-nowrap">
                    <p className="text-ink">
                      {formatEmployeeCategoryLabel(employee.category)}
                    </p>
                  </td>
                  <td className="px-3 py-3.5 align-top whitespace-nowrap">
                    <p
                      className={`tabular-nums ${
                        employee.joinDate ? 'text-ink' : 'text-ink-muted'
                      }`}
                    >
                      {formatJoinDateShort(employee)}
                    </p>
                  </td>
                  <td className="px-3 py-3.5 align-top whitespace-nowrap">
                    <p
                      className={`tabular-nums ${
                        employee.employmentStartDate ? 'text-ink' : 'text-ink-muted'
                      }`}
                    >
                      {formatStartDateShort(employee)}
                    </p>
                  </td>
                  <td className="px-3 py-3.5 align-top whitespace-nowrap">
                    <p
                      className={`tabular-nums ${
                        employee.employmentStatus === 'tetap'
                          ? 'text-ink-muted'
                          : 'text-ink'
                      }`}
                    >
                      {formatEndDateShort(employee)}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 align-middle whitespace-nowrap">
                    <ContactAddressButtons employee={employee} compact />
                  </td>
                  <td className="px-3.5 py-2.5 align-middle text-right whitespace-nowrap">
                    <RowActionMenu
                      employee={employee}
                      isOpen={openMenuKey === desktopMenuKey}
                      onToggle={() =>
                        setOpenMenuKey((prev) =>
                          prev === desktopMenuKey ? null : desktopMenuKey,
                        )
                      }
                      onClose={() =>
                        setOpenMenuKey((prev) =>
                          prev === desktopMenuKey ? null : prev,
                        )
                      }
                      onEdit={onEdit}
                      onRequestDelete={onRequestDelete}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked List */}
      <div className="md:hidden bg-surface border border-border-base rounded-lg divide-y divide-border-base">
        {items.map((employee) => {
          const mobileMenuKey = `mobile:${employee.id}`;
          const active = isEmployeeActive(employee);
          return (
            <article
              key={employee.id}
              onClick={() => onView(employee)}
              className={`p-4 space-y-2.5 cursor-pointer hover:bg-surface-subtle transition-colors duration-150 ${
                active ? '' : 'bg-surface-subtle/40'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 pt-0.5">
                  <h3 className="text-sm font-semibold text-ink min-w-0 [overflow-wrap:anywhere]">
                    <button
                      type="button"
                      aria-label={`Lihat detail ${employee.fullName}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onView(employee);
                      }}
                      className="text-left hover:text-brand hover:underline cursor-pointer"
                    >
                      {employee.fullName}
                    </button>
                  </h3>
                  {employee.employeeCode || employee.grade ? (
                    <p className="text-xs text-ink-secondary tabular-nums mt-0.5">
                      {[employee.employeeCode, employee.grade].filter(Boolean).join(' · ')}
                    </p>
                  ) : null}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <EmploymentStatusBadge employee={employee} />
                  <RowActionMenu
                    employee={employee}
                    isOpen={openMenuKey === mobileMenuKey}
                    onToggle={() =>
                      setOpenMenuKey((prev) =>
                        prev === mobileMenuKey ? null : mobileMenuKey,
                      )
                    }
                    onClose={() =>
                      setOpenMenuKey((prev) =>
                        prev === mobileMenuKey ? null : prev,
                      )
                    }
                    onEdit={onEdit}
                    onRequestDelete={onRequestDelete}
                  />
                </div>
              </div>

              <dl className="grid grid-cols-[118px_1fr] gap-x-3 gap-y-1.5 text-xs">
                <dt className="text-ink-muted">Status Kontrak</dt>
                <dd className="text-ink font-medium">
                  {formatEmploymentStatusLabel(employee.employmentStatus)}
                  {!isEmployeeActive(employee) ? (
                    <span className="text-danger font-semibold"> · Tidak Aktif</span>
                  ) : null}
                </dd>
                <dt className="text-ink-muted">Kategori</dt>
                <dd className="text-ink">
                  {formatEmployeeCategoryLabel(employee.category)}
                </dd>
                <dt className="text-ink-muted">Bergabung</dt>
                <dd
                  className={`tabular-nums ${
                    employee.joinDate ? 'text-ink' : 'text-ink-muted'
                  }`}
                >
                  {formatJoinDateShort(employee)}
                </dd>
                <dt className="text-ink-muted">Mulai Kontrak</dt>
                <dd
                  className={`tabular-nums ${
                    employee.employmentStartDate ? 'text-ink' : 'text-ink-muted'
                  }`}
                >
                  {formatStartDateShort(employee)}
                </dd>
                <dt className="text-ink-muted">Berakhir Kontrak</dt>
                <dd className="text-ink-secondary tabular-nums">
                  {formatEndDateShort(employee)}
                </dd>
                <dt className="text-ink-muted">Jabatan</dt>
                <dd
                  className={`[overflow-wrap:anywhere] ${
                    employee.position ? 'text-ink' : 'text-ink-muted'
                  }`}
                >
                  {employee.position || 'Belum dilengkapi'}
                </dd>
                <dt className="text-ink-muted">Departemen</dt>
                <dd className="text-ink-secondary [overflow-wrap:anywhere]">
                  {employee.department || '—'}
                </dd>
                <dt className="text-ink-muted self-center">Kontak &amp; Alamat</dt>
                <dd className="min-w-0 pt-0.5">
                  <ContactAddressButtons employee={employee} compact={false} />
                </dd>
              </dl>
            </article>
          );
        })}
      </div>
    </>
  );
}
