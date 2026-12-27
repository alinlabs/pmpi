import {
  AlertTriangle,
  Clock,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { LoadingState } from '../../components/loading-state';
import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import { employeeService } from '../../features/employees/employee-service';
import {
  buildEsignVerifyUrl,
  evaluateEsignStatus,
  formatEsignCreatedLabel,
  formatEsignExpiryLabel,
  resolveEmployeeByEsignId,
  type EsignVerifyRecord,
} from '../../features/esign/esign-verify-helpers';
import { esignService } from '../../features/esign/esign-service';
import { getTodayDateOnly } from '../../lib/date-only';
import { useBrandedQrDataUrl } from './esign-qr-preview';
import { EsignStandaloneHeader } from './esign-standalone-header';

export function EsignVerifyPage() {
  const [searchParams] = useSearchParams();
  const authToken =
    searchParams.get('verify')?.trim() || searchParams.get('auth')?.trim() || '';

  const [loading, setLoading] = useState(true);
  const [record, setRecord] = useState<EsignVerifyRecord | null>(null);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [invalidFormat, setInvalidFormat] = useState(false);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setInvalidFormat(false);
      setRecord(null);

      if (!authToken) {
        setLoading(false);
        return;
      }

      try {
        const [verifyResult, loadedEmployees] = await Promise.all([
          esignService.verifyByToken(authToken),
          employeeService.list().catch(() => [] as EmployeeRecord[]),
        ]);
        if (!active) return;
        setEmployees(loadedEmployees);
        setInvalidFormat(Boolean(verifyResult.invalidFormat));
        setRecord(verifyResult.record);
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [authToken]);

  const todayIso = useMemo(() => getTodayDateOnly('Asia/Jakarta'), []);

  const matchedEmployee = useMemo(
    () => (record ? resolveEmployeeByEsignId(record.employee_id, employees) : null),
    [record, employees],
  );

  const status = useMemo(
    () => (record ? evaluateEsignStatus(record, todayIso) : null),
    [record, todayIso],
  );

  const verifyUrl = useMemo(() => {
    if (!record) return '';
    return buildEsignVerifyUrl(record.token, {
      currentOrigin: typeof window !== 'undefined' ? window.location.origin : undefined,
    });
  }, [record]);

  const { dataUrl: qrDataUrl, error: qrError } = useBrandedQrDataUrl(verifyUrl, 640, 0);

  return (
    <div className="min-h-dvh bg-surface flex flex-col">
      <EsignStandaloneHeader
        title="Verifikasi Tanda Tangan"
        subtitle="PT Putra Mandiri Perkasa Indonesia"
        activePage="verify"
      />

      <main className="flex-1 w-full px-5 sm:px-10 lg:px-16 xl:px-24 py-8 sm:py-12">
        {loading ? (
          <div className="py-6">
            <LoadingState label="Memverifikasi tanda tangan digital..." rows={4} />
          </div>
        ) : !authToken ? (
          <section
            data-testid="esign-verify-missing-token"
            className="py-12 text-center space-y-4"
          >
            <div className="mx-auto w-12 h-12 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-amber-600" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold text-ink">Token Verifikasi Tidak Ditemukan</h2>
              <p className="text-sm text-ink-secondary max-w-md mx-auto leading-relaxed">
                Tautan verifikasi harus menyertakan parameter verifikasi dari kode QR Verify pada dokumen resmi.
              </p>
            </div>
          </section>
        ) : invalidFormat || !record ? (
          <section
            data-testid="esign-verify-not-found"
            className="py-12 text-center space-y-4"
          >
            <div className="mx-auto w-12 h-12 rounded-full bg-danger-soft border border-danger/25 flex items-center justify-center">
              <ShieldX className="w-6 h-6 text-danger" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold text-ink">
                {invalidFormat ? 'Format Tautan Tidak Valid' : 'Tanda Tangan Tidak Terdaftar'}
              </h2>
              <p className="text-sm text-ink-secondary max-w-md mx-auto leading-relaxed">
                {invalidFormat
                  ? 'Tautan verifikasi tanda tangan tidak sesuai format yang valid.'
                  : 'Data tanda tangan ini tidak ditemukan di sistem atau telah dicabut dari riwayat resmi.'}
              </p>
            </div>
          </section>
        ) : (
          <article
            data-testid="esign-verify-result-card"
            className="w-full space-y-8 sm:space-y-10"
          >
            {/* Status Gradient Card with Periodic Shimmer */}
            <div
              data-testid="esign-verify-status-banner"
              className={`rounded-2xl px-6 py-5 shadow-sm flex items-start sm:items-center gap-4 text-white ${
                status === 'valid'
                  ? 'bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 esign-status-shimmer'
                  : status === 'expired'
                    ? 'bg-gradient-to-r from-red-600 via-rose-500 to-red-500'
                    : 'bg-gradient-to-r from-amber-500 via-amber-500 to-orange-500'
              }`}
            >
              <div className="w-11 h-11 rounded-full shrink-0 flex items-center justify-center bg-white/20 text-white ring-1 ring-white/25">
                {status === 'valid' ? (
                  <ShieldCheck className="w-6 h-6" aria-hidden="true" />
                ) : status === 'expired' ? (
                  <ShieldAlert className="w-6 h-6" aria-hidden="true" />
                ) : (
                  <Clock className="w-6 h-6" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-lg sm:text-xl font-semibold leading-tight text-white">
                  {status === 'valid'
                    ? 'Tanda Tangan Digital Terverifikasi & Valid'
                    : status === 'expired'
                      ? 'Masa Berlaku Tanda Tangan Telah Berakhir'
                      : 'Tanda Tangan Belum Memasuki Masa Berlaku'}
                </h2>
                <p className="text-sm mt-1 leading-snug text-white/90">
                  {status === 'valid'
                    ? 'Tercatat sah dalam sistem verifikasi dokumen internal PT PMPI.'
                    : status === 'expired'
                      ? `Masa berlaku berakhir pada ${formatEsignExpiryLabel(record.expires_at)}.`
                      : `Akan mulai berlaku pada ${formatEsignCreatedLabel(record.created_at)}.`}
                </p>
              </div>
            </div>

            {/* Open layout: QR height strictly matches Rows 1-3 (Nama Karyawan top -> Masa Berlaku bottom line) */}
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto] gap-x-10 lg:gap-x-16 gap-y-6 items-stretch">
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-6">
                  <div className="pb-5 border-b border-border-base space-y-1">
                    <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted leading-none">
                      ID Karyawan
                    </dt>
                    <dd
                      data-testid="esign-verify-employee-id"
                      className="text-base font-medium text-ink tabular-nums pt-0.5"
                    >
                      {record.employee_id}
                    </dd>
                  </div>

                  <div className="pb-5 border-b border-border-base space-y-1">
                    <dt
                      data-testid="esign-verify-label-nama"
                      className="text-xs font-medium uppercase tracking-wide text-ink-muted leading-none"
                    >
                      Nama Karyawan
                    </dt>
                    <dd
                      data-testid="esign-verify-employee-name"
                      className="text-base font-medium text-ink pt-0.5"
                    >
                      {matchedEmployee?.fullName ?? 'Data karyawan tidak ditemukan'}
                    </dd>
                  </div>

                  <div className="pb-5 border-b border-border-base space-y-1">
                    <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted leading-none">
                      Posisi &amp; Departemen
                    </dt>
                    <dd
                      data-testid="esign-verify-position-dept"
                      className="text-base font-medium text-ink pt-0.5"
                    >
                      {matchedEmployee
                        ? `${matchedEmployee.position || '-'} · ${matchedEmployee.department || '-'}`
                        : 'Tidak tersedia di database karyawan'}
                    </dd>
                  </div>

                  <div className="pb-5 border-b border-border-base space-y-1">
                    <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted leading-none">
                      Jenis Dokumen
                    </dt>
                    <dd
                      data-testid="esign-verify-document-type"
                      className="text-base font-medium text-ink pt-0.5"
                    >
                      {record.document_type}
                    </dd>
                  </div>

                  <div className="pb-5 border-b border-border-base space-y-1">
                    <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted leading-none">
                      Dibuat Pada
                    </dt>
                    <dd
                      data-testid="esign-verify-created-at"
                      className="text-base font-medium text-ink tabular-nums pt-0.5"
                    >
                      {formatEsignCreatedLabel(record.created_at)}
                    </dd>
                  </div>

                  <div
                    data-testid="esign-verify-row-expiry"
                    className="pb-5 border-b border-border-base space-y-1"
                  >
                    <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted leading-none">
                      Masa Berlaku
                    </dt>
                    <dd
                      data-testid="esign-verify-expires-at"
                      className="text-base font-medium text-ink tabular-nums pt-0.5"
                    >
                      {formatEsignExpiryLabel(record.expires_at)}
                    </dd>
                  </div>
                </dl>

                {/* Desktop QR Code stretched cleanly to exact height of Rows 1-3 */}
                <aside
                  aria-label="Kode QR verifikasi tanda tangan"
                  className="hidden lg:flex items-stretch justify-end min-h-0"
                >
                  <div className="relative h-full aspect-square">
                    {qrError ? (
                      <div className="w-full h-full flex items-center justify-center text-xs text-ink-muted border border-border-base">
                        QR gagal dimuat
                      </div>
                    ) : qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt="QR Verify tanda tangan digital"
                        data-testid="esign-verify-qr-image"
                        className="absolute inset-0 w-full h-full object-contain bg-white"
                      />
                    ) : (
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-surface-subtle animate-pulse"
                      />
                    )}
                  </div>
                </aside>
              </div>

              <dl>
                <div className="pb-5 border-b border-border-base space-y-1.5">
                  <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted leading-none">
                    Keterangan
                  </dt>
                  <dd
                    data-testid="esign-verify-description"
                    className="text-base font-medium text-ink leading-relaxed pt-0.5"
                  >
                    {record.description}
                  </dd>
                </div>
              </dl>

              {/* Mobile / Tablet QR Code */}
              <aside
                aria-label="Kode QR verifikasi tanda tangan"
                className="flex lg:hidden justify-center pt-2"
              >
                {qrError ? (
                  <div className="w-52 h-52 flex items-center justify-center text-xs text-ink-muted">
                    QR gagal dimuat
                  </div>
                ) : qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="QR Verify tanda tangan digital"
                    data-testid="esign-verify-qr-image-mobile"
                    className="w-52 h-52 object-contain bg-white"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="w-52 h-52 bg-surface-subtle animate-pulse"
                  />
                )}
              </aside>
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
