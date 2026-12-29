import {
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderPlus,
  Pencil,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useId, useState, type DragEvent, type FormEvent } from 'react';
import { Button } from '../../components/button';
import { CameraCaptureModal } from '../../components/camera-capture-modal';
import { FormField, SelectInput, TextInput } from '../../components/form-field';
import { Modal, ModalHeader } from '../../components/modal';
import type { ArchiveItem } from '../../data/schemas/archive-schema';
import {
  buildArchiveViewerUrls,
  formatArchiveFileSize,
  getArchiveKindLabel,
  sanitizeExternalDriveUrl,
  type MoveFolderOption,
} from '../../features/archive/archive-utils';
import { MAX_ARCHIVE_UPLOAD_BYTES } from '../../features/archive/archive-service';
import { formatIsoTimestampId } from '../../lib/formatters';

export interface CreateArchiveFolderModalProps {
  open: boolean;
  parentFolderName: string;
  submitting: boolean;
  onClose: () => void;
  onCreate: (folderName: string) => Promise<void>;
}

export function CreateArchiveFolderModal({
  open,
  parentFolderName,
  submitting,
  onClose,
  onCreate,
}: CreateArchiveFolderModalProps) {
  const titleId = useId();
  const inputId = useId();
  const [folderName, setFolderName] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!open) return;
    setFolderName('');
    setError(undefined);
  }, [open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = folderName.trim();
    if (!trimmed) {
      setError('Nama folder wajib diisi.');
      return;
    }
    setError(undefined);
    try {
      await onCreate(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat folder baru.');
    }
  }

  return (
    <Modal
      open={open}
      onClose={submitting ? () => {} : onClose}
      size="sm"
      titleId={titleId}
      closeOnBackdropClick={!submitting}
      closeOnEscape={!submitting}
      header={
        <ModalHeader
          titleId={titleId}
          title="Buat Folder Baru"
          subtitle={`Lokasi: ${parentFolderName}`}
          leading={
            <div className="w-9 h-9 rounded-lg bg-brand-soft text-brand flex items-center justify-center shrink-0">
              <FolderPlus className="w-5 h-5" aria-hidden="true" />
            </div>
          }
          onClose={onClose}
          closeDisabled={submitting}
        />
      }
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={submitting}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button
            type="submit"
            form="create-archive-folder-form"
            variant="primary"
            size="sm"
            loading={submitting}
            data-testid="archive-create-folder-submit"
          >
            {submitting ? 'Membuat...' : 'Buat Folder'}
          </Button>
        </div>
      }
    >
      <form
        id="create-archive-folder-form"
        onSubmit={(event) => void handleSubmit(event)}
        noValidate
      >
        <FormField
          id={inputId}
          label="Nama Folder"
          required
          error={error}
          helperText="Folder akan langsung dibuat di Google Drive melalui Google Apps Script."
        >
          <TextInput
            id={inputId}
            name="folderName"
            type="text"
            data-testid="archive-create-folder-input"
            placeholder="Contoh: PKWT 2026"
            value={folderName}
            hasError={Boolean(error)}
            disabled={submitting}
            onChange={(event) => {
              setFolderName(event.target.value);
              if (error) setError(undefined);
            }}
          />
        </FormField>
      </form>
    </Modal>
  );
}

export interface UploadArchiveFileModalProps {
  open: boolean;
  parentFolderName: string;
  submitting: boolean;
  uploadProgressText?: string | null;
  onClose: () => void;
  onUpload: (files: File[]) => Promise<void>;
}

export function UploadArchiveFileModal({
  open,
  parentFolderName,
  submitting,
  uploadProgressText,
  onClose,
  onUpload,
}: UploadArchiveFileModalProps) {
  const titleId = useId();
  const fileInputId = useId();
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!open) return;
    setSelectedFiles([]);
    setIsDragging(false);
    setCameraOpen(false);
    setError(undefined);
  }, [open]);

  function addIncomingFileArray(incoming: File[]) {
    if (incoming.length === 0) return;
    const oversized = incoming.find((f) => f.size > MAX_ARCHIVE_UPLOAD_BYTES);
    if (oversized) {
      setError(`Berkas "${oversized.name}" melebihi batas ukuran maksimal 10 MB.`);
      return;
    }

    setError(undefined);
    setSelectedFiles((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}:${f.size}:${f.lastModified}`));
      const next = [...prev];
      for (const file of incoming) {
        const sig = `${file.name}:${file.size}:${file.lastModified}`;
        if (!seen.has(sig)) {
          seen.add(sig);
          next.push(file);
        }
      }
      return next;
    });
  }

  function addIncomingFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    addIncomingFileArray(Array.from(fileList));
  }

  function handleDragOver(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    if (!submitting) {
      setIsDragging(true);
    }
  }

  function handleDragLeave(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);
    if (submitting) return;
    addIncomingFiles(event.dataTransfer.files);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedFiles.length === 0) {
      setError('Pilih minimal satu berkas terlebih dahulu sebelum mengunggah.');
      return;
    }
    const oversized = selectedFiles.find((f) => f.size > MAX_ARCHIVE_UPLOAD_BYTES);
    if (oversized) {
      setError(`Berkas "${oversized.name}" melebihi batas maksimal 10 MB.`);
      return;
    }
    setError(undefined);
    try {
      await onUpload(selectedFiles);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengunggah berkas ke Google Drive.',
      );
    }
  }

  return (
    <Modal
      open={open}
      onClose={submitting ? () => {} : onClose}
      size="md"
      titleId={titleId}
      closeOnBackdropClick={!submitting && !cameraOpen}
      closeOnEscape={!submitting && !cameraOpen}
      header={
        <ModalHeader
          titleId={titleId}
          title="Unggah Berkas ke Google Drive"
          subtitle={`Tujuan: ${parentFolderName}`}
          leading={
            <div className="w-9 h-9 rounded-lg bg-brand-soft text-brand flex items-center justify-center shrink-0">
              <Upload className="w-5 h-5" aria-hidden="true" />
            </div>
          }
          onClose={onClose}
          closeDisabled={submitting}
        />
      }
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={submitting}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button
            type="submit"
            form="upload-archive-file-form"
            variant="primary"
            size="sm"
            loading={submitting}
            data-testid="archive-upload-submit"
          >
            {submitting
              ? uploadProgressText || 'Mengunggah...'
              : selectedFiles.length > 1
                ? `Unggah ${selectedFiles.length} Berkas`
                : 'Unggah Berkas'}
          </Button>
        </div>
      }
    >
      <form
        id="upload-archive-file-form"
        onSubmit={(event) => void handleSubmit(event)}
        noValidate
        className="space-y-4"
      >
        <FormField
          id={fileInputId}
          label="Pilih atau Seret Berkas"
          required
          error={error}
          helperText="Maksimal 10 MB per berkas. Mendukung pilih lebih dari satu berkas sekaligus."
        >
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2.5 items-stretch">
            <label
              htmlFor={fileInputId}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-5 text-center transition-colors cursor-pointer ${
                isDragging
                  ? 'border-brand bg-brand-soft/40'
                  : 'border-border-strong bg-surface-subtle/50 hover:bg-surface-subtle'
              } ${submitting ? 'opacity-60 pointer-events-none' : ''}`}
            >
              <Upload className="w-5 h-5 text-brand" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-ink">
                  Pilih atau seret berkas ke sini
                </p>
                <p className="text-xs text-ink-muted">
                  PDF, Docs, Excel/CSV, PowerPoint, Gambar, atau ZIP
                </p>
              </div>
              <input
                id={fileInputId}
                type="file"
                multiple
                disabled={submitting}
                data-testid="archive-upload-file-input"
                onChange={(event) => {
                  addIncomingFiles(event.target.files);
                  event.target.value = '';
                }}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              disabled={submitting}
              data-testid="archive-camera-btn"
              onClick={() => setCameraOpen(true)}
              className="sm:w-36 rounded-lg border border-border-base bg-surface hover:bg-brand-soft/40 hover:border-brand disabled:opacity-60 transition-colors px-3 py-5 flex flex-col items-center justify-center gap-1 text-center cursor-pointer"
            >
              <Camera className="w-5 h-5 text-brand" aria-hidden="true" />
              <span className="text-sm font-medium text-ink">Ambil Gambar</span>
              <span className="text-xs text-ink-muted">Buka kamera</span>
            </button>
          </div>
        </FormField>

        {selectedFiles.length > 0 ? (
          <div className="rounded-lg border border-border-base divide-y divide-border-base max-h-52 overflow-y-auto">
            {selectedFiles.map((file, idx) => (
              <div
                key={`${file.name}-${file.size}-${file.lastModified}`}
                className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-ink truncate">{file.name}</p>
                  <p className="text-ink-muted tabular-nums">
                    {formatArchiveFileSize(file.size, false)} ·{' '}
                    {file.type || 'application/octet-stream'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))
                  }
                  aria-label={`Hapus ${file.name} dari antrean unggah`}
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-ink-muted hover:text-danger hover:bg-danger-soft cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </form>
      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => addIncomingFileArray([file])}
        title="Ambil Foto untuk Arsip Drive"
        subtitle="Arahkan dokumen ke dalam bingkai lalu tekan Ambil Foto untuk ditambahkan ke antrean unggah."
        filePrefix="arsip"
      />
    </Modal>
  );
}

export interface EditArchiveItemModalProps {
  item: ArchiveItem | null;
  moveTargetOptions: readonly MoveFolderOption[];
  defaultParentId: string;
  submitting: boolean;
  onClose: () => void;
  onSave: (params: {
    item: ArchiveItem;
    name: string;
    targetParentId: string | null;
  }) => Promise<void>;
}

export function EditArchiveItemModal({
  item,
  moveTargetOptions,
  defaultParentId,
  submitting,
  onClose,
  onSave,
}: EditArchiveItemModalProps) {
  const titleId = useId();
  const nameInputId = useId();
  const folderSelectId = useId();

  const [name, setName] = useState('');
  const [targetParentId, setTargetParentId] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!item) return;
    setName(item.name);
    setTargetParentId(item.parentId ?? defaultParentId);
    setError(undefined);
  }, [item, defaultParentId]);

  const viewerUrls = item ? buildArchiveViewerUrls(item) : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!item) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Nama berkas atau folder wajib diisi.');
      return;
    }
    setError(undefined);
    try {
      const normalizedOriginParent = item.parentId ?? defaultParentId;
      const changedParent =
        targetParentId.trim() && targetParentId.trim() !== normalizedOriginParent
          ? targetParentId.trim()
          : null;
      await onSave({
        item,
        name: trimmed,
        targetParentId: changedParent,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memperbarui item di Google Drive.',
      );
    }
  }

  return (
    <Modal
      open={item !== null}
      onClose={submitting ? () => {} : onClose}
      size="md"
      titleId={titleId}
      closeOnBackdropClick={!submitting}
      closeOnEscape={!submitting}
      header={
        <ModalHeader
          titleId={titleId}
          title={item?.isFolder ? 'Edit Folder Arsip' : 'Edit Berkas Arsip'}
          subtitle={item ? getArchiveKindLabel(item.kind) : undefined}
          leading={
            <div className="w-9 h-9 rounded-lg bg-brand-soft text-brand flex items-center justify-center shrink-0">
              <Pencil className="w-4 h-4" aria-hidden="true" />
            </div>
          }
          onClose={onClose}
          closeDisabled={submitting}
        />
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {item && !item.isFolder && viewerUrls?.editUrl ? (
              <a
                href={viewerUrls.editUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="archive-edit-modal-new-tab"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 min-h-9 px-3 py-1.5 text-sm text-brand hover:bg-brand-soft transition-colors duration-150"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                <span>Edit Isi di Tab Baru</span>
              </a>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={submitting}
              onClick={onClose}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="edit-archive-item-form"
              variant="primary"
              size="sm"
              loading={submitting}
              data-testid="archive-edit-submit"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Perubahan'}
            </Button>
          </div>
        </div>
      }
    >
      <form
        id="edit-archive-item-form"
        onSubmit={(event) => void handleSubmit(event)}
        noValidate
        className="space-y-4"
      >
        <FormField
          id={nameInputId}
          label={item?.isFolder ? 'Nama Folder' : 'Nama Berkas'}
          required
          error={error}
        >
          <TextInput
            id={nameInputId}
            type="text"
            value={name}
            hasError={Boolean(error)}
            disabled={submitting}
            data-testid="archive-edit-name-input"
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError(undefined);
            }}
          />
        </FormField>

        {moveTargetOptions.length > 0 ? (
          <FormField
            id={folderSelectId}
            label="Lokasi Folder"
            helperText="Pilih folder tujuan bila ingin memindahkan item di Google Drive."
          >
            <SelectInput
              id={folderSelectId}
              value={targetParentId}
              disabled={submitting}
              onValueChange={(nextValue) => setTargetParentId(nextValue)}
            >
              {moveTargetOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </SelectInput>
          </FormField>
        ) : null}
      </form>
    </Modal>
  );
}

export interface ArchiveItemDetailModalProps {
  item: ArchiveItem | null;
  onClose: () => void;
}

export function ArchiveItemDetailModal({
  item,
  onClose,
}: ArchiveItemDetailModalProps) {
  const titleId = useId();
  const [copiedLink, setCopiedLink] = useState(false);

  const safeViewUrl = item ? sanitizeExternalDriveUrl(item.webViewLink) : null;
  const safeDownloadUrl = item ? sanitizeExternalDriveUrl(item.downloadUrl) : null;

  async function handleCopyLink() {
    if (!safeViewUrl) return;
    try {
      await navigator.clipboard.writeText(safeViewUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  }

  return (
    <Modal
      open={item !== null}
      onClose={onClose}
      size="md"
      titleId={titleId}
      header={
        <ModalHeader
          titleId={titleId}
          title={item?.name ?? 'Detail Berkas'}
          subtitle={item ? getArchiveKindLabel(item.kind) : undefined}
          leading={
            <div className="w-9 h-9 rounded-lg bg-brand-soft text-brand flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" aria-hidden="true" />
            </div>
          }
          onClose={onClose}
        />
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {safeViewUrl ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleCopyLink()}
              >
                {copiedLink ? (
                  <>
                    <Check className="w-4 h-4 text-success" aria-hidden="true" />
                    <span>Tautan Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    <span>Salin Tautan</span>
                  </>
                )}
              </Button>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {safeDownloadUrl ? (
              <a
                href={safeDownloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap shrink-0 min-h-9 px-3 py-1.5 text-sm bg-surface text-ink border border-border-strong hover:bg-surface-subtle transition-colors duration-150"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Unduh</span>
              </a>
            ) : null}

            {safeViewUrl ? (
              <a
                href={safeViewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap shrink-0 min-h-9 px-3 py-1.5 text-sm bg-brand text-white hover:bg-brand-hover transition-colors duration-150"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                <span>Buka di Tab Baru</span>
              </a>
            ) : (
              <Button type="button" variant="primary" size="sm" onClick={onClose}>
                Tutup
              </Button>
            )}
          </div>
        </div>
      }
    >
      {item ? (
        <dl className="divide-y divide-border-base text-sm">
          <div className="py-2.5 flex items-start justify-between gap-4">
            <dt className="text-xs font-medium text-ink-secondary shrink-0">Jenis</dt>
            <dd className="text-right text-ink font-medium">
              {getArchiveKindLabel(item.kind)}
            </dd>
          </div>
          <div className="py-2.5 flex items-start justify-between gap-4">
            <dt className="text-xs font-medium text-ink-secondary shrink-0">Ukuran</dt>
            <dd className="text-right text-ink tabular-nums">
              {formatArchiveFileSize(item.sizeBytes, item.isFolder)}
            </dd>
          </div>
          <div className="py-2.5 flex items-start justify-between gap-4">
            <dt className="text-xs font-medium text-ink-secondary shrink-0">
              Terakhir Diubah
            </dt>
            <dd className="text-right text-ink tabular-nums">
              {item.modifiedTime ? formatIsoTimestampId(item.modifiedTime) : '—'}
            </dd>
          </div>
          <div className="py-2.5 flex items-start justify-between gap-4">
            <dt className="text-xs font-medium text-ink-secondary shrink-0">
              Jalur Drive
            </dt>
            <dd className="text-right text-ink [overflow-wrap:anywhere]">
              {item.path || item.name}
            </dd>
          </div>
          <div className="py-2.5 flex items-start justify-between gap-4">
            <dt className="text-xs font-medium text-ink-secondary shrink-0">
              MIME Type
            </dt>
            <dd className="text-right text-xs text-ink-muted font-mono [overflow-wrap:anywhere]">
              {item.mimeType}
            </dd>
          </div>
          <div className="py-2.5 flex items-start justify-between gap-4">
            <dt className="text-xs font-medium text-ink-secondary shrink-0">
              ID Drive
            </dt>
            <dd className="text-right text-xs text-ink-muted font-mono [overflow-wrap:anywhere]">
              {item.id}
            </dd>
          </div>
        </dl>
      ) : null}
    </Modal>
  );
}
