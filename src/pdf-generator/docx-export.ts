import {
  getDocumentPrintSettingsSnapshot,
  type DocumentPrintSettings,
} from '../features/settings/document-print-settings';
import { buildBatchRequestsPdf } from './batch-employees-pdf';
import {
  buildDocxFilename,
  buildWordDocumentFromCaptured,
  packDocxToBlob,
  packDocxToUint8Array,
} from './docx-builder';
import { withDocxCapture, withDocxCaptureAsync } from './docx-capture';
import { withPdfFontFamily } from './fonts/register-cambria';
import { buildBuiltPdf } from './generator';
import { withPdfChromeOptions } from './pdf-chrome-options';
import type { BatchDocumentPdfPayload, PdfPrintablePayload } from './types';

export interface GeneratedDocxDocument {
  blob: Blob;
  filename: string;
  mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  pageCount: number;
  title: string;
}

export interface GeneratedDocxBytes {
  bytes: Uint8Array;
  filename: string;
  pageCount: number;
  title: string;
}

export function capturePrintableDocument(
  payload: PdfPrintablePayload,
  settingsOverride?: DocumentPrintSettings,
) {
  const settings = settingsOverride ?? getDocumentPrintSettingsSnapshot();
  const resolvedFont =
    payload.fontFamily ??
    (payload.kind === 'submission-document' ? payload.request.fontFamily : undefined) ??
    settings.fontFamily;
  const effectiveSettings: DocumentPrintSettings = {
    ...settings,
    fontFamily: resolvedFont,
  };

  const { result, captured } = withPdfChromeOptions(effectiveSettings, () =>
    withPdfFontFamily(resolvedFont, () =>
      withDocxCapture(() => buildBuiltPdf(payload)),
    ),
  );

  return { result, captured, settings: effectiveSettings };
}

export async function generateDocxDocument(
  payload: PdfPrintablePayload,
  settingsOverride?: DocumentPrintSettings,
): Promise<GeneratedDocxDocument> {
  const { result, captured, settings } = capturePrintableDocument(payload, settingsOverride);
  const wordDoc = buildWordDocumentFromCaptured({
    captured,
    settings,
    title: result.title,
  });
  const blob = await packDocxToBlob(wordDoc);
  return {
    blob,
    filename: buildDocxFilename(result.filename),
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    pageCount: captured.pages.length || result.pageCount,
    title: result.title,
  };
}

export async function generateDocxBytes(
  payload: PdfPrintablePayload,
  settingsOverride?: DocumentPrintSettings,
): Promise<GeneratedDocxBytes> {
  const { result, captured, settings } = capturePrintableDocument(payload, settingsOverride);
  const wordDoc = buildWordDocumentFromCaptured({
    captured,
    settings,
    title: result.title,
  });
  const bytes = await packDocxToUint8Array(wordDoc);
  return {
    bytes,
    filename: buildDocxFilename(result.filename),
    pageCount: captured.pages.length || result.pageCount,
    title: result.title,
  };
}

export async function generateBatchDocxDocument(
  payload: BatchDocumentPdfPayload,
  settingsOverride?: DocumentPrintSettings,
): Promise<GeneratedDocxDocument> {
  const settings = settingsOverride ?? getDocumentPrintSettingsSnapshot();
  const resolvedFont = payload.fontFamily ?? settings.fontFamily;
  const effectiveSettings: DocumentPrintSettings = {
    ...settings,
    fontFamily: resolvedFont,
  };

  const { result, captured } = await withDocxCaptureAsync(() =>
    buildBatchRequestsPdf({
      ...payload,
      fontFamily: resolvedFont,
    }),
  );

  const wordDoc = buildWordDocumentFromCaptured({
    captured,
    settings: effectiveSettings,
    title: result.title,
  });
  const blob = await packDocxToBlob(wordDoc);
  return {
    blob,
    filename: buildDocxFilename(result.filename),
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    pageCount: captured.pages.length || result.pageCount,
    title: result.title,
  };
}
