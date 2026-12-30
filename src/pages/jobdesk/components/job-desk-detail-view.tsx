import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { Button, LinkButton } from '../../../components/button';
import { COMPANY_NAME } from '../../../components/navigation-items';
import type { JobRole } from '../../../data/schemas/job-role-schema';
import { formatContentStatusLabel } from '../../../lib/formatters';

export interface SubordinateLinkItem {
  role: JobRole;
  departmentSlug: string;
}

export interface JobDeskDetailViewProps {
  role: JobRole;
  supervisorRole?: JobRole | null;
  supervisorDepartmentSlug?: string | null;
  subordinateRoles?: readonly SubordinateLinkItem[];
  kpiCount: number;
  kpiHref?: string;
  onOpenKpiTab?: () => void;
}

const ROLE_SECTIONS = [
  { id: 'tujuan-jabatan', label: '1. Tujuan Jabatan' },
  { id: 'tanggung-jawab-utama', label: '2. Tanggung Jawab Utama' },
  { id: 'aktivitas-rutin', label: '3. Aktivitas Rutin' },
  { id: 'wewenang-keputusan', label: '4. Wewenang dan Ruang Keputusan' },
  { id: 'koordinasi-kerja', label: '5. Koordinasi Internal dan Eksternal' },
  { id: 'persyaratan-kompetensi', label: '6. Persyaratan dan Kompetensi' },
  { id: 'output-deliverables', label: '7. Output dan Deliverables' },
] as const;

export function JobDeskDetailView({
  role,
  supervisorRole = null,
  supervisorDepartmentSlug = null,
  subordinateRoles = [],
  kpiCount,
  kpiHref,
  onOpenKpiTab,
}: JobDeskDetailViewProps) {
  const externalCoordination = role.coordination.external ?? [];

  return (
    <article className="print-document bg-surface border border-border-base rounded-lg p-6 sm:p-8 lg:p-10">
      <header className="pb-6 border-b border-border-base">
        <p className="text-xs font-medium text-ink-muted">{COMPANY_NAME}</p>
        <h1 className="mt-1.5 text-2xl sm:text-[1.75rem] font-semibold text-ink leading-tight">
          {role.title}
        </h1>
        <p className="mt-2.5 text-sm sm:text-[0.9375rem] text-ink-secondary max-w-[68ch] leading-relaxed">
          Uraian jabatan fungsional untuk acuan peran kerja di departemen {role.department}.
        </p>

        <dl className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-3 pt-4 border-t border-border-base text-sm">
          <div className="space-y-0.5">
            <dt className="text-xs text-ink-muted">Departemen</dt>
            <dd className="font-medium text-ink">{role.department}</dd>
          </div>
          <div className="space-y-0.5">
            <dt className="text-xs text-ink-muted">Kode Jabatan</dt>
            <dd className="font-medium text-ink font-mono tabular-nums">{role.code}</dd>
          </div>
          <div className="space-y-0.5">
            <dt className="text-xs text-ink-muted">Atasan Langsung</dt>
            <dd className="font-medium text-ink">
              {supervisorRole && supervisorDepartmentSlug ? (
                <>
                  <Link
                    to={`/jobdesk/${supervisorDepartmentSlug}/${supervisorRole.slug}`}
                    className="screen-only text-brand hover:underline"
                  >
                    {supervisorRole.title}
                  </Link>
                  <span className="hidden print:inline">{supervisorRole.title}</span>
                </>
              ) : supervisorRole ? (
                supervisorRole.title
              ) : (
                'Puncak Struktur (Direksi)'
              )}
            </dd>
          </div>
          <div className="space-y-0.5">
            <dt className="text-xs text-ink-muted">Status Dokumen</dt>
            <dd className="font-medium text-ink">{formatContentStatusLabel(role.contentStatus)}</dd>
          </div>

          {subordinateRoles.length > 0 ? (
            <div className="space-y-0.5 sm:col-span-2 lg:col-span-4 pt-1 border-t border-border-base/60">
              <dt className="text-xs text-ink-muted">
                Membawahi Langsung ({subordinateRoles.length} posisi)
              </dt>
              <dd className="text-ink leading-relaxed">
                {subordinateRoles.map((item, idx) => (
                  <span key={item.role.code}>
                    {idx > 0 ? ', ' : null}
                    <Link
                      to={`/jobdesk/${item.departmentSlug}/${item.role.slug}`}
                      className="screen-only font-medium text-brand hover:underline"
                    >
                      {item.role.title}
                    </Link>
                    <span className="hidden print:inline font-medium">{item.role.title}</span>
                  </span>
                ))}
              </dd>
            </div>
          ) : null}
        </dl>
      </header>

      {role.contentStatus === 'proposed-draft' ? (
        <div className="mt-6 rounded-lg bg-surface-subtle border border-border-base px-4 py-3 text-sm text-ink-secondary leading-relaxed">
          Catatan: Uraian jabatan ini merupakan draf usulan awal sebagai referensi umum dan belum
          menjadi ketetapan struktur organisasi resmi PT Putra Mandiri Perkasa Indonesia sebelum
          ditinjau dan disahkan oleh manajemen.
        </div>
      ) : null}

      <nav
        aria-label="Daftar bagian uraian jabatan"
        className="screen-only mt-6 pb-5 border-b border-border-base"
      >
        <p className="text-xs font-semibold text-ink-muted mb-2">Daftar Bagian</p>
        <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
          {ROLE_SECTIONS.map((section) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                className="text-brand hover:text-brand-hover hover:underline transition-colors duration-150"
              >
                {section.label}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="mt-7 space-y-7 max-w-[68ch]">
        <section id="tujuan-jabatan" className="avoid-break space-y-2.5 scroll-mt-20">
          <h2 className="text-base sm:text-lg font-semibold text-ink leading-snug">
            1. Tujuan Jabatan
          </h2>
          <p className="text-sm sm:text-[0.9375rem] text-ink leading-relaxed">
            {role.purpose}
          </p>
        </section>

        <section id="tanggung-jawab-utama" className="avoid-break space-y-2.5 scroll-mt-20">
          <h2 className="text-base sm:text-lg font-semibold text-ink leading-snug">
            2. Tanggung Jawab Utama
          </h2>
          <ol className="list-decimal pl-5 space-y-2 text-sm sm:text-[0.9375rem] text-ink leading-relaxed marker:text-ink-muted marker:font-medium">
            {role.responsibilities.map((item, index) => (
              <li key={index} className="pl-1">
                {item}
              </li>
            ))}
          </ol>
        </section>

        <section id="aktivitas-rutin" className="avoid-break space-y-2.5 scroll-mt-20">
          <h2 className="text-base sm:text-lg font-semibold text-ink leading-snug">
            3. Aktivitas Rutin
          </h2>
          <ul className="list-disc pl-5 space-y-2 text-sm sm:text-[0.9375rem] text-ink leading-relaxed marker:text-ink-muted">
            {role.recurringActivities.map((item, index) => (
              <li key={index} className="pl-1">
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section id="wewenang-keputusan" className="avoid-break space-y-2.5 scroll-mt-20">
          <h2 className="text-base sm:text-lg font-semibold text-ink leading-snug">
            4. Wewenang dan Ruang Keputusan
          </h2>
          <ul className="list-disc pl-5 space-y-2 text-sm sm:text-[0.9375rem] text-ink leading-relaxed marker:text-ink-muted">
            {role.authority.map((item, index) => (
              <li key={index} className="pl-1">
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section id="koordinasi-kerja" className="avoid-break space-y-3 scroll-mt-20">
          <h2 className="text-base sm:text-lg font-semibold text-ink leading-snug">
            5. Koordinasi Internal dan Eksternal
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-1">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-ink">Koordinasi Internal</h3>
              <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-[0.9375rem] text-ink leading-relaxed marker:text-ink-muted">
                {role.coordination.internal.map((item, index) => (
                  <li key={index} className="pl-1">
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-ink">Koordinasi Eksternal</h3>
              {externalCoordination.length > 0 ? (
                <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-[0.9375rem] text-ink leading-relaxed marker:text-ink-muted">
                  {externalCoordination.map((item, index) => (
                    <li key={index} className="pl-1">
                      {item}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-secondary leading-relaxed">
                  Belum ada koordinasi eksternal khusus yang ditetapkan pada draf awal ini.
                </p>
              )}
            </div>
          </div>
        </section>

        <section id="persyaratan-kompetensi" className="avoid-break space-y-2.5 scroll-mt-20">
          <h2 className="text-base sm:text-lg font-semibold text-ink leading-snug">
            6. Persyaratan dan Kompetensi
          </h2>
          <ul className="list-disc pl-5 space-y-2 text-sm sm:text-[0.9375rem] text-ink leading-relaxed marker:text-ink-muted">
            {role.requirements.map((item, index) => (
              <li key={index} className="pl-1">
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section id="output-deliverables" className="avoid-break space-y-2.5 scroll-mt-20">
          <h2 className="text-base sm:text-lg font-semibold text-ink leading-snug">
            7. Output dan Deliverables
          </h2>
          <ul className="list-disc pl-5 space-y-2 text-sm sm:text-[0.9375rem] text-ink leading-relaxed marker:text-ink-muted">
            {role.deliverables.map((item, index) => (
              <li key={index} className="pl-1">
                {item}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {kpiCount > 0 && (onOpenKpiTab || kpiHref) ? (
        <section
          aria-label="Acuan KPI terkait"
          className="screen-only mt-8 pt-6 border-t border-border-base flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        >
          <div className="space-y-1 max-w-xl">
            <h2 className="text-base font-semibold text-ink">Acuan KPI Jabatan</h2>
            <p className="text-sm text-ink-secondary leading-relaxed tabular-nums">
              Tersedia {kpiCount} indikator kinerja utama usulan untuk peran {role.title}.
            </p>
          </div>
          {onOpenKpiTab ? (
            <Button variant="secondary" size="sm" onClick={onOpenKpiTab}>
              <span>Buka Tab KPI {role.title}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Button>
          ) : kpiHref ? (
            <LinkButton to={kpiHref} variant="secondary" size="sm">
              <span>Lihat KPI {role.title}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </LinkButton>
          ) : null}
        </section>
      ) : null}

      <footer className="mt-10 pt-4 border-t border-border-base text-xs text-ink-muted flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
        <span>{COMPANY_NAME} — HR PMPI</span>
        <span>Ringkasan uraian jabatan internal</span>
      </footer>
    </article>
  );
}
