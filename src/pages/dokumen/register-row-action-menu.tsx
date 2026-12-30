import { MoreVertical, Pencil, Trash2 } from 'lucide-react';
import { useRef } from 'react';
import { FloatingPopover } from '../../components/floating-popover';

export interface RegisterRowActionMenuProps {
  itemLabel: string;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onEdit: () => void;
  onDelete?: () => void;
  editLabel?: string;
}

export function RegisterRowActionMenu({
  itemLabel,
  isOpen,
  onToggle,
  onClose,
  onEdit,
  onDelete,
  editLabel = 'Edit',
}: RegisterRowActionMenuProps) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  return (
    <div
      className="inline-flex justify-end"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        ref={buttonRef}
        type="button"
        data-testid="row-action-trigger"
        aria-label={`Aksi untuk ${itemLabel}`}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
        className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${
          isOpen
            ? 'bg-surface-subtle text-ink'
            : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
        }`}
      >
        <MoreVertical className="w-4 h-4" aria-hidden="true" />
      </button>

      <FloatingPopover
        open={isOpen}
        anchorRef={buttonRef}
        onClose={onClose}
        align="end"
        minWidth={148}
        maxWidth={184}
        estimatedHeight={onDelete ? 96 : 56}
        className="p-1.5"
      >
        <div
          role="menu"
          aria-label={`Menu aksi ${itemLabel}`}
          data-testid="row-action-menu"
          className="space-y-0.5"
        >
          <button
            type="button"
            role="menuitem"
            onClick={(event) => {
              event.stopPropagation();
              onClose();
              onEdit();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-ink hover:bg-surface-subtle transition-colors duration-150 cursor-pointer text-left"
          >
            <Pencil className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
            <span>{editLabel}</span>
          </button>

          {onDelete ? (
            <button
              type="button"
              role="menuitem"
              onClick={(event) => {
                event.stopPropagation();
                onClose();
                onDelete();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-danger hover:bg-danger-soft transition-colors duration-150 cursor-pointer text-left"
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Hapus</span>
            </button>
          ) : null}
        </div>
      </FloatingPopover>
    </div>
  );
}
