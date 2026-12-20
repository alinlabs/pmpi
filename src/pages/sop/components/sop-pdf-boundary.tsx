import { Download, ExternalLink, FileText } from 'lucide-react';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Button, getButtonClasses } from '../../../components/button';
import type { SopAsset } from '../../../data/schemas/sop-document-schema';
import { isSafeSameOriginPdfPath } from '../../../features/sop/sop-service';
import { PdfHeaderControls } from '../../../pdf-generator/header-controls';
import { usePrintLoadingOverlay } from '../../../pdf-generator/print-loading-context';
import type { ExternalPdfSource } from '../../../pdf-generator/types';
import {
  PdfDocumentViewer,
  type PdfDocumentViewerHandle,
  type PdfZoomPreset,
} from '../../../pdf-generator/view';

export interface SopPdfBoundaryProps {
  asset: SopAsset | null;
  documentTitle: string;
}

export function SopPdfBoundary({ asset, documentTitle }: SopPdfBoundaryProps) {
  const [showEmbeddedPdf, setShowEmbeddedPdf] = useState(false);
  const [zoom, setZoom] = useState<PdfZoomPreset>(1);
  const [pdfReady, setPdfReady] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [exportingJpg, setExportingJpg] = useState(false);
  const pdfViewerRef = useRef<PdfDocumentViewerHandle | null>(null);

  usePrintLoadingOverlay(printing, 'Menyiapkan dokumen cetak...');

  const handlePrint = useCallback(async () => {
    setPrinting(true);
    try {
      await pdfViewerRef.current?.print();
    } finally {
      setPrinting(false);
    }
  }, []);

  const handleDownload = useCallback(() => {
    pdfViewerRef.current?.download();
  }, []);

  const handleDownloadJpg = useCallback(async () => {
    setExportingJpg(true);
    try {
      await pdfViewerRef.current?.downloadJpg();
    } finally {
      setExportingJpg(false);
    }
  }, []);

  const externalSource = useMemo<ExternalPdfSource | null>(() => {
    if (!asset || !isSafeSameOriginPdfPath(asset.path)) return null;
    return {
      kind: 'external-pdf',
      url: asset.path,
      title: documentTitle,
      fetchOptions: {
        expectedMimePrefixes: ['application/pdf'],
        verifyPdfSignature: true,
      },
    };
  }, [asset, documentTitle]);

  if (!asset) {
    return (
      <section
        aria-label="Lampiran berkas PDF"
        className="screen-only mt-6 bg-surface border border-border-base rounded-lg px-5 py-4"
      >
        <h2 className="text-sm font-semibold text-ink">Berkas PDF Resmi Lampiran</h2>
        <p className="mt-1 text-sm text-ink-secondary leading-relaxed">
          Belum ada berkas PDF resmi terlampir dari arsip dokumen. Gunakan tombol{' '}
          <span className="font-medium text-ink">Unduh &rarr; Print</span> di atas untuk
          membuka pratinjau cetak sekaligus mengunduh versi PDF A4 dari dokumen ini.
        </p>
      </section>
    );
  }

  if (!externalSource) {
    return (
      <section
        role="alert"
        aria-label="Lampiran berkas PDF tidak valid"
        className="screen-only mt-6 bg-surface border border-border-base rounded-lg px-5 py-4"
      >
        <h2 className="text-sm font-semibold text-danger">Berkas PDF tidak dapat dibuka</h2>
        <p className="mt-1 text-sm text-ink-secondary leading-relaxed">
          Sumber berkas dokumen tidak berada pada alamat internal yang diizinkan. Hubungi pengelola
          dokumen perusahaan.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Lampiran berkas PDF"
      className="mt-6 space-y-4"
    >
      <div className="screen-only bg-surface border border-border-base rounded-lg px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">Berkas PDF Resmi</h2>
          <p className="mt-1 text-sm text-ink-secondary leading-relaxed">
            Buka, pratinjau langsung, atau unduh berkas PDF resmi berikut untuk melihat dokumen
            sumber.
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setPdfReady(false);
              setShowEmbeddedPdf((prev) => !prev);
            }}
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            <span>{showEmbeddedPdf ? 'Tutup Pratinjau PDF' : 'Pratinjau Berkas PDF'}</span>
          </Button>
          <a
            href={asset.path}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Buka berkas PDF asli untuk ${documentTitle}`}
            className={getButtonClasses('secondary', 'sm')}
          >
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
            <span>Buka Tab Baru</span>
          </a>
          {showEmbeddedPdf ? (
            <PdfHeaderControls
              zoom={zoom}
              onZoomChange={setZoom}
              ready={pdfReady}
              printing={printing}
              exportingJpg={exportingJpg}
              onPrint={() => void handlePrint()}
              onDownload={handleDownload}
              onDownloadJpg={() => void handleDownloadJpg()}
            />
          ) : (
            <a
              href={asset.path}
              download
              aria-label={`Unduh berkas PDF asli untuk ${documentTitle}`}
              className={getButtonClasses('tertiary', 'sm')}
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Unduh PDF</span>
            </a>
          )}
        </div>
      </div>

      {showEmbeddedPdf ? (
        <PdfDocumentViewer
          ref={pdfViewerRef}
          source={externalSource}
          zoom={zoom}
          onPdfReady={() => setPdfReady(true)}
        />
      ) : null}
    </section>
  );
}
