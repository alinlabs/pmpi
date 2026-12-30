import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router';
import type { SubmissionCategoryCatalogItem } from '../../data/schemas/submission-type-schema';
import { getShortDocumentDescription } from '../../features/documents/document-catalog-descriptions';
import { buildDocumentFormPath } from '../../features/documents/document-route-slugs';
import type { HrgaCatalogEntry } from '../../features/documents/hrga-catalog';

export function DocumentCatalogRow({
  cat,
  entry,
  headingTag = 'h2',
}: {
  cat?: SubmissionCategoryCatalogItem;
  entry?: HrgaCatalogEntry;
  headingTag?: 'h2' | 'h3';
}) {
  const Heading = headingTag;
  const resolved = entry ?? (cat
    ? {
        id: cat.category,
        to: buildDocumentFormPath(cat.category),
        label: cat.label,
        description: getShortDocumentDescription(cat.category, cat.description),
      }
    : null);

  if (!resolved) return null;

  return (
    <Link
      to={resolved.to}
      data-testid={resolved.testId}
      className="group flex h-full items-start justify-between gap-4 rounded-lg border border-border-base bg-surface px-5 py-4 transition-colors duration-150 hover:border-border-strong hover:bg-surface-subtle/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
    >
      <div className="min-w-0 space-y-1">
        <Heading className="text-[0.9375rem] font-semibold text-ink leading-snug group-hover:text-brand transition-colors duration-150">
          {resolved.label}
        </Heading>
        <p className="text-xs text-ink-secondary leading-relaxed">
          {resolved.description}
        </p>
      </div>

      <ArrowUpRight
        className="w-4 h-4 shrink-0 mt-0.5 text-ink-muted transition-all duration-150 group-hover:text-brand group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
        strokeWidth={1.5}
        aria-hidden="true"
      />
    </Link>
  );
}
