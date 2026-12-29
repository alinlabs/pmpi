import { useId } from 'react';
import { Button } from './button';
import { Modal, ModalHeader } from './modal';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Konfirmasi',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descriptionId = useId();

  return (
    <Modal
      open={open}
      onClose={loading ? () => undefined : onCancel}
      size="sm"
      titleId={titleId}
      describedById={descriptionId}
      closeOnBackdropClick={!loading}
      closeOnEscape={!loading}
      header={
        <ModalHeader
          title={title}
          titleId={titleId}
          onClose={onCancel}
          closeDisabled={loading}
        />
      }
      bodyClassName="px-6 py-5"
      footer={
        <Button
          variant={destructive ? 'danger' : 'primary'}
          onClick={onConfirm}
          loading={loading}
          className="w-full"
        >
          {confirmLabel}
        </Button>
      }
    >
      <p id={descriptionId} className="text-sm text-ink-secondary leading-relaxed">
        {description}
      </p>
    </Modal>
  );
}
