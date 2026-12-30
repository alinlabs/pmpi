import {
  Bell,
  BellRing,
  Camera,
  Check,
  Database,
  Globe,
  HardDrive,
  LayoutTemplate,
  MapPin,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Button, LinkButton } from '../../components/button';
import {
  CustomTimePicker,
  FormField,
  NumberStepperInput,
  SelectInput,
} from '../../components/form-field';
import { FormSectionCard } from '../../components/form-section-card';
import { LoadingState } from '../../components/loading-state';
import { usePageHeader } from '../../components/page-header-context';
import { Tabs, type TabItem } from '../../components/tabs';
import { useOfflineSyncStatus } from '../../data/sync/offline-sync-engine';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import { documentService } from '../../features/documents/document-service';
import {
  countCustomizedBookFormats,
  useLetterNumberFormatSettings,
} from '../../features/documents/letter-number-format-settings';
import { employeeService } from '../../features/employees/employee-service';
import { formatContractPersonName } from '../../features/employees/employee-proper-case';
import {
  triggerContractAlarmCheck,
  useContractAlarmRuntime,
} from '../../features/notifications/contract-alarm-runtime';
import {
  clampContractReminderMaxDays,
  evaluateContractRenewalAlarmTargets,
  formatContractReminderScopeSummary,
  formatDailyReminderScheduleLabel,
  getNextDailyAlarmDescription,
  normalizeReminderDailyTime,
} from '../../features/notifications/contract-renewal-alarm';
import {
  canRequestDevicePermissionInSettings,
  readAllDeclaredDevicePermissions,
  requestDevicePermission,
  type DeclaredDevicePermission,
  type DevicePermissionKey,
  type DevicePermissionStatus,
} from '../../features/notifications/device-permissions';
import {
  activateWebPushNotifications,
  deactivateWebPushNotifications,
  fetchWebPushServerStatus,
  getExistingPushSubscription,
  getWebPushEnvironmentInfo,
  syncWebPushSubscriptionIfActive,
  type WebPushEnvironmentInfo,
  type WebPushServerStatus,
} from '../../features/notifications/web-push-client';
import {
  clearApplicationCaches,
  collectStorageDiagnostics,
  formatStorageBytes,
  type StorageDiagnosticsSnapshot,
} from '../../features/settings/storage-diagnostics';
import { useDocumentPrintSettings } from '../../features/settings/document-print-settings';
import { getLetterheadTemplateMeta } from '../../features/settings/letterhead-templates';
import {
  CONTRACT_REMINDER_DAILY_TIME_PRESETS,
  DAILY_TIME_PATTERN,
  resetUserPreferences,
  updateUserPreferences,
  useUserPreferences,
  type AppLanguage,
  type ContractReminderScope,
} from '../../features/settings/user-preferences';

type SettingsTabId = 'tampilan' | 'notifikasi' | 'penyimpanan';

function resolveSettingsTab(raw: string | null): SettingsTabId {
  if (raw === 'notifikasi' || raw === 'penyimpanan') {
    return raw;
  }
  return 'tampilan';
}

interface SwitchRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: (nextChecked: boolean) => void;
  testId?: string;
}

function SwitchRow({
  id,
  label,
  description,
  checked,
  disabled = false,
  onToggle,
  testId,
}: SwitchRowProps) {
  return (
    <div
      className={`py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4 ${
        disabled ? 'opacity-60' : ''
      }`}
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <label
          htmlFor={id}
          className={`block text-sm font-medium text-ink ${
            disabled ? 'cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          {label}
        </label>
        <p className="text-xs text-ink-secondary leading-relaxed">{description}</p>
      </div>

      <button
        id={id}
        type="button"
        role="switch"
        data-testid={testId}
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onToggle(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${
          disabled ? 'cursor-not-allowed' : 'cursor-pointer'
        } ${
          checked
            ? 'bg-brand border-brand'
            : 'bg-surface-subtle border-border-strong'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-150 ${
            checked ? 'translate-x-5.5' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

function formatPermissionStatusLabel(
  status: DevicePermissionStatus,
  isEn: boolean,
): string {
  if (status === 'granted') return isEn ? 'Granted' : 'Diizinkan';
  if (status === 'denied') return isEn ? 'Blocked in browser' : 'Diblokir browser';
  if (status === 'prompt') return isEn ? 'Not requested yet' : 'Belum diminta';
  return isEn ? 'Not supported' : 'Tidak didukung';
}

function getPermissionToneClass(status: DevicePermissionStatus): string {
  if (status === 'granted') return 'text-success';
  if (status === 'denied') return 'text-danger';
  return 'text-ink-secondary';
}

export function SettingsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = resolveSettingsTab(searchParams.get('tab'));
  const preferences = useUserPreferences();
  const printSettings = useDocumentPrintSettings();
  const formatSettings = useLetterNumberFormatSettings();
  const { alarmState } = useContractAlarmRuntime();
  const syncStatus = useOfflineSyncStatus();
  const customizedFormatsCount = countCustomizedBookFormats(formatSettings);
  const activeKopMeta = getLetterheadTemplateMeta(printSettings.headerKopTemplate);
  const isEn = preferences.language === 'en';

  function handleTabChange(nextTab: SettingsTabId) {
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === 'tampilan') {
      nextParams.delete('tab');
    } else {
      nextParams.set('tab', nextTab);
    }
    setSearchParams(nextParams, { replace: true });
  }

  const [diagnostics, setDiagnostics] = useState<StorageDiagnosticsSnapshot | null>(null);
  const [loadingDiagnostics, setLoadingDiagnostics] = useState(true);
  const [clearingCache, setClearingCache] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [devicePermissions, setDevicePermissions] = useState<DeclaredDevicePermission[]>(
    [],
  );
  const [requestingPerm, setRequestingPerm] = useState<DevicePermissionKey | null>(null);
  const [testingAlarm, setTestingAlarm] = useState(false);

  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRequest[]>([]);
  const [maxDaysInput, setMaxDaysInput] = useState(() =>
    String(preferences.notifications.contractReminderMaxDays),
  );
  const [dailyTimeInput, setDailyTimeInput] = useState(
    () => preferences.notifications.contractReminderDailyTime,
  );
  const [pushEnv] = useState<WebPushEnvironmentInfo>(() =>
    getWebPushEnvironmentInfo(),
  );
  const [serverPushStatus, setServerPushStatus] =
    useState<WebPushServerStatus | null>(null);
  const [hasPushSubscription, setHasPushSubscription] = useState(false);
  const [togglingPush, setTogglingPush] = useState(false);

  useEffect(() => {
    setMaxDaysInput(String(preferences.notifications.contractReminderMaxDays));
  }, [preferences.notifications.contractReminderMaxDays]);

  useEffect(() => {
    setDailyTimeInput(preferences.notifications.contractReminderDailyTime);
  }, [preferences.notifications.contractReminderDailyTime]);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const refreshDevicePermissions = useCallback(async () => {
    try {
      const [perms, serverStatus, existingSub] = await Promise.all([
        readAllDeclaredDevicePermissions(),
        fetchWebPushServerStatus(),
        getExistingPushSubscription(),
      ]);
      if (!isMountedRef.current) return;
      setDevicePermissions(perms);
      setServerPushStatus(serverStatus);
      setHasPushSubscription(Boolean(existingSub));
    } catch {
      // Ignore transient permission query failures on unmount or restricted frames
    }
  }, []);

  const loadDiagnostics = useCallback(async () => {
    setLoadingDiagnostics(true);
    try {
      const [snapshot, loadedEmployees, loadedSubmissions] = await Promise.all([
        collectStorageDiagnostics(),
        employeeService.list().catch(() => [] as EmployeeRecord[]),
        documentService.list().catch(() => [] as SubmissionRequest[]),
      ]);
      if (!isMountedRef.current) return;
      setDiagnostics(snapshot);
      setEmployees(loadedEmployees);
      setSubmissions(loadedSubmissions);
    } catch {
      // Keep previous diagnostics snapshot if browser quota query throws
    } finally {
      if (isMountedRef.current) {
        setLoadingDiagnostics(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadDiagnostics();
  }, [loadDiagnostics]);

  useEffect(() => {
    if (activeTab === 'notifikasi') {
      void refreshDevicePermissions();
    }
  }, [activeTab, refreshDevicePermissions]);

  const headerConfig = useMemo(
    () => ({
      title: isEn ? 'Settings' : 'Pengaturan',
      mobileDescription: isEn
        ? 'Language, notifications & storage'
        : 'Bahasa, notifikasi & penyimpanan',
      actions: (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            void loadDiagnostics();
            if (activeTab === 'notifikasi') {
              void refreshDevicePermissions();
            }
          }}
          disabled={loadingDiagnostics}
          data-testid="settings-refresh-storage-btn"
        >
          <RefreshCw
            className={`w-4 h-4 ${loadingDiagnostics ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">
            {isEn ? 'Refresh Info' : 'Muat Ulang'}
          </span>
        </Button>
      ),
    }),
    [
      activeTab,
      isEn,
      loadDiagnostics,
      loadingDiagnostics,
      refreshDevicePermissions,
    ],
  );

  usePageHeader(headerConfig);

  function handleLanguageSelect(nextLanguage: AppLanguage) {
    if (nextLanguage === preferences.language) return;
    updateUserPreferences({ language: nextLanguage });
    setFeedbackMessage(
      nextLanguage === 'en'
        ? 'Language preference saved (English). Full portal translation will roll out progressively.'
        : 'Preferensi bahasa disimpan (Bahasa Indonesia).',
    );
  }

  function handleToggleMasterNotification(nextEnabled: boolean) {
    updateUserPreferences({
      notifications: { enabled: nextEnabled },
    });
    setFeedbackMessage(
      nextEnabled
        ? isEn
          ? 'Portal notifications enabled.'
          : 'Notifikasi portal diaktifkan.'
        : isEn
          ? 'Portal notifications disabled.'
          : 'Notifikasi portal dinonaktifkan.',
    );
  }

  function handleToggleContractAlerts(nextValue: boolean) {
    updateUserPreferences({
      notifications: { contractExpirationAlerts: nextValue },
    });
  }

  function handleChangeDailyTime(nextRaw: string) {
    setDailyTimeInput(nextRaw);
    if (DAILY_TIME_PATTERN.test(nextRaw)) {
      updateUserPreferences({
        notifications: { contractReminderDailyTime: nextRaw },
      });
    }
  }

  function handleBlurDailyTime(nextRaw?: string) {
    const candidate = typeof nextRaw === 'string' ? nextRaw : dailyTimeInput;
    const normalized = normalizeReminderDailyTime(candidate);
    setDailyTimeInput(normalized);
    if (normalized !== preferences.notifications.contractReminderDailyTime) {
      updateUserPreferences({
        notifications: { contractReminderDailyTime: normalized },
      });
    }
  }

  function handleSelectPresetTime(preset: string) {
    setDailyTimeInput(preset);
    updateUserPreferences({
      notifications: { contractReminderDailyTime: preset },
    });
  }

  function handleChangeMaxDaysInput(nextRaw: string) {
    setMaxDaysInput(nextRaw);
    if (!nextRaw) return;
    const parsed = Number.parseInt(nextRaw, 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 365) {
      updateUserPreferences({
        notifications: { contractReminderMaxDays: parsed },
      });
    }
  }

  function handleBlurMaxDaysInput() {
    const parsed = Number.parseInt(maxDaysInput, 10);
    const clamped = Number.isFinite(parsed)
      ? clampContractReminderMaxDays(parsed)
      : preferences.notifications.contractReminderMaxDays;
    setMaxDaysInput(String(clamped));
    if (clamped !== preferences.notifications.contractReminderMaxDays) {
      updateUserPreferences({
        notifications: { contractReminderMaxDays: clamped },
      });
    }
  }

  async function handleEnableWebPush() {
    setTogglingPush(true);
    try {
      const result = await activateWebPushNotifications({
        preferences,
        employees,
        submissions,
      });
      await refreshDevicePermissions();

      if (result.ok) {
        const dailyLabel = formatDailyReminderScheduleLabel(
          preferences.notifications.contractReminderDailyTime,
          preferences.language,
        );
        setFeedbackMessage(
          isEn
            ? `Lockscreen Web Push enabled (${dailyLabel}). Reminders can arrive even when the app is closed.`
            : `Push notifikasi layar kunci berhasil diaktifkan (${dailyLabel}). Pengingat dapat muncul di HP/PC meski web ditutup.`,
        );
        return;
      }

      if (result.reason === 'ios-requires-home-screen') {
        setFeedbackMessage(
          isEn
            ? 'On iPhone/iPad (iOS 16.4+), tap Share in Safari and select "Add to Home Screen", then open the app from the Home Screen icon before enabling push.'
            : 'Di iPhone/iPad (iOS 16.4+), tekan tombol Share di Safari lalu pilih "Add to Home Screen", kemudian buka portal dari ikon Layar Utama sebelum mengaktifkan push.',
        );
        return;
      }

      if (result.reason === 'permission-denied') {
        setFeedbackMessage(
          isEn
            ? 'Browser notification permission is blocked. Allow notifications in site settings to activate Web Push.'
            : 'Izin notifikasi browser diblokir. Izinkan notifikasi pada pengaturan situs browser untuk mengaktifkan Web Push.',
        );
        return;
      }

      if (result.reason === 'server-unavailable') {
        setFeedbackMessage(
          isEn
            ? 'Push relay server is unreachable right now. Local daily notifications remain active while the portal is open.'
            : 'Jembatan server push sedang tidak terjangkau. Pengingat lokal tetap aktif saat portal dibuka.',
        );
        return;
      }

      setFeedbackMessage(
        isEn
          ? 'This browser environment does not support background Web Push registration.'
          : 'Browser atau konteks saat ini belum mendukung pendaftaran Web Push latar belakang.',
      );
    } catch (error) {
      setFeedbackMessage(
        error instanceof Error
          ? error.message
          : isEn
            ? 'Failed to activate Web Push on this device.'
            : 'Gagal mengaktifkan Web Push pada perangkat ini.',
      );
    } finally {
      if (isMountedRef.current) {
        setTogglingPush(false);
      }
    }
  }

  async function handleDisableWebPush() {
    setTogglingPush(true);
    try {
      await deactivateWebPushNotifications();
      await refreshDevicePermissions();
      setFeedbackMessage(
        isEn
          ? 'Lockscreen Web Push disabled for this device.'
          : 'Push notifikasi layar kunci dinonaktifkan pada perangkat ini.',
      );
    } catch (error) {
      setFeedbackMessage(
        error instanceof Error
          ? error.message
          : isEn
            ? 'Failed to disable Web Push.'
            : 'Gagal menonaktifkan Web Push.',
      );
    } finally {
      if (isMountedRef.current) {
        setTogglingPush(false);
      }
    }
  }

  async function handleSyncWebPushNow() {
    setTogglingPush(true);
    try {
      const synced = await syncWebPushSubscriptionIfActive({
        preferences,
        employees,
        submissions,
      });
      await refreshDevicePermissions();
      setFeedbackMessage(
        synced
          ? isEn
            ? 'Daily schedule and active contract snapshot synced with Push Server.'
            : 'Jadwal jam harian dan data kontrak aktif berhasil disinkronkan ke Push Server.'
          : isEn
            ? 'Could not sync with Push Server.'
            : 'Sinkronisasi ke Push Server belum berhasil.',
      );
    } catch {
      setFeedbackMessage(
        isEn
          ? 'Could not sync with Push Server.'
          : 'Sinkronisasi ke Push Server belum berhasil.',
      );
    } finally {
      if (isMountedRef.current) {
        setTogglingPush(false);
      }
    }
  }

  async function handleRequestPermission(key: DevicePermissionKey) {
    if (!canRequestDevicePermissionInSettings(key)) {
      return;
    }
    setRequestingPerm(key);
    try {
      const nextStatus = await requestDevicePermission(key);
      await refreshDevicePermissions();
      const label =
        key === 'notifications'
          ? isEn
            ? 'Notification'
            : 'Notifikasi'
          : key === 'camera'
            ? isEn
              ? 'Camera'
              : 'Kamera'
            : isEn
              ? 'Geolocation'
              : 'Lokasi';
      if (nextStatus === 'granted') {
        setFeedbackMessage(
          isEn
            ? `${label} permission granted on this device.`
            : `Izin ${label.toLowerCase()} perangkat berhasil diaktifkan.`,
        );
      } else if (nextStatus === 'denied') {
        setFeedbackMessage(
          isEn
            ? `${label} permission is blocked in browser site settings.`
            : `Izin ${label.toLowerCase()} diblokir pada pengaturan situs browser.`,
        );
      } else {
        setFeedbackMessage(
          isEn
            ? `${label} permission was not granted.`
            : `Izin ${label.toLowerCase()} belum diberikan.`,
        );
      }
    } catch {
      setFeedbackMessage(
        isEn
          ? 'Unable to request device permission right now.'
          : 'Tidak dapat meminta izin perangkat saat ini.',
      );
    } finally {
      if (isMountedRef.current) {
        setRequestingPerm(null);
      }
    }
  }

  async function handleTestContractAlarm() {
    if (
      !preferences.notifications.enabled ||
      !preferences.notifications.contractExpirationAlerts
    ) {
      return;
    }

    setTestingAlarm(true);
    try {
      const result = await triggerContractAlarmCheck({
        force: true,
        onNavigate: () => navigate('/karyawan?status=kontrak&active=aktif'),
      });
      await refreshDevicePermissions();

      if (result.status === 'no-targets') {
        setFeedbackMessage(
          isEn
            ? `No active contract employees currently match (${formatContractReminderScopeSummary(
                preferences.notifications.contractReminderScope,
                preferences.notifications.contractReminderMaxDays,
                'en',
              )}).`
            : `Belum ada karyawan kontrak aktif yang memenuhi kriteria saat ini (${formatContractReminderScopeSummary(
                preferences.notifications.contractReminderScope,
                preferences.notifications.contractReminderMaxDays,
                'id',
              )}).`,
        );
        return;
      }

      const count = result.evaluation?.targets.length ?? 0;
      if (result.deliveredToBrowser) {
        setFeedbackMessage(
          isEn
            ? `Contract alarm triggered for ${count} employee(s) and sent to device notifications.`
            : `Alarm kontrak berbunyi untuk ${count} karyawan dan dikirim ke notifikasi perangkat.`,
        );
      } else {
        setFeedbackMessage(
          isEn
            ? `In-app contract alarm triggered for ${count} employee(s). Enable device notification permission to receive OS alerts.`
            : `Alarm kontrak aktif ditampilkan untuk ${count} karyawan. Aktifkan izin notifikasi perangkat agar pengingat juga muncul di sistem perangkat.`,
        );
      }
    } catch {
      setFeedbackMessage(
        isEn
          ? 'Failed to trigger test contract alarm.'
          : 'Gagal menguji alarm notifikasi kontrak.',
      );
    } finally {
      if (isMountedRef.current) {
        setTestingAlarm(false);
      }
    }
  }

  async function handleClearCaches() {
    setClearingCache(true);
    try {
      const res = await clearApplicationCaches();
      await loadDiagnostics();
      setFeedbackMessage(
        isEn
          ? `Cache cleared (${res.deletedCacheBuckets} cache bucket(s) and temporary region cache). IndexedDB records remain intact.`
          : `Cache data berhasil dibersihkan (${res.deletedCacheBuckets} grup cache browser dan cache wilayah sementara). Data karyawan & dokumen di IndexedDB tetap aman.`,
      );
    } catch {
      setFeedbackMessage(
        isEn
          ? 'Failed to clear browser application caches.'
          : 'Gagal membersihkan cache aplikasi browser.',
      );
    } finally {
      if (isMountedRef.current) {
        setClearingCache(false);
      }
    }
  }

  function handleResetPreferences() {
    resetUserPreferences();
    setFeedbackMessage(
      'Pengaturan bahasa dan notifikasi dikembalikan ke pengaturan awal.',
    );
  }

  const languageOptions: Array<{
    code: AppLanguage;
    title: string;
    subtitle: string;
    localeTag: string;
  }> = [
    {
      code: 'id',
      title: 'Bahasa Indonesia',
      subtitle: isEn
        ? 'Standard corporate language for documents & portal'
        : 'Bahasa utama portal internal & format resmi dokumen perusahaan',
      localeTag: 'id-ID · WIB (Asia/Jakarta)',
    },
    {
      code: 'en',
      title: 'English',
      subtitle: isEn
        ? 'Prepared for upcoming multilingual portal interface'
        : 'Disiapkan untuk dukungan antarmuka multibahasa pada pembaruan berikutnya',
      localeTag: 'en-US · Preferences Preview',
    },
  ];

  const contractAlarmEvaluation = useMemo(
    () =>
      evaluateContractRenewalAlarmTargets({
        employees,
        submissions,
        maxDays: preferences.notifications.contractReminderMaxDays,
        scope: preferences.notifications.contractReminderScope,
      }),
    [
      employees,
      submissions,
      preferences.notifications.contractReminderMaxDays,
      preferences.notifications.contractReminderScope,
    ],
  );

  const alarmControlsActive =
    preferences.notifications.enabled &&
    preferences.notifications.contractExpirationAlerts;

  const nextAlarmLabel = useMemo(
    () =>
      getNextDailyAlarmDescription({
        enabled: preferences.notifications.enabled,
        contractAlertsEnabled: preferences.notifications.contractExpirationAlerts,
        dailyTime: preferences.notifications.contractReminderDailyTime,
        timeZone: preferences.notifications.contractReminderTimeZone,
        lastTriggeredDate: alarmState.lastTriggeredDate,
        snoozedUntil: alarmState.snoozedUntil,
        language: preferences.language,
      }),
    [
      preferences.notifications.enabled,
      preferences.notifications.contractExpirationAlerts,
      preferences.notifications.contractReminderDailyTime,
      preferences.notifications.contractReminderTimeZone,
      alarmState.lastTriggeredDate,
      alarmState.snoozedUntil,
      preferences.language,
    ],
  );

  const feedbackBanner = feedbackMessage ? (
    <div
      role="status"
      data-testid="settings-feedback-banner"
      className="rounded-lg border border-border-base bg-surface px-4 py-3 text-sm text-ink flex items-center justify-between gap-3"
    >
      <span>{feedbackMessage}</span>
      <button
        type="button"
        onClick={() => setFeedbackMessage(null)}
        className="text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer shrink-0"
      >
        {isEn ? 'Close' : 'Tutup'}
      </button>
    </div>
  ) : null;

  const tampilanContent = (
    <div className="space-y-6">
      {feedbackBanner}

      {/* Section 1: Bahasa */}
      <FormSectionCard title={isEn ? 'Language' : 'Bahasa'}>
        <div
          role="radiogroup"
          aria-label={isEn ? 'Portal language' : 'Bahasa portal'}
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          {languageOptions.map((option) => {
            const selected = preferences.language === option.code;
            return (
              <button
                key={option.code}
                type="button"
                role="radio"
                data-testid={`settings-lang-${option.code}`}
                aria-checked={selected}
                onClick={() => handleLanguageSelect(option.code)}
                className={`w-full text-left rounded-lg border p-4 transition-colors duration-150 cursor-pointer flex items-start justify-between gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${
                  selected
                    ? 'border-brand bg-brand-soft/60'
                    : 'border-border-base bg-surface hover:bg-surface-subtle hover:border-border-strong'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <Globe
                      className={`w-4 h-4 shrink-0 ${
                        selected ? 'text-brand' : 'text-ink-secondary'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="text-sm font-semibold text-ink">
                      {option.title}
                    </span>
                  </div>
                  <p className="text-xs text-ink-secondary leading-relaxed">
                    {option.subtitle}
                  </p>
                  <p className="text-[11px] text-ink-muted tabular-nums">
                    {option.localeTag}
                  </p>
                </div>

                <span
                  aria-hidden="true"
                  className={`mt-0.5 w-5 h-5 rounded-full border inline-flex items-center justify-center shrink-0 ${
                    selected
                      ? 'bg-brand border-brand text-white'
                      : 'border-border-strong bg-surface'
                  }`}
                >
                  {selected ? <Check className="w-3 h-3" strokeWidth={2.5} /> : null}
                </span>
              </button>
            );
          })}
        </div>

        <p className="text-xs text-ink-muted leading-relaxed">
          {isEn
            ? 'Note: Language selection is stored locally and prepared for full multi-language module support. Official company HRGA templates remain in standard Indonesian.'
            : 'Catatan: Pengaturan bahasa disiapkan untuk dukungan antarmuka multibahasa portal secara bertahap. Format dokumen resmi HRGA tetap mengikuti bahasa standar perusahaan.'}
        </p>
      </FormSectionCard>

      {/* Section 1B: Template Kop Dokumen */}
      <FormSectionCard
        title={isEn ? 'Document Letterhead Templates' : 'Template Kop Dokumen'}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-ink">
              {printSettings.showHeaderKop
                ? activeKopMeta.label
                : isEn
                  ? 'Letterhead hidden'
                  : 'Kop surat disembunyikan'}
            </p>
            <p className="text-xs text-ink-muted">
              {isEn
                ? 'Synced automatically with the Document Preview settings sidebar.'
                : 'Otomatis terhubung dengan pengaturan kop pada sidebar pratinjau dokumen.'}
            </p>
          </div>
          <LinkButton
            to="/dokumen/template-kop"
            variant="secondary"
            size="sm"
            data-testid="settings-open-kop-templates-btn"
          >
            <LayoutTemplate className="w-4 h-4" aria-hidden="true" />
            <span>{isEn ? 'Manage Templates' : 'Kelola Template Kop'}</span>
          </LinkButton>
        </div>
      </FormSectionCard>

      {/* Section 1C: Format Penomoran 7 Buku Surat */}
      <FormSectionCard
        title={isEn ? '7-Book Letter Numbering Format' : 'Format Penomoran 7 Buku Surat'}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-ink">
              {customizedFormatsCount > 0
                ? isEn
                  ? `${customizedFormatsCount} of 7 letter formats customized`
                  : `${customizedFormatsCount} dari 7 format buku disesuaikan`
                : isEn
                  ? 'All 7 formats use standard corporate defaults'
                  : 'Seluruh 7 format menggunakan standar perusahaan'}
            </p>
            <p className="text-xs text-ink-muted">
              {isEn
                ? 'Changes apply immediately to Register Nomor Surat and new document forms.'
                : 'Perubahan langsung diterapkan ke Register Nomor Surat dan formulir pembuatan dokumen baru.'}
            </p>
          </div>
          <LinkButton
            to="/dokumen/register-nomor/pengaturan"
            variant="secondary"
            size="sm"
            data-testid="settings-open-numbering-btn"
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            <span>{isEn ? 'Configure Formats' : 'Atur Format Penomoran'}</span>
          </LinkButton>
        </div>
      </FormSectionCard>

      <div className="flex items-center justify-end gap-3 flex-wrap px-1">
        <Button
          variant="tertiary"
          size="sm"
          data-testid="settings-reset-prefs-btn"
          onClick={handleResetPreferences}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isEn ? 'Reset Preferences' : 'Kembalikan Pengaturan Awal'}</span>
        </Button>
      </div>
    </div>
  );

  const notifikasiContent = (
    <div className="space-y-6">
      {feedbackBanner}

      {/* Section 2: Notifikasi & Alarm Perpanjangan Kontrak */}
      <FormSectionCard
        title={isEn ? 'Contract Renewal Alarm & Push Notifications' : 'Notifikasi & Pengingat Harian Kontrak'}
        headerExtra={
          <span
            data-testid="settings-notification-summary"
            className={`text-xs font-semibold tabular-nums ${
              alarmControlsActive ? 'text-success' : 'text-ink-muted'
            }`}
          >
            {alarmControlsActive
              ? isEn
                ? `Active · ${preferences.notifications.contractReminderDailyTime} WIB`
                : `Aktif · ${preferences.notifications.contractReminderDailyTime} WIB`
              : isEn
                ? 'Disabled'
                : 'Nonaktif'}
          </span>
        }
      >
        <div className="divide-y divide-border-base">
          <SwitchRow
            id="notif-master-switch"
            testId="settings-notif-master"
            label={isEn ? 'Enable Notifications' : 'Aktifkan Notifikasi'}
            description={
              isEn
                ? 'Master switch to turn all portal reminder notifications on or off.'
                : 'Sakelar utama untuk mengaktifkan atau menonaktifkan notifikasi pengingat pada perangkat ini.'
            }
            checked={preferences.notifications.enabled}
            onToggle={handleToggleMasterNotification}
          />

          <SwitchRow
            id="notif-contract-switch"
            testId="settings-notif-contract"
            label={
              isEn
                ? 'Daily Contract Renewal Reminder'
                : 'Pengingat Harian Perpanjangan Kontrak'
            }
            description={
              isEn
                ? 'Sends a daily notification at your chosen time while matching active contracts need renewal.'
                : 'Mengirim notifikasi setiap hari tepat pada jam yang diatur selama masih ada kontrak aktif yang memenuhi kriteria.'
            }
            checked={preferences.notifications.contractExpirationAlerts}
            disabled={!preferences.notifications.enabled}
            onToggle={handleToggleContractAlerts}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start pt-1">
          <FormField
            id="notif-daily-time"
            label={isEn ? 'Daily Reminder Time (WIB)' : 'Jam Pengingat Harian (WIB)'}
            helperText={
              isEn
                ? 'Time of day when the contract reminder triggers every day (24-hour WIB format, e.g. 08:00).'
                : 'Jam pengiriman notifikasi setiap hari (format 24 jam WIB, misalnya 08:00).'
            }
          >
            <div className="space-y-2">
              <CustomTimePicker
                id="notif-daily-time"
                name="contractReminderDailyTime"
                data-testid="settings-daily-time-input"
                disabled={!alarmControlsActive}
                clearable={false}
                presets={CONTRACT_REMINDER_DAILY_TIME_PRESETS}
                value={dailyTimeInput}
                onChange={(event) => handleChangeDailyTime(event.target.value)}
                onBlur={(event) => handleBlurDailyTime(event.target.value)}
                className="tabular-nums"
              />
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Preset jam pengingat">
                {CONTRACT_REMINDER_DAILY_TIME_PRESETS.map((preset) => {
                  const isActivePreset =
                    preferences.notifications.contractReminderDailyTime === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      disabled={!alarmControlsActive}
                      data-testid={`settings-time-preset-${preset.replace(':', '')}`}
                      onClick={() => handleSelectPresetTime(preset)}
                      className={`px-2 py-1 rounded-md border text-xs font-medium tabular-nums transition-colors duration-150 ${
                        !alarmControlsActive
                          ? 'opacity-50 cursor-not-allowed border-border-base bg-surface-subtle text-ink-muted'
                          : isActivePreset
                            ? 'cursor-pointer border-brand bg-brand-soft text-brand'
                            : 'cursor-pointer border-border-base bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>
          </FormField>

          <FormField
            id="notif-contract-scope"
            label={isEn ? 'Contracts to Notify' : 'Kriteria Kontrak'}
            helperText={
              isEn
                ? 'Choose which contract status triggers the renewal alarm.'
                : 'Pilih kondisi kontrak karyawan aktif yang memicu notifikasi perpanjangan.'
            }
          >
            <SelectInput
              id="notif-contract-scope"
              name="contractReminderScope"
              disabled={!alarmControlsActive}
              value={preferences.notifications.contractReminderScope}
              onChange={(event) =>
                updateUserPreferences({
                  notifications: {
                    contractReminderScope: event.target.value as ContractReminderScope,
                  },
                })
              }
            >
              <option value="expired_and_within_days">
                {isEn
                  ? 'Overdue & ending soon (≤ max days)'
                  : 'Lewat tanggal & sisa ≤ batas hari'}
              </option>
              <option value="within_days_only">
                {isEn
                  ? 'Ending soon only (≤ max days)'
                  : 'Hanya akan berakhir (≤ batas hari)'}
              </option>
              <option value="expired_only">
                {isEn
                  ? 'Overdue contracts only'
                  : 'Hanya kontrak lewat tanggal'}
              </option>
            </SelectInput>
          </FormField>

          <FormField
            id="notif-contract-max-days"
            label={isEn ? 'Max Remaining Days' : 'Batas Maksimal Sisa (Hari)'}
            helperText={
              isEn
                ? 'Contracts with remaining days ≤ this number trigger the alarm (e.g. 30 days).'
                : 'Kontrak dengan sisa masa berlaku maksimal angka ini akan dinotifikasikan (contoh: 30 hari).'
            }
          >
            <NumberStepperInput
              id="notif-contract-max-days"
              min={1}
              max={365}
              value={maxDaysInput}
              disabled={
                !alarmControlsActive ||
                preferences.notifications.contractReminderScope === 'expired_only'
              }
              decrementLabel="Kurangi 1 hari"
              incrementLabel="Tambah 1 hari"
              decrementTestId="notif-max-days-decrement"
              incrementTestId="notif-max-days-increment"
              onValueChange={handleChangeMaxDaysInput}
              onBlur={handleBlurMaxDaysInput}
            />
          </FormField>
        </div>

        {/* Live Contract Target Evaluation Strip */}
        <div
          data-testid="settings-contract-alarm-preview"
          className="rounded-lg border border-border-base bg-surface-subtle/60 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <BellRing
                className={`w-4 h-4 shrink-0 ${
                  contractAlarmEvaluation.targets.length > 0 && alarmControlsActive
                    ? 'text-danger'
                    : 'text-ink-secondary'
                }`}
                aria-hidden="true"
              />
              <p className="text-xs font-semibold text-ink">
                {contractAlarmEvaluation.targets.length > 0
                  ? isEn
                    ? `${contractAlarmEvaluation.targets.length} active contract employee(s) match criteria`
                    : `${contractAlarmEvaluation.targets.length} karyawan kontrak aktif memenuhi kriteria`
                  : isEn
                    ? 'No active contract employees currently match criteria'
                    : 'Belum ada karyawan kontrak yang memenuhi kriteria'}
              </p>
            </div>
            <p className="text-xs text-ink-secondary leading-relaxed [overflow-wrap:anywhere]">
              {contractAlarmEvaluation.targets.length > 0
                ? `${contractAlarmEvaluation.targets
                    .slice(0, 3)
                    .map(
                      (item) =>
                        `${formatContractPersonName(item.employee.fullName)} (${item.statusLabel})`,
                    )
                    .join(', ')}${
                    contractAlarmEvaluation.targets.length > 3
                      ? ` + ${contractAlarmEvaluation.targets.length - 3} lainnya`
                      : ''
                  }`
                : formatContractReminderScopeSummary(
                    preferences.notifications.contractReminderScope,
                    preferences.notifications.contractReminderMaxDays,
                    preferences.language,
                  )}
            </p>
            <p className="text-[11px] text-ink-muted tabular-nums">
              {isEn ? 'Schedule:' : 'Jadwal:'}{' '}
              {formatDailyReminderScheduleLabel(
                preferences.notifications.contractReminderDailyTime,
                preferences.language,
              )}{' '}
              · {isEn ? 'Next trigger:' : 'Pengingat berikutnya:'} {nextAlarmLabel}
            </p>
          </div>

          <Button
            variant="secondary"
            size="sm"
            data-testid="settings-test-notif-btn"
            loading={testingAlarm}
            onClick={() => void handleTestContractAlarm()}
            disabled={!alarmControlsActive}
            className="shrink-0"
          >
            <BellRing className="w-4 h-4" aria-hidden="true" />
            <span>{isEn ? 'Test Notification' : 'Uji Notifikasi'}</span>
          </Button>
        </div>

        {/* Web Push Lockscreen (VAPID + Service Worker) */}
        <div
          data-testid="settings-web-push-panel"
          className="pt-3 border-t border-border-base space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Smartphone
                className="w-4 h-4 text-ink-secondary shrink-0"
                aria-hidden="true"
              />
              <h3 className="text-xs font-bold uppercase tracking-wide text-ink">
                {isEn
                  ? 'Lockscreen Web Push (Background Delivery)'
                  : 'Push Notifikasi Layar Kunci (Web Push VAPID)'}
              </h3>
            </div>
            <span
              data-testid="settings-web-push-server-status"
              className={`text-[11px] font-medium ${
                serverPushStatus?.configured ? 'text-success' : 'text-ink-muted'
              }`}
            >
              {serverPushStatus === null
                ? isEn
                  ? 'Checking Push Server...'
                  : 'Memeriksa Push Server...'
                : serverPushStatus.configured
                  ? isEn
                    ? 'VAPID Push Server ready'
                    : 'Push Server VAPID siap'
                  : isEn
                    ? 'Push Server offline'
                    : 'Push Server belum aktif'}
            </span>
          </div>

          <div className="rounded-lg border border-border-base bg-surface p-3.5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-semibold text-ink">
                  {hasPushSubscription
                    ? isEn
                      ? 'Active on this device · Receives daily lockscreen notifications'
                      : 'Aktif di perangkat ini · Siap mengirim notifikasi ke layar kunci'
                    : pushEnv.requiresIosHomeScreenInstall
                      ? isEn
                        ? 'iPhone / iPad requires Add to Home Screen first'
                        : 'iPhone / iPad wajib Add to Home Screen terlebih dahulu'
                      : isEn
                        ? 'Not yet subscribed for closed-app lockscreen push'
                        : 'Belum diaktifkan untuk push layar kunci saat web ditutup'}
                </p>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  {isEn
                    ? `Data stays locally in IndexedDB/LocalStorage; only your encrypted device push endpoint and ${preferences.notifications.contractReminderDailyTime} WIB daily schedule are stored on the relay server.`
                    : `Data HRGA tetap tersimpan lokal; server push hanya menyimpan kunci langganan terenkripsi perangkat & jadwal jam ${preferences.notifications.contractReminderDailyTime} WIB untuk membangunkan Service Worker saat browser ditutup.`}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {hasPushSubscription ? (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      data-testid="settings-push-sync-btn"
                      loading={togglingPush}
                      onClick={() => void handleSyncWebPushNow()}
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isEn ? 'Sync Schedule' : 'Sinkronkan Jadwal'}</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      data-testid="settings-push-disable-btn"
                      loading={togglingPush}
                      onClick={() => void handleDisableWebPush()}
                    >
                      <span>{isEn ? 'Disable Push' : 'Nonaktifkan Push'}</span>
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    data-testid="settings-push-enable-btn"
                    loading={togglingPush}
                    disabled={!alarmControlsActive}
                    onClick={() => void handleEnableWebPush()}
                  >
                    <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {isEn ? 'Enable Lockscreen Push' : 'Aktifkan Push Lockscreen'}
                    </span>
                  </Button>
                )}
              </div>
            </div>

            <div className="border-t border-border-base pt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] text-ink-muted leading-relaxed">
              <div>
                <span className="font-semibold text-ink-secondary">
                  Android &amp; PC/Laptop:
                </span>{' '}
                {isEn
                  ? 'Works directly in Chrome, Edge, or desktop browsers once Push is enabled—even when tabs are closed.'
                  : 'Berjalan langsung di Chrome, Edge, atau browser desktop setelah Push diaktifkan—tetap masuk meski tab ditutup.'}
              </div>
              <div>
                <span className="font-semibold text-ink-secondary">
                  iPhone / iPad (iOS 16.4+):
                </span>{' '}
                {isEn
                  ? 'Open in Safari, tap Share -> Add to Home Screen, then launch HR PMPI from your Home Screen icon to enable lockscreen push.'
                  : 'Buka di Safari, tekan Share -> Add to Home Screen, lalu buka aplikasi dari ikon Layar Utama sebelum mengaktifkan push.'}
              </div>
            </div>
          </div>
        </div>

        {/* Device Permissions: Notifications actionable here; Camera & GPS strictly on-demand inside their features */}
        <div className="pt-3 border-t border-border-base space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className="w-4 h-4 text-ink-secondary shrink-0"
                aria-hidden="true"
              />
              <h3 className="text-xs font-bold uppercase tracking-wide text-ink">
                {isEn ? 'Device Permissions' : 'Izin Perangkat'}
              </h3>
            </div>
            <span className="text-[11px] text-ink-muted">
              {isEn
                ? 'Requested only when the related feature is used'
                : 'Hanya diminta saat fitur terkait digunakan'}
            </span>
          </div>

          <div
            data-testid="settings-device-permissions"
            className="divide-y divide-border-base rounded-lg border border-border-base bg-surface"
          >
            {devicePermissions.map((perm) => {
              const isNotif = perm.key === 'notifications';
              const isCamera = perm.key === 'camera';
              const Icon = isNotif ? Bell : isCamera ? Camera : MapPin;
              const title = isNotif
                ? isEn
                  ? 'Device Notifications'
                  : 'Notifikasi Perangkat'
                : isCamera
                  ? isEn
                    ? 'Camera & Photo Capture'
                    : 'Kamera Perangkat'
                  : isEn
                    ? 'Device Location (GPS)'
                    : 'Lokasi Perangkat (GPS)';
              const desc = isNotif
                ? isEn
                  ? 'Requested when enabling OS or lockscreen contract renewal notifications.'
                  : 'Diminta saat Anda mengaktifkan notifikasi atau push layar kunci untuk alarm kontrak.'
                : isCamera
                  ? isEn
                    ? 'Requested automatically only when you open the Camera option for attachments or signatures.'
                    : 'Diminta otomatis hanya saat Anda membuka fitur Kamera (Ambil Gambar) pada formulir atau arsip.'
                  : isEn
                    ? 'Requested automatically only when you click Use Device Location in employee address coordinates.'
                    : 'Diminta otomatis hanya saat Anda menekan Gunakan Lokasi Perangkat pada data domisili karyawan.';
              const canRequestHere =
                canRequestDevicePermissionInSettings(perm.key) &&
                perm.status === 'prompt' &&
                preferences.notifications.enabled;

              return (
                <div
                  key={perm.key}
                  data-testid={`device-permission-${perm.key}`}
                  className="px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon
                      className="w-4 h-4 text-ink-secondary mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-medium text-ink">
                        {title} ·{' '}
                        <span
                          data-testid={`device-permission-status-${perm.key}`}
                          className={`font-semibold ${getPermissionToneClass(perm.status)}`}
                        >
                          {formatPermissionStatusLabel(perm.status, isEn)}
                        </span>
                      </p>
                      <p className="text-xs text-ink-muted leading-relaxed">
                        {desc}
                      </p>
                    </div>
                  </div>

                  {canRequestHere ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      data-testid={`request-permission-${perm.key}`}
                      loading={requestingPerm === perm.key}
                      onClick={() => void handleRequestPermission(perm.key)}
                      className="shrink-0"
                    >
                      {isEn ? 'Enable Notifications' : 'Aktifkan Izin Notifikasi'}
                    </Button>
                  ) : !canRequestDevicePermissionInSettings(perm.key) ? (
                    <span className="text-[11px] font-medium text-ink-muted shrink-0">
                      {isEn ? 'On feature use' : 'Saat fitur dipakai'}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </FormSectionCard>
    </div>
  );

  const penyimpananContent = (
    <div className="space-y-6">
      {feedbackBanner}

      {/* Section 3: Informasi Penyimpanan Data & Penggunaan Cache */}
      <FormSectionCard
        title={isEn ? 'Data Storage & Cache Usage' : 'Penyimpanan Data & Penggunaan Cache'}
        bodyClassName="space-y-5"
      >
        {loadingDiagnostics && !diagnostics ? (
          <LoadingState
            label={
              isEn
                ? 'Reading browser storage diagnostics...'
                : 'Memeriksa informasi penyimpanan & cache...'
            }
            rows={4}
          />
        ) : diagnostics ? (
          <>
            {/* Top summary cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-lg border border-border-base bg-surface-subtle/60 p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                  <Database className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                  <span>{isEn ? 'Active Engine' : 'Mesin Penyimpanan'}</span>
                </div>
                <p
                  data-testid="settings-storage-engine"
                  className="text-base font-bold text-ink"
                >
                  {diagnostics.storageEngine === 'indexeddb'
                    ? 'IndexedDB Lokal'
                    : 'LocalStorage Fallback'}
                </p>
                <p className="text-xs text-ink-muted tabular-nums">
                  {diagnostics.database.totalRecords}{' '}
                  {isEn ? 'saved records' : 'total record'} ·{' '}
                  {formatStorageBytes(diagnostics.database.totalEstimatedBytes, preferences.language)}
                </p>
              </div>

              <div className="rounded-lg border border-border-base bg-surface-subtle/60 p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                  <HardDrive className="w-3.5 h-3.5 text-ink-secondary shrink-0" aria-hidden="true" />
                  <span>{isEn ? 'Browser Quota Used' : 'Pemakaian Kuota Browser'}</span>
                </div>
                <p
                  data-testid="settings-storage-usage"
                  className="text-base font-bold text-ink tabular-nums"
                >
                  {diagnostics.quota.usageBytes !== null
                    ? formatStorageBytes(diagnostics.quota.usageBytes, preferences.language)
                    : formatStorageBytes(diagnostics.database.totalEstimatedBytes, preferences.language)}
                </p>
                <p className="text-xs text-ink-muted tabular-nums">
                  {diagnostics.quota.quotaBytes !== null
                    ? `${isEn ? 'of' : 'dari'} ${formatStorageBytes(diagnostics.quota.quotaBytes, preferences.language)}${
                        diagnostics.quota.usagePercent !== null
                          ? ` (${diagnostics.quota.usagePercent}%)`
                          : ''
                      }`
                    : isEn
                      ? 'Browser quota estimate unavailable'
                      : 'Estimasi kuota browser tidak tersedia'}
                </p>
              </div>

              <div className="rounded-lg border border-border-base bg-surface-subtle/60 p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                  <RefreshCw className="w-3.5 h-3.5 text-ink-secondary shrink-0" aria-hidden="true" />
                  <span>{isEn ? 'Cache Usage' : 'Penggunaan Cache Data'}</span>
                </div>
                <p
                  data-testid="settings-cache-summary"
                  className="text-base font-bold text-ink tabular-nums"
                >
                  {diagnostics.caches.totalEntries}{' '}
                  {isEn ? 'cached assets' : 'entri cache PWA'}
                </p>
                <p className="text-xs text-ink-muted tabular-nums">
                  {diagnostics.caches.buckets.length}{' '}
                  {isEn ? 'cache buckets' : 'grup cache'} · LocalStorage{' '}
                  {formatStorageBytes(diagnostics.caches.localStorageBytes, preferences.language)}
                </p>
              </div>
            </div>

            {diagnostics.quota.usagePercent !== null ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-ink-secondary">
                  <span>
                    {isEn ? 'Site storage utilization' : 'Kapasitas penyimpanan situs terpakai'}
                  </span>
                  <span className="tabular-nums font-medium">
                    {diagnostics.quota.usagePercent}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-surface-subtle border border-border-base overflow-hidden">
                  <div
                    className="h-full bg-brand transition-all duration-300"
                    style={{
                      width: `${Math.max(1, Math.min(100, diagnostics.quota.usagePercent))}%`,
                    }}
                  />
                </div>
              </div>
            ) : null}

            {/* Database table breakdown */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-ink">
                  {isEn
                    ? 'Database Table Breakdown (IndexedDB)'
                    : 'Rincian Penyimpanan Tabel Data (IndexedDB)'}
                </h3>
                <LinkButton to="/karyawan" variant="tertiary" size="sm">
                  {isEn ? 'Manage Backup' : 'Kelola Ekspor / Backup'}
                </LinkButton>
              </div>

              <div className="rounded-lg border border-border-base overflow-hidden">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="bg-surface-subtle border-b border-border-base text-xs font-semibold text-ink-secondary">
                      <th scope="col" className="px-3.5 py-2.5">
                        {isEn ? 'Data Store' : 'Tabel Data'}
                      </th>
                      <th scope="col" className="px-3 py-2.5 text-right whitespace-nowrap">
                        {isEn ? 'Records' : 'Jumlah Data'}
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        {isEn ? 'Estimated Size' : 'Estimasi Ukuran'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-base">
                    {diagnostics.database.stores.map((store) => (
                      <tr key={store.key}>
                        <td className="px-3.5 py-2.5 text-ink font-medium">
                          {isEn ? store.labelEn : store.labelId}
                        </td>
                        <td className="px-3 py-2.5 text-right text-ink-secondary tabular-nums">
                          {store.recordCount}
                        </td>
                        <td className="px-3.5 py-2.5 text-right text-ink tabular-nums">
                          {formatStorageBytes(store.estimatedBytes, preferences.language)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Cache details & clean action */}
            <div className="space-y-3 pt-1">
              <h3 className="text-xs font-bold uppercase tracking-wide text-ink">
                {isEn
                  ? 'Browser Cache & Temporary Data'
                  : 'Detail Cache Aplikasi & Data Sementara'}
              </h3>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs rounded-lg border border-border-base bg-surface-subtle/50 p-3.5">
                <div>
                  <dt className="text-ink-muted">
                    {isEn ? 'Offline Service Worker' : 'Service Worker Offline (PWA)'}
                  </dt>
                  <dd className="mt-0.5 text-sm font-medium text-ink">
                    {diagnostics.caches.serviceWorkerActive
                      ? isEn
                        ? 'Active'
                        : 'Aktif'
                      : isEn
                        ? 'Inactive / Standard Web'
                        : 'Belum aktif / Mode Web Standar'}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">
                    {isEn ? 'LocalStorage Preferences' : 'Pengaturan Lokal (LocalStorage)'}
                  </dt>
                  <dd className="mt-0.5 text-sm font-medium text-ink tabular-nums">
                    {diagnostics.caches.localStorageKeysCount} key ·{' '}
                    {formatStorageBytes(diagnostics.caches.localStorageBytes, preferences.language)}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-ink-muted">
                    {isEn
                      ? 'Offline-First Sync Outbox (SQL Ready)'
                      : 'Antrean Sinkronisasi Offline (Siap SQL)'}
                  </dt>
                  <dd
                    data-testid="settings-sync-outbox-status"
                    className="mt-0.5 text-sm font-medium text-ink tabular-nums"
                  >
                    {syncStatus.pendingCount === 0
                      ? isEn
                        ? '0 pending changes · All local edits synced'
                        : '0 perubahan tertunda · Siap sinkronisasi otomatis saat online'
                      : isEn
                        ? `${syncStatus.pendingCount} local change(s) queued${syncStatus.remoteConfigured ? ' (auto-uploads when online)' : ' (stored locally until SQL server is linked)'}`
                        : `${syncStatus.pendingCount} perubahan lokal antre di perangkat${syncStatus.remoteConfigured ? ' (unggah otomatis saat online)' : ' (tersimpan aman hingga server SQL dihubungkan)'}`}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-ink-muted">
                    {isEn ? 'Cache Storage Buckets' : 'Daftar Cache Storage Browser'}
                  </dt>
                  <dd className="mt-1 text-ink">
                    {diagnostics.caches.buckets.length === 0 ? (
                      <span className="text-ink-secondary">
                        {isEn
                          ? 'No offline asset cache buckets stored currently.'
                          : 'Belum ada bucket cache aset offline yang tersimpan saat ini.'}
                      </span>
                    ) : (
                      <ul className="space-y-1">
                        {diagnostics.caches.buckets.map((bucket) => (
                          <li
                            key={bucket.name}
                            className="flex items-center justify-between gap-3 rounded border border-border-base bg-surface px-2.5 py-1.5"
                          >
                            <span className="font-mono text-xs text-ink truncate">
                              {bucket.name}
                            </span>
                            <span className="text-xs text-ink-secondary tabular-nums shrink-0">
                              {bucket.entryCount} {isEn ? 'entries' : 'file'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <p className="text-xs text-ink-muted leading-relaxed">
                  {isEn
                    ? 'Clearing cache removes offline PWA asset caches and temporary region lookup cache without deleting employees or saved documents in IndexedDB.'
                    : 'Membersihkan cache hanya menghapus cache aset sementara & cache wilayah alamat tanpa menghapus data karyawan maupun dokumen di IndexedDB.'}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  data-testid="settings-clear-cache-btn"
                  loading={clearingCache}
                  onClick={() => void handleClearCaches()}
                  className="shrink-0"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  <span>{isEn ? 'Clear Cache Data' : 'Bersihkan Cache Data'}</span>
                </Button>
              </div>
            </div>
          </>
        ) : null}
      </FormSectionCard>
    </div>
  );

  const tabItems: TabItem<SettingsTabId>[] = [
    {
      id: 'tampilan',
      label: isEn ? 'Appearance' : 'Tampilan',
      content: tampilanContent,
    },
    {
      id: 'notifikasi',
      label: isEn ? 'Notifications' : 'Notifikasi',
      content: notifikasiContent,
    },
    {
      id: 'penyimpanan',
      label: isEn ? 'Storage' : 'Penyimpanan',
      content: penyimpananContent,
    },
  ];

  return (
    <Tabs
      sticky
      ariaLabel={isEn ? 'Settings sections' : 'Kategori Pengaturan'}
      items={tabItems}
      activeId={activeTab}
      onChange={handleTabChange}
    />
  );
}
