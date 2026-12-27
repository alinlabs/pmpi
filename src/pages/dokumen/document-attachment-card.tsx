import { ImagePlus, Trash2, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { Button } from '../../components/button';
import { FormField, TextArea, TextInput } from '../../components/form-field';
import { FormSectionCard } from '../../components/form-section-card';
import type {
  SubmissionCategory,
  SubmissionSubtype,
} from '../../data/schemas/submission-type-schema';
import { processDispensasiAttachmentFile } from '../../features/documents/dispensasi-attachment-helpers';
import { TALI_ASIH_ATTACHMENT_OPTIONS } from '../../features/documents/umum-form-helpers';
import type { DocumentFieldErrors, DocumentFormValues } from './document-form-helpers';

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
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [processingImage, setProcessingImage] = useState(false);

  if (!hasDocumentAttachmentSection(category, isIzinSakitHrOnly)) {
    return null;
  }

  const handleDispensasiImageSelect = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploadError(null);
    setProcessingImage(true);
    try {
      const processed = await processDispensasiAttachmentFile(file);
      onFieldChange('attachmentImageDataUrl', processed.dataUrl);
      onFieldChange('attachmentImageWidth', processed.width);
      onFieldChange('attachmentImageHeight', processed.height);
      onFieldChange('attachmentImageCropped', processed.cropped);
    } catch (error) {
      setUploadError(
        error instanceof Error
          ? error.message
          : 'Gagal memproses gambar lampiran.',
      );
    } finally {
      setProcessingImage(false);
    }
  };

  const handleRemoveDispensasiImage = () => {
    setUploadError(null);
    onFieldChange('attachmentImageDataUrl', '');
    onFieldChange('attachmentImageWidth', 0);
    onFieldChange('attachmentImageHeight', 0);
    onFieldChange('attachmentImageCropped', false);
  };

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
    return (
      <FormSectionCard as="fieldset" title="Lampiran">
        <div className="space-y-4">
          <FormField
            id="doc-attachment-note"
            label="Keterangan Lampiran"
            optionalText="opsional"
            helperText="Tampil rata tengah vertikal di sebelah kiri gambar pada halaman yang sama."
            error={errors.attachmentNote}
          >
            <TextInput
              id="doc-attachment-note"
              data-testid="doc-dispensasi-attachment-note"
              value={values.attachmentNote}
              placeholder="Contoh: Screenshot absensi fingerprint / foto kendala di jalan"
              onChange={(event) => onFieldChange('attachmentNote', event.target.value)}
              hasError={Boolean(errors.attachmentNote)}
            />
          </FormField>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-ink">
                Gambar Lampiran{' '}
                <span className="text-xs font-normal text-ink-muted">(opsional)</span>
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                data-testid="doc-dispensasi-attachment-input"
                onChange={handleDispensasiImageSelect}
                className="sr-only"
                aria-label="Unggah gambar lampiran dispensasi"
              />
            </div>

            {hasImage ? (
              <div className="rounded-lg border border-border-base bg-surface-subtle/60 p-3 flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="w-full sm:w-44 aspect-[4/3] rounded-md overflow-hidden border border-border-base bg-surface shrink-0 flex items-center justify-center">
                  <img
                    src={values.attachmentImageDataUrl}
                    alt="Pratinjau gambar lampiran dispensasi"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-2">
                  <p className="text-sm font-medium text-ink">
                    Lampiran siap dicetak di sudut kanan halaman yang sama
                  </p>
                  {values.attachmentImageCropped ? (
                    <p className="text-xs text-ink-secondary">
                      Gambar terlalu tinggi sehingga dipotong proporsional otomatis agar tetap muat 1 halaman A4.
                    </p>
                  ) : (
                    <p className="text-xs text-ink-secondary">
                      Garis putus-putus dan teks Lampiran otomatis ditampilkan pada dokumen PDF.
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={processingImage}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      Ganti Gambar
                    </Button>
                    <Button
                      type="button"
                      variant="tertiary"
                      size="sm"
                      data-testid="doc-dispensasi-attachment-remove"
                      onClick={handleRemoveDispensasiImage}
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Hapus
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={processingImage}
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-lg border border-dashed border-border-strong bg-surface-subtle/50 hover:bg-surface-subtle transition-colors px-4 py-5 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer"
              >
                <ImagePlus className="w-5 h-5 text-ink-secondary" aria-hidden="true" />
                <span className="text-sm font-medium text-ink">
                  {processingImage ? 'Memproses gambar...' : 'Unggah gambar bukti lampiran'}
                </span>
                <span className="text-xs text-ink-secondary">
                  PNG, JPG, atau WebP · Jika tidak diisi, garis putus-putus dan area lampiran tidak ditampilkan
                </span>
              </button>
            )}

            {uploadError || errors.attachmentImageDataUrl ? (
              <p className="text-xs text-danger">
                {uploadError || errors.attachmentImageDataUrl}
              </p>
            ) : null}
          </div>
        </div>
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
