import { Printer } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { LinkButton } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { ErrorState } from '../../components/error-state';
import { LoadingState } from '../../components/loading-state';
import { COMPANY_NAME } from '../../components/navigation-items';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';
import type { SopDocument } from '../../data/schemas/sop-document-schema';
import { sopService } from '../../features/sop/sop-service';
import { PdfHeaderControls } from '../../pdf-generator/header-controls';
import { usePrintLoadingOverlay } from '../../pdf-generator/print-loading-context';
import type { SopDocumentPdfPayload } from '../../pdf-generator/types';
import {
  PdfDocumentViewer,
  type PdfDocumentViewerHandle,
  type PdfZoomPreset,
} from '../../pdf-generator/view';
import { SopHtmlViewer } from './components/sop-html-viewer';
import { SopPdfBoundary } from './components/sop-pdf-boundary';

export function SopDetailPage() {
  const { slug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const pdfViewerRef = useRef<PdfDocumentViewerHandle | null>(null);
  const [doc, setDoc] = useState<SopDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pdfReady, setPdfReady] = useState(false);
  const [zoom, setZoom] = useState<PdfZoomPreset>(1);
  const [printing, setPrinting] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [exportingJpg, setExportingJpg] = useState(false);

  const showPdfPreview = searchParams.get('preview') === 'pdf';

  usePrintLoadingOverlay(printing, 'Menyiapkan dokumen cetak...');

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setErrorMessage(null);
      setPdfReady(false);
      try {
        if (!slug) {
          setDoc(null);
          return;
        }
        const result = await sopService.getDocumentBySlug(slug);
        if (!active) return;

        setDoc(result);
      } catch {
        if (!active) return;
        setErrorMessage('Detail dokumen SOP & Umum tidak dapat dimuat saat ini.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [slug]);

  const pdfPayload = useMemo<SopDocumentPdfPayload | null>(() => {
    if (!doc) return null;
    return {
      kind: 'sop-document',
      document: doc,
      companyName: COMPANY_NAME,
    };
  }, [doc]);

  const handleOpenPreview = useCallback(() => {
    setPdfReady(false);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('preview', 'pdf');
    setSearchParams(nextParams, { replace: false });
    if (typeof document !== 'undefined') {
      document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [searchParams, setSearchParams]);

  const handleClosePreview = useCallback(() => {
    setPdfReady(false);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('preview');
    setSearchParams(nextParams, { replace: true });
    if (typeof document !== 'undefined') {
      document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [searchParams, setSearchParams]);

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

  const handleDownloadDocx = useCallback(async () => {
    setExportingDocx(true);
    try {
      await pdfViewerRef.current?.downloadDocx();
    } finally {
      setExportingDocx(false);
    }
  }, []);

  const handleDownloadJpg = useCallback(async () => {
    setExportingJpg(true);
    try {
      await pdfViewerRef.current?.downloadJpg();
    } finally {
      setExportingJpg(false);
    }
  }, []);

  const headerConfig = useMemo(() => {
    if (loading) {
      return {
        title: 'Memuat SOP & Umum',
        backTo: '/aturan-umum',
        backLabel: 'Kembali ke SOP & Umum',
      };
    }

    if (errorMessage) {
      return {
        title: 'Detail SOP & Umum',
        backTo: '/aturan-umum',
        backLabel: 'Kembali ke SOP & Umum',
      };
    }

    if (!doc) {
      return {
        title: 'Dokumen SOP & Umum tidak ditemukan',
        backTo: '/aturan-umum',
        backLabel: 'Kembali ke SOP & Umum',
      };
    }

    if (showPdfPreview) {
      return {
        title: `Pratinjau ${doc.title}`,
        mobileDescription: doc.title,
        backTo: `/aturan-umum/${doc.slug}`,
        backLabel: 'Kembali ke detail SOP & Umum',
        onBack: handleClosePreview,
        actions: (
          <PdfHeaderControls
            zoom={zoom}
            onZoomChange={setZoom}
            ready={pdfReady}
            printing={printing}
            exportingDocx={exportingDocx}
            exportingJpg={exportingJpg}
            onPrint={() => void handlePrint()}
            onDownload={handleDownload}
            onDownloadDocx={() => void handleDownloadDocx()}
            onDownloadJpg={() => void handleDownloadJpg()}
          />
        ),
      };
    }

    return {
      title: doc.title,
      backTo: '/aturan-umum',
      backLabel: 'Kembali ke SOP & Umum',
      actions: (
        <button
          type="button"
          data-testid="aturan-header-print-preview"
          aria-label="Lihat pratinjau dokumen SOP & Umum"
          title="Lihat pratinjau PDF / Cetak"
          onClick={handleOpenPreview}
          className="w-9 h-9 inline-flex items-center justify-center rounded-lg border bg-surface border-border-base text-ink-secondary hover:text-ink hover:bg-surface-subtle hover:border-border-strong transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <Printer className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      ),
    };
  }, [
    loading,
    errorMessage,
    doc,
    showPdfPreview,
    pdfReady,
    zoom,
    handleOpenPreview,
    handleClosePreview,
    handlePrint,
    handleDownload,
    handleDownloadDocx,
    handleDownloadJpg,
    printing,
    exportingDocx,
    exportingJpg,
  ]);

  usePageHeader(headerConfig);

  if (loading) {
    return (
      <PageContainer>
        <LoadingState label="Memuat isi dokumen SOP & Umum..." rows={5} />
      </PageContainer>
    );
  }

  if (errorMessage) {
    return (
      <PageContainer>
        <ErrorState
          title="Gagal memuat dokumen"
          description={errorMessage}
          action={
            <LinkButton to="/aturan-umum" variant="secondary">
              Kembali ke SOP &amp; Umum
            </LinkButton>
          }
        />
      </PageContainer>
    );
  }

  if (!doc || !pdfPayload) {
    return (
      <PageContainer>
        <EmptyState
          title="Data tidak tersedia"
          description="Periksa kembali tautan yang dibuka atau pilih dokumen lain dari daftar SOP & Umum."
          action={
            <LinkButton to="/aturan-umum" variant="primary">
              Buka SOP &amp; Umum
            </LinkButton>
          }
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer className={showPdfPreview ? 'print:py-0' : ''}>
      {showPdfPreview ? (
        <div data-testid="aturan-pdf-preview" className="pb-12">
          <PdfDocumentViewer
            ref={pdfViewerRef}
            source={pdfPayload}
            zoom={zoom}
            onPdfReady={() => setPdfReady(true)}
          />
        </div>
      ) : (
        <>
          <SopHtmlViewer document={doc} />
          <SopPdfBoundary asset={doc.asset} documentTitle={doc.title} />
        </>
      )}
    </PageContainer>
  );
}
