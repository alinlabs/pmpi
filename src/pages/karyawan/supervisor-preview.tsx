import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { DirectSupervisorResolution } from '../../features/organization/org-hierarchy';

export interface SupervisorPreviewPanelProps {
  resolvedPosition: string;
  resolution: DirectSupervisorResolution;
  requiresSpecificSupervisor?: boolean;
  selectedSupervisor?: EmployeeRecord | null;
}

export function SupervisorPreviewPanel({
  resolvedPosition,
  resolution,
  requiresSpecificSupervisor = false,
  selectedSupervisor = null,
}: SupervisorPreviewPanelProps) {
  return (
    <div
      aria-live="polite"
      data-testid="auto-supervisor-preview"
      className="rounded-lg border border-border-base bg-surface-subtle px-4 py-3 text-sm space-y-1"
    >
      <p className="text-xs font-semibold text-ink-secondary">
        {requiresSpecificSupervisor
          ? 'Atasan Langsung (Spesifik Supervisor Sales)'
          : 'Atasan Langsung (Otomatis dari Struktur Organisasi)'}
      </p>
      {!resolvedPosition.trim() ? (
        <p className="text-xs text-ink-muted">
          Pilih atau ketik jabatan untuk menentukan atasan langsung secara otomatis.
        </p>
      ) : resolution.status === 'top-level' ? (
        <p className="text-ink font-medium">
          Puncak Struktur Organisasi (Tidak ada atasan langsung)
        </p>
      ) : resolution.status === 'resolved' ? (
        requiresSpecificSupervisor ? (
          selectedSupervisor ? (
            <>
              <p className="text-ink">
                <span className="font-semibold">
                  {selectedSupervisor.position || resolution.supervisorPosition}
                </span>
                <span className="text-ink-secondary">
                  {' '}
                  · {resolution.supervisorDepartment} · Kode {resolution.supervisorRoleCode}
                </span>
              </p>
              <p className="text-xs text-ink-muted">
                Atasan langsung dipilih: {selectedSupervisor.fullName} (
                {selectedSupervisor.employeeCode})
              </p>
            </>
          ) : (
            <p className="text-xs text-ink-muted">
              {resolution.assignedSupervisors.length > 0
                ? 'Belum dipilih — silakan pilih Supervisor Sales spesifik yang membawahi karyawan ini pada kolom Atasan Langsung di atas.'
                : 'Belum ada karyawan terdaftar di Database Karyawan pada posisi Supervisor Sales.'}
            </p>
          )
        ) : (
          <>
            <p className="text-ink">
              <span className="font-semibold">{resolution.supervisorPosition}</span>
              <span className="text-ink-secondary">
                {' '}
                · {resolution.supervisorDepartment} · Kode {resolution.supervisorRoleCode}
              </span>
            </p>
            <p className="text-xs text-ink-muted">
              {resolution.assignedSupervisors.length > 0
                ? `Pejabat terdaftar: ${resolution.assignedSupervisors
                    .map((sup) => `${sup.fullName} (${sup.employeeCode})`)
                    .join(', ')}`
                : 'Belum ada karyawan terdaftar di Database Karyawan pada posisi atasan ini.'}
            </p>
          </>
        )
      ) : (
        <p className="text-xs text-ink-muted">
          Dikategorikan sebagai posisi / jabatan baru (belum terdaftar pada struktur standar PMPI).
        </p>
      )}
    </div>
  );
}
