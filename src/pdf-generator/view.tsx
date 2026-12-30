import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { BrandLoader } from '../components/brand-loader';
import { ErrorState } from '../components/error-state';
import { useDocumentPrintSettings } from '../features/settings/document-print-settings';
import { downloadBlobFile } from '../lib/download-file';
import { appendLeaveAttachmentsToPdfBytes } from '../features/documents/leave-attachment-helpers';
import { buildBatchRequestsPdf } from './batch-employees-pdf';
import { fetchPdfResourceWithCors, isPdfMagicHeader } from './cors-handler';
import {
  generateBatchDocxDocument,
  generateDocxDocument,
} from './docx-export';
import {
  derivePdfFilenameFromUrl,
  downloadPdfBlob,
  generatePdfDocument,
} from './generator';
import { renderPdfDocToJpgFiles } from './jpg-export';
import { applyPdfPageLayoutTransform } from './page-layout-transform';
import { openPdfBlobInNewTab } from './print-helper';
import { useIsPrintLoadingActive } from './print-loading-context';
import type { PdfViewerSource } from './types';
import { clampPdfZoomPercent } from './zoom-utils';

if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

export type PdfZoomPreset = number;

export interface PdfViewerReadyMeta {
  pageCount: number;
  filename: string;
  title: string;
}

export interface PdfDocumentViewerHandle {
  print: () => Promise<void> | void;
  download: () => void;
  downloadDocx: () => Promise<void>;
  downloadJpg: () => Promise<void>;
}

export interface PdfDocumentViewerProps {
  source: PdfViewerSource;
  className?: string;
  zoom?: PdfZoomPreset;
  onPdfReady?: (meta: PdfViewerReadyMeta) => void;
  onRenderComplete?: () => void;
  eagerPrintRender?: boolean;
}

interface ResolvedPdfBinary {
  bytes: Uint8Array;
  blob: Blob;
  filename: string;
  title: string;
}

export const PdfDocumentViewer = forwardRef<
  PdfDocumentViewerHandle,
  PdfDocumentViewerProps
>(function PdfDocumentViewer(
  {
    source,
    className = '',
    zoom: controlledZoom,
    onPdfReady,
    onRenderComplete,
    eagerPrintRender = true,
  },
  ref,
) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRefs = useRef<Array<HTMLCanvasElement | null>>([]);
  const onPdfReadyRef = useRef(onPdfReady);
  const onRenderCompleteRef = useRef(onRenderComplete);
  const blobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    onPdfReadyRef.current = onPdfReady;
    onRenderCompleteRef.current = onRenderComplete;
  }, [onPdfReady, onRenderComplete]);

  const printSettings = useDocumentPrintSettings();
  const [internalZoom] = useState<PdfZoomPreset>(1);
  const activeZoomPercent = clampPdfZoomPercent((controlledZoom ?? internalZoom) * 100);
  const activeZoom = activeZoomPercent / 100;
  const [containerWidth, setContainerWidth] = useState<number>(794);
  const [binary, setBinary] = useState<ResolvedPdfBinary | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);
  const [printImageUrls, setPrintImageUrls] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [firstPageRendered, setFirstPageRendered] = useState<boolean>(false);
  const [renderingPages, setRenderingPages] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!binary || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      blobUrlRef.current = null;
      return;
    }

    const url = URL.createObjectURL(binary.blob);
    blobUrlRef.current = url;

    return () => {
      if (blobUrlRef.current === url) {
        blobUrlRef.current = null;
      }
      if (typeof window !== 'undefined') {
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } else {
        URL.revokeObjectURL(url);
      }
    };
  }, [binary]);

  // Track viewport width for responsive 'fit' rendering
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let rafId = 0;

    const updateWidth = () => {
      const next = Math.floor(el.clientWidth);
      if (next > 0) {
        setContainerWidth((prev) => (Math.abs(prev - next) >= 4 ? next : prev));
      }
    };

    updateWidth();
    const observer = new ResizeObserver(() => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        updateWidth();
      });
    });
    observer.observe(el);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  // Build or fetch actual PDF binary
  useEffect(() => {
    let active = true;

    async function resolveBinary() {
      setLoading(true);
      setFirstPageRendered(false);
      setErrorMessage(null);
      setPrintImageUrls([]);
      setPageCount(0);

      try {
        if (source.kind === 'external-pdf') {
          const fetched = await fetchPdfResourceWithCors(source.url, {
            ...source.fetchOptions,
            expectedMimePrefixes: source.fetchOptions?.expectedMimePrefixes ?? [
              'application/pdf',
            ],
            verifyPdfSignature: true,
          });
          if (!active) return;
          const transformedBytes = await applyPdfPageLayoutTransform(
            fetched.bytes,
            printSettings,
          );
          if (!active) return;
          const bytesCopy = new Uint8Array(transformedBytes);
          setBinary({
            bytes: transformedBytes,
            blob: new Blob([bytesCopy], { type: 'application/pdf' }),
            filename:
              source.filename ?? derivePdfFilenameFromUrl(source.url, source.title),
            title: source.title,
          });
        } else if (source.kind === 'batch-documents') {
          const generated = await buildBatchRequestsPdf({
            ...source,
            fontFamily: printSettings.fontFamily,
          });
          if (!active) return;
          const transformedBytes = await applyPdfPageLayoutTransform(
            generated.bytes,
            printSettings,
          );
          if (!active) return;
          if (!isPdfMagicHeader(transformedBytes)) {
            throw new Error('Dokumen PDF bulk yang dihasilkan tidak valid.');
          }
          const bytesCopy = new Uint8Array(transformedBytes);
          setBinary({
            bytes: transformedBytes,
            blob: new Blob([bytesCopy], { type: 'application/pdf' }),
            filename: generated.filename,
            title: generated.title,
          });
        } else {
          const generated = generatePdfDocument({
            ...source,
            fontFamily: printSettings.fontFamily,
          });
          if (!active) return;
          const transformedBytes = await applyPdfPageLayoutTransform(
            generated.bytes,
            printSettings,
          );
          if (!active) return;
          const finalBytes =
            source.kind === 'submission-document' &&
            source.request.category === 'permohonan-cuti' &&
            source.request.details.attachments &&
            source.request.details.attachments.length > 0
              ? await appendLeaveAttachmentsToPdfBytes(
                  transformedBytes,
                  source.request.details.attachments,
                )
              : transformedBytes;
          if (!active) return;
          if (!isPdfMagicHeader(finalBytes)) {
            throw new Error('Dokumen PDF yang dihasilkan tidak valid.');
          }
          const bytesCopy = new Uint8Array(finalBytes);
          setBinary({
            bytes: finalBytes,
            blob: new Blob([bytesCopy], { type: 'application/pdf' }),
            filename: generated.filename,
            title: generated.title,
          });
        }
      } catch (error) {
        if (!active) return;
        setBinary(null);
        setPdfDoc(null);
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'Dokumen PDF tidak dapat dibuat atau dimuat.',
        );
        setLoading(false);
      }
    }

    void resolveBinary();
    return () => {
      active = false;
    };
  }, [source, printSettings]);

  // Parse PDF binary via pdfjs-dist
  useEffect(() => {
    if (!binary) return;
    let active = true;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;
    setPdfDoc(null);
    const loadingTask = pdfjsLib.getDocument({ data: binary.bytes.slice() });

    async function loadPdf() {
      try {
        loadedDoc = await loadingTask.promise;
        if (!active) {
          await loadedDoc.cleanup();
          return;
        }
        setPdfDoc(loadedDoc);
        setPageCount(loadedDoc.numPages);
        setLoading(false);
        onPdfReadyRef.current?.({
          pageCount: loadedDoc.numPages,
          filename: binary!.filename,
          title: binary!.title,
        });
      } catch (error) {
        if (!active) return;
        setPdfDoc(null);
        setPageCount(0);
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'Gagal merender dokumen PDF pada browser ini.',
        );
        setLoading(false);
      }
    }

    void loadPdf();

    return () => {
      active = false;
      if (loadedDoc) {
        void loadedDoc.cleanup();
      }
      void loadingTask.destroy();
    };
  }, [binary]);

  const targetPageWidthPx = useMemo(() => {
    const baseWidth = containerWidth < 640 ? Math.max(260, containerWidth - 4) : 794;
    return Math.max(130, Math.round(baseWidth * activeZoom));
  }, [activeZoom, containerWidth]);

  // Render interactive screen canvases for every PDF page
  useEffect(() => {
    if (!pdfDoc || pageCount <= 0) return;
    let active = true;
    const activeTasks: pdfjsLib.RenderTask[] = [];

    async function renderScreenPages() {
      setRenderingPages(true);
      try {
        const dpr =
          typeof window !== 'undefined'
            ? Math.min(Math.max(window.devicePixelRatio || 1, 1), 2.5)
            : 1;

        for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
          if (!active) return;
          const canvas = canvasRefs.current[pageNumber - 1];
          if (!canvas) continue;

          const page = await pdfDoc!.getPage(pageNumber);
          if (!active) return;

          const baseViewport = page.getViewport({ scale: 1 });
          const cssScale = targetPageWidthPx / baseViewport.width;
          const renderViewport = page.getViewport({ scale: cssScale * dpr });

          canvas.width = Math.max(1, Math.floor(renderViewport.width));
          canvas.height = Math.max(1, Math.floor(renderViewport.height));

          const context = canvas.getContext('2d');
          if (!context) continue;

          context.setTransform(1, 0, 0, 1, 0, 0);
          context.clearRect(0, 0, canvas.width, canvas.height);

          const task = page.render({
            canvas,
            canvasContext: context,
            viewport: renderViewport,
          });
          activeTasks.push(task);
          await task.promise;
          if (active && pageNumber === 1) {
            setFirstPageRendered(true);
          }
        }
      } catch (error) {
        if (
          active &&
          !(error instanceof Error && error.name === 'RenderingCancelledException')
        ) {
          setErrorMessage('Terjadi kendala saat menampilkan halaman PDF.');
        }
      } finally {
        if (active) {
          setRenderingPages(false);
        }
      }
    }

    void renderScreenPages();

    return () => {
      active = false;
      for (const task of activeTasks) {
        task.cancel();
      }
    };
  }, [pdfDoc, pageCount, targetPageWidthPx]);

  // Generate high-DPI print sheets directly from the real PDF pages
  const generatePrintImages = useCallback(
    async (docToRender: pdfjsLib.PDFDocumentProxy): Promise<string[]> => {
      const urls: string[] = [];
      for (let pageNumber = 1; pageNumber <= docToRender.numPages; pageNumber++) {
        const page = await docToRender.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 2.25 });
        const offscreen = document.createElement('canvas');
        offscreen.width = Math.max(1, Math.floor(viewport.width));
        offscreen.height = Math.max(1, Math.floor(viewport.height));
        const ctx = offscreen.getContext('2d');
        if (!ctx) continue;

        await page.render({
          canvas: offscreen,
          canvasContext: ctx,
          viewport,
        }).promise;
        urls.push(offscreen.toDataURL('image/png'));
      }
      return urls;
    },
    [],
  );

  useEffect(() => {
    if (!pdfDoc || pageCount <= 0 || !eagerPrintRender) {
      if (pdfDoc && pageCount > 0 && !eagerPrintRender) {
        onRenderCompleteRef.current?.();
      }
      return;
    }
    let active = true;

    async function preparePrintSheets() {
      try {
        if (typeof document !== 'undefined' && 'fonts' in document) {
          await document.fonts.ready;
        }
        const urls = await generatePrintImages(pdfDoc!);
        if (!active) return;
        setPrintImageUrls(urls);
        onRenderCompleteRef.current?.();
      } catch {
        // Print images will be generated on-demand if pre-render is interrupted
      }
    }

    void preparePrintSheets();
    return () => {
      active = false;
    };
  }, [pdfDoc, pageCount, generatePrintImages, eagerPrintRender]);

  const handleDownload = useCallback(() => {
    if (!binary) return;
    downloadPdfBlob(binary.blob, binary.filename);
  }, [binary]);

  const handleDownloadJpg = useCallback(async () => {
    if (!binary) return;

    let tempLoadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let docToExport = pdfDoc;
    try {
      if (!docToExport) {
        tempLoadingTask = pdfjsLib.getDocument({ data: binary.bytes.slice() });
        docToExport = await tempLoadingTask.promise;
      }

      if (typeof document !== 'undefined' && 'fonts' in document) {
        await document.fonts.ready;
      }

      await renderPdfDocToJpgFiles(docToExport, binary.filename, {
        onPageReady: ({ blob, filename }) => {
          downloadBlobFile(blob, filename);
        },
      });
    } finally {
      if (tempLoadingTask) {
        await tempLoadingTask.destroy();
      }
    }
  }, [binary, pdfDoc]);

  const handleDownloadDocx = useCallback(async () => {
    if (source.kind === 'external-pdf') {
      throw new Error(
        'Ekspor Docs (.docx) hanya tersedia untuk dokumen yang dibuat langsung oleh sistem.',
      );
    }
    const effectiveSettings = {
      ...printSettings,
    };
    const generated =
      source.kind === 'batch-documents'
        ? await generateBatchDocxDocument(
            { ...source, fontFamily: printSettings.fontFamily },
            effectiveSettings,
          )
        : await generateDocxDocument(
            { ...source, fontFamily: printSettings.fontFamily },
            effectiveSettings,
          );
    downloadBlobFile(generated.blob, generated.filename);
  }, [source, printSettings]);

  const handlePrint = useCallback(() => {
    if (!binary) return;
    if (blobUrlRef.current) {
      openPdfBlobInNewTab(blobUrlRef.current);
      return;
    }
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const tempUrl = URL.createObjectURL(binary.blob);
      openPdfBlobInNewTab(tempUrl);
      if (typeof window !== 'undefined') {
        window.setTimeout(() => URL.revokeObjectURL(tempUrl), 60_000);
      } else {
        URL.revokeObjectURL(tempUrl);
      }
    }
  }, [binary]);

  useImperativeHandle(
    ref,
    () => ({
      print: handlePrint,
      download: handleDownload,
      downloadDocx: handleDownloadDocx,
      downloadJpg: handleDownloadJpg,
    }),
    [handlePrint, handleDownload, handleDownloadDocx, handleDownloadJpg],
  );

  const pageNumbers = useMemo(
    () => Array.from({ length: pageCount }, (_, idx) => idx + 1),
    [pageCount],
  );

  const isPrintOverlayActive = useIsPrintLoadingActive();
  const isPreparingPreview = loading || (!firstPageRendered && !errorMessage && pageCount > 0);

  return (
    <section
      aria-label={`Penampil PDF ${binary?.title ?? 'Dokumen'}`}
      data-testid="pdf-viewer"
      data-pdf-pages={pageCount}
      data-pdf-ready={!loading && !errorMessage && pageCount > 0 ? 'true' : 'false'}
      data-pdf-zoom={activeZoomPercent}
      data-pdf-font={printSettings.fontFamily}
      data-pdf-paper={printSettings.paperSize}
      data-pdf-margin-unit={printSettings.marginUnit}
      data-pdf-margin-mode={printSettings.marginMode}
      data-pdf-kop={String(printSettings.showHeaderKop)}
      data-pdf-kop-template={printSettings.headerKopTemplate}
      data-pdf-header-line={String(printSettings.showHeaderLine)}
      data-pdf-header-line-style={printSettings.headerLineStyle}
      data-pdf-footer={String(printSettings.showFooter)}
      data-pdf-footer-line={String(printSettings.showFooterLine)}
      className={className}
    >
      {/* Screen-only Pure Paper Viewport */}
      <div ref={viewportRef} className="screen-only overflow-x-auto overflow-y-hidden custom-scrollbar">
        {isPreparingPreview && !isPrintOverlayActive ? (
          <div className="max-w-[794px] mx-auto bg-transparent">
            <BrandLoader
              variant="document"
              label="Menyiapkan dokumen cetak..."
              testId="pdf-viewer-loader"
            />
          </div>
        ) : null}

        {errorMessage ? (
          <div className="max-w-[794px] mx-auto">
            <ErrorState
              title="Gagal memuat dokumen PDF"
              description={errorMessage}
            />
          </div>
        ) : !loading ? (
          <div
            className={
              isPreparingPreview
                ? 'opacity-0 pointer-events-none h-0 overflow-hidden'
                : 'w-max min-w-full flex flex-col items-center gap-6 py-2 px-3'
            }
          >
            {pageNumbers.map((pageNumber) => (
              <figure
                key={pageNumber}
                data-testid={`pdf-page-${pageNumber}`}
                aria-label={`Halaman ${pageNumber} dari ${pageCount}`}
                style={{ width: `${targetPageWidthPx}px` }}
                className="shrink-0 bg-white border border-border-base shadow-sm overflow-hidden"
              >
                <canvas
                  ref={(node) => {
                    canvasRefs.current[pageNumber - 1] = node;
                  }}
                  className="block w-full h-auto"
                />
              </figure>
            ))}

            {renderingPages ? (
              <p className="text-xs text-ink-muted tabular-nums">
                Merender halaman PDF...
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Print-only real PDF pages (printed 1:1 with the PDF binary) */}
      {printImageUrls.length > 0 ? (
        <div className="hidden print:block pdf-print-pages" aria-hidden="true">
          {printImageUrls.map((url, idx) => (
            <div key={idx} className="pdf-print-page">
              <img src={url} alt="" />
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
});
