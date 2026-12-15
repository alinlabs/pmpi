import { downloadBlobFile } from '../lib/download-file';
import { buildSubmissionDocumentPdf } from './document-pdf-builder';
import { buildJobDeskPdf, buildKpiScorecardPdf } from './jobdesk-pdf-builder';
import { buildKpiRecordPdf } from './kpi-pdf-builder';
import { buildLetterRegisterPdf } from './letter-register-pdf-builder';
import { buildSopDocumentPdf } from './sop-pdf-builder';
import type { GeneratedPdfDocument, PdfPrintablePayload } from './types';

function buildBuiltPdf(payload: PdfPrintablePayload): {
  bytes: Uint8Array;
  filename: string;
  pageCount: number;
  title: string;
} {
  switch (payload.kind) {
    case 'submission-document':
      return buildSubmissionDocumentPdf(payload);
    case 'kpi-record':
      return buildKpiRecordPdf(payload);
    case 'sop-document':
      return buildSopDocumentPdf(payload);
    case 'job-desk':
      return buildJobDeskPdf(payload);
    case 'kpi-scorecard':
      return buildKpiScorecardPdf(payload);
    case 'letter-register':
      return buildLetterRegisterPdf(payload);
  }
}

export function generatePdfDocument(
  payload: PdfPrintablePayload,
): GeneratedPdfDocument {
  const built = buildBuiltPdf(payload);

  const blobBytes = new Uint8Array(built.bytes);
  const blob = new Blob([blobBytes], { type: 'application/pdf' });

  return {
    bytes: built.bytes,
    blob,
    filename: built.filename,
    mimeType: 'application/pdf',
    pageCount: built.pageCount,
    title: built.title,
  };
}

export function downloadPdfBlob(blob: Blob, filename: string): void {
  downloadBlobFile(blob, filename);
}

export function downloadGeneratedPdf(pdf: GeneratedPdfDocument): void {
  downloadPdfBlob(pdf.blob, pdf.filename);
}

export function derivePdfFilenameFromUrl(url: string, fallbackTitle: string): string {
  try {
    const parsed = new URL(url, 'http://localhost');
    const lastSegment = parsed.pathname.split('/').filter(Boolean).pop();
    if (lastSegment && lastSegment.toLowerCase().endsWith('.pdf')) {
      return lastSegment;
    }
  } catch {
    // ignore invalid URL and fall back to title
  }
  const slug = fallbackTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || 'dokumen'}.pdf`;
}
