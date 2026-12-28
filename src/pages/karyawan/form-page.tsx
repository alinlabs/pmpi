import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { LinkButton } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { ErrorState } from '../../components/error-state';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';
import type { Department } from '../../data/schemas/department-schema';
import type {
  CreateEmployeeInput,
  EmployeeRecord,
} from '../../data/schemas/employee-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';
import { employeeService } from '../../features/employees/employee-service';
import { EmployeeForm } from './employee-form';

export function EmployeeFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [jobRoles, setJobRoles] = useState<JobRole[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [existingEmployee, setExistingEmployee] = useState<EmployeeRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setLoadError(null);
      try {
        const [catalogOptions, loadedEmployees] = await Promise.all([
          employeeService.loadCatalogOptions(),
          employeeService.list(),
        ]);
        if (!active) return;

        setDepartments(catalogOptions.departments);
        setJobRoles(catalogOptions.jobRoles);
        setEmployees(loadedEmployees);

        if (id) {
          const found =
            loadedEmployees.find((item) => item.id === id) ??
            (await employeeService.getById(id));
          if (!active) return;
          setExistingEmployee(found);
        } else {
          setExistingEmployee(null);
        }
      } catch (error) {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : 'Formulir data karyawan tidak dapat dimuat saat ini.',
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [id]);

  const headerConfig = useMemo(
    () => ({
      title: isEdit ? 'Ubah Data Karyawan' : 'Tambah Data Karyawan',
      backTo: '/karyawan',
      backLabel: 'Kembali ke Database Karyawan',
    }),
    [isEdit],
  );

  usePageHeader(headerConfig);

  async function handleSubmit(input: CreateEmployeeInput) {
    setSaving(true);
    setSubmitError(null);
    try {
      if (isEdit && id) {
        const updated = await employeeService.update(id, input);
        const label = updated.employeeCode
          ? `${updated.fullName} (${updated.employeeCode})`
          : updated.fullName;
        navigate('/karyawan', {
          replace: true,
          state: {
            feedbackMessage: `Data karyawan ${label} berhasil diperbarui.`,
          },
        });
      } else {
        const created = await employeeService.create(input);
        const label = created.employeeCode
          ? `${created.fullName} (${created.employeeCode})`
          : created.fullName;
        navigate('/karyawan', {
          replace: true,
          state: {
            feedbackMessage: `Karyawan ${label} berhasil ditambahkan.`,
          },
        });
      }
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : 'Gagal menyimpan data karyawan.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageContainer>
      {loading ? (
        <LoadingState label="Menyiapkan formulir karyawan..." rows={5} />
      ) : loadError ? (
        <ErrorState
          title="Formulir karyawan tidak dapat dimuat"
          description={loadError}
          action={
            <LinkButton to="/karyawan" variant="secondary">
              Kembali ke Database Karyawan
            </LinkButton>
          }
        />
      ) : isEdit && !existingEmployee ? (
        <EmptyState
          title="Data karyawan tidak ditemukan"
          description="Data karyawan yang ingin diubah tidak tersedia atau telah dihapus dari browser ini."
          action={
            <LinkButton to="/karyawan" variant="primary">
              Kembali ke Database Karyawan
            </LinkButton>
          }
        />
      ) : (
        <EmployeeForm
          key={existingEmployee?.id ?? 'new'}
          mode={isEdit ? 'edit' : 'create'}
          initialEmployee={existingEmployee}
          departments={departments}
          jobRoles={jobRoles}
          employees={employees}
          saving={saving}
          submitError={submitError}
          onSubmit={handleSubmit}
        />
      )}
    </PageContainer>
  );
}
