import { Download, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { Button, LinkButton } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { EmptyState } from '../../components/empty-state';
import { ErrorState } from '../../components/error-state';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import {
  usePageHeader,
  type HeaderSearchFilterGroup,
  type HeaderSearchFilterOption,
} from '../../components/page-header-context';
import { StorageRepositoryError } from '../../data/repositories/repository-contracts';
import type { Department } from '../../data/schemas/department-schema';
import {
  DEFAULT_EMPLOYEE_CATEGORY,
  isEmployeeActive,
  type EmployeeRecord,
  type EmploymentStatus,
} from '../../data/schemas/employee-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';
import {
  employeeService,
  filterEmployees,
  formatEmployeeCategoryLabel,
  type EmployeeActiveFilter,
} from '../../features/employees/employee-service';
import { downloadTextFile } from '../../lib/download-file';
import { EmployeeDetailDialog } from './employee-detail-dialog';
import { EmployeeTable } from './employee-table';
import { HeaderDatabaseMenus } from './header-database-menus';

interface EmployeeListLocationState {
  feedbackMessage?: string;
}

function parseEmploymentStatusParam(raw: string | null): '' | EmploymentStatus {
  return raw === 'kontrak' || raw === 'tetap' ? raw : '';
}

function parseActiveFilterParam(raw: string | null): EmployeeActiveFilter {
  return raw === 'aktif' || raw === 'nonaktif' ? raw : '';
}

export function EmployeeDatabasePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialFeedback =
    (location.state as EmployeeListLocationState | null)?.feedbackMessage ?? null;
  const statusParam = parseEmploymentStatusParam(searchParams.get('status'));
  const categoryParam = (searchParams.get('category') ?? '').trim();
  const activeParam = parseActiveFilterParam(searchParams.get('active'));

  const [items, setItems] = useState<EmployeeRecord[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [jobRoles, setJobRoles] = useState<JobRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<{
    message: string;
    recoverable: boolean;
    rawSnapshot: string | null;
  } | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(initialFeedback);

  const [query, setQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | EmploymentStatus>(statusParam);
  const [categoryFilter, setCategoryFilter] = useState(categoryParam);
  const [activeFilter, setActiveFilter] = useState<EmployeeActiveFilter>(activeParam);

  useEffect(() => {
    setStatusFilter(statusParam);
  }, [statusParam]);

  useEffect(() => {
    setCategoryFilter(categoryParam);
  }, [categoryParam]);

  useEffect(() => {
    setActiveFilter(activeParam);
  }, [activeParam]);

  const [viewingEmployee, setViewingEmployee] = useState<EmployeeRecord | null>(null);
  const [pendingDelete, setPendingDelete] = useState<EmployeeRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorState(null);
    try {
      const [catalogOptions, loadedEmployees] = await Promise.all([
        employeeService.loadCatalogOptions(),
        employeeService.list(),
      ]);
      if (!isMountedRef.current) return;
      setDepartments(catalogOptions.departments);
      setJobRoles(catalogOptions.jobRoles);
      setItems(loadedEmployees);
    } catch (error) {
      if (!isMountedRef.current) return;
      if (error instanceof StorageRepositoryError) {
        const isRecoverable =
          error.code === 'MALFORMED_DATA' || error.code === 'VERSION_MISMATCH';
        setErrorState({
          message: error.message,
          recoverable: isRecoverable,
          rawSnapshot: error.rawSnapshot ?? employeeService.inspectRawSnapshot(),
        });
      } else {
        setErrorState({
          message: 'Database karyawan tidak dapat dimuat saat ini.',
          recoverable: false,
          rawSnapshot: null,
        });
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openEditPage = useCallback(
    (employee: EmployeeRecord) => {
      navigate(`/karyawan/${employee.id}/ubah`);
    },
    [navigate],
  );

  const handleTransferCompleted = useCallback(
    async (message: string) => {
      setFeedbackMessage(message);
      await loadData();
    },
    [loadData],
  );

  const departmentSearchOptions = useMemo<HeaderSearchFilterOption[]>(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const deptName = item.department.trim();
      if (!deptName) continue;
      counts.set(deptName, (counts.get(deptName) ?? 0) + 1);
    }

    const unique = new Set<string>();
    for (const dept of departments) {
      if (dept.name.trim()) {
        unique.add(dept.name.trim());
      }
    }
    for (const item of items) {
      const deptName = item.department.trim();
      if (deptName) {
        unique.add(deptName);
      }
    }

    const sortedNames = [...unique].sort((a, b) => a.localeCompare(b, 'id-ID'));

    return [
      { value: '', label: 'Semua departemen', count: items.length },
      ...sortedNames.map((deptName) => ({
        value: deptName,
        label: deptName,
        count: counts.get(deptName) ?? 0,
      })),
    ];
  }, [departments, items]);

  const statusSearchOptions = useMemo<HeaderSearchFilterOption[]>(() => {
    const kontrakCount = items.filter((item) => item.employmentStatus === 'kontrak').length;
    const tetapCount = items.filter((item) => item.employmentStatus === 'tetap').length;
    return [
      { value: '', label: 'Semua status kontrak', count: items.length },
      { value: 'kontrak', label: 'Karyawan Kontrak', count: kontrakCount },
      { value: 'tetap', label: 'Karyawan Tetap', count: tetapCount },
    ];
  }, [items]);

  const categorySearchOptions = useMemo<HeaderSearchFilterOption[]>(() => {
    const counts = new Map<string, { label: string; count: number }>();
    const defaultKey = DEFAULT_EMPLOYEE_CATEGORY.toLocaleLowerCase('id-ID');
    counts.set(defaultKey, { label: DEFAULT_EMPLOYEE_CATEGORY, count: 0 });
    for (const item of items) {
      const label = formatEmployeeCategoryLabel(item.category);
      const key = label.toLocaleLowerCase('id-ID');
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, { label, count: 1 });
      }
    }
    const entries = [...counts.values()].sort((a, b) => {
      if (a.label === DEFAULT_EMPLOYEE_CATEGORY) return -1;
      if (b.label === DEFAULT_EMPLOYEE_CATEGORY) return 1;
      return a.label.localeCompare(b.label, 'id-ID');
    });
    return [
      { value: '', label: 'Semua kategori', count: items.length },
      ...entries.map((entry) => ({
        value: entry.label,
        label: entry.label,
        count: entry.count,
      })),
    ];
  }, [items]);

  const activeSearchOptions = useMemo<HeaderSearchFilterOption[]>(() => {
    const activeCount = items.filter((item) => isEmployeeActive(item)).length;
    const inactiveCount = items.length - activeCount;
    return [
      { value: '', label: 'Semua keaktifan', count: items.length },
      { value: 'aktif', label: 'Aktif', count: activeCount },
      { value: 'nonaktif', label: 'Tidak Aktif', count: inactiveCount },
    ];
  }, [items]);

  const searchFilterGroups = useMemo<HeaderSearchFilterGroup[]>(
    () => [
      {
        id: 'activeStatus',
        label: 'Status Keaktifan',
        value: activeFilter,
        defaultValue: '',
        onChange: (value) => {
          const next = parseActiveFilterParam(value);
          setActiveFilter(next);
          const nextParams = new URLSearchParams(searchParams);
          if (next) {
            nextParams.set('active', next);
          } else {
            nextParams.delete('active');
          }
          setSearchParams(nextParams, { replace: true });
        },
        options: activeSearchOptions,
      },
      {
        id: 'employmentStatus',
        label: 'Status Kontrak',
        value: statusFilter,
        defaultValue: '',
        onChange: (value) => {
          const next = parseEmploymentStatusParam(value);
          setStatusFilter(next);
          const nextParams = new URLSearchParams(searchParams);
          if (next) {
            nextParams.set('status', next);
          } else {
            nextParams.delete('status');
          }
          setSearchParams(nextParams, { replace: true });
        },
        options: statusSearchOptions,
      },
      {
        id: 'category',
        label: 'Kategori',
        value: categoryFilter,
        defaultValue: '',
        onChange: (value) => {
          const next = value.trim();
          setCategoryFilter(next);
          const nextParams = new URLSearchParams(searchParams);
          if (next) {
            nextParams.set('category', next);
          } else {
            nextParams.delete('category');
          }
          setSearchParams(nextParams, { replace: true });
        },
        options: categorySearchOptions,
      },
      {
        id: 'department',
        label: 'Departemen',
        value: departmentFilter,
        defaultValue: '',
        onChange: setDepartmentFilter,
        options: departmentSearchOptions,
      },
    ],
    [
      activeFilter,
      activeSearchOptions,
      statusFilter,
      statusSearchOptions,
      categoryFilter,
      categorySearchOptions,
      departmentFilter,
      departmentSearchOptions,
      searchParams,
      setSearchParams,
    ],
  );

  const headerConfig = useMemo(
    () => ({
      title: 'Database Karyawan',
      actions: (
        <>
          {!errorState ? (
            <HeaderDatabaseMenus
              onCompleted={handleTransferCompleted}
              onDownloadFile={downloadTextFile}
            />
          ) : null}
          {!errorState ? (
            <LinkButton to="/karyawan/baru" variant="primary" size="sm">
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Karyawan</span>
            </LinkButton>
          ) : null}
        </>
      ),
      search:
        !loading && !errorState && items.length > 0
          ? {
              value: query,
              onChange: setQuery,
              placeholder: 'Cari ID Karyawan, NIK, nama, jabatan, kategori, atau grade...',
              ariaLabel: 'Cari karyawan',
              openAriaLabel: 'Cari karyawan',
              filterLabel: 'Filter Karyawan',
              filterGroups: searchFilterGroups,
            }
          : undefined,
    }),
    [
      loading,
      items.length,
      errorState,
      query,
      searchFilterGroups,
      handleTransferCompleted,
    ],
  );

  usePageHeader(headerConfig);

  const filteredItems = useMemo(
    () =>
      filterEmployees(items, {
        query,
        department: departmentFilter,
        employmentStatus: statusFilter,
        category: categoryFilter,
        activeStatus: activeFilter,
      }),
    [items, query, departmentFilter, statusFilter, categoryFilter, activeFilter],
  );

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const removedName = pendingDelete.fullName;
      const removedCode = pendingDelete.employeeCode;
      const removedLabel = removedCode ? `${removedName} (${removedCode})` : removedName;
      await employeeService.delete(pendingDelete.id);
      setPendingDelete(null);
      setFeedbackMessage(`Data karyawan ${removedLabel} berhasil dihapus.`);
      await loadData();
    } catch (error) {
      setPendingDelete(null);
      setFeedbackMessage(
        error instanceof Error ? error.message : 'Gagal menghapus data karyawan.',
      );
    } finally {
      setDeleting(false);
    }
  }

  function handleDownloadRawRecovery() {
    if (!errorState?.rawSnapshot) return;
    const dateTag = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `my-pmpi-karyawan-mentah-${dateTag}.txt`,
      errorState.rawSnapshot,
      'text/plain;charset=utf-8',
    );
  }

  async function handleConfirmResetStorage() {
    setResetting(true);
    try {
      await employeeService.clearCorruptedStorage();
      if (!isMountedRef.current) return;
      setConfirmResetOpen(false);
      setFeedbackMessage('Penyimpanan lokal database karyawan telah diatur ulang.');
      await loadData();
    } catch (error) {
      if (!isMountedRef.current) return;
      setConfirmResetOpen(false);
      setFeedbackMessage(
        error instanceof Error
          ? error.message
          : 'Gagal mengatur ulang penyimpanan lokal database karyawan.',
      );
    } finally {
      if (isMountedRef.current) {
        setResetting(false);
      }
    }
  }

  function resetFilters() {
    setQuery('');
    setDepartmentFilter('');
    setStatusFilter('');
    setCategoryFilter('');
    setActiveFilter('');
    if (
      searchParams.has('status') ||
      searchParams.has('category') ||
      searchParams.has('active')
    ) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('status');
      nextParams.delete('category');
      nextParams.delete('active');
      setSearchParams(nextParams, { replace: true });
    }
  }

  return (
    <PageContainer>
      {feedbackMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="mb-5 rounded-lg bg-surface-subtle border border-border-base px-4 py-3 text-sm text-ink flex items-center justify-between gap-3"
        >
          <span>{feedbackMessage}</span>
          <Button
            variant="tertiary"
            size="sm"
            onClick={() => setFeedbackMessage(null)}
          >
            Tutup
          </Button>
        </div>
      ) : null}

      {loading ? (
        <LoadingState label="Memuat database karyawan..." rows={4} />
      ) : errorState ? (
        <ErrorState
          title="Data penyimpanan lokal perlu perhatian"
          description={errorState.message}
          action={
            <>
              {errorState.rawSnapshot ? (
                <Button variant="secondary" onClick={handleDownloadRawRecovery}>
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Unduh Data Mentah</span>
                </Button>
              ) : null}
              {errorState.recoverable ? (
                <Button
                  variant="danger"
                  onClick={() => setConfirmResetOpen(true)}
                >
                  Atur Ulang Penyimpanan
                </Button>
              ) : (
                <Button variant="primary" onClick={() => void loadData()}>
                  Coba Lagi
                </Button>
              )}
            </>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="Belum ada data karyawan tersimpan"
          description="Mulai dengan mengisi nama lengkap karyawan; detail identitas, kontak, alamat, dan kontak darurat lainnya dapat dilengkapi secara bertahap kapan saja."
          action={
            <LinkButton to="/karyawan/baru" variant="primary">
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Karyawan</span>
            </LinkButton>
          }
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title="Data karyawan tidak ditemukan"
          description="Tidak ada karyawan yang sesuai dengan kata kunci, status kontrak, kategori, atau departemen yang dipilih."
          action={
            <Button variant="secondary" onClick={resetFilters}>
              Tampilkan Semua Karyawan
            </Button>
          }
        />
      ) : (
        <EmployeeTable
          items={filteredItems}
          onView={(employee) => setViewingEmployee(employee)}
          onEdit={openEditPage}
          onRequestDelete={(employee) => setPendingDelete(employee)}
        />
      )}

      <EmployeeDetailDialog
        employee={viewingEmployee}
        departments={departments}
        jobRoles={jobRoles}
        employees={items}
        onClose={() => setViewingEmployee(null)}
        onEdit={openEditPage}
        onRequestDelete={(employee) => setPendingDelete(employee)}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Hapus data karyawan?"
        description={
          pendingDelete
            ? `Data karyawan ${pendingDelete.employeeCode ? `${pendingDelete.fullName} (${pendingDelete.employeeCode})` : pendingDelete.fullName} akan dihapus dari browser ini dan tidak dapat dikembalikan.`
            : ''
        }
        confirmLabel="Hapus Karyawan"
        destructive
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />

      <ConfirmDialog
        open={confirmResetOpen}
        title="Atur ulang penyimpanan lokal?"
        description="Tindakan ini akan menghapus data database karyawan yang rusak dari browser ini. Pastikan Anda sudah mengunduh data mentah terlebih dahulu jika ingin menyimpannya."
        confirmLabel="Atur Ulang"
        destructive
        loading={resetting}
        onConfirm={() => void handleConfirmResetStorage()}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </PageContainer>
  );
}
