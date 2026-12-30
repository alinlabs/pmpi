import { Camera, Check, Crop, Eye, FileText, ImagePlus, Pencil, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import { Button, getButtonClasses } from '../../components/button';
import { CameraCaptureModal } from '../../components/camera-capture-modal';
import { FormField, TextArea, TextInput } from '../../components/form-field';
import { FormSectionCard } from '../../components/form-section-card';
import { shouldClosePopoverOnScroll } from '../../components/floating-popover-utils';
import { Modal, ModalHeader } from '../../components/modal';
import type {
  SubmissionCategory,
  SubmissionSubtype,
} from '../../data/schemas/submission-type-schema';
import { MAX_ATTACHMENT_IMAGE_DATA_URL_LENGTH } from '../../features/documents/dispensasi-attachment-helpers';
import {
  normalizeAttachmentDisplayName,
  type RenderedDocumentAttachmentResult,
} from '../../features/documents/document-attachment-scan';
import {
  createLeaveAttachmentBlobUrl,
  formatAttachmentFileSize,
  isPdfAttachment,
  MAX_LEAVE_ATTACHMENTS,
  MAX_LEAVE_ATTACHMENT_IMAGE_SIDE_PX,
  processLeaveAttachmentFile,
  type LeaveAttachmentItem,
} from '../../features/documents/leave-attachment-helpers';
import { TALI_ASIH_ATTACHMENT_OPTIONS } from '../../features/documents/umum-form-helpers';
import { findPaidLeaveReasonById } from '../../features/leave-requests/leave-policy-catalog';
import {
  AttachmentScanCropModal,
  type AttachmentScanSourceInput,
} from './attachment-scan-crop-modal';
import type { DocumentFieldErrors, DocumentFormValues } from './document-form-helpers';

interface EditorSessionState {
  target:
    | 'cuti-new'
    | 'cuti-edit'
    | 'dispensasi'
    | 'izin-tidak-masuk-new'
    | 'izin-tidak-masuk-edit';
  editId?: string;
  source: AttachmentScanSourceInput;
  queueIndex?: number;
  queueTotal?: number;
}

function isImageFileCandidate(file: File): boolean {
  const lower = (file.name || '').toLowerCase();
  return (
    file.type === 'image/png' ||
    file.type === 'image/jpeg' ||
    file.type === 'image/webp' ||
    /\.(png|jpe?g|webp)$/i.test(lower)
  );
}

function generateLocalAttachmentId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `att-${crypto.randomUUID()}`;
  }
  return `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface DocumentAttachmentCardProps {
  category: SubmissionCategory;
  values: DocumentFormValues;
  errors: DocumentFieldErrors;
  selectedSubtype: SubmissionSubtype | null;
  isIzinSakitHrOnly?: boolean;
  onFieldChange: <K extends keyof DocumentFormValues>(
    key: K,
    value: DocumentFormValues[K],
  ) => void;
}

export function hasDocumentAttachmentSection(
  category: SubmissionCategory,
  isIzinSakitHrOnly = false,
): boolean {
  if (category === 'izin-sakit') {
    return !isIzinSakitHrOnly;
  }
  return (
    category === 'permohonan-cuti' ||
    category === 'surat-umum' ||
    category === 'internal-memo' ||
    category === 'surat-pemberitahuan' ||
    category === 'izin-tidak-masuk-kerja' ||
    category === 'dispensasi-karyawan' ||
    category === 'pengajuan-tali-asih' ||
    category === 'notulensi' ||
    category === 'daily-report' ||
    category === 'surat-teguran'
  );
}

export function DocumentAttachmentCard({
  category,
  values,
  errors,
  selectedSubtype,
  isIzinSakitHrOnly = false,
  onFieldChange,
}: DocumentAttachmentCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const leaveFileInputRef = useRef<HTMLInputElement | null>(null);
  const dispensasiMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const dispensasiMenuRef = useRef<HTMLDivElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [processingImage, setProcessingImage] = useState(false);
  const [previewItem, setPreviewItem] = useState<LeaveAttachmentItem | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [cameraMode, setCameraMode] = useState<
    'cuti' | 'dispensasi' | 'izin-tidak-masuk' | null
  >(null);
  const [editorSession, setEditorSession] = useState<EditorSessionState | null>(null);
  const [editorQueue, setEditorQueue] = useState<EditorSessionState[]>([]);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [dispensasiMenuOpen, setDispensasiMenuOpen] = useState(false);
  const [dispensasiMenuPos, setDispensasiMenuPos] = useState<{ top: number; right: number } | null>(null);

  useEffect(() => {
    if (!previewItem || !isPdfAttachment(previewItem)) {
      setPreviewBlobUrl(null);
      return;
    }
    const url = createLeaveAttachmentBlobUrl(previewItem);
    setPreviewBlobUrl(url);
    return () => {
      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  }, [previewItem]);

  useEffect(() => {
    if (!dispensasiMenuOpen) {
      return;
    }
    const updatePosition = () => {
      const btn = dispensasiMenuBtnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      setDispensasiMenuPos({
        top: rect.bottom + 6,
        right: Math.max(12, window.innerWidth - rect.right),
      });
    };
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (
        target &&
        (dispensasiMenuRef.current?.contains(target) ||
          dispensasiMenuBtnRef.current?.contains(target))
      ) {
        return;
      }
      setDispensasiMenuOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDispensasiMenuOpen(false);
        dispensasiMenuBtnRef.current?.focus();
      }
    };
    const handleScroll = (event: Event) => {
      if (shouldClosePopoverOnScroll(event.target, dispensasiMenuRef.current)) {
        setDispensasiMenuOpen(false);
      }
    };
    updatePosition();
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [dispensasiMenuOpen]);

  if (!hasDocumentAttachmentSection(category, isIzinSakitHrOnly)) {
    return null;
  }

  const advanceEditorQueue = () => {
    if (editorQueue.length === 0) {
      setEditorSession(null);
      return;
    }
    const [next, ...rest] = editorQueue;
    setEditorQueue(rest);
    setEditorSession(next);
  };

  const enqueueLeaveImageEditors = (imageFiles: File[]) => {
    if (imageFiles.length === 0) return;
    const total = imageFiles.length;
    const sessions: EditorSessionState[] = imageFiles.map((file, idx) => ({
      target: 'cuti-new',
      source: { kind: 'file', file, name: (file.name || 'lampiran.jpg').trim() },
      queueIndex: total > 1 ? idx + 1 : undefined,
      queueTotal: total > 1 ? total : undefined,
    }));
    const [first, ...rest] = sessions;
    setEditorSession(first);
    setEditorQueue(rest);
  };

  const processLeaveFiles = async (selectedFiles: File[]) => {
    if (selectedFiles.length === 0) return;

    const currentItems = values.leaveAttachments ?? [];
    const remainingSlots = Math.max(0, MAX_LEAVE_ATTACHMENTS - currentItems.length);
    if (remainingSlots === 0) {
      setUploadError(
        `Maksimal ${MAX_LEAVE_ATTACHMENTS} berkas lampiran per pengajuan cuti.`,
      );
      return;
    }

    setUploadError(null);
    const limitedFiles = selectedFiles.slice(0, remainingSlots);
    const imageFiles: File[] = [];
    const nonImageFiles: File[] = [];
    for (const file of limitedFiles) {
      if (isImageFileCandidate(file)) {
        imageFiles.push(file);
      } else {
        nonImageFiles.push(file);
      }
    }

    const errorsList: string[] = [];
    if (selectedFiles.length > remainingSlots) {
      errorsList.push(
        `Hanya ${remainingSlots} berkas pertama yang ditambahkan (maksimal ${MAX_LEAVE_ATTACHMENTS} berkas).`,
      );
    }

    if (nonImageFiles.length > 0) {
      setProcessingImage(true);
      try {
        const processed: LeaveAttachmentItem[] = [];
        for (const file of nonImageFiles) {
          try {
            const item = await processLeaveAttachmentFile(file);
            processed.push(item);
          } catch (err) {
            errorsList.push(
              err instanceof Error
                ? err.message
                : `Gagal memproses lampiran "${file.name}".`,
            );
          }
        }
        if (processed.length > 0) {
          onFieldChange('leaveAttachments', [...currentItems, ...processed]);
        }
      } finally {
        setProcessingImage(false);
      }
    }

    if (errorsList.length > 0) {
      setUploadError(errorsList.join(' '));
    }

    if (imageFiles.length > 0) {
      enqueueLeaveImageEditors(imageFiles);
    }
  };

  const handleLeaveFilesSelect = async (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(event.target.files ?? []);
    event.target.value = '';
    await processLeaveFiles(selectedFiles);
  };

  const handleRemoveLeaveAttachment = (id: string) => {
    setUploadError(null);
    const currentItems = values.leaveAttachments ?? [];
    onFieldChange(
      'leaveAttachments',
      currentItems.filter((item) => item.id !== id),
    );
    if (previewItem?.id === id) {
      setPreviewItem(null);
    }
  };

  const handleEditLeaveAttachment = (att: LeaveAttachmentItem) => {
    if (isPdfAttachment(att)) return;
    setUploadError(null);
    setEditorSession({
      target: 'cuti-edit',
      editId: att.id,
      source: { kind: 'data-url', dataUrl: att.dataUrl, name: att.name },
    });
  };

  const openDispensasiEditorFromFile = (file: File) => {
    if (!isImageFileCandidate(file) && (!file.type || !file.type.startsWith('image/'))) {
      setUploadError('Format file lampiran harus berupa gambar (PNG, JPG, atau WebP).');
      return;
    }
    setUploadError(null);
    setEditorSession({
      target: 'dispensasi',
      source: { kind: 'file', file, name: (file.name || 'lampiran-dispensasi.jpg').trim() },
    });
  };

  const handleEditDispensasiImage = () => {
    const currentUrl = values.attachmentImageDataUrl.trim();
    if (!currentUrl) return;
    setUploadError(null);
    setEditorSession({
      target: 'dispensasi',
      source: {
        kind: 'data-url',
        dataUrl: currentUrl,
        name: 'lampiran-dispensasi.jpg',
      },
    });
  };

  const handleDispensasiImageSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    openDispensasiEditorFromFile(file);
  };

  const openIzinEditorFromFile = (file: File) => {
    if (!isImageFileCandidate(file) && (!file.type || !file.type.startsWith('image/'))) {
      setUploadError('Format file lampiran harus berupa gambar (PNG, JPG, atau WebP).');
      return;
    }
    setUploadError(null);
    setEditorSession({
      target: 'izin-tidak-masuk-new',
      source: { kind: 'file', file, name: (file.name || 'lampiran-izin.jpg').trim() },
    });
  };

  const handleEditIzinAttachment = (att: LeaveAttachmentItem) => {
    if (isPdfAttachment(att)) {
      setPreviewItem(att);
      return;
    }
    setUploadError(null);
    setEditorSession({
      target: 'izin-tidak-masuk-edit',
      editId: att.id,
      source: { kind: 'data-url', dataUrl: att.dataUrl, name: att.name },
    });
  };

  const handleIzinImageSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    openIzinEditorFromFile(file);
  };

  const handleRemoveIzinAttachment = (id: string) => {
    setUploadError(null);
    const remaining = (values.leaveAttachments ?? []).filter((item) => item.id !== id);
    onFieldChange('leaveAttachments', remaining);
    if (remaining.length === 0) {
      onFieldChange('attachmentNote', '');
    }
    if (previewItem?.id === id) {
      setPreviewItem(null);
    }
  };

  const handleCameraCapture = (file: File) => {
    const mode = cameraMode;
    setCameraMode(null);
    if (mode === 'cuti') {
      void processLeaveFiles([file]);
    } else if (mode === 'dispensasi') {
      openDispensasiEditorFromFile(file);
    } else if (mode === 'izin-tidak-masuk') {
      openIzinEditorFromFile(file);
    }
  };

  const handleStartRename = (att: LeaveAttachmentItem) => {
    setRenamingId(att.id);
    setRenameDraft(att.name);
  };

  const handleCancelRename = () => {
    setRenamingId(null);
    setRenameDraft('');
  };

  const handleCommitRename = (att: LeaveAttachmentItem) => {
    const nextName = normalizeAttachmentDisplayName(renameDraft, att.name);
    const currentItems = values.leaveAttachments ?? [];
    const updated = currentItems.map((item) =>
      item.id === att.id ? { ...item, name: nextName } : item,
    );
    onFieldChange('leaveAttachments', updated);
    if (previewItem?.id === att.id) {
      setPreviewItem({ ...previewItem, name: nextName });
    }
    setRenamingId(null);
    setRenameDraft('');
  };

  const handleEditorSave = (result: RenderedDocumentAttachmentResult, fileName: string) => {
    if (!editorSession) return;
    setUploadError(null);

    if (editorSession.target === 'dispensasi') {
      onFieldChange('attachmentImageDataUrl', result.dataUrl);
      onFieldChange('attachmentImageWidth', result.width);
      onFieldChange('attachmentImageHeight', result.height);
      onFieldChange('attachmentImageCropped', result.cropped || result.perspectiveWarped);
      if (fileName !== values.attachmentNote) {
        onFieldChange('attachmentNote', fileName);
      }
      setEditorSession(null);
      return;
    }

    if (editorSession.target === 'izin-tidak-masuk-new') {
      const newItem: LeaveAttachmentItem = {
        id: generateLocalAttachmentId(),
        name: normalizeAttachmentDisplayName(fileName, editorSession.source.name),
        mimeType: 'image/jpeg',
        sizeBytes: result.sizeBytes,
        dataUrl: result.dataUrl,
        width: result.width,
        height: result.height,
      };
      onFieldChange('leaveAttachments', [newItem]);
      if (fileName !== values.attachmentNote) {
        onFieldChange('attachmentNote', fileName);
      }
      setEditorSession(null);
      return;
    }

    if (editorSession.target === 'izin-tidak-masuk-edit' && editorSession.editId) {
      const currentItems = values.leaveAttachments ?? [];
      const updated = currentItems.map((item) =>
        item.id === editorSession.editId
          ? {
              ...item,
              name: normalizeAttachmentDisplayName(fileName, item.name),
              mimeType: 'image/jpeg' as const,
              sizeBytes: result.sizeBytes,
              dataUrl: result.dataUrl,
              width: result.width,
              height: result.height,
            }
          : item,
      );
      onFieldChange('leaveAttachments', updated);
      if (fileName !== values.attachmentNote) {
        onFieldChange('attachmentNote', fileName);
      }
      if (previewItem?.id === editorSession.editId) {
        setPreviewItem(
          updated.find((item) => item.id === editorSession.editId) ?? null,
        );
      }
      setEditorSession(null);
      return;
    }

    const currentItems = values.leaveAttachments ?? [];
    if (editorSession.target === 'cuti-edit' && editorSession.editId) {
      const updated = currentItems.map((item) =>
        item.id === editorSession.editId
          ? {
              ...item,
              name: normalizeAttachmentDisplayName(fileName, item.name),
              mimeType: 'image/jpeg' as const,
              sizeBytes: result.sizeBytes,
              dataUrl: result.dataUrl,
              width: result.width,
              height: result.height,
            }
          : item,
      );
      onFieldChange('leaveAttachments', updated);
      if (previewItem?.id === editorSession.editId) {
        setPreviewItem(
          updated.find((item) => item.id === editorSession.editId) ?? null,
        );
      }
      advanceEditorQueue();
      return;
    }

    const newItem: LeaveAttachmentItem = {
      id: generateLocalAttachmentId(),
      name: normalizeAttachmentDisplayName(fileName, editorSession.source.name),
      mimeType: 'image/jpeg',
      sizeBytes: result.sizeBytes,
      dataUrl: result.dataUrl,
      width: result.width,
      height: result.height,
    };
    onFieldChange('leaveAttachments', [...currentItems, newItem]);
    advanceEditorQueue();
  };

  const handleRemoveDispensasiImage = () => {
    setUploadError(null);
    onFieldChange('attachmentImageDataUrl', '');
    onFieldChange('attachmentImageWidth', 0);
    onFieldChange('attachmentImageHeight', 0);
    onFieldChange('attachmentImageCropped', false);
    onFieldChange('attachmentNote', '');
  };

  if (category === 'izin-tidak-masuk-kerja') {
    const attachments = values.leaveAttachments ?? [];
    const hasAttachment = attachments.length > 0;
    const hasError = Boolean(uploadError || errors.attachmentNote);
    const toggleIzinMenu = () => {
      if (dispensasiMenuOpen) {
        setDispensasiMenuOpen(false);
        return;
      }
      const btn = dispensasiMenuBtnRef.current;
      if (btn) {
        const rect = btn.getBoundingClientRect();
        setDispensasiMenuPos({
          top: rect.bottom + 6,
          right: Math.max(12, window.innerWidth - rect.right),
        });
      }
      setDispensasiMenuOpen(true);
    };

    return (
      <>
        <FormSectionCard
          as="fieldset"
          title="Lampiran"
          inlineHeader
          headerOnly={!hasAttachment && !hasError}
          headerExtra={
            <button
              ref={dispensasiMenuBtnRef}
              type="button"
              disabled={processingImage}
              aria-haspopup="menu"
              aria-expanded={dispensasiMenuOpen}
              data-testid="doc-izin-upload-menu-btn"
              onClick={toggleIzinMenu}
              className={getButtonClasses('secondary', 'sm')}
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Unggah</span>
            </button>
          }
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            data-testid="doc-izin-attachment-input"
            onChange={handleIzinImageSelect}
            className="sr-only"
            aria-label="Unggah gambar lampiran izin"
          />

          {hasAttachment ? (
            <div className="space-y-3" data-testid="doc-izin-attachment-list">
              {attachments.map((att, index) => {
                const isPdf = isPdfAttachment(att);
                const isPrimary = index === 0;
                return (
                  <div key={att.id} className="space-y-1">
                    <div className="flex flex-row items-stretch gap-3">
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        {isPrimary ? (
                          <>
                            <label
                              htmlFor="doc-attachment-note"
                              className="block text-sm font-medium text-ink leading-5 mb-1.5"
                            >
                              Keterangan Lampiran{' '}
                              <span className="text-xs font-normal text-ink-muted">
                                (opsional)
                              </span>
                            </label>
                            <div className="flex items-center gap-2">
                              <TextInput
                                id="doc-attachment-note"
                                data-testid="doc-izin-attachment-note"
                                value={values.attachmentNote}
                                placeholder="Contoh: Surat keterangan / bukti pendukung"
                                onChange={(event) =>
                                  onFieldChange('attachmentNote', event.target.value)
                                }
                                hasError={Boolean(errors.attachmentNote)}
                                className="flex-1 min-w-0 min-h-[44px]"
                              />
                              <button
                                type="button"
                                data-testid="doc-izin-attachment-remove"
                                onClick={() => handleRemoveIzinAttachment(att.id)}
                                aria-label="Hapus gambar lampiran"
                                title="Hapus gambar lampiran"
                                className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border border-border-base bg-surface text-ink-muted hover:bg-danger-soft hover:text-danger hover:border-danger/30 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          </>
                        ) : (
                          <div className="flex items-center justify-between gap-2 min-h-[44px]">
                            <p className="text-sm font-medium text-ink truncate">
                              {att.name}
                            </p>
                            <button
                              type="button"
                              onClick={() => handleRemoveIzinAttachment(att.id)}
                              aria-label={`Hapus lampiran ${att.name}`}
                              title={`Hapus lampiran ${att.name}`}
                              className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border border-border-base bg-surface text-ink-muted hover:bg-danger-soft hover:text-danger hover:border-danger/30 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={processingImage}
                        data-testid={
                          isPrimary
                            ? 'doc-izin-attachment-edit'
                            : `doc-izin-attachment-edit-${index}`
                        }
                        onClick={() => handleEditIzinAttachment(att)}
                        title={
                          isPdf
                            ? 'Klik untuk melihat dokumen PDF'
                            : 'Klik gambar untuk edit atau scan'
                        }
                        aria-label={
                          isPdf
                            ? `Lihat PDF ${att.name}`
                            : 'Edit gambar lampiran izin'
                        }
                        className="group relative w-[70px] sm:w-24 self-stretch min-h-[70px] rounded-lg overflow-hidden border border-border-base bg-surface-subtle shrink-0 hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring transition-colors cursor-pointer"
                      >
                        {isPdf ? (
                          <div className="w-full h-full flex flex-col items-center justify-center text-brand">
                            <FileText className="w-5 h-5" aria-hidden="true" />
                            <span className="text-[10px] font-semibold uppercase tracking-wide mt-0.5">
                              PDF
                            </span>
                          </div>
                        ) : (
                          <>
                            <img
                              src={att.dataUrl}
                              alt={`Pratinjau gambar lampiran ${att.name}`}
                              className="absolute inset-0 w-full h-full object-contain"
                            />
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/35 transition-colors flex items-center justify-center"
                            >
                              <span className="opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1 rounded-md bg-surface/95 px-2 py-0.5 text-[11px] font-medium text-ink shadow-sm">
                                <Pencil className="w-3 h-3 text-brand" />
                                Edit
                              </span>
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                    {isPrimary && errors.attachmentNote ? (
                      <p className="text-xs text-danger">{errors.attachmentNote}</p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}

          {uploadError ? (
            <p className="text-xs text-danger" role="alert">
              {uploadError}
            </p>
          ) : null}

          {dispensasiMenuOpen && dispensasiMenuPos
            ? createPortal(
                <div
                  ref={dispensasiMenuRef}
                  role="menu"
                  aria-label="Pilihan unggah gambar lampiran"
                  data-testid="doc-izin-upload-menu"
                  style={{
                    position: 'fixed',
                    top: dispensasiMenuPos.top,
                    right: dispensasiMenuPos.right,
                  }}
                  className="z-50 w-56 rounded-lg border border-border-base bg-surface shadow-lg py-1.5"
                >
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="doc-izin-camera-btn"
                    onClick={() => {
                      setDispensasiMenuOpen(false);
                      setCameraMode('izin-tidak-masuk');
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-ink hover:bg-surface-subtle flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                    <span>Ambil Gambar</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="doc-izin-pick-file-btn"
                    onClick={() => {
                      setDispensasiMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-ink hover:bg-surface-subtle flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                    <span>Pilih File Gambar</span>
                  </button>
                </div>,
                document.body,
              )
            : null}
        </FormSectionCard>

        <Modal
          open={Boolean(previewItem)}
          onClose={() => setPreviewItem(null)}
          size="lg"
          header={
            <ModalHeader
              title={previewItem ? `Lampiran: ${previewItem.name}` : 'Pratinjau Lampiran'}
              subtitle={
                previewItem
                  ? `${isPdfAttachment(previewItem) ? `Dokumen PDF${previewItem.pageCount ? ` · ${previewItem.pageCount} halaman` : ''}` : 'Gambar'} · ${formatAttachmentFileSize(previewItem.sizeBytes)}`
                  : undefined
              }
              onClose={() => setPreviewItem(null)}
            />
          }
        >
          {previewItem ? (
            isPdfAttachment(previewItem) ? (
              previewBlobUrl ? (
                <iframe
                  src={previewBlobUrl}
                  title={`Pratinjau PDF ${previewItem.name}`}
                  className="w-full h-[65vh] rounded-md border border-border-base bg-surface"
                />
              ) : (
                <p className="text-sm text-ink-secondary">
                  Dokumen PDF siap dilampirkan pada hasil cetak.
                </p>
              )
            ) : (
              <div className="flex items-center justify-center bg-surface-subtle rounded-md border border-border-base p-2">
                <img
                  src={previewItem.dataUrl}
                  alt={previewItem.name}
                  className="max-h-[65vh] w-auto object-contain rounded"
                />
              </div>
            )
          ) : null}
        </Modal>

        <CameraCaptureModal
          open={cameraMode === 'izin-tidak-masuk'}
          onClose={() => setCameraMode(null)}
          onCapture={handleCameraCapture}
          title="Ambil Foto Lampiran Izin"
          subtitle="Arahkan dokumen pendukung (surat keterangan, bukti, dll.) ke dalam bingkai."
          filePrefix="lampiran-izin"
        />

        <AttachmentScanCropModal
          open={
            editorSession?.target === 'izin-tidak-masuk-new' ||
            editorSession?.target === 'izin-tidak-masuk-edit'
          }
          source={editorSession?.source ?? null}
          maxSidePx={MAX_LEAVE_ATTACHMENT_IMAGE_SIDE_PX}
          maxDataUrlLength={1_600_000}
          title="Edit & Scan Lampiran Izin"
          initialName={values.attachmentNote}
          nameLabel="Nama / Keterangan Lampiran"
          namePlaceholder="Contoh: Surat keterangan / bukti pendukung"
          allowEmptyName={true}
          onClose={() => setEditorSession(null)}
          onSave={handleEditorSave}
        />
      </>
    );
  }

  if (category === 'permohonan-cuti') {
    const isIzinTidakMasuk = false;
    const typeCode = (values.typeCode || 'CUTI_TAHUNAN').toUpperCase();
    const paidReason = findPaidLeaveReasonById(values.leaveAbsenceCode);
    const attachments = values.leaveAttachments ?? [];
    const isPaidSpecial = typeCode === 'CUTI_PENTING';

    return (
      <>
        <FormSectionCard
          as="fieldset"
          title="Lampiran Dokumen Cuti (Gambar / PDF)"
        >
          <div className="space-y-4">
            {isPaidSpecial ? (
              <div className="rounded-lg border border-border-base bg-surface-subtle px-3.5 py-2.5 text-xs text-ink-secondary leading-relaxed">
                {paidReason ? (
                  <p>
                    <strong className="font-semibold text-ink">
                      Dokumen pendukung yang dibutuhkan ({paidReason.jpayrollCode ?? paidReason.label}):
                    </strong>{' '}
                    {paidReason.requiredDocument} ({paidReason.entitlementLabel}).
                  </p>
                ) : (
                  <p>
                    <strong className="font-semibold text-ink">
                      Izin yang Dibayar (Izin Khusus):
                    </strong>{' '}
                    Pilih jenis keperluan pada bagian Rincian Permohonan Cuti untuk melihat dokumen wajib yang perlu dilampirkan.
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-ink-secondary leading-relaxed">
                Unggah bukti pendukung (opsional) dalam format gambar (PNG, JPG, WebP) atau dokumen PDF. Seluruh lampiran akan otomatis digabungkan di halaman setelah formulir{' '}
                <span className="font-medium text-ink">
                  {isIzinTidakMasuk ? 'PMPI-HRD-FRM-01-006' : 'PMPI-HRD-FRM-01-001'}
                </span>{' '}
                saat pratinjau, cetak, atau unduh PDF.
              </p>
            )}

            <FormField
              id="doc-attachment-note"
              label="Catatan Lampiran / Dokumen Pendukung"
              optionalText={isPaidSpecial ? 'disarankan' : 'opsional'}
              error={errors.attachmentNote}
            >
              <TextInput
                id="doc-attachment-note"
                value={values.attachmentNote}
                placeholder={
                  paidReason
                    ? `Contoh: ${paidReason.requiredDocument}`
                    : 'Contoh: Surat keterangan dokter / surat nikah / surat keterangan meninggal'
                }
                onChange={(event) => onFieldChange('attachmentNote', event.target.value)}
                hasError={Boolean(errors.attachmentNote)}
              />
            </FormField>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-ink">
                  Unggah Berkas Lampiran{' '}
                  <span className="text-xs font-normal text-ink-muted tabular-nums">
                    ({attachments.length}/{MAX_LEAVE_ATTACHMENTS} berkas)
                  </span>
                </p>
                <input
                  ref={leaveFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  multiple
                  data-testid="doc-leave-attachment-input"
                  onChange={handleLeaveFilesSelect}
                  className="sr-only"
                  aria-label="Unggah gambar atau PDF lampiran cuti"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2.5 items-stretch">
                <button
                  type="button"
                  disabled={processingImage || attachments.length >= MAX_LEAVE_ATTACHMENTS}
                  data-testid="doc-leave-attachment-dropzone"
                  onClick={() => leaveFileInputRef.current?.click()}
                  className="w-full rounded-lg border border-dashed border-border-strong bg-surface-subtle/50 hover:bg-surface-subtle disabled:opacity-60 transition-colors px-4 py-4 flex flex-col items-center justify-center gap-1 text-center cursor-pointer"
                >
                  <Upload className="w-5 h-5 text-ink-secondary" aria-hidden="true" />
                  <span className="text-sm font-medium text-ink">
                    {processingImage
                      ? 'Memproses berkas lampiran...'
                      : 'Pilih File (Gambar / PDF)'}
                  </span>
                  <span className="text-xs text-ink-secondary">
                    PNG, JPG, WebP, dan PDF (maks. 2,5 MB/PDF, hingga {MAX_LEAVE_ATTACHMENTS} berkas)
                  </span>
                </button>
                <button
                  type="button"
                  disabled={processingImage || attachments.length >= MAX_LEAVE_ATTACHMENTS}
                  data-testid="doc-leave-camera-btn"
                  onClick={() => setCameraMode('cuti')}
                  className="sm:w-44 rounded-lg border border-border-base bg-surface hover:bg-brand-soft/40 hover:border-brand disabled:opacity-60 transition-colors px-4 py-4 flex flex-col items-center justify-center gap-1 text-center cursor-pointer"
                >
                  <Camera className="w-5 h-5 text-brand" aria-hidden="true" />
                  <span className="text-sm font-medium text-ink">Ambil Gambar</span>
                  <span className="text-xs text-ink-secondary">Buka kamera langsung</span>
                </button>
              </div>

              {attachments.length > 0 ? (
                <ul className="space-y-2" data-testid="doc-leave-attachment-list">
                  {attachments.map((att, index) => {
                    const isPdf = isPdfAttachment(att);
                    return (
                      <li
                        key={att.id}
                        data-testid={`doc-leave-attachment-item-${index}`}
                        className="rounded-lg border border-border-base bg-surface p-2.5 flex items-center gap-3"
                      >
                        {isPdf ? (
                          <div className="w-12 h-12 rounded-md border border-border-base bg-surface-subtle shrink-0 flex flex-col items-center justify-center text-brand">
                            <FileText className="w-5 h-5" aria-hidden="true" />
                            <span className="text-[9px] font-semibold uppercase tracking-wide">
                              PDF
                            </span>
                          </div>
                        ) : (
                          <div className="w-12 h-12 rounded-md overflow-hidden border border-border-base bg-surface-subtle shrink-0">
                            <img
                              src={att.dataUrl}
                              alt={`Pratinjau ${att.name}`}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          {renamingId === att.id ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                autoFocus
                                maxLength={140}
                                value={renameDraft}
                                data-testid={`doc-leave-attachment-rename-input-${index}`}
                                aria-label="Nama lampiran"
                                onChange={(event) => setRenameDraft(event.target.value)}
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter') {
                                    event.preventDefault();
                                    handleCommitRename(att);
                                  } else if (event.key === 'Escape') {
                                    event.preventDefault();
                                    handleCancelRename();
                                  }
                                }}
                                className="w-full min-w-0 h-8 rounded-md border border-brand bg-surface px-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-focus-ring/40"
                              />
                              <button
                                type="button"
                                data-testid={`doc-leave-attachment-rename-save-${index}`}
                                onClick={() => handleCommitRename(att)}
                                aria-label="Simpan nama lampiran"
                                title="Simpan nama"
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-brand text-white hover:bg-brand-hover transition-colors cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                data-testid={`doc-leave-attachment-rename-cancel-${index}`}
                                onClick={handleCancelRename}
                                aria-label="Batal ubah nama lampiran"
                                title="Batal"
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border-base bg-surface text-ink-muted hover:text-ink transition-colors cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 min-w-0">
                              <p className="text-sm font-medium text-ink truncate">
                                {att.name}
                              </p>
                              <button
                                type="button"
                                data-testid={`doc-leave-attachment-rename-${index}`}
                                onClick={() => handleStartRename(att)}
                                aria-label={`Ubah nama lampiran ${att.name}`}
                                title="Ubah nama lampiran"
                                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-surface-subtle hover:text-ink transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                          <p className="text-xs text-ink-muted tabular-nums">
                            {isPdf
                              ? `Dokumen PDF${att.pageCount ? ` · ${att.pageCount} halaman` : ''}`
                              : 'Gambar'}
                            {' · '}
                            {formatAttachmentFileSize(att.sizeBytes)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {!isPdf ? (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              data-testid={`doc-leave-attachment-edit-${index}`}
                              onClick={() => handleEditLeaveAttachment(att)}
                              title="Crop & Efek Scan"
                            >
                              <Crop className="w-3.5 h-3.5" aria-hidden="true" />
                              <span className="hidden sm:inline">Crop & Scan</span>
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            data-testid={`doc-leave-attachment-preview-${index}`}
                            onClick={() => setPreviewItem(att)}
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">Lihat</span>
                          </Button>
                          <button
                            type="button"
                            data-testid={`doc-leave-attachment-remove-${index}`}
                            onClick={() => handleRemoveLeaveAttachment(att.id)}
                            aria-label={`Hapus lampiran ${att.name}`}
                            title={`Hapus lampiran ${att.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-base bg-surface text-ink-muted hover:bg-danger-soft hover:text-danger hover:border-danger/30 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : null}

              {uploadError ? (
                <p className="text-xs text-danger" role="alert">
                  {uploadError}
                </p>
              ) : null}
            </div>
          </div>
        </FormSectionCard>

        <Modal
          open={Boolean(previewItem)}
          onClose={() => setPreviewItem(null)}
          size="lg"
          header={
            <ModalHeader
              title={previewItem ? `Lampiran: ${previewItem.name}` : 'Pratinjau Lampiran'}
              subtitle={
                previewItem
                  ? `${isPdfAttachment(previewItem) ? `Dokumen PDF${previewItem.pageCount ? ` · ${previewItem.pageCount} halaman` : ''}` : 'Gambar'} · ${formatAttachmentFileSize(previewItem.sizeBytes)}`
                  : undefined
              }
              onClose={() => setPreviewItem(null)}
            />
          }
        >
          {previewItem ? (
            isPdfAttachment(previewItem) ? (
              previewBlobUrl ? (
                <iframe
                  src={previewBlobUrl}
                  title={`Pratinjau PDF ${previewItem.name}`}
                  className="w-full h-[65vh] rounded-md border border-border-base bg-surface"
                />
              ) : (
                <p className="text-sm text-ink-secondary">
                  Dokumen PDF siap dilampirkan pada hasil cetak.
                </p>
              )
            ) : (
              <div className="flex items-center justify-center bg-surface-subtle rounded-md border border-border-base p-2">
                <img
                  src={previewItem.dataUrl}
                  alt={previewItem.name}
                  className="max-h-[65vh] w-auto object-contain rounded"
                />
              </div>
            )
          ) : null}
        </Modal>

        <CameraCaptureModal
          open={cameraMode === 'cuti'}
          onClose={() => setCameraMode(null)}
          onCapture={handleCameraCapture}
          title="Ambil Foto Lampiran Cuti"
          subtitle="Arahkan dokumen pendukung (surat dokter, surat nikah, dll.) ke dalam bingkai."
          filePrefix="lampiran-cuti"
        />

        <AttachmentScanCropModal
          open={
            editorSession?.target === 'cuti-new' || editorSession?.target === 'cuti-edit'
          }
          source={editorSession?.source ?? null}
          maxSidePx={MAX_LEAVE_ATTACHMENT_IMAGE_SIDE_PX}
          maxDataUrlLength={1_600_000}
          title={
            editorSession?.queueIndex && editorSession?.queueTotal
              ? `Edit & Scan Lampiran Cuti (${editorSession.queueIndex}/${editorSession.queueTotal})`
              : 'Edit & Scan Lampiran Cuti'
          }
          onClose={advanceEditorQueue}
          onSave={handleEditorSave}
        />
      </>
    );
  }

  if (
    category === 'surat-umum' ||
    category === 'internal-memo' ||
    category === 'surat-pemberitahuan'
  ) {
    return (
      <FormSectionCard as="fieldset" title="Lampiran">
        <FormField
          id="doc-attachment-label"
          label="Lampiran"
          optionalText="Opsional"
          helperText={
            category === 'internal-memo'
              ? 'Kosongkan jika tidak ada lampiran.'
              : 'Contoh: 1 (Satu) Berkas atau tanda hubung (-).'
          }
          error={errors.attachmentLabel}
        >
          <TextInput
            id="doc-attachment-label"
            value={values.attachmentLabel}
            onChange={(event) => onFieldChange('attachmentLabel', event.target.value)}
            hasError={Boolean(errors.attachmentLabel)}
            placeholder={
              category === 'internal-memo' ? 'Contoh: 1 (Satu) Berkas' : '-'
            }
          />
        </FormField>
      </FormSectionCard>
    );
  }

  if (category === 'pengajuan-tali-asih') {
    const toggleAttachedDoc = (code: string, checked: boolean) => {
      const current = new Set(values.attachedDocs);
      if (checked) {
        current.add(code);
      } else {
        current.delete(code);
      }
      onFieldChange('attachedDocs', Array.from(current));
    };

    return (
      <FormSectionCard as="fieldset" title="Lampiran">
        <FormField
          id="doc-attachment-note"
          label="Catatan Dokumen Pendukung"
          optionalText="disarankan"
          error={errors.attachmentNote}
        >
          <TextInput
            id="doc-attachment-note"
            value={values.attachmentNote}
            onChange={(event) => onFieldChange('attachmentNote', event.target.value)}
            hasError={Boolean(errors.attachmentNote)}
          />
        </FormField>

        <div className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xs font-medium text-ink-secondary">
              Fotokopi Lampiran yang Disertakan
            </p>
            <span className="text-xs text-ink-muted">Dicentang pada formulir PDF</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {TALI_ASIH_ATTACHMENT_OPTIONS.map((opt) => {
              const inputId = `doc-tali-asih-doc-${opt.code}`;
              const checked = values.attachedDocs.includes(opt.code);
              return (
                <label
                  key={opt.code}
                  htmlFor={inputId}
                  className="inline-flex items-center gap-2.5 min-h-[44px] px-3 rounded-lg border border-border-base bg-surface text-sm text-ink cursor-pointer hover:bg-surface-subtle transition-colors duration-150"
                >
                  <input
                    id={inputId}
                    type="checkbox"
                    checked={checked}
                    onChange={(event) => toggleAttachedDoc(opt.code, event.target.checked)}
                    className="w-4 h-4 rounded border-border-strong accent-brand cursor-pointer"
                  />
                  <span className="font-medium">{opt.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      </FormSectionCard>
    );
  }

  if (category === 'notulensi') {
    return (
      <FormSectionCard as="fieldset" title="Lampiran">
        <FormField
          id="doc-notulensi-attachment"
          label="Lampiran / Referensi Bukti Pendukung"
          optionalText="opsional"
          error={errors.attachmentNote}
        >
          <TextArea
            id="doc-notulensi-attachment"
            name="attachmentNote"
            minLines={1}
            maxLines={4}
            value={values.attachmentNote}
            placeholder="Contoh: Foto dokumentasi ruang rapat, rekap absensi, tangkapan layar CCTV, atau salinan surat terkait."
            onChange={(event) => onFieldChange('attachmentNote', event.target.value)}
          />
        </FormField>
      </FormSectionCard>
    );
  }

  if (category === 'daily-report') {
    return (
      <FormSectionCard as="fieldset" title="Lampiran">
        <FormField
          id="doc-daily-report-attachment"
          label="Daftar Lampiran / Bukti Pendukung"
          optionalText="opsional"
          error={errors.attachmentNote}
        >
          <TextArea
            id="doc-daily-report-attachment"
            name="attachmentNote"
            minLines={1}
            maxLines={4}
            value={values.attachmentNote}
            placeholder="Contoh: Export presensi harian, scan surat dokter, lembar Checklist Daily terlampir."
            onChange={(event) => onFieldChange('attachmentNote', event.target.value)}
          />
        </FormField>
      </FormSectionCard>
    );
  }

  if (category === 'surat-teguran') {
    const isLateTemplate = (values.teguranTemplate ?? 'UMUM') === 'KETERLAMBATAN';
    return (
      <FormSectionCard as="fieldset" title="Lampiran">
        <label
          htmlFor="doc-teguran-include-attachment"
          className="flex items-start gap-2.5 cursor-pointer"
        >
          <input
            id="doc-teguran-include-attachment"
            type="checkbox"
            checked={values.teguranIncludeAttachment}
            onChange={(event) =>
              onFieldChange('teguranIncludeAttachment', event.target.checked)
            }
            className="mt-0.5 h-4 w-4 rounded border-border-strong text-brand focus:ring-brand"
          />
          <span className="text-xs text-ink-secondary leading-relaxed">
            <strong className="font-semibold text-ink">
              Sertakan Lampiran Rincian Kejadian (Halaman 2 PDF)
            </strong>{' '}
            — Halaman 1 menampilkan ringkasan pokok teguran, sedangkan seluruh{' '}
            {isLateTemplate
              ? 'tabel tanggal & rincian jam keterlambatan'
              : 'tabel tanggal & keterangan'}{' '}
            dicetak resmi pada Halaman Lampiran.
          </span>
        </label>
      </FormSectionCard>
    );
  }

  if (category === 'dispensasi-karyawan') {
    const hasImage = Boolean(values.attachmentImageDataUrl.trim());
    const hasError = Boolean(uploadError || errors.attachmentImageDataUrl);
    const toggleDispensasiMenu = () => {
      if (dispensasiMenuOpen) {
        setDispensasiMenuOpen(false);
        return;
      }
      const btn = dispensasiMenuBtnRef.current;
      if (btn) {
        const rect = btn.getBoundingClientRect();
        setDispensasiMenuPos({
          top: rect.bottom + 6,
          right: Math.max(12, window.innerWidth - rect.right),
        });
      }
      setDispensasiMenuOpen(true);
    };

    return (
      <FormSectionCard
        as="fieldset"
        title="Lampiran Bukti"
        inlineHeader
        headerOnly={!hasImage && !hasError}
        headerExtra={
          <button
            ref={dispensasiMenuBtnRef}
            type="button"
            disabled={processingImage}
            aria-haspopup="menu"
            aria-expanded={dispensasiMenuOpen}
            data-testid="doc-dispensasi-upload-menu-btn"
            onClick={toggleDispensasiMenu}
            className={getButtonClasses('secondary', 'sm')}
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Unggah</span>
          </button>
        }
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          data-testid="doc-dispensasi-attachment-input"
          onChange={handleDispensasiImageSelect}
          className="sr-only"
          aria-label="Unggah gambar lampiran dispensasi"
        />

        {hasImage ? (
          <div className="space-y-1">
            <div className="flex flex-col sm:flex-row sm:items-stretch gap-3.5">
              <button
                type="button"
                disabled={processingImage}
                data-testid="doc-dispensasi-attachment-edit"
                onClick={handleEditDispensasiImage}
                title="Klik gambar untuk edit atau scan"
                aria-label="Edit gambar lampiran dispensasi"
                className="group relative h-28 w-full sm:h-auto sm:w-24 sm:self-stretch sm:min-h-0 rounded-lg overflow-hidden border border-border-base bg-surface-subtle shrink-0 hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring transition-colors cursor-pointer"
              >
                <img
                  src={values.attachmentImageDataUrl}
                  alt="Pratinjau gambar lampiran dispensasi"
                  className="absolute inset-0 w-full h-full object-contain"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/35 transition-colors flex items-center justify-center"
                >
                  <span className="opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1 rounded-md bg-surface/95 px-2 py-0.5 text-[11px] font-medium text-ink shadow-sm">
                    <Pencil className="w-3 h-3 text-brand" />
                    Edit
                  </span>
                </span>
              </button>

              <div className="flex-1 min-w-0 flex flex-col justify-between">
                <label
                  htmlFor="doc-attachment-note"
                  className="block text-sm font-medium text-ink leading-5 mb-1.5"
                >
                  Keterangan Lampiran{' '}
                  <span className="text-xs font-normal text-ink-muted">(opsional)</span>
                </label>
                <div className="flex items-center gap-2">
                  <TextInput
                    id="doc-attachment-note"
                    data-testid="doc-dispensasi-attachment-note"
                    value={values.attachmentNote}
                    placeholder="Contoh: Screenshot absensi fingerprint / foto kendala di jalan"
                    onChange={(event) => onFieldChange('attachmentNote', event.target.value)}
                    hasError={Boolean(errors.attachmentNote)}
                    className="flex-1 min-w-0 min-h-[44px]"
                  />
                  <button
                    type="button"
                    data-testid="doc-dispensasi-attachment-remove"
                    onClick={handleRemoveDispensasiImage}
                    aria-label="Hapus gambar lampiran"
                    title="Hapus gambar lampiran"
                    className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border border-border-base bg-surface text-ink-muted hover:bg-danger-soft hover:text-danger hover:border-danger/30 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
            {errors.attachmentNote ? (
              <p className="text-xs text-danger sm:pl-[110px]">{errors.attachmentNote}</p>
            ) : null}
          </div>
        ) : null}

        {hasError ? (
          <p className="text-xs text-danger" role="alert">
            {uploadError || errors.attachmentImageDataUrl}
          </p>
        ) : null}

        {dispensasiMenuOpen && dispensasiMenuPos
          ? createPortal(
              <div
                ref={dispensasiMenuRef}
                role="menu"
                aria-label="Pilihan unggah gambar lampiran"
                data-testid="doc-dispensasi-upload-menu"
                style={{
                  position: 'fixed',
                  top: dispensasiMenuPos.top,
                  right: dispensasiMenuPos.right,
                }}
                className="z-50 w-56 rounded-lg border border-border-base bg-surface shadow-lg py-1.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  data-testid="doc-dispensasi-camera-btn"
                  onClick={() => {
                    setDispensasiMenuOpen(false);
                    setCameraMode('dispensasi');
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-ink hover:bg-surface-subtle flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                  <span>Ambil Gambar</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="doc-dispensasi-pick-file-btn"
                  onClick={() => {
                    setDispensasiMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-ink hover:bg-surface-subtle flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                  <span>Pilih File Gambar</span>
                </button>
              </div>,
              document.body,
            )
          : null}

        <CameraCaptureModal
          open={cameraMode === 'dispensasi'}
          onClose={() => setCameraMode(null)}
          onCapture={handleCameraCapture}
          title="Ambil Foto Bukti Dispensasi"
          subtitle="Arahkan bukti kehadiran atau keterangan pendukung ke dalam bingkai."
          filePrefix="lampiran-dispensasi"
        />

        <AttachmentScanCropModal
          open={editorSession?.target === 'dispensasi'}
          source={editorSession?.source ?? null}
          maxSidePx={1000}
          maxDataUrlLength={MAX_ATTACHMENT_IMAGE_DATA_URL_LENGTH}
          title="Edit & Scan Bukti Dispensasi"
          initialName={values.attachmentNote}
          nameLabel="Nama / Keterangan Lampiran"
          namePlaceholder="Contoh: Bukti absensi fingerprint / surat dokter"
          allowEmptyName={true}
          onClose={() => setEditorSession(null)}
          onSave={handleEditorSave}
        />
      </FormSectionCard>
    );
  }

  // izin-sakit, izin-tidak-masuk-kerja
  return (
    <FormSectionCard as="fieldset" title="Lampiran">
      <FormField
        id="doc-attachment-note"
        label="Catatan Lampiran / Dokumen Pendukung"
        optionalText={
          selectedSubtype?.requiresAttachment ? 'disarankan' : 'opsional'
        }
        error={errors.attachmentNote}
      >
        <TextInput
          id="doc-attachment-note"
          value={values.attachmentNote}
          onChange={(event) => onFieldChange('attachmentNote', event.target.value)}
          hasError={Boolean(errors.attachmentNote)}
        />
      </FormField>
    </FormSectionCard>
  );
}
