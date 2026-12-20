import { Printer } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { Button, LinkButton } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { ErrorState } from '../../components/error-state';
import { LoadingState } from '../../components/loading-state';
import { COMPANY_NAME } from '../../components/navigation-items';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';
import {
  jobDeskService,
  type DepartmentSopDetailResult,
} from '../../features/job-desk/job-desk-service';
import { PdfHeaderControls } from '../../pdf-generator/header-controls';
import { usePrintLoadingOverlay } from '../../pdf-generator/print-loading-context';
import type { SopDocumentPdfPayload } from '../../pdf-generator/types';
import {
  PdfDocumentViewer,
  type PdfDocumentViewerHandle,
  type PdfZoomPreset,
} from '../../pdf-generator/view';
import { SopHtmlViewer } from '../sop/components/sop-html-viewer';
import { SopPdfBoundary } from '../sop/components/sop-pdf-boundary';

export function DepartmentSopDetailPage() {
  const { deptSlug, slug } = useParams();
  const pdfViewerRef = useRef<PdfDocumentViewerHandle | null>(null);
  const [result, setResult] = useState<DepartmentSopDetailResult | null>(null);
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
      setShowPdfPreview(false);
      setPdfReady(false);
      setPendingPrint(false);
      try {
        if (!deptSlug || !slug) {
          setResult(null);
          return;
        }
        const loaded = await jobDeskService.getDepartmentSopDetail(deptSlug, slug);
        if (!active) return;
        setResult(loaded);
      } catch {
        if (!active) return;
        setErrorMessage('Detail SOP departemen tidak dapat dimuat saat ini.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [deptSlug, slug]);

  const pdfPayload = useMemo<SopDocumentPdfPayload | null>(() => {
    if (!result) return null;
    return {
      kind: 'sop-document',
      document: result.document,
      companyName: COMPANY_NAME,
    };
  }, [result]);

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

  const fallbackBackTo = deptSlug ? `/jobdesk/${deptSlug}?tab=sop` : '/jobdesk';

  const headerConfig = useMemo(() => {
    if (loading) {
      return {
        title: 'Memuat SOP Departemen',
        backTo: fallbackBackTo,
        backLabel: 'Kembali ke SOP Departemen',
      };
    }

    if (errorMessage) {
      return {
        title: 'Detail SOP Departemen',
        backTo: fallbackBackTo,
        backLabel: 'Kembali ke SOP Departemen',
      };
    }

    if (!result) {
      return {
        title: 'SOP departemen tidak ditemukan',
        backTo: fallbackBackTo,
        backLabel: 'Kembali ke SOP Departemen',
      };
    }

    return {
      title: result.document.title,
      backTo: `/jobdesk/${result.department.slug}?tab=sop`,
      backLabel: `Kembali ke SOP ${result.department.name}`,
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
    result,
    fallbackBackTo,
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

  if (loading) {
    return (
      <PageContainer>
        <LoadingState label="Memuat isi SOP departemen..." rows={5} />
      </PageContainer>
    );
  }

  if (errorMessage) {
    return (
      <PageContainer>
        <ErrorState
          title="Gagal memuat SOP departemen"
          description={errorMessage}
          action={
            <LinkButton to={fallbackBackTo} variant="secondary">
              Kembali ke SOP Departemen
            </LinkButton>
          }
        />
      </PageContainer>
    );
  }

  if (!result || !pdfPayload) {
    return (
      <PageContainer>
        <EmptyState
          title="Data SOP tidak tersedia"
          description="Periksa kembali tautan yang dibuka atau pilih dokumen SOP dari halaman departemen."
          action={
            <LinkButton to={fallbackBackTo} variant="primary">
              Kembali ke Departemen
            </LinkButton>
          }
        />
      </PageContainer>
    );
  }

  const { document: sopDocument } = result;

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
          <SopHtmlViewer document={sopDocument} />
          <SopPdfBoundary asset={sopDocument.asset} documentTitle={sopDocument.title} />
        </>
      )}
    </PageContainer>
  );
}
