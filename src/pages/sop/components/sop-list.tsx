import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import type { SopDocument } from '../../../data/schemas/sop-document-schema';
import { formatContentStatusLabel } from '../../../lib/formatters';

export interface SopListProps {
  documents: readonly SopDocument[];
  basePath?: string;
}

export function SopList({ documents, basePath = '/aturan-umum' }: SopListProps) {
  return (
    <div className="bg-surface border border-border-base rounded-lg divide-y divide-border-base">
      {documents.map((doc) => {
        const metadataParts: string[] = [doc.category];
        if (doc.documentNumber) {
          metadataParts.push(doc.documentNumber);
        }
        if (doc.revision) {
          metadataParts.push(`Revisi ${doc.revision}`);
        }
        metadataParts.push(formatContentStatusLabel(doc.contentStatus));
        if (doc.asset) {
          metadataParts.push('Tersedia berkas PDF');
        }

        const normalizedBase = basePath.endsWith('/') ? basePath.slice(0, -1) : basePath;

        return (
          <Link
            key={doc.id}
            to={`${normalizedBase}/${doc.slug}`}
            className="group flex items-start sm:items-center justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5 hover:bg-surface-subtle transition-colors duration-150 first:rounded-t-lg last:rounded-b-lg"
          >
            <div className="min-w-0 space-y-1.5">
              <h2 className="text-[0.9375rem] sm:text-base font-semibold text-ink group-hover:text-brand transition-colors duration-150 leading-snug">
                {doc.title}
              </h2>
              <p className="text-sm text-ink-secondary leading-relaxed max-w-3xl">
                {doc.summary}
              </p>
              <p className="text-xs text-ink-muted leading-normal">
                {metadataParts.join(' · ')}
              </p>
            </div>
            <ArrowRight
              className="w-4 h-4 mt-1 sm:mt-0 text-ink-muted group-hover:text-brand shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </Link>
        );
      })}
    </div>
  );
}
