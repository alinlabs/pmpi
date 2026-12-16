import { Link } from 'react-router';
import { LinkButton } from '../../components/button';
import type { SubmissionCategoryCatalogItem } from '../../data/schemas/submission-type-schema';

export function DocumentCatalogRow({
  cat,
  headingTag = 'h2',
}: {
  cat: SubmissionCategoryCatalogItem;
  headingTag?: 'h2' | 'h3';
}) {
  const Heading = headingTag;

  return (
    <div className="px-5 py-4 sm:px-6 sm:py-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-surface-subtle/60 transition-colors duration-150 first:rounded-t-lg last:rounded-b-lg">
      <div className="min-w-0 space-y-1">
        <Heading className="text-[0.9375rem] font-semibold text-ink">
          <Link
            to={`/dokumen/${cat.category}/baru`}
            className="hover:text-brand transition-colors duration-150"
          >
            {cat.label}
          </Link>
        </Heading>
        <p className="text-sm text-ink-secondary leading-relaxed max-w-3xl">
          {cat.description}
        </p>
      </div>

      <div className="flex items-center gap-2 shrink-0 flex-wrap">
        <LinkButton
          to={`/dokumen/${cat.category}/baru`}
          variant="primary"
          size="sm"
        >
          Buat Dokumen
        </LinkButton>
      </div>
    </div>
  );
}
