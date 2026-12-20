import { Printer } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { Button, LinkButton } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { ErrorState } from '../../components/error-state';
import { LoadingState } from '../../components/loading-state';
import { COMPANY_NAME } from '../../components/navigation-items';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';
import type { SopDocument } from '../../data/schemas/sop-document-schema';
import { jobDeskService } from '../../features/job-desk/job-desk-service';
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
  const pdfViewerRef = useRef<PdfDocumentViewerHandle | null>(null);
  const [doc, setDoc] = useState<SopDocument | null>(null);
  const [redirectTo, setRedirectTo] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [pdfReady, setPdfReady] = useState(false);
  const [zoom, setZoom] = useState<PdfZoomPreset>(1);
  const [printing, setPrinting] = useState(false);
  const [exportingJpg, setExportingJpg] = useState(false);
  const [pendingPrint, setPendingPrint] = useState(false);

  usePrintLoadingOverlay(printing || pendingPrint, 'Menyiapkan dokumen cetak...');

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setErrorMessage(null);
      setRedirectTo(null);
      setShowPdfPreview(false);
      setPdfReady(false);
      setPendingPrint(false);
      try {
        if (!slug) {
          setDoc(null);
          return;
        }
        const result = await sopService.getDocumentBySlug(slug);
        if (!active) return;

        if (result && result.scope === 'department') {
          const deptTarget = await jobDeskService.resolveSopRedirectPath(result.slug);
          if (!active) return;
          if (deptTarget) {
            setRedirectTo(deptTarget);
            return;
          }
        }

        setDoc(result);
      } catch {
        if (!active) return;
        setErrorMessage('Detail dokumen Aturan Umum tidak dapat dimuat saat ini.');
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

  const handlePrint = useCallback(async () => {
    if (!showPdfPreview) {
      setPrinting(true);
      setPendingPrint(true);
      setPdfReady(false);
      setShowPdfPreview(true);
      return;
    }

    setPrinting(true);
    try {
      await pdfViewerRef.current?.print();
    } finally {
      setPrinting(false);
    }
  }, [showPdfPreview]);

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

  const handleRenderComplete = useCallback(() => {
    if (!pendingPrint) return;
    setPendingPrint(false);
    void (async () => {
      try {
        await pdfViewerRef.current?.print();
      } finally {
        setPrinting(false);
      }
    })();
  }, [pendingPrint]);

  const headerConfig = useMemo(() => {
    if (loading) {
      return {
        title: 'Memuat Aturan Umum',
        backTo: '/aturan-umum',
        backLabel: 'Kembali ke Aturan Umum',
      };
    }

    if (errorMessage) {
      return {
        title: 'Detail Aturan Umum',
        backTo: '/aturan-umum',
        backLabel: 'Kembali ke Aturan Umum',
      };
    }

    if (!doc) {
      return {
        title: 'Dokumen Aturan Umum tidak ditemukan',
        backTo: '/aturan-umum',
        backLabel: 'Kembali ke Aturan Umum',
      };
    }

    return {
      title: doc.title,
      backTo: '/aturan-umum',
      backLabel: 'Kembali ke Aturan Umum',
      actions: showPdfPreview ? (
        <>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setPendingPrint(false);
              setPdfReady(false);
              setShowPdfPreview(false);
            }}
          >
            Tutup Pratinjau
          </Button>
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
        </>
      ) : (
        <Button
          variant="primary"
          size="sm"
          onClick={() => void handlePrint()}
          loading={printing}
        >
          <Printer className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Cetak / Simpan sebagai PDF</span>
          <span className="sm:hidden">Cetak PDF</span>
        </Button>
      ),
    };
  }, [
    loading,
    errorMessage,
    doc,
    showPdfPreview,
    pdfReady,
    zoom,
    handlePrint,
    handleDownload,
    handleDownloadJpg,
    printing,
    exportingJpg,
  ]);

  usePageHeader(headerConfig);

  if (redirectTo) {
    return <Navigate to={redirectTo} replace />;
  }

  if (loading) {
    return (
      <PageContainer>
        <LoadingState label="Memuat isi dokumen Aturan Umum..." rows={5} />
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
              Kembali ke Aturan Umum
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
          description="Periksa kembali tautan yang dibuka atau pilih dokumen lain dari daftar Aturan Umum."
          action={
            <LinkButton to="/aturan-umum" variant="primary">
              Buka Aturan Umum
            </LinkButton>
          }
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer className={showPdfPreview ? 'print:py-0' : ''}>
      {showPdfPreview ? (
        <PdfDocumentViewer
          ref={pdfViewerRef}
          source={pdfPayload}
          zoom={zoom}
          onPdfReady={() => setPdfReady(true)}
          onRenderComplete={handleRenderComplete}
        />
      ) : (
        <>
          <SopHtmlViewer document={doc} />
          <SopPdfBoundary asset={doc.asset} documentTitle={doc.title} />
        </>
      )}
    </PageContainer>
  );
}
