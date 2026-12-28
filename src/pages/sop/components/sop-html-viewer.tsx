import { COMPANY_NAME } from '../../../components/navigation-items';
import type { SopDocument } from '../../../data/schemas/sop-document-schema';
import { formatDateOnlyId } from '../../../lib/date-only';
import { formatContentStatusLabel } from '../../../lib/formatters';

export interface SopHtmlViewerProps {
  document: SopDocument;
}

function toSectionAnchor(index: number): string {
  return `bagian-sop-${index + 1}`;
}

export function SopHtmlViewer({ document: doc }: SopHtmlViewerProps) {
  const metadataRows: Array<{ label: string; value: string }> = [
    { label: 'Kategori', value: doc.category },
    { label: 'Status Dokumen', value: formatContentStatusLabel(doc.contentStatus) },
  ];

  if (doc.documentNumber) {
    metadataRows.push({ label: 'Nomor Dokumen', value: doc.documentNumber });
  }
  if (doc.revision) {
    metadataRows.push({ label: 'Revisi', value: doc.revision });
  }
  if (doc.effectiveDate) {
    metadataRows.push({
      label: 'Tanggal Berlaku',
      value: formatDateOnlyId(doc.effectiveDate),
    });
  }
  if (doc.owner) {
    metadataRows.push({ label: 'Unit Pemilik', value: doc.owner });
  }

  const hasUnassignedMetadata =
    !doc.documentNumber || !doc.revision || !doc.effectiveDate || !doc.owner;

  return (
    <article className="print-document bg-surface border border-border-base rounded-lg p-6 sm:p-8 lg:p-10">
      <header className="pb-6 border-b border-border-base">
        <p className="text-xs font-medium text-ink-muted">{COMPANY_NAME}</p>
        <h1 className="mt-1.5 text-2xl sm:text-[1.75rem] font-semibold text-ink leading-tight">
          {doc.title}
        </h1>
        <p className="mt-2.5 text-sm sm:text-[0.9375rem] text-ink-secondary max-w-[68ch] leading-relaxed">
          {doc.summary}
        </p>

        <dl className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3 pt-4 border-t border-border-base text-sm">
          {metadataRows.map((row) => (
            <div key={row.label} className="space-y-0.5">
              <dt className="text-xs text-ink-muted">{row.label}</dt>
              <dd className="font-medium text-ink tabular-nums">{row.value}</dd>
            </div>
          ))}
        </dl>

        {hasUnassignedMetadata ? (
          <p className="mt-3 text-xs text-ink-muted leading-relaxed">
            Nomor dokumen, revisi, tanggal berlaku, dan unit pemilik yang belum tercantum akan
            ditampilkan setelah pengesahan resmi perusahaan.
          </p>
        ) : null}
      </header>

      {doc.contentStatus === 'proposed-draft' ? (
        <div className="mt-6 rounded-lg bg-surface-subtle border border-border-base px-4 py-3 text-sm text-ink-secondary leading-relaxed">
          Catatan: Isi dokumen ini adalah draf usulan awal, bukan kebijakan resmi perusahaan.
          Dokumen memerlukan peninjauan, penyesuaian, dan pengesahan internal sebelum diberlakukan.
        </div>
      ) : null}

      {doc.contentSections.length >= 3 ? (
        <nav
          aria-label="Daftar isi dokumen"
          className="screen-only mt-6 pb-5 border-b border-border-base"
        >
          <p className="text-xs font-semibold text-ink-muted mb-2">Daftar Bagian</p>
          <ol className="space-y-1 text-sm">
            {doc.contentSections.map((section, index) => (
              <li key={section.heading}>
                <a
                  href={`#${toSectionAnchor(index)}`}
                  className="text-brand hover:text-brand-hover hover:underline transition-colors duration-150"
                >
                  {section.heading}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      ) : null}

      <div className="mt-7 space-y-7">
        {doc.contentSections.map((section, index) => (
          <section
            key={section.heading}
            id={toSectionAnchor(index)}
            className="avoid-break space-y-3 scroll-mt-20"
          >
            <h2 className="text-base sm:text-lg font-semibold text-ink leading-snug max-w-[68ch]">
              {section.heading}
            </h2>

            {section.paragraphs?.map((paragraph, pIndex) => (
              <p
                key={pIndex}
                className="text-sm sm:text-[0.9375rem] text-ink leading-relaxed max-w-[68ch]"
              >
                {paragraph}
              </p>
            ))}

            {section.orderedSteps ? (
              <ol className="list-decimal pl-5 space-y-2 text-sm sm:text-[0.9375rem] text-ink leading-relaxed marker:text-ink-muted marker:font-medium max-w-[68ch]">
                {section.orderedSteps.map((step, sIndex) => (
                  <li key={sIndex} className="pl-1">
                    {step}
                  </li>
                ))}
              </ol>
            ) : null}

            {section.bullets ? (
              <ul className="list-disc pl-5 space-y-2 text-sm sm:text-[0.9375rem] text-ink leading-relaxed marker:text-ink-muted max-w-[68ch]">
                {section.bullets.map((bullet, bIndex) => (
                  <li key={bIndex} className="pl-1">
                    {bullet}
                  </li>
                ))}
              </ul>
            ) : null}

            {section.tables?.map((table, tIndex) => (
              <div key={tIndex} className="space-y-1.5 pt-1">
                {table.caption ? (
                  <p className="text-xs font-semibold text-ink-secondary">
                    {table.caption}
                  </p>
                ) : null}
                <div className="overflow-x-auto rounded-lg border border-border-base bg-surface">
                  <table className="w-full text-left text-xs sm:text-sm border-collapse">
                    <thead>
                      <tr className="bg-surface-subtle border-b border-border-base">
                        {table.headers.map((header, hIndex) => (
                          <th
                            key={hIndex}
                            className="px-3 py-2.5 font-semibold text-ink whitespace-nowrap"
                          >
                            {header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-base">
                      {table.rows.map((row, rIndex) => (
                        <tr key={rIndex} className="hover:bg-surface-subtle/40">
                          {row.map((cell, cIndex) => (
                            <td
                              key={cIndex}
                              className={`px-3 py-2 text-ink align-top leading-snug ${
                                cIndex === 0 ? 'font-semibold whitespace-nowrap tabular-nums' : ''
                              }`}
                            >
                              {cell || '—'}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </section>
        ))}
      </div>

      <footer className="mt-10 pt-4 border-t border-border-base text-xs text-ink-muted flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
        <span>{COMPANY_NAME} — HR PMPI</span>
        <span>Tampilan ringkasan dokumen terstruktur</span>
      </footer>
    </article>
  );
}
