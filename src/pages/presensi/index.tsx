import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Delete,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  History,
  Printer,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { BottomAction } from '../../components/bottom-action';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import {
  CustomCalendar,
  FormField,
  type ComboboxOption,
} from '../../components/form-field';
import { FormSectionCard } from '../../components/form-section-card';
import { LoadingState } from '../../components/loading-state';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';
import {
  ATTENDANCE_PRESENT_STATUS,
  ATTENDANCE_STATUS_OPTIONS,
  type AttendanceNoteItem,
  type AttendanceNoteKind,
  type AttendanceRecapEntry,
  type AttendanceRecapRecord,
} from '../../data/schemas/attendance-recap-schema';
import { isEmployeeActive, type EmployeeRecord } from '../../data/schemas/employee-schema';
import {
  buildAttendanceRecapCsv,
  buildAttendanceRosterRows,
  buildAttendanceStatusCardStats,
  calculateAttendanceRecapSummary,
  createEmptyAttendanceNoteItem,
  deleteAttendanceRecapByDate,
  filterAttendanceRosterRows,
  formatAttendanceDateWithDay,
  formatAttendanceNoteItemsText,
  formatAttendanceRecapTextSummary,
  formatAttendanceShortName,
  isAttendancePresentStatus,
  isAttendanceRosterEntryId,
  loadAttendanceRecapStore,
  resolveInitialAttendanceNoteItems,
  resolveMatchedEmployeeForRecapEntry,
  shiftAttendanceDate,
  upsertAttendanceRecapRecord,
  validateAttendanceRecapEntries,
  type AttendanceRosterEmployeeInput,
  type AttendanceRosterFilterMode,
  type AttendanceStatCardTone,
} from '../../features/attendance/attendance-recap-service';
import { sortEmployeesByName } from '../../features/documents/document-employee-resolver';
import { formatContractPersonName } from '../../features/employees/employee-proper-case';
import { employeeService } from '../../features/employees/employee-service';
import appSettings from '../../data/json/app-settings.json';
import { getTodayDateOnly, isValidDateOnly } from '../../lib/date-only';
import { downloadTextFile } from '../../lib/download-file';
import { formatIsoTimestampId } from '../../lib/formatters';
import { PdfHeaderControls, type PdfHeaderExtraMenuItem } from '../../pdf-generator/header-controls';
import type { AttendanceRecapPdfPayload } from '../../pdf-generator/types';
import {
  PdfDocumentViewer,
  type PdfDocumentViewerHandle,
  type PdfZoomPreset,
} from '../../pdf-generator/view';
import { ATTENDANCE_ROW_GRID_CLASS, AttendanceEntryRow } from './attendance-entry-row';
import { AttendanceHistoryTab } from './attendance-history-tab';
import { AttendanceNotesSection } from './attendance-notes-section';

type PresensiTabId = 'input' | 'riwayat';

function resolveActiveTab(rawTab: string | null): PresensiTabId {
  return rawTab === 'riwayat' ? 'riwayat' : 'input';
}

const STAT_CARD_TONE_CLASSES: Readonly<Record<AttendanceStatCardTone, string>> = {
  total: 'text-brand',
  green: 'text-[#15803d]',
  orange: 'text-[#d97706]',
  red: 'text-[#991b1b]',
  neutral: 'text-ink',
};

export function AttendanceRecapPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = resolveActiveTab(searchParams.get('tab'));
  const timeZone = 'Asia/Jakarta';
  const todayIso = useMemo(() => getTodayDateOnly(timeZone), [timeZone]);

  const initialDateParam = searchParams.get('tanggal');
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    initialDateParam && isValidDateOnly(initialDateParam) ? initialDateParam : todayIso,
  );

  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(true);

  const [savedRecords, setSavedRecords] = useState<AttendanceRecapRecord[]>(
    () => loadAttendanceRecapStore().records,
  );

  const [entries, setEntries] = useState<AttendanceRecapEntry[]>([]);
  const [noteItems, setNoteItems] = useState<AttendanceNoteItem[]>([]);
  const [rowErrors, setRowErrors] = useState<
    Record<string, { employeeName?: string; absenceType?: string }>
  >({});
  const [isDirty, setIsDirty] = useState(false);

  const [rosterQuery, setRosterQuery] = useState('');
  const [isRosterSearchOpen, setIsRosterSearchOpen] = useState(false);
  const [rosterFilterMode, setRosterFilterMode] =
    useState<AttendanceRosterFilterMode>('all');

  const [historyQuery, setHistoryQuery] = useState('');
  const [historyTypeFilter, setHistoryTypeFilter] = useState('');

  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AttendanceRecapRecord | null>(null);

  const [pdfZoom, setPdfZoom] = useState<PdfZoomPreset>(1);
  const [pdfReady, setPdfReady] = useState(false);
  const [pdfPrinting, setPdfPrinting] = useState(false);
  const [pdfExportingDocx, setPdfExportingDocx] = useState(false);
  const [pdfExportingJpg, setPdfExportingJpg] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);

  const pdfViewerRef = useRef<PdfDocumentViewerHandle | null>(null);
  const rosterSearchInputRef = useRef<HTMLInputElement | null>(null);
  const savedRecordsRef = useRef<AttendanceRecapRecord[]>(savedRecords);
  savedRecordsRef.current = savedRecords;

  useEffect(() => {
    let active = true;
    setLoadingEmployees(true);
    void employeeService
      .list()
      .then((list) => {
        if (!active) return;
        setEmployees(list);
      })
      .catch(() => {
        if (!active) return;
        setEmployees([]);
      })
      .finally(() => {
        if (active) setLoadingEmployees(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const activeEmployees = useMemo(
    () => sortEmployeesByName(employees.filter(isEmployeeActive)),
    [employees],
  );

  const rosterEmployees = useMemo<AttendanceRosterEmployeeInput[]>(
    () =>
      activeEmployees.map((emp) => ({
        id: emp.id,
        employeeCode: emp.employeeCode.trim(),
        fullName: formatContractPersonName(emp.fullName),
        department: emp.department.trim(),
        position: emp.position.trim(),
      })),
    [activeEmployees],
  );

  const currentSavedRecord = useMemo(
    () => savedRecords.find((item) => item.date === selectedDate) ?? null,
    [savedRecords, selectedDate],
  );

  // Hydrate full employee roster defaulting to Hadir once employees finish loading or when date changes
  useEffect(() => {
    if (loadingEmployees) return;
    const matched = savedRecordsRef.current.find((item) => item.date === selectedDate) ?? null;
    setEntries(buildAttendanceRosterRows(rosterEmployees, matched?.entries ?? []));
    setNoteItems(resolveInitialAttendanceNoteItems(matched));
    setRowErrors({});
    setIsDirty(false);
    setRosterQuery('');
    setIsRosterSearchOpen(false);
    setRosterFilterMode('all');
  }, [selectedDate, loadingEmployees, rosterEmployees]);

  useEffect(() => {
    if (!isRosterSearchOpen) return;
    const raf = requestAnimationFrame(() => {
      rosterSearchInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [isRosterSearchOpen]);

  const employeeOptions = useMemo<ComboboxOption[]>(() => {
    const categoryById = new Map(
      activeEmployees.map((emp) => [emp.id, emp.category?.trim() || '']),
    );
    return rosterEmployees.map((emp) => {
      const category = categoryById.get(emp.id) || '';
      const isOs =
        category.toLowerCase() === 'outsourcing' || category.toLowerCase() === 'os';
      return {
        value: emp.id,
        eyebrow: emp.position || emp.department || undefined,
        label: formatAttendanceShortName(emp.fullName),
        trailingText: emp.employeeCode || undefined,
        keywords: `${emp.fullName} ${emp.employeeCode} ${emp.department} ${emp.position} ${category} ${isOs ? 'OS' : ''}`.trim(),
      };
    });
  }, [activeEmployees, rosterEmployees]);

  const statusOptions = useMemo<ComboboxOption[]>(
    () =>
      ATTENDANCE_STATUS_OPTIONS.map((label) => ({
        value: label,
        label,
      })),
    [],
  );

  const summary = useMemo(
    () => calculateAttendanceRecapSummary(entries, activeEmployees.length),
    [entries, activeEmployees.length],
  );

  const statusStatCards = useMemo(
    () => buildAttendanceStatusCardStats(entries, activeEmployees.length),
    [entries, activeEmployees.length],
  );

  const presentRowCount = useMemo(
    () => entries.filter((row) => isAttendancePresentStatus(row.absenceType)).length,
    [entries],
  );

  const exceptionRowCount = useMemo(
    () => entries.length - presentRowCount,
    [entries.length, presentRowCount],
  );

  const filteredRosterEntries = useMemo(
    () =>
      filterAttendanceRosterRows(entries, {
        query: rosterQuery,
        mode: rosterFilterMode,
      }),
    [entries, rosterQuery, rosterFilterMode],
  );

  const handleTabChange = useCallback(
    (nextTab: PresensiTabId) => {
      const nextParams = new URLSearchParams(searchParams);
      if (nextTab === 'riwayat') {
        nextParams.set('tab', 'riwayat');
      } else {
        nextParams.delete('tab');
      }
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handleDateChange = useCallback(
    (nextDate: string) => {
      if (!isValidDateOnly(nextDate)) return;
      setSelectedDate(nextDate);
      setFeedbackMessage(null);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('tanggal', nextDate);
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handleOpenRosterSearch = useCallback(() => {
    setIsRosterSearchOpen(true);
  }, []);

  const handleCloseRosterSearch = useCallback(() => {
    setIsRosterSearchOpen(false);
    setRosterQuery('');
  }, []);

  const handleEmployeeChange = useCallback(
    (rowId: string, rawValue: string) => {
      const matched = resolveMatchedEmployeeForRecapEntry(employees, rawValue);
      setEntries((prev) =>
        prev.map((item) => {
          if (item.id !== rowId) return item;
          if (!rawValue.trim()) {
            return {
              ...item,
              employeeId: '',
              employeeCode: '',
              employeeName: '',
              department: '',
              position: '',
            };
          }
          if (matched) {
            return {
              ...item,
              employeeId: matched.id,
              employeeCode: matched.employeeCode.trim(),
              employeeName: formatContractPersonName(matched.fullName),
              department: matched.department.trim(),
              position: matched.position.trim(),
            };
          }
          return {
            ...item,
            employeeId: '',
            employeeCode: '',
            employeeName: rawValue.trim(),
            department: '',
            position: '',
          };
        }),
      );
      setRowErrors((prev) => {
        if (!prev[rowId]?.employeeName) return prev;
        const nextRow = { ...prev[rowId] };
        delete nextRow.employeeName;
        return { ...prev, [rowId]: nextRow };
      });
      setIsDirty(true);
    },
    [employees],
  );

  const handleAbsenceTypeChange = useCallback((rowId: string, nextType: string) => {
    setEntries((prev) =>
      prev.map((item) =>
        item.id === rowId
          ? {
              ...item,
              absenceType: nextType.trim() || ATTENDANCE_PRESENT_STATUS,
            }
          : item,
      ),
    );
    setRowErrors((prev) => {
      if (!prev[rowId]?.absenceType) return prev;
      const nextRow = { ...prev[rowId] };
      delete nextRow.absenceType;
      return { ...prev, [rowId]: nextRow };
    });
    setIsDirty(true);
  }, []);

  const handleNotesChange = useCallback((rowId: string, nextNotes: string) => {
    setEntries((prev) =>
      prev.map((item) => (item.id === rowId ? { ...item, notes: nextNotes } : item)),
    );
    setIsDirty(true);
  }, []);

  const handleRemoveRow = useCallback((rowId: string) => {
    setEntries((prev) => prev.filter((item) => item.id !== rowId));
    setRowErrors((prev) => {
      if (!prev[rowId]) return prev;
      const next = { ...prev };
      delete next[rowId];
      return next;
    });
    setIsDirty(true);
  }, []);

  const handleAddNoteItem = useCallback((kind: AttendanceNoteKind) => {
    setNoteItems((prev) => [...prev, createEmptyAttendanceNoteItem(kind)]);
    setIsDirty(true);
    setFeedbackMessage(null);
  }, []);

  const handleNoteContentChange = useCallback((noteId: string, content: string) => {
    setNoteItems((prev) =>
      prev.map((item) => (item.id === noteId ? { ...item, content } : item)),
    );
    setIsDirty(true);
  }, []);

  const handleNoteEmployeeChange = useCallback(
    (noteId: string, rawValue: string) => {
      const matched = resolveMatchedEmployeeForRecapEntry(employees, rawValue);
      setNoteItems((prev) =>
        prev.map((item) => {
          if (item.id !== noteId) return item;
          if (!rawValue.trim()) {
            return {
              ...item,
              employeeId: '',
              employeeCode: '',
              employeeName: '',
              department: '',
              position: '',
            };
          }
          if (matched) {
            return {
              ...item,
              employeeId: matched.id,
              employeeCode: matched.employeeCode.trim(),
              employeeName: formatContractPersonName(matched.fullName),
              department: matched.department.trim(),
              position: matched.position.trim(),
            };
          }
          return {
            ...item,
            employeeId: '',
            employeeCode: '',
            employeeName: rawValue.trim(),
            department: '',
            position: '',
          };
        }),
      );
      setIsDirty(true);
    },
    [employees],
  );

  const handleRemoveNoteItem = useCallback((noteId: string) => {
    setNoteItems((prev) => prev.filter((item) => item.id !== noteId));
    setIsDirty(true);
  }, []);

  const serializedGeneralNotes = useMemo(
    () => formatAttendanceNoteItemsText(noteItems),
    [noteItems],
  );

  const persistCurrentRecap = useCallback((): AttendanceRecapRecord | null => {
    const validationErrors = validateAttendanceRecapEntries(entries);
    if (Object.keys(validationErrors).length > 0) {
      setRowErrors(validationErrors);
      setFeedbackMessage('Lengkapi nama karyawan dan status ketidakhadiran yang masih kosong.');
      return null;
    }

    const saved = upsertAttendanceRecapRecord({
      date: selectedDate,
      entries,
      generalNotes: serializedGeneralNotes,
      noteItems,
    });
    setRowErrors({});
    setIsDirty(false);
    const refreshed = loadAttendanceRecapStore().records;
    setSavedRecords(refreshed);
    const exceptionCount = saved.entries.filter(
      (item) => !isAttendancePresentStatus(item.absenceType),
    ).length;
    setFeedbackMessage(
      `Rekap presensi ${formatAttendanceDateWithDay(selectedDate)} berhasil disimpan (${exceptionCount} ketidakhadiran).`,
    );
    return saved;
  }, [entries, noteItems, serializedGeneralNotes, selectedDate]);

  const handleCopySummary = useCallback(
    async (override?: {
      date: string;
      entries: readonly AttendanceRecapEntry[];
      generalNotes: string;
      noteItems?: readonly AttendanceNoteItem[];
    }) => {
      const target = override ?? {
        date: selectedDate,
        entries,
        generalNotes: serializedGeneralNotes,
        noteItems,
      };
      const text = formatAttendanceRecapTextSummary({
        date: target.date,
        entries: target.entries,
        generalNotes: target.generalNotes,
        noteItems: target.noteItems,
      });

      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          const textarea = document.createElement('textarea');
          textarea.value = text;
          textarea.setAttribute('readonly', '');
          textarea.style.position = 'fixed';
          textarea.style.opacity = '0';
          document.body.appendChild(textarea);
          textarea.select();
          document.execCommand('copy');
          document.body.removeChild(textarea);
        }
        setFeedbackMessage(
          `Teks WhatsApp ${formatAttendanceDateWithDay(target.date)} disalin ke clipboard.`,
        );
      } catch {
        setFeedbackMessage('Gagal menyalin teks. Pastikan izin clipboard aktif.');
      }
    },
    [selectedDate, entries, noteItems, serializedGeneralNotes],
  );

  const handleConfirmDelete = useCallback(() => {
    if (!pendingDelete) return;
    const deletedDate = pendingDelete.date;
    const nextRecords = deleteAttendanceRecapByDate(deletedDate);
    setSavedRecords(nextRecords);
    if (deletedDate === selectedDate) {
      setEntries(buildAttendanceRosterRows(rosterEmployees, []));
      setNoteItems([]);
      setRowErrors({});
      setIsDirty(false);
    }
    setFeedbackMessage(
      `Rekap presensi ${formatAttendanceDateWithDay(deletedDate)} telah dihapus.`,
    );
    setPendingDelete(null);
  }, [pendingDelete, selectedDate, rosterEmployees]);

  const handleExportCsv = useCallback(
    (recordsToExport: AttendanceRecapRecord[]) => {
      if (recordsToExport.length === 0) return;
      const csv = buildAttendanceRecapCsv(recordsToExport);
      const stamp = getTodayDateOnly(timeZone);
      downloadTextFile(
        `rekap-presensi-pmpi-${stamp}.csv`,
        csv,
        'text/csv;charset=utf-8',
      );
      setFeedbackMessage(`File CSV (${recordsToExport.length} tanggal) berhasil diunduh.`);
    },
    [timeZone],
  );

  const selectedDateLabel = useMemo(
    () => formatAttendanceDateWithDay(selectedDate),
    [selectedDate],
  );

  const handleDownloadCurrentTxt = useCallback(() => {
    const text = formatAttendanceRecapTextSummary({
      date: selectedDate,
      entries,
      generalNotes: serializedGeneralNotes,
      noteItems,
    });
    downloadTextFile(
      `daily-report-presensi-${selectedDate}.txt`,
      text,
      'text/plain;charset=utf-8',
    );
    setFeedbackMessage(`File teks ${selectedDateLabel} berhasil diunduh.`);
  }, [selectedDate, entries, noteItems, serializedGeneralNotes, selectedDateLabel]);

  const handleDownloadCurrentCsv = useCallback(() => {
    const csv = buildAttendanceRecapCsv([
      {
        date: selectedDate,
        entries,
        generalNotes: serializedGeneralNotes,
        noteItems,
        updatedAt: currentSavedRecord?.updatedAt ?? new Date().toISOString(),
      },
    ]);
    downloadTextFile(
      `rekap-presensi-pmpi-${selectedDate}.csv`,
      csv,
      'text/csv;charset=utf-8',
    );
    setFeedbackMessage(`File CSV ${selectedDateLabel} berhasil diunduh.`);
  }, [
    selectedDate,
    entries,
    noteItems,
    serializedGeneralNotes,
    currentSavedRecord,
    selectedDateLabel,
  ]);

  const isHistoryView = activeTab === 'riwayat';
  const isPdfPreview = !isHistoryView && searchParams.get('preview') === 'pdf';

  const handleOpenPdfPreview = useCallback(() => {
    setPdfReady(false);
    setFeedbackMessage(null);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('preview', 'pdf');
    setSearchParams(nextParams, { replace: false });
  }, [searchParams, setSearchParams]);

  const handleClosePdfPreview = useCallback(() => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('preview');
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams]);

  const handlePdfPrint = useCallback(async () => {
    setPdfPrinting(true);
    try {
      await pdfViewerRef.current?.print();
    } finally {
      setPdfPrinting(false);
    }
  }, []);

  const handlePdfDownload = useCallback(() => {
    pdfViewerRef.current?.download();
    setFeedbackMessage(`File PDF ${selectedDateLabel} berhasil diunduh.`);
  }, [selectedDateLabel]);

  const handlePdfDownloadDocx = useCallback(async () => {
    setPdfExportingDocx(true);
    try {
      await pdfViewerRef.current?.downloadDocx();
      setFeedbackMessage(`File Docs (.docx) ${selectedDateLabel} berhasil diunduh.`);
    } finally {
      setPdfExportingDocx(false);
    }
  }, [selectedDateLabel]);

  const handlePdfDownloadJpg = useCallback(async () => {
    setPdfExportingJpg(true);
    try {
      await pdfViewerRef.current?.downloadJpg();
    } finally {
      setPdfExportingJpg(false);
    }
  }, []);

  const previewPdfSource = useMemo<AttendanceRecapPdfPayload>(
    () => ({
      kind: 'attendance-recap',
      companyName: appSettings.company.name,
      date: selectedDate,
      entries,
      generalNotes: serializedGeneralNotes,
      noteItems,
      totalActiveEmployees: activeEmployees.length,
      printedDateIso: todayIso,
    }),
    [
      selectedDate,
      entries,
      serializedGeneralNotes,
      noteItems,
      activeEmployees.length,
      todayIso,
    ],
  );

  const previewExtraMenuItems = useMemo<PdfHeaderExtraMenuItem[]>(
    () => [
      {
        id: 'copy-whatsapp',
        label: 'Salin Teks (WhatsApp)',
        icon: <Copy className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />,
        testId: 'attendance-preview-copy-text',
        onSelect: () => handleCopySummary(),
      },
      {
        id: 'download-txt',
        label: 'Unduh Teks (.txt)',
        icon: <FileText className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />,
        testId: 'attendance-preview-download-txt',
        onSelect: handleDownloadCurrentTxt,
      },
      {
        id: 'download-csv',
        label: 'Unduh CSV',
        icon: <FileSpreadsheet className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />,
        testId: 'attendance-preview-download-csv',
        onSelect: handleDownloadCurrentCsv,
      },
    ],
    [handleCopySummary, handleDownloadCurrentTxt, handleDownloadCurrentCsv],
  );

  const headerConfig = useMemo(() => {
    if (isPdfPreview) {
      return {
        title: 'Pratinjau Rekap Presensi',
        mobileDescription: selectedDateLabel,
        backTo: '/dokumen/hrga/rekap-presensi',
        backLabel: 'Kembali ke Rekap Presensi',
        onBack: handleClosePdfPreview,
        actions: (
          <PdfHeaderControls
            zoom={pdfZoom}
            onZoomChange={setPdfZoom}
            ready={pdfReady}
            printing={pdfPrinting}
            exportingDocx={pdfExportingDocx}
            exportingJpg={pdfExportingJpg}
            onPrint={() => void handlePdfPrint()}
            onDownload={handlePdfDownload}
            onDownloadDocx={() => void handlePdfDownloadDocx()}
            onDownloadJpg={() => void handlePdfDownloadJpg()}
            extraMenuItems={previewExtraMenuItems}
          />
        ),
      };
    }

    return {
      title: isHistoryView ? 'Riwayat Rekap Presensi' : 'Rekap Presensi',
      mobileDescription: isHistoryView
        ? 'Arsip ketidakhadiran & catatan'
        : 'Status hadir & ketidakhadiran harian',
      backTo: isHistoryView ? '/dokumen/hrga/rekap-presensi' : '/dokumen/hrga',
      backLabel: isHistoryView ? 'Kembali ke Rekap Presensi' : 'Kembali ke Dokumen HRGA',
      onBack: isHistoryView ? () => handleTabChange('input') : undefined,
      actions: isHistoryView ? undefined : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="attendance-history-toggle-btn"
            aria-label="Buka riwayat rekap presensi"
            title="Riwayat Rekap Presensi"
            onClick={() => handleTabChange('riwayat')}
            className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg border bg-surface border-border-base text-ink-secondary hover:text-ink hover:bg-surface-subtle hover:border-border-strong transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <History className="w-4 h-4" aria-hidden="true" />
            {savedRecords.length > 0 ? (
              <span
                aria-hidden="true"
                className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-brand text-white text-[10px] font-semibold leading-none inline-flex items-center justify-center tabular-nums"
              >
                {savedRecords.length > 99 ? '99+' : savedRecords.length}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            data-testid="attendance-header-print-preview"
            aria-label="Lihat pratinjau dokumen rekap presensi"
            title="Lihat pratinjau PDF / Cetak"
            onClick={handleOpenPdfPreview}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border bg-surface border-border-base text-ink-secondary hover:text-ink hover:bg-surface-subtle hover:border-border-strong transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            <Printer className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      ),
    };
  }, [
    isPdfPreview,
    isHistoryView,
    selectedDateLabel,
    savedRecords.length,
    pdfZoom,
    pdfReady,
    pdfPrinting,
    pdfExportingDocx,
    pdfExportingJpg,
    previewExtraMenuItems,
    handleClosePdfPreview,
    handleOpenPdfPreview,
    handleTabChange,
    handlePdfPrint,
    handlePdfDownload,
    handlePdfDownloadDocx,
    handlePdfDownloadJpg,
  ]);

  usePageHeader(headerConfig);

  const dailyReportHref = `/dokumen/daily-report?fromPresensi=${encodeURIComponent(selectedDate)}`;

  return (
    <PageContainer className={isPdfPreview ? 'print:py-0 space-y-4' : 'space-y-4'}>
      {feedbackMessage ? (
        <div
          role="status"
          data-testid="attendance-feedback"
          className="rounded-lg border border-border-base bg-surface px-4 py-3 text-sm text-ink flex items-center justify-between gap-3 print:hidden"
        >
          <span>{feedbackMessage}</span>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            className="text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      ) : null}

      {isPdfPreview ? (
        <div data-testid="attendance-pdf-preview" className="pb-12">
          <PdfDocumentViewer
            ref={pdfViewerRef}
            source={previewPdfSource}
            zoom={pdfZoom}
            onPdfReady={() => setPdfReady(true)}
          />
        </div>
      ) : isHistoryView ? (
        <div className="pb-12">
          <AttendanceHistoryTab
            records={savedRecords}
            query={historyQuery}
            absenceTypeFilter={historyTypeFilter}
            totalActiveEmployees={activeEmployees.length}
            timeZone={timeZone}
            onQueryChange={setHistoryQuery}
            onAbsenceTypeFilterChange={setHistoryTypeFilter}
            onResetFilters={() => {
              setHistoryQuery('');
              setHistoryTypeFilter('');
            }}
            onOpenDate={(dateIso) => {
              handleDateChange(dateIso);
              handleTabChange('input');
            }}
            onCopyRecord={(record) => void handleCopySummary(record)}
            onRequestDelete={(record) => setPendingDelete(record)}
            onExportCsv={handleExportCsv}
            onStartToday={() => {
              handleDateChange(todayIso);
              handleTabChange('input');
            }}
          />
        </div>
      ) : (
        <div className="space-y-5 pb-24 lg:pb-24">
          {/* Date Control Bar + Inline Summary */}
          <FormSectionCard
            title="Tanggal Rekap"
            headerExtra={
                currentSavedRecord ? (
                  <span className="text-xs text-ink-muted tabular-nums">
                    Tersimpan · {formatIsoTimestampId(currentSavedRecord.updatedAt, timeZone)}
                  </span>
                ) : (
                  <span className="text-xs text-ink-muted">Belum disimpan</span>
                )
              }
            >
              <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1 min-w-0 max-w-sm">
                  <FormField id="attendance-date-picker" label="Tanggal Presensi" required>
                    <CustomCalendar
                      id="attendance-date-picker"
                      data-testid="attendance-date-picker"
                      value={selectedDate}
                      clearable={false}
                      aria-label="Tanggal Presensi"
                      onValueChange={handleDateChange}
                    />
                  </FormField>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleDateChange(shiftAttendanceDate(selectedDate, -1))}
                    aria-label="Tanggal sebelumnya"
                    className="min-h-10 w-10 px-0"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleDateChange(todayIso)}
                    disabled={selectedDate === todayIso}
                    className="min-h-10 px-3 text-xs whitespace-nowrap"
                  >
                    Hari Ini
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleDateChange(shiftAttendanceDate(selectedDate, 1))}
                    aria-label="Tanggal berikutnya"
                    className="min-h-10 w-10 px-0"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </Button>
                </div>

                <button
                  type="button"
                  data-testid="attendance-stats-toggle"
                  aria-expanded={isStatsOpen}
                  aria-controls="attendance-status-cards"
                  onClick={() => setIsStatsOpen((prev) => !prev)}
                  className="sm:ml-auto inline-flex items-center gap-2.5 rounded-lg px-2 py-1 -mr-2 text-left sm:text-right hover:bg-surface-subtle transition-colors cursor-pointer"
                >
                  <span className="flex flex-col">
                    <span className="text-sm font-semibold text-ink tabular-nums leading-snug">
                      {selectedDateLabel}
                    </span>
                    {activeEmployees.length > 0 ? (
                      <span className="text-xs text-ink-secondary tabular-nums leading-snug mt-0.5">
                        Estimasi hadir {summary.estimatedPresentCount} dari{' '}
                        {activeEmployees.length} karyawan aktif
                      </span>
                    ) : null}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-ink-secondary shrink-0 transition-transform duration-150 ${
                      isStatsOpen ? 'rotate-180' : ''
                    }`}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </button>
              </div>

              {/* Collapsible Status Statistics Cards */}
              {isStatsOpen ? (
                <div
                  id="attendance-status-cards"
                  data-testid="attendance-status-cards"
                  aria-label="Statistik status kehadiran"
                  className="pt-3"
                >
                  <span className="sr-only" data-testid="attendance-summary-total">
                    {summary.totalEntries}
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                    {statusStatCards.map((card) => {
                      const numberClass = STAT_CARD_TONE_CLASSES[card.tone];
                      return (
                        <div
                          key={card.id}
                          data-testid={`attendance-stat-card-${card.id}`}
                          className="rounded-lg border border-border-base bg-transparent px-3.5 py-2.5"
                        >
                          <p className="text-[11px] font-medium text-ink-secondary leading-snug line-clamp-2">
                            {card.label}
                          </p>
                          <p
                            className={`mt-1.5 text-xl font-bold tabular-nums leading-none ${numberClass}`}
                          >
                            {card.count}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <span className="sr-only" data-testid="attendance-summary-total">
                  {summary.totalEntries}
                </span>
              )}
            </FormSectionCard>

            {/* Full Employee Roster with Default Hadir Status */}
            <FormSectionCard
              title={isRosterSearchOpen ? undefined : 'Daftar Karyawan & Status Presensi'}
              ariaLabel="Daftar Karyawan & Status Presensi"
              headerExtra={
                isRosterSearchOpen ? (
                  <div
                    data-testid="attendance-header-search-bar"
                    className="w-full h-9 flex items-center gap-1.5 sm:gap-2 min-w-0"
                  >
                    <button
                      type="button"
                      data-testid="attendance-search-close"
                      onClick={handleCloseRosterSearch}
                      aria-label="Tutup pencarian karyawan"
                      className="w-9 h-9 -ml-1.5 inline-flex items-center justify-center rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors duration-150 shrink-0 cursor-pointer"
                    >
                      <X className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                    </button>

                    <label htmlFor="attendance-roster-search" className="sr-only">
                      Cari nama karyawan dalam daftar presensi
                    </label>
                    <input
                      ref={rosterSearchInputRef}
                      id="attendance-roster-search"
                      data-testid="attendance-roster-search"
                      type="search"
                      enterKeyHint="search"
                      value={rosterQuery}
                      onChange={(event) => setRosterQuery(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          event.preventDefault();
                          handleCloseRosterSearch();
                        }
                      }}
                      placeholder="Cari nama karyawan, departemen, atau keterangan..."
                      className="flex-1 min-w-0 h-9 px-1 text-sm sm:text-[0.9375rem] text-ink placeholder:text-ink-muted bg-transparent border-0 rounded-none shadow-none ring-0 focus:ring-0 outline-none focus:outline-none focus-visible:!outline-none [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
                    />

                    {rosterQuery.length > 0 ? (
                      <button
                        type="button"
                        data-testid="attendance-search-clear"
                        onClick={() => {
                          setRosterQuery('');
                          requestAnimationFrame(() => {
                            rosterSearchInputRef.current?.focus();
                          });
                        }}
                        aria-label="Hapus teks pencarian"
                        className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors duration-150 shrink-0 cursor-pointer"
                      >
                        <Delete className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 min-w-0 w-full sm:w-auto justify-between sm:justify-end">
                    <button
                      type="button"
                      data-testid="attendance-search-toggle"
                      aria-label="Cari nama karyawan"
                      title="Cari nama karyawan"
                      onClick={handleOpenRosterSearch}
                      className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-border-base bg-surface text-ink-secondary hover:text-ink hover:bg-surface-subtle hover:border-border-strong transition-colors duration-150 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                    >
                      <Search className="w-4 h-4" aria-hidden="true" />
                    </button>

                    <div
                      role="tablist"
                      aria-label="Filter status kehadiran"
                      className="flex items-center gap-0.5 p-[3px] h-9 rounded-lg bg-surface-subtle border border-border-base shrink-0"
                    >
                      {(
                        [
                          { id: 'all', label: `Semua (${entries.length})` },
                          { id: 'present', label: `Hadir (${presentRowCount})` },
                          { id: 'exception', label: `Kendala (${exceptionRowCount})` },
                        ] as const
                      ).map((opt) => {
                        const active = rosterFilterMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            data-testid={`attendance-filter-${opt.id}`}
                            onClick={() => setRosterFilterMode(opt.id)}
                            className={`h-full px-2 sm:px-2.5 rounded-md text-xs font-medium whitespace-nowrap tabular-nums inline-flex items-center justify-center transition-colors cursor-pointer ${
                              active
                                ? 'bg-surface text-ink shadow-xs border border-border-base'
                                : 'text-ink-secondary hover:text-ink border border-transparent'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )
              }
              bodyClassName="space-y-0"
            >
              {loadingEmployees ? (
                <div className="pt-4">
                  <LoadingState label="Memuat daftar karyawan..." rows={5} />
                </div>
              ) : (
                <div className="-mx-5 sm:-mx-6 -mb-5 sm:-mb-6">
                  {/* Desktop Column Header */}
                  <div
                    aria-hidden="true"
                    className={`hidden lg:grid ${ATTENDANCE_ROW_GRID_CLASS} gap-2.5 px-5 py-2.5 bg-surface-subtle border-b border-border-base text-xs font-medium text-ink-secondary`}
                  >
                    <span className="text-center">#</span>
                    <span>Nama Karyawan</span>
                    <span>Status / Jenis Ketidakhadiran</span>
                    <span>Keterangan</span>
                  </div>

                  {filteredRosterEntries.length === 0 ? (
                    <div className="px-6 py-10 text-center space-y-2.5">
                      <p className="text-sm font-medium text-ink">
                        {rosterFilterMode === 'exception' && !rosterQuery.trim()
                          ? 'Belum ada karyawan dengan status ketidakhadiran'
                          : 'Tidak ada karyawan yang cocok dengan filter'}
                      </p>
                      <p className="text-xs text-ink-secondary">
                        {rosterFilterMode === 'exception' && !rosterQuery.trim()
                          ? 'Semua karyawan aktif saat ini berstatus Hadir.'
                          : 'Coba ubah kata kunci pencarian atau tampilkan semua karyawan.'}
                      </p>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setRosterQuery('');
                          setIsRosterSearchOpen(false);
                          setRosterFilterMode('all');
                        }}
                      >
                        Tampilkan Semua Karyawan
                      </Button>
                    </div>
                  ) : (
                    <div
                      data-testid="attendance-rows-list"
                      className="divide-y divide-border-base"
                    >
                      {filteredRosterEntries.map((entry, idx) => (
                        <AttendanceEntryRow
                          key={entry.id}
                          index={idx}
                          entry={entry}
                          isRosterRow={isAttendanceRosterEntryId(entry.id)}
                          employeeOptions={employeeOptions}
                          statusOptions={statusOptions}
                          employeeError={rowErrors[entry.id]?.employeeName}
                          absenceTypeError={rowErrors[entry.id]?.absenceType}
                          onEmployeeChange={handleEmployeeChange}
                          onAbsenceTypeChange={handleAbsenceTypeChange}
                          onNotesChange={handleNotesChange}
                          onRemove={handleRemoveRow}
                        />
                      ))}
                    </div>
                  )}

                  {currentSavedRecord ? (
                    <div className="px-4 py-3 sm:px-5 border-t border-border-base bg-surface-subtle/40 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => setPendingDelete(currentSavedRecord)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-danger hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Hapus Rekap Tanggal Ini</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              )}
            </FormSectionCard>

            {/* Catatan Lainnya: card list catatan kustom & catatan per karyawan */}
            <AttendanceNotesSection
              noteItems={noteItems}
              employeeOptions={employeeOptions}
              dailyReportHref={currentSavedRecord ? dailyReportHref : null}
              onAddNote={handleAddNoteItem}
              onContentChange={handleNoteContentChange}
              onEmployeeChange={handleNoteEmployeeChange}
              onRemoveNote={handleRemoveNoteItem}
            />
        </div>
      )}

      {!isHistoryView && !isPdfPreview ? (
        <BottomAction>
          <div className="flex items-center justify-between gap-3 w-full">
            <div className="min-w-0">
              <p className="text-xs font-medium text-ink truncate tabular-nums">
                {selectedDateLabel}
                {isDirty ? ' · Belum disimpan' : currentSavedRecord ? ' · Tersimpan' : ''}
              </p>
              <p className="text-xs text-ink-muted truncate tabular-nums">
                {summary.totalEntries} ketidakhadiran · {presentRowCount} hadir
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const saved = persistCurrentRecap();
                  if (saved) {
                    navigate(dailyReportHref);
                  }
                }}
                className="hidden sm:inline-flex min-h-10"
              >
                <FilePlus2 className="w-4 h-4" aria-hidden="true" />
                <span>Simpan &amp; Daily Report</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                data-testid="attendance-save-btn"
                onClick={() => {
                  persistCurrentRecap();
                }}
                className="min-h-10"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>Simpan Rekap</span>
              </Button>
            </div>
          </div>
        </BottomAction>
      ) : null}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Hapus rekap presensi?"
        description={
          pendingDelete
            ? `Rekap presensi tanggal ${formatAttendanceDateWithDay(pendingDelete.date)} beserta seluruh catatan ketidakhadiran dan catatan lainnya akan dihapus dari browser ini.`
            : ''
        }
        confirmLabel="Hapus Rekap"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </PageContainer>
  );
}
