import type { jsPDF } from 'jspdf';
import type { EmployeeRecord } from '../data/schemas/employee-schema';
import type { SubmissionRequest } from '../data/schemas/submission-request-schema';
import {
  calculateBilingualTenure,
  formatContractPersonName,
  formatDateZeroPaddedId,
  formatLegalDateSentenceParts,
  formatLegalDateTitleCaseParts,
  formatRupiahWithTerbilang,
  generateHrgaOfficialLetterNumber,
  parseRupiahAmount,
  PMPI_OFFICIAL_ENTITY,
  resolveDocumentIssueCity,
  resolveHrgaEmployeeIdentity,
  resolveSuratTeguranQrSigner,
  translateReasonToEnglish,
} from '../features/documents/hrga-legal-helpers';
import {
  mergeFormChecklistItems,
  type FormChecklistItem,
} from '../features/documents/form-checklist';
import {
  resolveAdditionalSignatureColumns,
  resolveCityDateAlignment,
  resolveDefaultSupervisorPosition,
  type ResolvedSignatureColumn,
} from '../features/documents/document-signature-config';
import {
  parseTembusanItems,
  resolveEffectiveTembusanLines,
} from '../features/documents/document-tembusan';
import {
  buildSpLegalBasisParagraph,
  buildSpValidityParagraph,
  DEFAULT_SP_HRGA_TEMBUSAN_TEXT,
  resolveSpGuidanceParagraph,
  splitSpChronologyParagraphs,
} from '../features/documents/surat-peringatan-hrga-helpers';
import { stripLetterNumberDisplayPrefix } from '../features/documents/hrga-letter-number';
import {
  buildSuratTeguranConfirmationParagraph,
  buildSuratTeguranValidityAndEscalationParagraph,
  DEFAULT_SURAT_TEGURAN_VALIDITY_PERIOD,
} from '../features/documents/hrga-summon-helpers';
import {
  formatWeekdayShortId,
  getSuratTeguranTemplateMeta,
  summarizeSuratTeguranEntries,
} from '../features/documents/surat-teguran-helpers';
import { buildPkwtLegalDocumentContent } from '../features/documents/pkwt-contract-data';
import { PMPI_PKWT_LOGO_DATA_URL } from './fonts/pmpi-logo-data';
import {
  MARIA_DINI_SIGNATURE_ASPECT_RATIO,
  MARIA_DINI_SIGNATURE_DATA_URL,
} from './fonts/pmpi-signature-data';
import { PDF_FONT_FAMILY } from './fonts/register-cambria';
import {
  createA4PdfDoc,
  drawPmpiKopSurat,
  drawRichCenteredBlock,
  drawRichCenteredLine,
  drawRichLeftLine,
  drawRichParagraph,
  drawRichRightLine,
  ensurePdfPageSpace,
  PDF_COLORS,
  stampNdaParafAndPageFooters,
  stampPkwtLogosAndFooters,
  stampSimplePageXofYFooter,
  toPdfSafeText,
} from './pdf-layout';
import {
  buildBatchPdfFilename,
  buildSubmissionPdfFilename,
} from './pdf-filename';
import type { SubmissionDocumentPdfPayload } from './types';
import { buildDailyChecklistPdf } from './daily-checklist-pdf-builder';
import { buildDailyReportPdf } from './daily-report-pdf-builder';
import { buildInterviewChecklistPdf } from './interview-checklist-pdf-builder';
import { buildNotulensiPdf } from './notulensi-pdf-builder';
import { drawPdfQrCode } from './qr-code-helper';
import { drawDocumentTembusanPdf } from './tembusan-pdf-helper';

export interface GeneratedHrgaPdfResult {
  bytes: Uint8Array;
  filename: string;
  pageCount: number;
  title: string;
}

function makePdfFilename(request: SubmissionRequest): string {
  return buildSubmissionPdfFilename({ request });
}

function drawAlignedColonField(
  doc: jsPDF,
  params: {
    label: string;
    value: string;
    labelX: number;
    colonX: number;
    valueX: number;
    rightMarginX?: number;
    y: number;
    fontSize?: number;
    lineHeightMm?: number;
    labelStyle?: 'normal' | 'bold';
    valueStyle?: 'normal' | 'bold';
    bottomLimitMm?: number;
    onNewPage?: () => number;
  },
): number {
  const fontSize = params.fontSize ?? 10;
  const lineHeightMm = params.lineHeightMm ?? 4.5;
  const maxValWidth = (params.rightMarginX ?? 190) - params.valueX;
  const bottomLimit = params.bottomLimitMm ?? 272;

  doc.setFont(PDF_FONT_FAMILY, params.valueStyle ?? 'normal');
  doc.setFontSize(fontSize);
  const valLines = doc.splitTextToSize(toPdfSafeText(params.value || '-'), maxValWidth);
  const blockH = Math.max(1, valLines.length) * lineHeightMm;

  const y = ensurePdfPageSpace(doc, params.y, blockH, {
    bottomLimitMm: bottomLimit,
    onNewPage: params.onNewPage,
  });

  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.setFont(PDF_FONT_FAMILY, params.labelStyle ?? 'normal');
  doc.setFontSize(fontSize);
  doc.text(toPdfSafeText(params.label), params.labelX, y);
  doc.text(':', params.colonX, y);

  doc.setFont(PDF_FONT_FAMILY, params.valueStyle ?? 'normal');
  doc.text(valLines, params.valueX, y, { lineHeightFactor: lineHeightMm / (fontSize * 0.352778) });

  return y + blockH + 0.6;
}

function drawBilingualFieldRow(
  doc: jsPDF,
  params: {
    labelId: string;
    labelEn: string;
    valueLines: readonly { text: string; style?: 'normal' | 'bold' | 'italic' }[];
    labelX?: number;
    colonX?: number;
    valueX?: number;
    rightMarginX?: number;
    y: number;
  },
): number {
  const labelX = params.labelX ?? 20;
  const colonX = params.colonX ?? 68;
  const valueX = params.valueX ?? 72;
  const maxValWidth = (params.rightMarginX ?? 190) - valueX;
  let y = params.y;

  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(10);
  doc.text(toPdfSafeText(params.labelId), labelX, y);
  doc.text(':', colonX, y);

  let valY = y;
  for (const item of params.valueLines) {
    doc.setFont(PDF_FONT_FAMILY, item.style ?? 'normal');
    doc.setFontSize(item.style === 'italic' ? 9.5 : 10);
    const wrapped = doc.splitTextToSize(toPdfSafeText(item.text), maxValWidth);
    for (const line of wrapped) {
      doc.text(line, valueX, valY);
      valY += 4.3;
    }
  }

  const labelEnY = y + 4.1;
  doc.setFont(PDF_FONT_FAMILY, 'italic');
  doc.setFontSize(8.5);
  doc.text(toPdfSafeText(params.labelEn), labelX, labelEnY);

  return Math.max(valY, labelEnY + 4.3) + 1.8;
}

function drawHrgaCityDateByCount(
  doc: jsPDF,
  params: {
    text: string;
    leftX: number;
    rightX: number;
    y: number;
    fontSize?: number;
    signerCount: number;
  },
): void {
  const fontSize = params.fontSize ?? 10;
  const alignment = resolveCityDateAlignment(params.signerCount);
  if (alignment === 'left') {
    drawRichLeftLine(doc, {
      text: params.text,
      x: params.leftX,
      y: params.y,
      fontSize,
    });
  } else if (alignment === 'center') {
    drawRichCenteredLine(doc, {
      text: params.text,
      y: params.y,
      fontSize,
    });
  } else {
    drawRichRightLine(doc, {
      text: params.text,
      rightX: params.rightX,
      y: params.y,
      fontSize,
    });
  }
}

interface HrgaCenteredSignatureColumnSpec {
  headerLines: readonly string[];
  nameText: string;
  roleLines?: readonly string[];
  visual?:
    | {
        kind: 'image';
        dataUrl: string;
        widthMm: number;
        heightMm: number;
        topGapMm?: number;
      }
    | {
        kind: 'qr';
        data: string;
        sizeMm: number;
        topGapMm?: number;
      };
}

function drawHrgaSignatureColumnsGrid(
  doc: jsPDF,
  params: {
    columns: readonly HrgaCenteredSignatureColumnSpec[];
    leftX: number;
    rightX: number;
    y: number;
    gapHeightMm?: number;
    fontSize?: number;
    lineHeightMm?: number;
  },
): number {
  const { columns, leftX, rightX, y } = params;
  const count = Math.max(1, columns.length);
  const fontSize = params.fontSize ?? 10;
  const lineHeightMm = params.lineHeightMm ?? Math.max(4.1, fontSize * 0.44);
  const colW = (rightX - leftX) / count;
  const maxColTextW = Math.max(24, colW - 4);
  const baseGapH = params.gapHeightMm ?? 22;

  let maxHeaderBottomY = y;
  let maxVisualBottomY = y;

  columns.forEach((col, idx) => {
    const centerX = leftX + idx * colW + colW / 2;
    let curY = y;
    for (const hLine of col.headerLines) {
      if (!hLine.trim()) continue;
      curY = drawRichCenteredBlock(doc, {
        text: hLine,
        centerX,
        y: curY,
        maxWidthMm: maxColTextW,
        fontSize,
        lineHeightMm,
      });
    }
    maxHeaderBottomY = Math.max(maxHeaderBottomY, curY);

    if (col.visual) {
      const topGap = col.visual.topGapMm ?? 1.5;
      const visualY = curY + topGap;
      if (col.visual.kind === 'image') {
        doc.addImage(
          col.visual.dataUrl,
          'PNG',
          centerX - col.visual.widthMm / 2,
          visualY,
          col.visual.widthMm,
          col.visual.heightMm,
        );
        maxVisualBottomY = Math.max(maxVisualBottomY, visualY + col.visual.heightMm + 2.5);
      } else {
        drawPdfQrCode(doc, {
          data: col.visual.data,
          x: centerX - col.visual.sizeMm / 2,
          y: visualY,
          sizeMm: col.visual.sizeMm,
        });
        maxVisualBottomY = Math.max(maxVisualBottomY, visualY + col.visual.sizeMm + 2.5);
      }
    }
  });

  const extraHeaderDrop = Math.max(0, maxHeaderBottomY - y - lineHeightMm);
  const nameY = Math.max(y + baseGapH + extraHeaderDrop, maxVisualBottomY);

  let maxBottomY = nameY;
  columns.forEach((col, idx) => {
    const centerX = leftX + idx * colW + colW / 2;
    let curY = drawRichCenteredBlock(doc, {
      text: col.nameText,
      centerX,
      y: nameY,
      maxWidthMm: maxColTextW,
      fontSize,
      lineHeightMm,
    });
    for (const rLine of col.roleLines ?? []) {
      if (!rLine.trim()) continue;
      curY = drawRichCenteredBlock(doc, {
        text: rLine,
        centerX,
        y: curY,
        maxWidthMm: maxColTextW,
        fontSize,
        lineHeightMm,
      });
    }
    maxBottomY = Math.max(maxBottomY, curY - lineHeightMm);
  });

  return maxBottomY;
}

function drawHrgaBilateralExtraSignersRow(
  doc: jsPDF,
  params: {
    additionalColumns: readonly ResolvedSignatureColumn[];
    leftX: number;
    rightX: number;
    y: number;
    fontSize?: number;
    bottomLimitMm?: number;
    onNewPage?: () => number;
  },
): number {
  const { additionalColumns, leftX, rightX } = params;
  if (additionalColumns.length === 0) return params.y;
  const fontSize = params.fontSize ?? 9.5;
  let y = ensurePdfPageSpace(doc, params.y + 8, 30, {
    bottomLimitMm: params.bottomLimitMm ?? 268,
    onNewPage: params.onNewPage,
  });

  if (additionalColumns.length === 1) {
    const col = additionalColumns[0];
    drawRichCenteredLine(doc, { text: col.header, y, fontSize });
    y += 18;
    drawRichCenteredLine(doc, {
      text: col.signerName
        ? `**__${col.signerName}__**`
        : '(.................................)',
      y,
      fontSize,
    });
    if (col.roleTitle) {
      y += 4.3;
      drawRichCenteredLine(doc, { text: `*${col.roleTitle}*`, y, fontSize });
    }
    return y;
  }

  return drawHrgaSignatureColumnsGrid(doc, {
    columns: additionalColumns.map((col) => ({
      headerLines: [col.header],
      nameText: col.signerName
        ? `**__${col.signerName}__**`
        : '(.................................)',
      roleLines: col.roleTitle ? [`*${col.roleTitle}*`] : [],
    })),
    leftX,
    rightX,
    y,
    gapHeightMm: 18,
    fontSize,
    lineHeightMm: 4.3,
  });
}

// ---------------------------------------------------------------------------
// 1. PKWT (Perjanjian Kerja Waktu Tertentu)
// ---------------------------------------------------------------------------
export function buildPkwtPdf(
  request: Extract<SubmissionRequest, { category: 'surat-pkwt' }>,
  companyName: string,
  employeeRecord?: EmployeeRecord | null,
): GeneratedHrgaPdfResult {
  const content = buildPkwtLegalDocumentContent({
    request,
    companyName,
    employeeRecord,
  });
  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: request.details.employeeSnapshot,
    employeeRecord,
  });

  const doc = createA4PdfDoc({
    title: `${content.title} - ${content.contractNumber}`,
    subject: `PKWT (${identity.fullName})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  const leftX = 22;
  const rightX = 188;
  const maxWidth = rightX - leftX;
  const bottomLimit = 266;
  const onNewPage = () => 28;

  let y = 27;

  drawRichCenteredLine(doc, {
    text: `**__${content.title}__**`,
    y,
    fontSize: 12,
  });
  y += 5.2;

  drawRichCenteredLine(doc, {
    text: `**${stripLetterNumberDisplayPrefix(content.contractNumber)}**`,
    y,
    fontSize: 11,
  });
  y += 9;

  // Preamble
  y = drawRichParagraph(doc, {
    text: content.preamble,
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.8,
    lineHeightMm: 4.35,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 2.5,
  });

  // Party I
  y = drawRichParagraph(doc, {
    text: content.firstParty.intro,
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.8,
    lineHeightMm: 4.35,
    prefix: 'I.',
    hangingIndentMm: 8,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 1,
  });

  for (const field of content.firstParty.fields) {
    y = drawAlignedColonField(doc, {
      label: field.label,
      value: field.value,
      labelX: leftX + 8,
      colonX: 66,
      valueX: 70,
      rightMarginX: rightX,
      y,
      fontSize: 9.8,
      lineHeightMm: 4.2,
      bottomLimitMm: bottomLimit,
      onNewPage,
    });
  }

  y = drawRichParagraph(doc, {
    text: content.firstParty.closing,
    x: leftX + 8,
    y: y + 0.5,
    maxWidthMm: maxWidth - 8,
    fontSize: 9.8,
    lineHeightMm: 4.35,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 2.5,
  });

  // Party II
  let firstField = true;
  for (const field of content.secondParty.fields) {
    const startY = y;
    if (firstField) {
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(9.8);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      doc.text('II.', leftX, startY);
      firstField = false;
    }
    y = drawAlignedColonField(doc, {
      label: field.label,
      value: field.value,
      labelX: leftX + 8,
      colonX: 66,
      valueX: 70,
      rightMarginX: rightX,
      y,
      fontSize: 9.8,
      lineHeightMm: 4.2,
      bottomLimitMm: bottomLimit,
      onNewPage,
    });
  }

  y = drawRichParagraph(doc, {
    text: content.secondParty.closing,
    x: leftX + 8,
    y: y + 0.5,
    maxWidthMm: maxWidth - 8,
    fontSize: 9.8,
    lineHeightMm: 4.35,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 3,
  });

  // Recitals & transition
  y = drawRichParagraph(doc, {
    text: content.recitalsIntro,
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.8,
    lineHeightMm: 4.35,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 1.5,
  });

  content.recitals.forEach((recital) => {
    const match = recital.match(/^(\d+\.)\s+(.*)$/);
    y = drawRichParagraph(doc, {
      text: match ? match[2] : recital,
      x: leftX,
      y,
      maxWidthMm: maxWidth,
      fontSize: 9.8,
      lineHeightMm: 4.35,
      prefix: match ? match[1] : undefined,
      hangingIndentMm: 7,
      align: 'justify',
      bottomLimitMm: bottomLimit,
      onNewPage,
      spaceAfterMm: 1.2,
    });
  });

  y = drawRichParagraph(doc, {
    text: content.transitionClause,
    x: leftX,
    y: y + 1.5,
    maxWidthMm: maxWidth,
    fontSize: 9.8,
    lineHeightMm: 4.35,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 4,
  });

  // Articles PASAL 1 .. PASAL 8
  for (const article of content.articles) {
    y = ensurePdfPageSpace(doc, y, 22, {
      bottomLimitMm: bottomLimit,
      onNewPage,
    });

    const [pasalHeading, ...subParts] = article.title.split(' - ');
    drawRichCenteredLine(doc, {
      text: `**${pasalHeading.toUpperCase()}**`,
      y,
      fontSize: 10,
    });
    y += 4.3;

    if (subParts.length > 0) {
      drawRichCenteredLine(doc, {
        text: `**${subParts.join(' - ')}**`,
        y,
        fontSize: 10,
      });
      y += 6;
    } else {
      y += 2;
    }

    for (const para of article.paragraphs) {
      const numMatch = para.match(/^(\d+\.)\s+(.*)$/);
      const letterMatch = para.match(/^([a-z]\.?)\s+(.*)$/);
      const bulletMatch = para.match(/^-\s+(.*)$/);

      if (numMatch) {
        y = drawRichParagraph(doc, {
          text: numMatch[2],
          x: leftX,
          y,
          maxWidthMm: maxWidth,
          fontSize: 9.8,
          lineHeightMm: 4.35,
          prefix: numMatch[1],
          hangingIndentMm: 7,
          align: 'justify',
          bottomLimitMm: bottomLimit,
          onNewPage,
          spaceAfterMm: 1,
        });
      } else if (letterMatch) {
        y = drawRichParagraph(doc, {
          text: letterMatch[2],
          x: leftX + 7,
          y,
          maxWidthMm: maxWidth - 7,
          fontSize: 9.8,
          lineHeightMm: 4.35,
          prefix: letterMatch[1],
          hangingIndentMm: 6.5,
          align: 'justify',
          bottomLimitMm: bottomLimit,
          onNewPage,
          spaceAfterMm: 0.9,
        });
      } else if (bulletMatch) {
        y = drawRichParagraph(doc, {
          text: bulletMatch[1],
          x: leftX + 13.5,
          y,
          maxWidthMm: maxWidth - 13.5,
          fontSize: 9.8,
          lineHeightMm: 4.35,
          prefix: '-',
          hangingIndentMm: 5.5,
          align: 'justify',
          bottomLimitMm: bottomLimit,
          onNewPage,
          spaceAfterMm: 0.8,
        });
      } else {
        y = drawRichParagraph(doc, {
          text: para,
          x: article.articleNumber === 2 ? leftX + 7 : leftX,
          y,
          maxWidthMm: article.articleNumber === 2 ? maxWidth - 7 : maxWidth,
          fontSize: 9.8,
          lineHeightMm: 4.35,
          align: 'justify',
          bottomLimitMm: bottomLimit,
          onNewPage,
          spaceAfterMm: 1.5,
        });
      }
    }

    y += 3.5;
  }

  // Closing & signature block kept unsplit
  y = ensurePdfPageSpace(doc, y + 1, 60, {
    bottomLimitMm: bottomLimit,
    onNewPage,
  });

  y = drawRichParagraph(doc, {
    text: content.closingClause,
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.8,
    lineHeightMm: 4.35,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 7,
  });

  const pkwtExtraSig = resolveAdditionalSignatureColumns({
    category: 'surat-pkwt',
    signatureConfig: request.signatureConfig,
  });

  drawHrgaCityDateByCount(doc, {
    text: `**${resolveDocumentIssueCity(request.issueCity)}, ${content.agreementDateLabel}**`,
    leftX,
    rightX,
    y,
    fontSize: 9.8,
    signerCount: 2 + pkwtExtraSig.orderedAdditionalColumns.length,
  });
  y += 4.5;

  let sigBottomY = drawHrgaSignatureColumnsGrid(doc, {
    columns: [
      {
        headerLines: ['**PIHAK PERTAMA,**', `**${PMPI_OFFICIAL_ENTITY.companyNameUpper}**`],
        nameText: `**__( ${content.representativeName} )__**`,
        roleLines: [`**${content.representativeTitle}**`],
      },
      {
        headerLines: ['**PIHAK KEDUA,**'],
        nameText: identity.fullName.trim()
          ? `**( ${identity.fullName.trim()} )**`
          : '(.................................)',
      },
    ],
    leftX,
    rightX,
    y,
    gapHeightMm: 22,
    fontSize: 9.8,
    lineHeightMm: 4.4,
  });
  if (pkwtExtraSig.orderedAdditionalColumns.length > 0) {
    sigBottomY = drawHrgaBilateralExtraSignersRow(doc, {
      additionalColumns: pkwtExtraSig.orderedAdditionalColumns,
      leftX,
      rightX,
      y,
      fontSize: 9.5,
      bottomLimitMm: bottomLimit,
      onNewPage,
    });
  }

  const pkwtTembusan = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  drawDocumentTembusanPdf(doc, {
    lines: pkwtTembusan,
    leftX,
    startY: sigBottomY + 14,
    maxWidthMm: maxWidth,
    bottomLimitMm: bottomLimit,
    newPageTopY: 28,
    fontSize: 9.2,
  });

  const pageCount = stampPkwtLogosAndFooters(doc);
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename: makePdfFilename(request),
    pageCount,
    title: `${content.title} - ${content.contractNumber}`,
  };
}

// ---------------------------------------------------------------------------
// 2. Offering Letter (Surat Penawaran Kerja — 2 Pages with Kop Surat)
// ---------------------------------------------------------------------------
export function buildOfferingPdf(
  request: Extract<SubmissionRequest, { category: 'surat-offering' }>,
  companyName: string,
  employeeRecord?: EmployeeRecord | null,
  supervisorPositionFallback?: string | null,
  supervisorNameFallback?: string | null,
): GeneratedHrgaPdfResult {
  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: request.details.employeeSnapshot,
    employeeRecord,
  });
  const details = request.details;
  const letterNumber =
    details.letterNumber?.trim() ||
    generateHrgaOfficialLetterNumber('surat-offering', request.requestDate, request.documentNumber);

  const doc = createA4PdfDoc({
    title: `Penawaran Kerja - ${identity.fullName}`,
    subject: `Offering Letter (${letterNumber})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  const leftX = 20;
  const rightX = 190;
  let y = drawPmpiKopSurat(doc, 9);

  // Header metadata No & Perihal
  y = drawAlignedColonField(doc, {
    label: 'No',
    value: stripLetterNumberDisplayPrefix(letterNumber),
    labelX: leftX,
    colonX: 34,
    valueX: 36,
    rightMarginX: rightX,
    y,
    fontSize: 9.8,
    lineHeightMm: 4.1,
  });
  y = drawAlignedColonField(doc, {
    label: 'Perihal',
    value: 'Penawaran Kerja',
    labelX: leftX,
    colonX: 34,
    valueX: 36,
    rightMarginX: rightX,
    y,
    fontSize: 9.8,
    lineHeightMm: 4.1,
  });
  y += 6;

  // Recipient address block
  drawRichLeftLine(doc, { text: 'Kepada Yth,', x: leftX, y, fontSize: 9.8 });
  y += 4.3;
  drawRichLeftLine(doc, {
    text: `Sdr/i **${identity.fullName.trim() || '................'}**`,
    x: leftX,
    y,
    fontSize: 9.8,
  });
  y += 4.3;

  const recipientAddr =
    details.recipientAddress?.trim() ||
    (identity.ktpAddress !== '-' ? identity.ktpAddress : details.workLocation?.trim()) ||
    '-';
  y = drawRichParagraph(doc, {
    text: recipientAddr,
    x: leftX,
    y,
    maxWidthMm: 105,
    fontSize: 9.6,
    lineHeightMm: 4.1,
    align: 'left',
    spaceAfterMm: 6,
  });

  drawRichLeftLine(doc, { text: 'Dengan Hormat,', x: leftX, y, fontSize: 9.8 });
  y += 5;

  y = drawRichParagraph(doc, {
    text: `Sehubungan dengan lamaran Saudara/i serta hasil interview yang sudah dilakukan, pada prinsipnya Saudara/i telah memenuhi kualifikasi yang dibutuhkan dan Kami menerima Saudara/i untuk menjadi karyawan ${PMPI_OFFICIAL_ENTITY.companyNameFull}, dengan ketentuan sebagai berikut :`,
    x: leftX,
    y,
    maxWidthMm: rightX - leftX,
    fontSize: 9.6,
    lineHeightMm: 4.1,
    align: 'justify',
    spaceAfterMm: 4.5,
  });

  const subX = 36;
  const labelX = 42;
  const colonX = 82;
  const valueX = 85;
  const sectionCol = (numeral: string, title: string, trailingColon = false) => {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(9.8);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(numeral, leftX, y);
    doc.text(title, subX, y);
    if (trailingColon) {
      doc.text(':', colonX, y);
    }
    y += 4.3;
  };

  const numberedRow = (num: string, label: string, value: string) => {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(9.6);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(num, subX, y);
    y = drawAlignedColonField(doc, {
      label,
      value,
      labelX,
      colonX,
      valueX,
      rightMarginX: rightX,
      y,
      fontSize: 9.6,
      lineHeightMm: 3.95,
    });
  };

  // I. Ketentuan Umum
  sectionCol('I.', 'Ketentuan Umum');
  const resignationText = details.resignationNoticeDays?.trim()
    ? /hari/i.test(details.resignationNoticeDays)
      ? `Secara tertulis disampaikan minimum ${details.resignationNoticeDays.trim()} sebelumnya`
      : `Secara tertulis disampaikan minimum ${details.resignationNoticeDays.trim()} hari sebelumnya`
    : 'Secara tertulis disampaikan minimum 30 (tiga puluh) hari sebelumnya';

  numberedRow(
    '1.',
    'Status Kepegawaian',
    details.employmentStatusText?.trim() ||
      'Perjanjian Kerja Waktu Tertentu selama 6 (enam) bulan',
  );
  numberedRow('2.', 'Jabatan', identity.position);
  numberedRow('3.', 'Grade', details.grade?.trim() || '-');
  numberedRow(
    '4.',
    'Atasan Langsung',
    details.directSupervisor?.trim() ||
      identity.directSupervisorPosition ||
      supervisorPositionFallback?.trim() ||
      '-',
  );
  numberedRow(
    '5.',
    'Hari Kerja',
    details.workingDaysSchedule?.trim() || 'Senin – Sabtu, sesuai aturan perusahaan',
  );
  numberedRow('6.', 'Pengunduran diri', resignationText);
  y += 2;

  // II. Gaji dan Tunjangan
  sectionCol('II.', 'Gaji dan Tunjangan');
  numberedRow(
    '1.',
    'Gaji Pokok',
    details.baseSalary?.trim() || details.compensationSummary?.trim() || '-',
  );
  numberedRow('2.', 'Insentif', details.incentive?.trim() || '-');
  numberedRow('3.', 'THR', details.thrNote?.trim() || 'Sesuai Peraturan yang berlaku');
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(9.6);
  doc.text('4.', subX, y);
  doc.text('Tunjangan lainnya', labelX, y);
  y += 4.1;
  doc.text('a.', labelX + 1, y);
  y = drawAlignedColonField(doc, {
    label: 'Kesehatan',
    value: details.healthBenefit?.trim() || 'BPJS Kesehatan',
    labelX: labelX + 6,
    colonX,
    valueX,
    rightMarginX: rightX,
    y,
    fontSize: 9.6,
    lineHeightMm: 3.95,
  });
  y += 2;

  // III. Potongan
  sectionCol('III.', 'Potongan');
  numberedRow('1.', 'PPH 21', details.pph21Note?.trim() || 'sesuai ketentuan yang berlaku');
  numberedRow('2.', 'Jaminan Hari Tua', details.jhtNote?.trim() || '2% x Gaji Pokok');
  numberedRow('3.', 'Jaminan Pensiun', details.jpNote?.trim() || '1% x Gaji Pokok');
  numberedRow(
    '4.',
    'BPJS Kesehatan',
    details.bpjsHealthDeductionNote?.trim() || '1% x Gaji Pokok',
  );
  y += 2;

  // IV. Jaminan Sosial
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(9.6);
  doc.text('IV.', leftX, y);
  y = drawAlignedColonField(doc, {
    label: 'Jaminan Sosial',
    value:
      details.socialSecurityNote?.trim() ||
      'BPJS Tenaga Kerja sesuai Peraturan yang berlaku',
    labelX: subX,
    colonX,
    valueX,
    rightMarginX: rightX,
    y,
    fontSize: 9.6,
    lineHeightMm: 3.95,
  });
  y += 2;

  // V. Tanggal mulai bekerja
  const joinDateLabel = details.targetJoinDate
    ? formatDateZeroPaddedId(details.targetJoinDate)
    : '................';
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(9.6);
  doc.text('V.', leftX, y);
  y = drawAlignedColonField(doc, {
    label: 'Tanggal mulai bekerja',
    value: joinDateLabel,
    labelX: subX,
    colonX,
    valueX,
    rightMarginX: rightX,
    y,
    fontSize: 9.6,
    lineHeightMm: 3.95,
  });
  y += 2;

  // VI. Lain - lain :
  sectionCol('VI.', 'Lain – lain', true);
  y = drawRichParagraph(doc, {
    text: 'Bersedia mematuhi semua Peraturan Perusahaan',
    x: labelX,
    y,
    maxWidthMm: rightX - labelX,
    fontSize: 9.6,
    lineHeightMm: 3.95,
    prefix: '1.',
    hangingIndentMm: 5.5,
    spaceAfterMm: 0.6,
  });
  y = drawRichParagraph(doc, {
    text: 'Bersedia mengundurkan diri tanpa syarat apabila terbukti memalsukan data diri atau informasi lainnya.',
    x: labelX,
    y,
    maxWidthMm: rightX - labelX,
    fontSize: 9.6,
    lineHeightMm: 3.95,
    prefix: '2.',
    hangingIndentMm: 5.5,
    spaceAfterMm: 0.6,
  });

  // Explicit Page 2 matching offering.pdf
  doc.addPage();
  y = drawPmpiKopSurat(doc, 9);

  y = drawRichParagraph(doc, {
    text: 'Ketentuan lain yang belum disebut diatas, diatur dalam Peraturan Perusahaan dan *Standard Operational Procedure* kepegawaian serta Keputusan / Ketentuan Direksi yang berlaku.',
    x: leftX,
    y,
    maxWidthMm: rightX - leftX,
    fontSize: 10,
    lineHeightMm: 4.35,
    align: 'left',
    spaceAfterMm: 4.5,
  });

  const deadlineText = details.responseDeadline
    ? `paling lambat tanggal ${formatDateZeroPaddedId(details.responseDeadline)}`
    : 'sesuai jadwal konfirmasi yang ditetapkan';

  y = drawRichParagraph(doc, {
    text: `Demikian Penawaran Kerja yang kami sampaikan, apabila Saudara menyetujui, harap menandatangani Salinan Penawaran Kerja ini dan mengirimkan kembali kepada kami ${deadlineText}.`,
    x: leftX,
    y,
    maxWidthMm: rightX - leftX,
    fontSize: 10,
    lineHeightMm: 4.35,
    align: 'left',
    spaceAfterMm: 9,
  });

  y = drawRichParagraph(doc, {
    text: 'Atas perhatian Saudara, Kami mengucapkan terima kasih.',
    x: leftX,
    y,
    maxWidthMm: rightX - leftX,
    fontSize: 10,
    lineHeightMm: 4.35,
    spaceAfterMm: 9,
  });

  const offeringExtraSig = resolveAdditionalSignatureColumns({
    category: 'surat-offering',
    signatureConfig: request.signatureConfig,
    approverFallbackTitle:
      details.directSupervisor?.trim() ||
      identity.directSupervisorPosition ||
      supervisorPositionFallback?.trim() ||
      resolveDefaultSupervisorPosition(identity.position) ||
      undefined,
    approverFallbackName: supervisorNameFallback,
  });

  drawHrgaCityDateByCount(doc, {
    text: `${resolveDocumentIssueCity(request.issueCity)}, ${
      request.requestDate ? formatDateZeroPaddedId(request.requestDate) : '................'
    }`,
    leftX,
    rightX,
    y,
    fontSize: 10,
    signerCount: 1 + offeringExtraSig.orderedAdditionalColumns.length,
  });
  y += 4.6;

  const signerName = formatContractPersonName(
    details.signerName?.trim() || PMPI_OFFICIAL_ENTITY.defaultDirectorSignerName,
  );
  const signerTitle =
    details.signerTitle?.trim() || PMPI_OFFICIAL_ENTITY.defaultDirectorSignerTitle;

  if (offeringExtraSig.orderedAdditionalColumns.length > 0) {
    y = drawHrgaSignatureColumnsGrid(doc, {
      columns: [
        {
          headerLines: ['Hormat kami,'],
          nameText: `**__${signerName}__**`,
          roleLines: [`**${signerTitle}**`],
        },
        ...offeringExtraSig.orderedAdditionalColumns.map((col) => ({
          headerLines: [col.header],
          nameText: col.signerName
            ? `**__${col.signerName}__**`
            : '(.................................)',
          roleLines: col.roleTitle ? [col.roleTitle] : [],
        })),
      ],
      leftX,
      rightX,
      y,
      gapHeightMm: 24,
      fontSize: 10,
      lineHeightMm: 4.5,
    });
  } else {
    drawRichLeftLine(doc, { text: 'Hormat kami,', x: leftX, y, fontSize: 10 });
    y += 24;
    drawRichLeftLine(doc, { text: `**__${signerName}__**`, x: leftX, y, fontSize: 10 });
    y += 4.5;
    drawRichLeftLine(doc, { text: `**${signerTitle}**`, x: leftX, y, fontSize: 10 });
  }

  y += 5;

  // Dashed horizontal separator
  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.setLineWidth(0.35);
  doc.setLineDashPattern([1.8, 1.3], 0);
  doc.line(leftX, y, rightX, y);
  doc.setLineDashPattern([], 0);
  y += 6.5;

  y = drawRichParagraph(doc, {
    text: `Saya memahami, menerima dan menyetujui penawaran beserta ketentuan-ketentuan yang ada diatas dan Saya siap mulai bekerja pada tanggal ${joinDateLabel}.`,
    x: leftX,
    y,
    maxWidthMm: rightX - leftX,
    fontSize: 10,
    lineHeightMm: 4.35,
    spaceAfterMm: 26,
  });

  drawRichLeftLine(doc, {
    text: identity.fullName.trim()
      ? `**__( ${identity.fullName.trim()} )__**`
      : '**__( ................................. )__**',
    x: leftX,
    y,
    fontSize: 10,
  });

  const offeringTembusan = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  drawDocumentTembusanPdf(doc, {
    lines: offeringTembusan,
    leftX,
    startY: y + 14,
    maxWidthMm: rightX - leftX,
    bottomLimitMm: 274,
    newPageTopY: 24,
  });

  const pageCount = doc.getNumberOfPages();
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename: makePdfFilename(request),
    pageCount,
    title: `Penawaran Kerja - ${identity.fullName}`,
  };
}

// ---------------------------------------------------------------------------
// 3. Pakta Integritas (1 Page with Kop Surat)
// ---------------------------------------------------------------------------
export function buildPaktaIntegritasPdf(
  request: Extract<SubmissionRequest, { category: 'pakta-integritas' }>,
  companyName: string,
  employeeRecord?: EmployeeRecord | null,
  supervisorNameFallback?: string | null,
): GeneratedHrgaPdfResult {
  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: request.details.employeeSnapshot,
    employeeRecord,
  });

  const doc = createA4PdfDoc({
    title: `Pakta Integritas - ${identity.fullName}`,
    subject: `Pakta Integritas (${request.documentNumber})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  const leftX = 20;
  const rightX = 190;
  let y = drawPmpiKopSurat(doc, 9) + 1;

  drawRichCenteredLine(doc, { text: '**PAKTA INTEGRITAS**', y, fontSize: 12 });
  y += 5.2;
  drawRichCenteredLine(doc, {
    text: '**PADA ETIKA USAHA DAN PEDOMAN PERILAKU**',
    y,
    fontSize: 12,
  });
  y += 5.2;
  drawRichCenteredLine(doc, {
    text: `**${PMPI_OFFICIAL_ENTITY.companyNameFull.toUpperCase()}**`,
    y,
    fontSize: 12,
  });
  y += 12;

  drawRichLeftLine(doc, {
    text: 'Saya yang bertandatangan di bawah ini :',
    x: leftX,
    y,
    fontSize: 10,
  });
  y += 7;

  y = drawAlignedColonField(doc, {
    label: 'Nama',
    value: identity.fullName || '-',
    labelX: leftX,
    colonX: 55,
    valueX: 59,
    rightMarginX: rightX,
    y,
    fontSize: 10,
    lineHeightMm: 5.2,
  });
  y += 1.5;
  y = drawAlignedColonField(doc, {
    label: 'Jabatan',
    value: identity.position || '-',
    labelX: leftX,
    colonX: 55,
    valueX: 59,
    rightMarginX: rightX,
    y,
    fontSize: 10,
    lineHeightMm: 5.2,
  });
  y += 1.5;
  y = drawAlignedColonField(doc, {
    label: 'Divisi/Departemen',
    value: identity.department || '-',
    labelX: leftX,
    colonX: 55,
    valueX: 59,
    rightMarginX: rightX,
    y,
    fontSize: 10,
    lineHeightMm: 5.2,
  });
  y += 9;

  drawRichLeftLine(doc, { text: 'Dengan ini menyatakan:', x: leftX, y, fontSize: 10 });
  y += 5.2;

  const statements = [
    {
      num: '1)',
      text: 'Telah menerima dan membaca Etika Usaha dan Pedoman Perilaku PT Putra Mandiri Perkasa Indonesia dan Grup.',
    },
    {
      num: '2)',
      text: 'Berjanji akan mematuhi dengan sebaik-baiknya semua kebijakan-kebijakan dan etika-etika yang tercantum di dalam Etika Usaha dan Pedoman Perilaku PT Putra Mandiri Perkasa Indonesia dan Grup.',
    },
    {
      num: '3)',
      text: 'Bersedia untuk dikenakan sanksi sebagaimana diatur dalam Etika Usaha dan Pedoman Perilaku PT Putra Mandiri Perkasa Indonesia dan Grup bilamana tidak mentaati dan atau mematuhi panduan ini, termasuk dan tidak terbatas kepada bentuk pertanggungjawaban dan sanksi sesuai peraturan yang berlaku di lingkungan PT Putra Mandiri Perkasa Indonesia dan atau peraturan perundang-undangan lainnya.',
    },
  ];

  for (const item of statements) {
    y = drawRichParagraph(doc, {
      text: item.text,
      x: leftX + 7,
      y,
      maxWidthMm: rightX - (leftX + 7),
      fontSize: 10,
      lineHeightMm: 4.5,
      prefix: item.num,
      hangingIndentMm: 7,
      align: 'justify',
      spaceAfterMm: 1.4,
    });
  }

  y += 3;
  y = drawRichParagraph(doc, {
    text: 'Demikian pernyataan ini saya berikan dengan sadar, tanpa ada paksaan dari pihak mana pun dan bersedia menanggung semua konsekwensi dari pelanggaran atas pernyataan ini.',
    x: leftX,
    y,
    maxWidthMm: rightX - leftX,
    fontSize: 10,
    lineHeightMm: 4.5,
    align: 'justify',
    spaceAfterMm: 11,
  });

  const paktaExtraSig = resolveAdditionalSignatureColumns({
    category: 'pakta-integritas',
    signatureConfig: request.signatureConfig,
    approverFallbackTitle:
      identity.directSupervisorPosition ||
      resolveDefaultSupervisorPosition(identity.position) ||
      undefined,
    approverFallbackName: supervisorNameFallback,
  });

  const effectiveLabel = request.details.effectiveDate
    ? formatDateZeroPaddedId(request.details.effectiveDate)
    : '................';
  drawHrgaCityDateByCount(doc, {
    text: `${resolveDocumentIssueCity(request.issueCity)}, ${effectiveLabel}`,
    leftX,
    rightX,
    y,
    fontSize: 10,
    signerCount: 1 + paktaExtraSig.orderedAdditionalColumns.length,
  });
  y += 7;
  const signerText = identity.fullName.trim()
    ? `**( ${identity.fullName.trim()} )**`
    : '(.................................)';

  let paktaBottomY = y;
  if (paktaExtraSig.orderedAdditionalColumns.length > 0) {
    paktaBottomY = drawHrgaSignatureColumnsGrid(doc, {
      columns: [
        {
          headerLines: ['Yang membuat Pernyataan,'],
          nameText: signerText,
        },
        ...paktaExtraSig.orderedAdditionalColumns.map((col) => ({
          headerLines: [col.header],
          nameText: col.signerName
            ? `**__${col.signerName}__**`
            : '(.................................)',
          roleLines: col.roleTitle ? [col.roleTitle] : [],
        })),
      ],
      leftX,
      rightX,
      y,
      gapHeightMm: 28,
      fontSize: 10,
      lineHeightMm: 4.5,
    });
  } else {
    drawRichLeftLine(doc, {
      text: 'Yang membuat Pernyataan,',
      x: leftX,
      y,
      fontSize: 10,
    });
    y += 28;
    drawRichLeftLine(doc, { text: signerText, x: leftX, y, fontSize: 10 });
    paktaBottomY = y;
  }
  const paktaTembusan = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  drawDocumentTembusanPdf(doc, {
    lines: paktaTembusan,
    leftX,
    startY: paktaBottomY + 14,
    maxWidthMm: rightX - leftX,
    bottomLimitMm: 274,
    newPageTopY: 24,
  });

  const pageCount = doc.getNumberOfPages();
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename: makePdfFilename(request),
    pageCount,
    title: `Pakta Integritas - ${identity.fullName}`,
  };
}

// ---------------------------------------------------------------------------
// 4. Perjanjian Bersama Kompensasi (PB Kompensasi — 1 Page, No Kop)
// ---------------------------------------------------------------------------
export function buildPbKompensasiPdf(
  request: Extract<SubmissionRequest, { category: 'pb-kompensasi' }>,
  companyName: string,
  employeeRecord?: EmployeeRecord | null,
): GeneratedHrgaPdfResult {
  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: request.details.employeeSnapshot,
    employeeRecord,
  });
  const details = request.details;
  const letterNumber =
    details.letterNumber?.trim() ||
    generateHrgaOfficialLetterNumber('pb-kompensasi', request.requestDate, request.documentNumber);

  const doc = createA4PdfDoc({
    title: `Perjanjian Bersama Kompensasi - ${identity.fullName}`,
    subject: `PB Kompensasi (${letterNumber})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  const leftX = 20;
  const rightX = 190;
  const maxWidth = rightX - leftX;
  const bottomLimit = 272;
  let y = 18;

  drawRichCenteredLine(doc, { text: '**__PERJANJIAN BERSAMA__**', y, fontSize: 11 });
  y += 4.3;
  drawRichCenteredLine(doc, {
    text: `**${stripLetterNumberDisplayPrefix(letterNumber)}**`,
    y,
    fontSize: 9.8,
  });
  y += 4.3;
  drawRichCenteredLine(doc, {
    text: 'Tentang : Berakhirnya Perjanjian Kerja',
    y,
    fontSize: 9.8,
  });
  y += 8.5;

  drawRichLeftLine(doc, {
    text: 'Yang bertanda tangan dibawah ini:',
    x: leftX,
    y,
    fontSize: 9.5,
  });
  y += 5;

  const repName = formatContractPersonName(
    details.representativeName?.trim() || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName,
  );
  const repTitle =
    details.representativeTitle?.trim() || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerTitle;

  y = drawRichParagraph(doc, {
    text: `${PMPI_OFFICIAL_ENTITY.companyNameFull}, berkedudukan di ${PMPI_OFFICIAL_ENTITY.legalDomicileFull}, dalam hal ini diwakili oleh **${repName}** selaku *${repTitle}*, untuk selanjutnya disebut sebagai **“Pihak Pertama”.**`,
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    prefix: 'I.',
    hangingIndentMm: 7,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    spaceAfterMm: 2.5,
  });

  const p2Rows: Array<{ label: string; value: string }> = [
    { label: 'Nama', value: identity.fullName },
    { label: 'Bagian', value: identity.position },
    { label: 'NIK (KTP)', value: identity.nationalId },
    { label: 'Tempat/Tgl Lahir', value: identity.birthPlaceDate },
    { label: 'Alamat sesuai KTP', value: identity.ktpAddress },
  ];

  let firstP2 = true;
  for (const row of p2Rows) {
    if (firstP2) {
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(9.2);
      doc.text('II.', leftX, y);
      firstP2 = false;
    }
    y = drawAlignedColonField(doc, {
      label: row.label,
      value: row.value,
      labelX: leftX + 7,
      colonX: 62,
      valueX: 66,
      rightMarginX: rightX,
      y,
      fontSize: 9.2,
      lineHeightMm: 3.9,
    });
  }

  y = drawRichParagraph(doc, {
    text: 'Bertindak untuk dan atas namanya sendiri, untuk selanjutnya disebut sebagai **“Pihak Kedua”.**',
    x: leftX,
    y: y + 0.5,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    spaceAfterMm: 2.5,
  });

  y = drawRichParagraph(doc, {
    text: '**Pihak Pertama** dan **Pihak Kedua** secara bersama-sama disebut **Para Pihak** dan masing-masing disebut **“Pihak”.**',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    spaceAfterMm: 2.5,
  });

  const dateParts = formatLegalDateSentenceParts(request.requestDate);
  y = drawRichParagraph(doc, {
    text: `Pada hari ini, **${dateParts.dayUpper}** tanggal **${dateParts.dateWordsUpper}** bulan **${dateParts.monthUpper}** tahun **${dateParts.yearWordsUpper}**, **Para Pihak** telah mengadakan kesepakatan atas berakhirnya Perjanjian Kerja, dan dituangkan dalam bentuk Perjanjian Bersama (PB), dengan dasar dan pertimbangan sebagai berikut :`,
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    align: 'justify',
    spaceAfterMm: 2.5,
  });

  y = drawRichParagraph(doc, {
    text: `Bahwa **Pihak Pertama** adalah Perusahaan yang bergerak di bidang ${PMPI_OFFICIAL_ENTITY.businessLine}, sedangkan **Pihak Kedua** adalah Pekerja pada **Pihak Pertama**;`,
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    prefix: 'A.',
    hangingIndentMm: 7,
    align: 'justify',
    spaceAfterMm: 1.5,
  });

  y = drawRichParagraph(doc, {
    text: 'Bahwa, **Para Pihak** membuat kesepakatan bersama yang dituangkan dalam Perjanjian Bersama dengan syarat dan ketentuan sebagai berikut :',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    prefix: 'B.',
    hangingIndentMm: 7,
    align: 'justify',
    spaceAfterMm: 3,
  });

  // Pasal 1
  drawRichCenteredLine(doc, { text: '**Pasal 1**', y, fontSize: 9.5 });
  y += 4.3;

  const pkwtNo = details.pkwtNumber?.trim() || '-';
  const pkwtDateLabel = details.pkwtDate
    ? formatDateZeroPaddedId(details.pkwtDate)
    : details.joinDate
      ? formatDateZeroPaddedId(details.joinDate)
      : '-';
  const joinLabel = details.joinDate
    ? formatDateZeroPaddedId(details.joinDate)
    : pkwtDateLabel;
  const effectiveLabel = details.effectiveDate
    ? formatDateZeroPaddedId(details.effectiveDate)
    : '................';

  const parsedAmount = parseRupiahAmount(details.compensationAmount);
  const amountText =
    parsedAmount !== null
      ? formatRupiahWithTerbilang(parsedAmount)
      : details.compensationAmount?.trim() ||
        details.compensationSummary?.trim() ||
        'sesuai kesepakatan tertulis';

  y = drawRichParagraph(doc, {
    text: `Bahwa, **Para Pihak** saling mengikatkan diri berdasarkan Perjanjian Kerja Waktu Tertentu (PKWT) Nomor ${stripLetterNumberDisplayPrefix(pkwtNo)}, tanggal ${pkwtDateLabel}, dengan masa PKWT ${joinLabel} – ${effectiveLabel};`,
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    prefix: '(1)',
    hangingIndentMm: 7,
    align: 'justify',
    spaceAfterMm: 1.2,
  });

  y = drawRichParagraph(doc, {
    text: `Bahwa PKWT sebagaimana disebutkan Pasal 1 ayat (1) diatas dinyatakan berakhir sejak tanggal ${effectiveLabel};`,
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    prefix: '(2)',
    hangingIndentMm: 7,
    align: 'justify',
    spaceAfterMm: 1.2,
  });

  y = drawRichParagraph(doc, {
    text: `Bahwa, atas berakhirnya PKWT sebagaimana ketentuan pasal 1 ayat (1) diatas, **Pihak Pertama** sepakat memberikan kompensasi, dan **Pihak Kedua** sepakat menerima kompensasi sesuai dengan ketentuan yang berlaku termasuk ketentuan internal dari **Pihak Pertama**, yaitu sebesar **${amountText}** belum termasuk pajak sesuai dengan ketentuan yang berlaku dan ditanggung oleh **Pihak Kedua** dan dibayarkan melalui transfer Bank ke rekening Bank **Pihak Kedua**.`,
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    prefix: '(3)',
    hangingIndentMm: 7,
    align: 'justify',
    spaceAfterMm: 3,
  });

  // Pasal 2
  drawRichCenteredLine(doc, { text: '**Pasal 2**', y, fontSize: 9.5 });
  y += 4.3;
  y = drawRichParagraph(doc, {
    text: 'Bahwa, apabila **Pihak Pertama** telah melaksanakan kewajibannya sebagaimana yang ditentukan pada Pasal 1 ayat (3) diatas, maka hak dan kewajiban yang timbul antara **Para Pihak** telah selesai secara tuntas.',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    align: 'justify',
    spaceAfterMm: 3,
  });

  // Pasal 3
  drawRichCenteredLine(doc, { text: '**Pasal 3**', y, fontSize: 9.5 });
  y += 4.3;
  y = drawRichParagraph(doc, {
    text: 'Bahwa, dengan berakhirnya PKWT antara **Pihak Pertama** dengan **Pihak Kedua**, maka di kemudian hari, **Para Pihak** sepakat tidak akan melakukan tuntutan – tuntutan hukum, baik tuntutan Pidana, tuntutan Perdata, maupun tuntutan hak – hak hubungan kerja yang diatur dalam Undang – undang Ketenagakerjaan dan/atau aturan pelaksananya atau ketentuan turunannya.',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    align: 'justify',
    spaceAfterMm: 3,
  });

  // Closing & signatures
  y = ensurePdfPageSpace(doc, y, 48, { bottomLimitMm: bottomLimit });
  y = drawRichParagraph(doc, {
    text: 'Demikian Perjanjian Bersama (PB) ini dibuat dalam rangkap 2 (dua), ditandatangani oleh **Para Pihak** diatas kertas bermeterai cukup dan masing-masing rangkap memiliki kekuatan hukum yang sama.',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    align: 'justify',
    spaceAfterMm: 4,
  });

  const pbKompExtraSig = resolveAdditionalSignatureColumns({
    category: 'pb-kompensasi',
    signatureConfig: request.signatureConfig,
  });

  drawHrgaCityDateByCount(doc, {
    text: `${resolveDocumentIssueCity(request.issueCity)}, ${
      request.requestDate ? formatDateZeroPaddedId(request.requestDate) : '................'
    }`,
    leftX,
    rightX,
    y,
    fontSize: 9.2,
    signerCount: 2 + pbKompExtraSig.orderedAdditionalColumns.length,
  });
  y += 4.5;

  let sigBottomY = drawHrgaSignatureColumnsGrid(doc, {
    columns: [
      {
        headerLines: ['**Pihak Pertama,**'],
        nameText: `**__${repName}__**`,
        roleLines: [`*${repTitle}*`],
      },
      {
        headerLines: ['**Pihak Kedua,**'],
        nameText: identity.fullName.trim()
          ? `**${identity.fullName.trim()}**`
          : '(.................................)',
      },
    ],
    leftX,
    rightX,
    y,
    gapHeightMm: 20,
    fontSize: 9.2,
    lineHeightMm: 4.1,
  });
  if (pbKompExtraSig.orderedAdditionalColumns.length > 0) {
    sigBottomY = drawHrgaBilateralExtraSignersRow(doc, {
      additionalColumns: pbKompExtraSig.orderedAdditionalColumns,
      leftX,
      rightX,
      y,
      fontSize: 9.0,
      bottomLimitMm: bottomLimit,
    });
  }

  const pbKompTembusan = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  drawDocumentTembusanPdf(doc, {
    lines: pbKompTembusan,
    leftX,
    startY: sigBottomY + 14,
    maxWidthMm: maxWidth,
    bottomLimitMm: bottomLimit,
    newPageTopY: 22,
    fontSize: 9.2,
  });

  const pageCount = stampSimplePageXofYFooter(doc, 188, 283);
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename: makePdfFilename(request),
    pageCount,
    title: `Perjanjian Bersama Kompensasi - ${identity.fullName}`,
  };
}

// ---------------------------------------------------------------------------
// 5. Perjanjian Bersama Pengakhiran Hubungan Kerja (PB PHK — 1 Page, No Kop)
// ---------------------------------------------------------------------------
export function buildPbPhkPdf(
  request: Extract<SubmissionRequest, { category: 'surat-phk' }>,
  companyName: string,
  employeeRecord?: EmployeeRecord | null,
): GeneratedHrgaPdfResult {
  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: request.details.employeeSnapshot,
    employeeRecord,
  });
  const details = request.details;
  const letterNumber =
    details.letterNumber?.trim() ||
    generateHrgaOfficialLetterNumber('surat-phk', request.requestDate, request.documentNumber);

  const doc = createA4PdfDoc({
    title: `Perjanjian Bersama PHK - ${identity.fullName}`,
    subject: `PB Pengakhiran Hubungan Kerja (${letterNumber})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  const leftX = 20;
  const rightX = 190;
  const maxWidth = rightX - leftX;
  const bottomLimit = 272;
  let y = 18;

  drawRichCenteredLine(doc, { text: '**__PERJANJIAN BERSAMA__**', y, fontSize: 11 });
  y += 4.3;
  drawRichCenteredLine(doc, {
    text: `**${stripLetterNumberDisplayPrefix(letterNumber)}**`,
    y,
    fontSize: 9.8,
  });
  y += 4.3;
  drawRichCenteredLine(doc, {
    text: 'Tentang : Pengakhiran Hubungan Kerja',
    y,
    fontSize: 9.8,
  });
  y += 8.5;

  drawRichLeftLine(doc, {
    text: 'Yang bertanda tangan dibawah ini:',
    x: leftX,
    y,
    fontSize: 9.5,
  });
  y += 5;

  const repName = formatContractPersonName(
    details.representativeName?.trim() || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName,
  );
  const repTitle =
    details.representativeTitle?.trim() || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerTitle;

  y = drawRichParagraph(doc, {
    text: `${PMPI_OFFICIAL_ENTITY.companyNameFull}, berkedudukan di ${PMPI_OFFICIAL_ENTITY.legalDomicileFull}, dalam hal ini diwakili oleh **${repName}** selaku *${repTitle}*, untuk selanjutnya disebut sebagai **“Pihak Pertama”.**`,
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    prefix: 'I.',
    hangingIndentMm: 7,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    spaceAfterMm: 2.5,
  });

  const p2Rows: Array<{ label: string; value: string }> = [
    { label: 'Nama', value: identity.fullName },
    { label: 'Bagian', value: identity.position },
    { label: 'NIK (KTP)', value: identity.nationalId },
    { label: 'Tempat/Tgl Lahir', value: identity.birthPlaceDate },
    { label: 'Alamat sesuai KTP', value: identity.ktpAddress },
  ];

  let firstP2 = true;
  for (const row of p2Rows) {
    if (firstP2) {
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(9.2);
      doc.text('II.', leftX, y);
      firstP2 = false;
    }
    y = drawAlignedColonField(doc, {
      label: row.label,
      value: row.value,
      labelX: leftX + 7,
      colonX: 62,
      valueX: 66,
      rightMarginX: rightX,
      y,
      fontSize: 9.2,
      lineHeightMm: 3.9,
    });
  }

  y = drawRichParagraph(doc, {
    text: 'Bertindak untuk dan atas namanya sendiri, untuk selanjutnya disebut sebagai **“Pihak Kedua”.**',
    x: leftX,
    y: y + 0.5,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    spaceAfterMm: 2.5,
  });

  y = drawRichParagraph(doc, {
    text: '**Pihak Pertama** dan **Pihak Kedua** secara bersama-sama disebut **Para Pihak** dan masing-masing disebut **“Pihak”.**',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    spaceAfterMm: 2.5,
  });

  const dateParts = formatLegalDateSentenceParts(request.requestDate);
  y = drawRichParagraph(doc, {
    text: `Pada hari ini **${dateParts.dayUpper}** tanggal **${dateParts.dateWordsUpper}** bulan **${dateParts.monthUpper}** tahun **${dateParts.yearWordsUpper}**, **Para Pihak** telah mengadakan kesepakatan atas berakhirnya Perjanjian Kerja, dan dituangkan dalam bentuk Perjanjian Bersama (PB), dengan dasar dan pertimbangan sebagai berikut :`,
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    align: 'justify',
    spaceAfterMm: 2.5,
  });

  const pkwtNo = details.pkwtNumber?.trim() || '-';
  const pkwtDateLabel = details.pkwtDate
    ? formatDateZeroPaddedId(details.pkwtDate)
    : details.joinDate
      ? formatDateZeroPaddedId(details.joinDate)
      : details.effectiveDate
        ? formatDateZeroPaddedId(details.effectiveDate)
        : '................';

  y = drawRichParagraph(doc, {
    text: `Bahwa **Pihak Pertama** adalah Perusahaan yang bergerak di bidang ${PMPI_OFFICIAL_ENTITY.businessLine}, sedangkan **Pihak Kedua** adalah Pekerja pada **Pihak Pertama**;`,
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    prefix: 'A.',
    hangingIndentMm: 7,
    align: 'justify',
    spaceAfterMm: 1.4,
  });

  y = drawRichParagraph(doc, {
    text: `Bahwa, **Para Pihak** sebelumnya terikat dalam Perjanjian Kerja Waktu Tertentu (PKWT) Nomor ${stripLetterNumberDisplayPrefix(pkwtNo)} tanggal ${pkwtDateLabel}, selanjutnya disebut dengan PKWT;`,
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    prefix: 'B.',
    hangingIndentMm: 7,
    align: 'justify',
    spaceAfterMm: 1.4,
  });

  y = drawRichParagraph(doc, {
    text: 'Bahwa, **Para Pihak** telah membuat kesepakatan bersama yang dituangkan dalam Perjanjian Bersama dengan syarat dan ketentuan sebagai berikut :',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    prefix: 'C.',
    hangingIndentMm: 7,
    align: 'justify',
    spaceAfterMm: 3,
  });

  // Pasal 1
  drawRichCenteredLine(doc, { text: '**Pasal 1**', y, fontSize: 9.5 });
  y += 4.3;

  y = drawRichParagraph(doc, {
    text: 'Bahwa, apabila berdasarkan evaluasi dari **Pihak Pertama** kepada **Pihak Kedua** yang tidak menunjukkan kinerja yang baik dan memenuhi target yang ditentukan; dan/atau',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    prefix: '(1)',
    hangingIndentMm: 7,
    align: 'justify',
    spaceAfterMm: 1.2,
  });

  y = drawRichParagraph(doc, {
    text: 'Bahwa, apabila **Pihak Kedua** melakukan pelanggaran sebagaimana tercantum dalam Peraturan Perusahaan dan aturan turunannya; dan/atau',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    prefix: '(2)',
    hangingIndentMm: 7,
    align: 'justify',
    spaceAfterMm: 1.2,
  });

  y = drawRichParagraph(doc, {
    text: 'Bahwa, apabila **Pihak Kedua** mengundurkan diri atas kemauan sendiri,',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    prefix: '(3)',
    hangingIndentMm: 7,
    align: 'justify',
    spaceAfterMm: 2.5,
  });

  y = drawRichParagraph(doc, {
    text: 'Maka sesuai dengan Pasal 3 ayat 3 yang tercantum dalam PKWT, **Pihak Kedua** menyatakan melepaskan hak yang tercantum dalam Pasal 62 Undang-Undang Nomor 13 Tahun 2003 tentang Ketenagakerjaan atas pengakhiran hubungan kerja dan tidak menuntut atas ganti rugi kepada **Pihak Pertama**;',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    align: 'justify',
    spaceAfterMm: 3,
  });

  // Pasal 2
  drawRichCenteredLine(doc, { text: '**Pasal 2**', y, fontSize: 9.5 });
  y += 4.3;

  y = drawRichParagraph(doc, {
    text: 'Bahwa, dengan berakhirnya hubungan kerja antara **Pihak Pertama** dengan **Pihak Kedua**, maka telah selesai secara tuntas dan hubungan kerja dinyatakan berakhir/ atau putus;',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    prefix: '(1)',
    hangingIndentMm: 7,
    align: 'justify',
    spaceAfterMm: 1.2,
  });

  y = drawRichParagraph(doc, {
    text: 'Bahwa, dengan berakhirnya hubungan kerja antara **Pihak Pertama** dengan **Pihak Kedua**, maka di kemudian hari, **Para Pihak** sepakat tidak akan melakukan tuntutan – tuntutan hukum, baik tuntutan Pidana, tuntutan Perdata, maupun tuntutan hak – hak hubungan kerja yang diatur dalam Undang – undang Ketenagakerjaan dan/atau aturan pelaksananya atau ketentuan turunannya.',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    prefix: '(2)',
    hangingIndentMm: 7,
    align: 'justify',
    spaceAfterMm: 3,
  });

  // Closing & signatures
  y = ensurePdfPageSpace(doc, y, 48, { bottomLimitMm: bottomLimit });
  y = drawRichParagraph(doc, {
    text: 'Demikian Perjanjian Bersama (PB) ini dibuat dalam rangkap 2 (dua), ditandatangani oleh **Para Pihak** diatas kertas bermeterai cukup dan masing-masing rangkap memiliki kekuatan hukum yang sama.',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.2,
    lineHeightMm: 4.0,
    align: 'justify',
    spaceAfterMm: 4,
  });

  const pbPhkExtraSig = resolveAdditionalSignatureColumns({
    category: 'surat-phk',
    signatureConfig: request.signatureConfig,
  });

  drawHrgaCityDateByCount(doc, {
    text: `${resolveDocumentIssueCity(request.issueCity)}, ${
      request.requestDate ? formatDateZeroPaddedId(request.requestDate) : '................'
    }`,
    leftX,
    rightX,
    y,
    fontSize: 9.2,
    signerCount: 2 + pbPhkExtraSig.orderedAdditionalColumns.length,
  });
  y += 4.5;

  let sigBottomY = drawHrgaSignatureColumnsGrid(doc, {
    columns: [
      {
        headerLines: ['**Pihak Pertama,**'],
        nameText: `**__${repName}__**`,
        roleLines: [`*${repTitle}*`],
      },
      {
        headerLines: ['**Pihak Kedua,**'],
        nameText: identity.fullName.trim()
          ? `**${identity.fullName.trim()}**`
          : '(.................................)',
      },
    ],
    leftX,
    rightX,
    y,
    gapHeightMm: 20,
    fontSize: 9.2,
    lineHeightMm: 4.1,
  });
  if (pbPhkExtraSig.orderedAdditionalColumns.length > 0) {
    sigBottomY = drawHrgaBilateralExtraSignersRow(doc, {
      additionalColumns: pbPhkExtraSig.orderedAdditionalColumns,
      leftX,
      rightX,
      y,
      fontSize: 9.0,
      bottomLimitMm: bottomLimit,
    });
  }

  const pbPhkTembusan = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  drawDocumentTembusanPdf(doc, {
    lines: pbPhkTembusan,
    leftX,
    startY: sigBottomY + 14,
    maxWidthMm: maxWidth,
    bottomLimitMm: bottomLimit,
    newPageTopY: 22,
    fontSize: 9.2,
  });

  const pageCount = stampSimplePageXofYFooter(doc, 188, 283);
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename: makePdfFilename(request),
    pageCount,
    title: `Perjanjian Bersama PHK - ${identity.fullName}`,
  };
}

// ---------------------------------------------------------------------------
// 6. Surat Referensi Kerja (Bilingual ID/EN — 1 Page with Kop Surat)
// ---------------------------------------------------------------------------
export function buildReferensiKerjaPdf(
  request: Extract<SubmissionRequest, { category: 'surat-referensi' }>,
  companyName: string,
  employeeRecord?: EmployeeRecord | null,
  supervisorNameFallback?: string | null,
): GeneratedHrgaPdfResult {
  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: request.details.employeeSnapshot,
    employeeRecord,
  });
  const details = request.details;
  const letterNumber =
    details.letterNumber?.trim() ||
    generateHrgaOfficialLetterNumber('surat-referensi', request.requestDate, request.documentNumber);

  const doc = createA4PdfDoc({
    title: `Surat Referensi Kerja - ${identity.fullName}`,
    subject: `Surat Referensi Kerja (${letterNumber})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  const leftX = 20;
  const rightX = 190;
  let y = drawPmpiKopSurat(doc, 9);

  drawRichCenteredLine(doc, { text: '**__SURAT REFERENSI KERJA__**', y, fontSize: 12 });
  y += 5;
  drawRichCenteredLine(doc, {
    text: `**${stripLetterNumberDisplayPrefix(letterNumber)}**`,
    y,
    fontSize: 10,
  });
  y += 10;

  drawRichLeftLine(doc, { text: 'Dengan ini menerangkan bahwa', x: leftX, y, fontSize: 10 });
  y += 4.2;
  drawRichLeftLine(doc, { text: '*This is to certify that*', x: leftX, y, fontSize: 8.5 });
  y += 8;

  y = drawBilingualFieldRow(doc, {
    labelId: 'Nama',
    labelEn: 'Name',
    valueLines: [{ text: identity.fullName }],
    y,
  });

  y = drawBilingualFieldRow(doc, {
    labelId: 'NIK',
    labelEn: 'Identity Card Number',
    valueLines: [{ text: identity.nationalId }],
    y,
  });

  y = drawBilingualFieldRow(doc, {
    labelId: 'Jabatan',
    labelEn: 'Job Title',
    valueLines: [{ text: identity.position }],
    y,
  });

  y = drawBilingualFieldRow(doc, {
    labelId: 'Alamat',
    labelEn: 'Address',
    valueLines: [{ text: identity.ktpAddress }],
    y,
  });

  const tenure = calculateBilingualTenure(details.joinDate, details.endDate);
  y = drawBilingualFieldRow(doc, {
    labelId: 'Masa kerja',
    labelEn: 'Period of employment',
    valueLines: [
      { text: tenure.idLabel },
      { text: `(${tenure.enLabel})`, style: 'normal' },
    ],
    y,
  });

  const reasonId = details.reason.trim() || '-';
  const reasonEn = translateReasonToEnglish(details.reason.trim(), details.reasonForLeavingEn);
  y = drawBilingualFieldRow(doc, {
    labelId: 'Alasan berhenti',
    labelEn: 'Reason for leaving',
    valueLines: [
      { text: reasonId },
      { text: `(${reasonEn})`, style: 'italic' },
    ],
    y,
  });

  y += 6;
  y = drawRichParagraph(doc, {
    text: `Kami mengucapkan terima kasih atas usaha dan dedikasi yang telah Saudara berikan kepada ${PMPI_OFFICIAL_ENTITY.companyNameFull} dan semoga prestasi dan keberhasilan senantiasa menyertai Saudara di masa mendatang.`,
    x: leftX,
    y,
    maxWidthMm: rightX - leftX,
    fontSize: 10,
    lineHeightMm: 4.4,
    align: 'justify',
    spaceAfterMm: 1.8,
  });

  y = drawRichParagraph(doc, {
    text: `*We would like to take this opportunity to thank you for your past efforts and contributions to ${PMPI_OFFICIAL_ENTITY.companyNameFull}, and wish you every success in the future.*`,
    x: leftX,
    y,
    maxWidthMm: rightX - leftX,
    fontSize: 8.8,
    lineHeightMm: 4.0,
    align: 'justify',
    spaceAfterMm: 10,
  });

  const repName = formatContractPersonName(
    details.representativeName?.trim() || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName,
  );
  const repTitle =
    details.representativeTitle?.trim() || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerTitle;

  const refExtraSig = resolveAdditionalSignatureColumns({
    category: 'surat-referensi',
    signatureConfig: request.signatureConfig,
    approverFallbackTitle:
      identity.directSupervisorPosition ||
      resolveDefaultSupervisorPosition(identity.position) ||
      undefined,
    approverFallbackName: supervisorNameFallback,
  });

  drawHrgaCityDateByCount(doc, {
    text: `${resolveDocumentIssueCity(request.issueCity)}, ${
      request.requestDate ? formatDateZeroPaddedId(request.requestDate) : '................'
    }`,
    leftX,
    rightX,
    y,
    fontSize: 10,
    signerCount: 1 + refExtraSig.orderedAdditionalColumns.length,
  });
  y += 4.5;

  if (refExtraSig.orderedAdditionalColumns.length > 0) {
    y = drawHrgaSignatureColumnsGrid(doc, {
      columns: [
        {
          headerLines: [PMPI_OFFICIAL_ENTITY.companyNameFull],
          nameText: `**__${repName}__**`,
          roleLines: [repTitle],
        },
        ...refExtraSig.orderedAdditionalColumns.map((col) => ({
          headerLines: [col.header],
          nameText: col.signerName
            ? `**__${col.signerName}__**`
            : '(.................................)',
          roleLines: col.roleTitle ? [col.roleTitle] : [],
        })),
      ],
      leftX,
      rightX,
      y,
      gapHeightMm: 23,
      fontSize: 10,
      lineHeightMm: 4.5,
    });
  } else {
    drawRichLeftLine(doc, {
      text: PMPI_OFFICIAL_ENTITY.companyNameFull,
      x: leftX,
      y,
      fontSize: 10,
    });
    y += 23;
    drawRichLeftLine(doc, { text: `**__${repName}__**`, x: leftX, y, fontSize: 10 });
    y += 4.5;
    drawRichLeftLine(doc, { text: repTitle, x: leftX, y, fontSize: 10 });
  }

  const refTembusan = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  drawDocumentTembusanPdf(doc, {
    lines: refTembusan,
    leftX,
    startY: y + 14,
    maxWidthMm: rightX - leftX,
    bottomLimitMm: 274,
    newPageTopY: 24,
  });

  const pageCount = doc.getNumberOfPages();
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename: makePdfFilename(request),
    pageCount,
    title: `Surat Referensi Kerja - ${identity.fullName}`,
  };
}

// ---------------------------------------------------------------------------
// 7. Surat Keterangan Kerja (SK Kerja — Bilingual ID/EN, 1 Page with Kop Surat)
// ---------------------------------------------------------------------------
export function buildSkKerjaPdf(
  request: Extract<SubmissionRequest, { category: 'sk-kerja' }>,
  companyName: string,
  employeeRecord?: EmployeeRecord | null,
  supervisorNameFallback?: string | null,
): GeneratedHrgaPdfResult {
  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: request.details.employeeSnapshot,
    employeeRecord,
  });
  const details = request.details;
  const letterNumber =
    details.letterNumber?.trim() ||
    generateHrgaOfficialLetterNumber('sk-kerja', request.requestDate, request.documentNumber);

  const doc = createA4PdfDoc({
    title: `Surat Keterangan Kerja - ${identity.fullName}`,
    subject: `Surat Keterangan Kerja (${letterNumber})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  const leftX = 20;
  const rightX = 190;
  let y = drawPmpiKopSurat(doc, 9);

  drawRichCenteredLine(doc, { text: '**__SURAT KETERANGAN KERJA__**', y, fontSize: 12 });
  y += 5;
  drawRichCenteredLine(doc, {
    text: `**${stripLetterNumberDisplayPrefix(letterNumber)}**`,
    y,
    fontSize: 10,
  });
  y += 10;

  drawRichLeftLine(doc, { text: 'Dengan ini menerangkan bahwa', x: leftX, y, fontSize: 10 });
  y += 4.2;
  drawRichLeftLine(doc, { text: '*This is to certify that*', x: leftX, y, fontSize: 8.5 });
  y += 8;

  y = drawBilingualFieldRow(doc, {
    labelId: 'Nama',
    labelEn: 'Name',
    valueLines: [{ text: identity.fullName }],
    y,
  });

  y = drawBilingualFieldRow(doc, {
    labelId: 'NIK',
    labelEn: 'Identity Card Number',
    valueLines: [{ text: identity.nationalId }],
    y,
  });

  y = drawBilingualFieldRow(doc, {
    labelId: 'Jabatan',
    labelEn: 'Job Title',
    valueLines: [{ text: identity.position }],
    y,
  });

  y = drawBilingualFieldRow(doc, {
    labelId: 'Alamat',
    labelEn: 'Address',
    valueLines: [{ text: identity.ktpAddress }],
    y,
  });

  const reasonForLeaving = details.reasonForLeaving?.trim();
  if (reasonForLeaving) {
    const reasonEn = translateReasonToEnglish(reasonForLeaving, details.reasonForLeavingEn);
    y = drawBilingualFieldRow(doc, {
      labelId: 'Alasan berhenti',
      labelEn: 'Reason for leaving',
      valueLines: [
        { text: reasonForLeaving },
        { text: `(${reasonEn})`, style: 'italic' },
      ],
      y,
    });
  }

  y += 6;
  const startLabel = details.joinDate
    ? formatDateZeroPaddedId(details.joinDate)
    : '................';
  const rawEndDate = details.endDate || request.requestDate;
  const endLabel = rawEndDate ? formatDateZeroPaddedId(rawEndDate) : '................';

  y = drawRichParagraph(doc, {
    text: `Adalah benar-benar Karyawan ${PMPI_OFFICIAL_ENTITY.companyNameFull} mulai **${startLabel}** sampai dengan **${endLabel}**.`,
    x: leftX,
    y,
    maxWidthMm: rightX - leftX,
    fontSize: 10,
    lineHeightMm: 4.5,
    align: 'justify',
    spaceAfterMm: 4.5,
  });

  const cleanPurpose = details.purpose.trim().replace(/^untuk\s+/i, '') || '................';
  y = drawRichParagraph(doc, {
    text: `Demikian surat keterangan ini dibuat dan diberikan untuk dipergunakan sebagai syarat untuk ${cleanPurpose}.`,
    x: leftX,
    y,
    maxWidthMm: rightX - leftX,
    fontSize: 10,
    lineHeightMm: 4.5,
    align: 'justify',
    spaceAfterMm: 10,
  });

  const repName = formatContractPersonName(
    details.representativeName?.trim() || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName,
  );
  const repTitle =
    details.representativeTitle?.trim() || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerTitle;

  const skExtraSig = resolveAdditionalSignatureColumns({
    category: 'sk-kerja',
    signatureConfig: request.signatureConfig,
    approverFallbackTitle:
      identity.directSupervisorPosition ||
      resolveDefaultSupervisorPosition(identity.position) ||
      undefined,
    approverFallbackName: supervisorNameFallback,
  });

  drawHrgaCityDateByCount(doc, {
    text: `${resolveDocumentIssueCity(request.issueCity)}, ${
      request.requestDate ? formatDateZeroPaddedId(request.requestDate) : '................'
    }`,
    leftX,
    rightX,
    y,
    fontSize: 10,
    signerCount: 1 + skExtraSig.orderedAdditionalColumns.length,
  });
  y += 4.5;

  if (skExtraSig.orderedAdditionalColumns.length > 0) {
    y = drawHrgaSignatureColumnsGrid(doc, {
      columns: [
        {
          headerLines: [PMPI_OFFICIAL_ENTITY.companyNameFull],
          nameText: `**__${repName}__**`,
          roleLines: [repTitle],
        },
        ...skExtraSig.orderedAdditionalColumns.map((col) => ({
          headerLines: [col.header],
          nameText: col.signerName
            ? `**__${col.signerName}__**`
            : '(.................................)',
          roleLines: col.roleTitle ? [col.roleTitle] : [],
        })),
      ],
      leftX,
      rightX,
      y,
      gapHeightMm: 23,
      fontSize: 10,
      lineHeightMm: 4.5,
    });
  } else {
    drawRichLeftLine(doc, {
      text: PMPI_OFFICIAL_ENTITY.companyNameFull,
      x: leftX,
      y,
      fontSize: 10,
    });
    y += 23;
    drawRichLeftLine(doc, { text: `**__${repName}__**`, x: leftX, y, fontSize: 10 });
    y += 4.5;
    drawRichLeftLine(doc, { text: repTitle, x: leftX, y, fontSize: 10 });
  }

  const skTembusan = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  drawDocumentTembusanPdf(doc, {
    lines: skTembusan,
    leftX,
    startY: y + 14,
    maxWidthMm: rightX - leftX,
    bottomLimitMm: 274,
    newPageTopY: 24,
  });

  const pageCount = doc.getNumberOfPages();
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename: makePdfFilename(request),
    pageCount,
    title: `Surat Keterangan Kerja - ${identity.fullName}`,
  };
}

// ---------------------------------------------------------------------------
// 8. Perjanjian Kerahasiaan / NDA (Official 10-Pasal Legal Template, Clean White)
// ---------------------------------------------------------------------------
export function buildPerjanjianKerahasiaanPdf(
  request: Extract<SubmissionRequest, { category: 'perjanjian-kerahasiaan' }>,
  companyName: string,
  employeeRecord?: EmployeeRecord | null,
): GeneratedHrgaPdfResult {
  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: request.details.employeeSnapshot,
    employeeRecord,
  });
  const details = request.details;
  const signDateIso = details.effectiveDate || request.requestDate;
  const letterNumber =
    details.letterNumber?.trim() ||
    generateHrgaOfficialLetterNumber(
      'perjanjian-kerahasiaan',
      signDateIso,
      request.documentNumber,
    );

  const doc = createA4PdfDoc({
    title: `Perjanjian Kerahasiaan - ${identity.fullName}`,
    subject: `Perjanjian Kerahasiaan (${letterNumber})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  const leftX = 22;
  const rightX = 188;
  const maxWidth = rightX - leftX;
  const bottomLimit = 264;
  const onNewPage = () => 24;
  let y = 24;

  drawRichCenteredLine(doc, {
    text: '**__PERJANJIAN KERAHASIAAN__**',
    y,
    fontSize: 12,
  });
  y += 5;
  drawRichCenteredLine(doc, {
    text: `**${stripLetterNumberDisplayPrefix(letterNumber)}**`,
    y,
    fontSize: 10.2,
  });
  y += 8.5;

  const repName = formatContractPersonName(
    details.representativeName?.trim() || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName,
  );
  const repTitle =
    details.representativeTitle?.trim() || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerTitle;

  const dateParts = formatLegalDateTitleCaseParts(signDateIso);
  y = drawRichParagraph(doc, {
    text: `Perjanjian Kerahasiaan ini (untuk selanjutnya disebut “Perjanjian”), dibuat dan ditandatangani pada hari ini, **${dateParts.dayTitle}** tanggal ***${dateParts.dateWordsTitle}*** bulan ***${dateParts.monthTitle}*** tahun ***${dateParts.yearWordsTitle}***, oleh dan antara:`,
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.8,
    lineHeightMm: 4.35,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 3,
  });

  // Party I
  const partyLabelX = leftX + 8;
  const partyColonX = leftX + 26;
  const partyValueX = leftX + 30;

  y = drawAlignedColonField(doc, {
    label: 'Nama',
    value: repName,
    labelX: partyLabelX,
    colonX: partyColonX,
    valueX: partyValueX,
    rightMarginX: rightX,
    y,
    fontSize: 9.8,
    lineHeightMm: 4.25,
    bottomLimitMm: bottomLimit,
    onNewPage,
  });
  y = drawAlignedColonField(doc, {
    label: 'Jabatan',
    value: repTitle,
    labelX: partyLabelX,
    colonX: partyColonX,
    valueX: partyValueX,
    rightMarginX: rightX,
    y,
    fontSize: 9.8,
    lineHeightMm: 4.25,
    bottomLimitMm: bottomLimit,
    onNewPage,
  });
  y = drawRichParagraph(doc, {
    text: 'Dalam hal ini mewakili PT Putra Mandiri Perkasa Indonesia, berkedudukan di Rukan Puri Mutiara Blok A Rendah No. 19, Jl. Griya Utama, Kelurahan Sunter Agung, Kecamatan Tanjung Priok, Kota Jakarta Utara, Provinsi DKI Jakarta. Selanjutnya disebut **“Pihak Pertama”**;',
    x: leftX,
    y: y + 0.8,
    maxWidthMm: maxWidth,
    fontSize: 9.8,
    lineHeightMm: 4.35,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 3,
  });

  // Party II
  y = drawAlignedColonField(doc, {
    label: 'Nama',
    value: identity.fullName || '-',
    labelX: partyLabelX,
    colonX: partyColonX,
    valueX: partyValueX,
    rightMarginX: rightX,
    y,
    fontSize: 9.8,
    lineHeightMm: 4.25,
    bottomLimitMm: bottomLimit,
    onNewPage,
  });
  y = drawAlignedColonField(doc, {
    label: 'Alamat',
    value: identity.ktpAddress !== '-' ? identity.ktpAddress : '-',
    labelX: partyLabelX,
    colonX: partyColonX,
    valueX: partyValueX,
    rightMarginX: rightX,
    y,
    fontSize: 9.8,
    lineHeightMm: 4.25,
    bottomLimitMm: bottomLimit,
    onNewPage,
  });
  y = drawAlignedColonField(doc, {
    label: 'Jabatan',
    value: identity.position || '-',
    labelX: partyLabelX,
    colonX: partyColonX,
    valueX: partyValueX,
    rightMarginX: rightX,
    y,
    fontSize: 9.8,
    lineHeightMm: 4.25,
    bottomLimitMm: bottomLimit,
    onNewPage,
  });
  y = drawRichParagraph(doc, {
    text: 'Dalam hal ini mewakili dirinya sendiri, selanjutnya disebut **“Pihak Kedua”**.',
    x: leftX,
    y: y + 0.8,
    maxWidthMm: maxWidth,
    fontSize: 9.8,
    lineHeightMm: 4.35,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 2.5,
  });

  y = drawRichParagraph(doc, {
    text: '**Pihak Pertama** dan **Pihak Kedua** selanjutnya masing-masing akan disebut sebagai “Pihak” dan secara bersama-sama akan disebut sebagai “Para Pihak”.',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.8,
    lineHeightMm: 4.35,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 2.8,
  });

  y = drawRichParagraph(doc, {
    text: '**Para Pihak** sebelumnya terlebih dahulu menerangkan hal-hal sebagai berikut :',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.8,
    lineHeightMm: 4.35,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 1.5,
  });

  const recitals: Array<{ num: string; text: string }> = [
    {
      num: '1.',
      text: 'Bahwa **Pihak Pertama** dan/atau perusahaan afiliasinya adalah perusahaan yang bergerak atau menjalankan usaha di bidang Perdagangan Eceran Alat-alat Pertukangan yang telah memiliki reputasi baik dan dikenal luas oleh masyarakat Indonesia;',
    },
    {
      num: '2.',
      text: 'Bahwa **Pihak Kedua** merupakan karyawan dan/atau bagian dari manajemen dari **Pihak Pertama** yang bekerja pada **Pihak Pertama**;',
    },
    {
      num: '3.',
      text: 'Bahwa **Pihak Pertama** selalu berusaha mengembangkan usahanya dengan cara-cara seperti namun tidak terbatas pada pengembangan produk-produk baru, strategi pemasaran, pelayanan pelanggan, dan metode bisnis;',
    },
    {
      num: '4.',
      text: 'Bahwa **Pihak Kedua** menyadari bahwa segala informasi yang diperoleh dari **Pihak Pertama** seperti yang dimaksud dalam Perjanjian ini merupakan informasi rahasia yang memiliki nilai ekonomi sehingga wajib dijaga kerahasiaannya.',
    },
  ];

  for (const item of recitals) {
    y = drawRichParagraph(doc, {
      text: item.text,
      x: leftX,
      y,
      maxWidthMm: maxWidth,
      fontSize: 9.8,
      lineHeightMm: 4.35,
      prefix: item.num,
      hangingIndentMm: 7,
      align: 'justify',
      bottomLimitMm: bottomLimit,
      onNewPage,
      spaceAfterMm: 1.2,
    });
  }

  y = drawRichParagraph(doc, {
    text: 'Oleh karenanya, selanjutnya **Para Pihak** dengan ini sepakat untuk membuat Perjanjian Kerahasiaan (selanjutnya disebut dengan **Perjanjian**) dengan syarat-syarat dan ketentuan sebagai berikut :',
    x: leftX,
    y: y + 1.2,
    maxWidthMm: maxWidth,
    fontSize: 9.8,
    lineHeightMm: 4.35,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 4,
  });

  const customScopeAddendum = details.confidentialityScope?.trim()
    ? [`Cakupan Informasi Rahasia tambahan yang berlaku khusus meliputi: ${details.confidentialityScope.trim()}.`]
    : [];
  const customYearsAddendum = details.postEmploymentYears?.trim()
    ? [`Ketentuan kewajiban menjaga kerahasiaan sebagaimana dimaksud berlaku sekurang-kurangnya selama **${details.postEmploymentYears.trim()}** setelah hubungan kerja berakhir atau selama Informasi Rahasia tersebut belum menjadi milik publik.`]
    : [];

  const articles: Array<{
    pasal: string;
    subtitle: string;
    items: Array<{ prefix?: string; text: string }>;
  }> = [
    {
      pasal: 'PASAL 1',
      subtitle: 'KEWAJIBAN MENJAGA KERAHASIAAN',
      items: [
        {
          text: '**Pihak Kedua** bersedia mentaati **Perjanjian**, Peraturan Perusahaan, Peraturan tentang Kerahasiaan dan ketentuan-ketentuan lain yang ditetapkan perusahaan maupun ketentuan Perundang-undangan baik yang telah berlaku maupun yang akan ada kemudian.',
        },
      ],
    },
    {
      pasal: 'PASAL 2',
      subtitle: 'INFORMASI RAHASIA',
      items: [
        {
          text: 'Sebagaimana digunakan pada **Perjanjian** ini, istilah **“Informasi Rahasia”** mencakup informasi apapun, termasuk, namun tidak terbatas pada segala informasi yang diberikan kepada **Pihak Kedua** yang tidak diketahui secara umum oleh khalayak dan memiliki nilai ekonomi yang digunakan dalam aktivitas usaha adalah data/informasi yang bersifat rahasia, termasuk tapi tidak terbatas pada media elektronik (*soft copy*), maupun pada media cetak (*hard copy*), produk-produk perusahaan, rencana produk yang akan dikeluarkan, daftar pelanggan termasuk alamat dan nomor telepon, konfigurasi informasi untuk perangkat lunak (*software*) dan/atau keras (*hardware*), daftar dan informasi mengenai pelanggan, pemasok, jenis produk, peralatan yang digunakan, pengetahuan keterampilan, proses dan rumusan, informasi mengenai produk, keuangan, penemuan baru, rencana dan strategi pemasaran, segala bentuk kekayaan intelektual, nilai lisensi, dan informasi terkait lainnya, yang diberikan oleh **Pihak Pertama** kepada **Pihak Kedua**, baik diberikan secara lisan atau tertulis atau diamati secara visual atau dikumpulkan dengan inspeksi atau dipelajari berdasarkan presentasi oleh **Pihak Kedua**, atau kombinasi dari apa pun di atas.',
        },
        ...customScopeAddendum.map((text) => ({ text })),
      ],
    },
    {
      pasal: 'PASAL 3',
      subtitle: 'JAMINAN PIHAK KEDUA TENTANG INFORMASI RAHASIA',
      items: [
        {
          prefix: '1.',
          text: '**Pihak Kedua** mengikatkan diri dan menjamin akan menjaga kerahasiaan atas segala Informasi Rahasia yang telah diketahui sejak **Pihak Kedua** bekerja pada **Pihak Pertama**, maupun akan diketahui dan diperoleh disaat ini maupun di kemudian hari oleh **Pihak Kedua** sehubungan dengan pekerjaan **Pihak Kedua** selama bekerja pada **Pihak Pertama**, baik berbentuk lisan maupun tertulis.',
        },
        {
          prefix: '2.',
          text: 'Terhadap segala Informasi Rahasia, **Pihak Kedua** akan menjaga kerahasiaannya dan tidak akan mengungkapkan atau membocorkannya kepada pihak manapun juga maupun untuk kepentingan apapun juga, tidak akan menggunakannya, memperbanyak, menyalin, baik untuk kepentingan pribadi maupun untuk kepentingan pihak manapun juga, tanpa seizin **Pihak Pertama**.',
        },
      ],
    },
    {
      pasal: 'PASAL 4',
      subtitle: 'KONFLIK KEPENTINGAN DAN NON KOMPETISI',
      items: [
        {
          prefix: '1.',
          text: '**Pihak Kedua** menyetujui bahwa tanpa persetujuan tertulis terlebih dahulu dari **Pihak Pertama**, **Pihak Kedua** dilarang bekerja dengan atau tanpa menerima upah atau imbalan apapun juga, baik langsung maupun tidak langsung, memberikan jasa konsultasi atau terlibat dalam kegiatan lain baik untuk diri sendiri maupun dengan perusahaan lain yang sejenis dengan usaha **Pihak Pertama** saat ini dan masa mendatang sehingga dapat menimbulkan konflik kepentingan bagi **Pihak Kedua** sebagai karyawan **Pihak Pertama**.',
        },
        {
          prefix: '2.',
          text: 'Apabila hubungan kerja antara **Para Pihak** berakhir dan **Pihak Kedua** terbukti melakukan aktivitas yang merugikan **Pihak Pertama**, maka **Pihak Pertama** dapat melakukan tuntutan atau gugatan baik perdata maupun pidana kepada **Pihak Kedua** dan segala resiko atas kerugian yang diderita **Pihak Pertama** menjadi tanggung jawab **Pihak Kedua** sepenuhnya.',
        },
      ],
    },
    {
      pasal: 'PASAL 5',
      subtitle: 'KETENTUAN DALAM HAL TERJADINYA PEMUTUSAN HUBUNGAN KERJA',
      items: [
        {
          prefix: '1.',
          text: 'Dalam hal terjadi pemutusan hubungan kerja baik karena mengundurkan diri ataupun pemutusan hubungan kerja dengan alasan apapun, **Pihak Kedua** wajib mengembalikan semua Informasi Rahasia, termasuk namun tidak terbatas pada dokumen, data dan catatan, baik dalam bentuk *hard copy* maupun *soft copy* maupun informasi lainnya yang berkaitan dengan tugas dan kewajibannya kepada **Pihak Pertama** sekurang-kurangnya 14 (empat belas) hari sebelum hari kerja terakhir bekerja dan menjamin tidak akan memproduksi ulang atau memperbanyak dalam bentuk apapun dan dengan alasan apapun juga;',
        },
        {
          prefix: '2.',
          text: '**Pihak Kedua** setelah berakhirnya hubungan kerja dengan **Pihak Pertama** mengikatkan diri dan menjamin untuk tidak mempengaruhi, mengajak, maupun merebut baik secara langsung maupun tidak langsung karyawan **Pihak Pertama** untuk bekerja di perusahaan milik **Pihak Kedua** maupun di perusahaan tempat **Pihak Kedua** bekerja;',
        },
        {
          prefix: '3.',
          text: '**Pihak Kedua** menyadari bahwa segala ikatan dengan **Pihak Pertama** selama bekerja adalah eksklusif dan rahasia dan **Pihak Kedua** tunduk pada ketentuan Pasal 322 dan Pasal 323 Kitab Undang-Undang Hukum Pidana dan Undang-Undang Nomor 30 Tahun 2000 Tentang Rahasia Dagang serta perubahannya dan/atau peraturan terkait lainnya;',
        },
        {
          prefix: '4.',
          text: '**Perjanjian** ini beserta seluruh ketentuan didalamnya akan tetap mengikat **Para Pihak** dan tidak berakhir walaupun hubungan kerja antara **Pihak Pertama** dan **Pihak Kedua** telah berakhir.',
        },
        ...customYearsAddendum.map((text) => ({ text })),
      ],
    },
    {
      pasal: 'PASAL 6',
      subtitle: 'SANKSI',
      items: [
        {
          prefix: '1.',
          text: 'Tanpa mengurangi ketentuan pada Undang-Undang Nomor 30 Tahun 2000 Tentang Rahasia Dagang *juncto* Kitab Undang-Undang Hukum Pidana dan/atau perubahannya serta peraturan terkait lainnya, apabila **Pihak Kedua** melakukan pelanggaran terhadap **Perjanjian** ini, maka **Pihak Kedua** akan dikenakan sanksi sesuai dengan ketentuan hukum yang berlaku;',
        },
        {
          prefix: '2.',
          text: 'Apabila **Pihak Kedua** melanggar ketentuan-ketentuan dalam Perjanjian Kerahasiaan ini, dan/atau dengan sengaja membuka rahasia yang wajib disimpannya karena jabatannya, baik yang sekarang ada maupun yang dahulu ada, dan/atau dengan sengaja memberitahukan hal-hal khusus tentang suatu perusahaan dagang, di mana **Pihak Kedua** bekerja atau dahulu bekerja, yang harus dirahasiakannya, dan/atau melakukan pelanggaran rahasia dagang yang diatur dalam Undang-Undang Nomor 30 Tahun 2000 mengenai Rahasia Dagang dan/atau perubahannya serta peraturan terkait lainnya, maka **Pihak Kedua** akan dikenakan sanksi sesuai ketentuan Pasal 322 dan Pasal 323 Kitab Undang-Undang Hukum Pidana dan Pasal 17 Undang-Undang Nomor 30 Tahun 2000 mengenai Rahasia Dagang dan/atau perubahannya maupun ketentuan perundang-undangan lain yang berlaku.',
        },
      ],
    },
    {
      pasal: 'PASAL 7',
      subtitle: 'PENYELESAIAN SENGKETA',
      items: [
        {
          prefix: '1.',
          text: '**Para Pihak** dalam **Perjanjian** ini sepakat untuk memberlakukan dan menafsirkan isi **Perjanjian** ini menurut hukum yang berlaku di dalam wilayah Negara Republik Indonesia.',
        },
        {
          prefix: '2.',
          text: 'Dalam hal terjadinya sengketa atau perselisihan dalam pelaksanaan atau penafsiran yang timbul atau berkaitan dengan **Perjanjian** ini maka dalam waktu 30 (tiga puluh) hari kalender **Para Pihak** akan menyelesaikannya secara musyawarah dan dengan penuh itikad baik. **Para Pihak** akan memberitahukan kepada Pihak lainnya mengenai timbulnya suatu perselisihan atau persengketaan tersebut secara tertulis dan meminta agar dapat diadakan musyawarah untuk mufakat.',
        },
        {
          prefix: '3.',
          text: 'Apabila hingga jangka waktu yang ditentukan jalan musyawarah tersebut tidak dapat menyelesaikan perselisihan dan persengketaan yang timbul, maka **Para Pihak** sepakat bahwa perselisihan atau persengketaan itu akan diselesaikan oleh majelis arbiter Badan Arbitrase Nasional Indonesia (BANI) di Jakarta, dengan peraturan BANI yang berlaku.',
        },
      ],
    },
    {
      pasal: 'PASAL 8',
      subtitle: 'HUKUM YANG BERLAKU',
      items: [
        {
          text: '**Perjanjian** ini diatur oleh dan ditafsirkan berdasarkan hukum negara Republik Indonesia.',
        },
      ],
    },
    {
      pasal: 'PASAL 9',
      subtitle: 'SALINAN',
      items: [
        {
          text: '**Perjanjian** ini dapat ditandatangani dalam dua (2) salinan terpisah dan seluruh salinan secara keseluruhan akan dianggap sebagai satu instrumen dan akan memiliki kekuatan yang sama.',
        },
      ],
    },
    {
      pasal: 'PASAL 10',
      subtitle: 'KETERPISAHAN',
      items: [
        {
          text: 'Jika salah satu atau beberapa ketentuan dalam **Perjanjian** ini pada kemudian hari berdasarkan hukum menjadi tidak sah, tidak berlaku, atau tidak dapat dilaksanakan maka ketentuan-ketentuan lain tetap berlaku secara penuh.',
        },
      ],
    },
  ];

  for (const article of articles) {
    y = ensurePdfPageSpace(doc, y, 22, { bottomLimitMm: bottomLimit, onNewPage });
    drawRichCenteredLine(doc, { text: `**${article.pasal}**`, y, fontSize: 10 });
    y += 4.3;
    drawRichCenteredLine(doc, { text: `**${article.subtitle}**`, y, fontSize: 10 });
    y += 6;

    for (const item of article.items) {
      y = drawRichParagraph(doc, {
        text: item.text,
        x: leftX,
        y,
        maxWidthMm: maxWidth,
        fontSize: 9.8,
        lineHeightMm: 4.35,
        prefix: item.prefix,
        hangingIndentMm: item.prefix ? 7 : 0,
        align: 'justify',
        bottomLimitMm: bottomLimit,
        onNewPage,
        spaceAfterMm: 1.2,
      });
    }

    y += 3;
  }

  y = ensurePdfPageSpace(doc, y + 1, 53, { bottomLimitMm: bottomLimit, onNewPage });
  y = drawRichParagraph(doc, {
    text: 'Demikian **Perjanjian** ini telah dimengerti, dipahami, dan disetujui untuk kemudian ditandatangani dan dilaksanakan dengan penuh itikad baik oleh **Para Pihak**.',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 9.8,
    lineHeightMm: 4.35,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 7,
  });

  const ndaExtraSig = resolveAdditionalSignatureColumns({
    category: 'perjanjian-kerahasiaan',
    signatureConfig: request.signatureConfig,
  });

  const signDateLabel = signDateIso ? formatDateZeroPaddedId(signDateIso) : '................';
  drawHrgaCityDateByCount(doc, {
    text: `${resolveDocumentIssueCity(request.issueCity)}, ${signDateLabel}`,
    leftX,
    rightX,
    y,
    fontSize: 9.8,
    signerCount: 2 + ndaExtraSig.orderedAdditionalColumns.length,
  });
  y += 4.8;

  let sigBottomY = drawHrgaSignatureColumnsGrid(doc, {
    columns: [
      {
        headerLines: ['**PIHAK PERTAMA,**'],
        nameText: `**__${repName}__**`,
        roleLines: [repTitle],
      },
      {
        headerLines: ['**PIHAK KEDUA,**'],
        nameText: identity.fullName.trim()
          ? `**__${identity.fullName.trim()}__**`
          : '(.................................)',
        roleLines: [identity.position || 'Karyawan'],
      },
    ],
    leftX,
    rightX,
    y,
    gapHeightMm: 22,
    fontSize: 9.8,
    lineHeightMm: 4.3,
  });
  if (ndaExtraSig.orderedAdditionalColumns.length > 0) {
    sigBottomY = drawHrgaBilateralExtraSignersRow(doc, {
      additionalColumns: ndaExtraSig.orderedAdditionalColumns,
      leftX,
      rightX,
      y,
      fontSize: 9.5,
      bottomLimitMm: bottomLimit,
      onNewPage,
    });
  }

  const ndaTembusan = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  drawDocumentTembusanPdf(doc, {
    lines: ndaTembusan,
    leftX,
    startY: sigBottomY + 14,
    maxWidthMm: maxWidth,
    bottomLimitMm: bottomLimit,
    newPageTopY: 24,
    fontSize: 9.2,
  });

  const pageCount = stampNdaParafAndPageFooters(doc);
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename: makePdfFilename(request),
    pageCount,
    title: `Perjanjian Kerahasiaan - ${identity.fullName}`,
  };
}

// ---------------------------------------------------------------------------
// 9. Surat Teguran Karyawan (1 Page with Kop Surat)
// ---------------------------------------------------------------------------
export function buildSuratTeguranPdf(
  request: Extract<SubmissionRequest, { category: 'surat-teguran' }>,
  companyName: string,
  employeeRecord?: EmployeeRecord | null,
  representativeRecord?: EmployeeRecord | null,
  supervisorPositionFallback?: string | null,
  supervisorNameFallback?: string | null,
): GeneratedHrgaPdfResult {
  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: request.details.employeeSnapshot,
    employeeRecord,
  });
  const details = request.details;
  const letterNumber =
    details.letterNumber?.trim() ||
    generateHrgaOfficialLetterNumber(
      'surat-teguran',
      request.requestDate,
      request.documentNumber,
    );

  const headingTitle = 'SURAT TEGURAN';

  const doc = createA4PdfDoc({
    title: `Surat Teguran - ${identity.fullName}`,
    subject: `Surat Teguran (${letterNumber})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  const leftX = 20;
  const rightX = 190;
  const maxWidth = rightX - leftX;
  const bottomLimit = 272;
  const onNewPage = () => 24;
  let y = drawPmpiKopSurat(doc, 9);

  drawRichCenteredLine(doc, { text: `**__${headingTitle}__**`, y, fontSize: 12 });
  y += 5;
  drawRichCenteredLine(doc, {
    text: `**${stripLetterNumberDisplayPrefix(letterNumber)}**`,
    y,
    fontSize: 10,
  });
  y += 9;

  drawRichLeftLine(doc, { text: 'Kepada Yth.', x: leftX, y, fontSize: 10 });
  y += 5.5;

  const employeeIdOnly =
    details.employeeSnapshot?.employeeCode?.trim() ||
    employeeRecord?.employeeCode?.trim() ||
    (identity.employeeCode &&
    identity.employeeCode !== '-' &&
    identity.employeeCode !== identity.nationalId
      ? identity.employeeCode
      : '') ||
    '-';

  const recipientRows: Array<{ label: string; value: string }> = [
    { label: 'Nama Lengkap', value: identity.fullName || '-' },
    { label: 'ID Karyawan', value: employeeIdOnly },
    { label: 'Jabatan', value: identity.position || '-' },
    { label: 'Departemen', value: identity.department || '-' },
  ];

  for (const row of recipientRows) {
    y = drawAlignedColonField(doc, {
      label: row.label,
      value: row.value,
      labelX: leftX,
      colonX: 50,
      valueX: 54,
      rightMarginX: rightX,
      y,
      fontSize: 10,
      lineHeightMm: 4.5,
      bottomLimitMm: bottomLimit,
      onNewPage,
    });
  }

  y += 4;
  drawRichLeftLine(doc, { text: 'Dengan hormat,', x: leftX, y, fontSize: 10 });
  y += 6;

  const entries = details.incidentEntries ?? [];
  const hasAttachment = Boolean(details.includeAttachment && entries.length > 0);
  const templateMeta = getSuratTeguranTemplateMeta(details.teguranTemplate);
  const entrySummary = summarizeSuratTeguranEntries(entries);

  const incidentLabel = details.incidentDate
    ? formatDateZeroPaddedId(details.incidentDate)
    : '................';
  const validityLabel =
    details.validityPeriod?.trim() || DEFAULT_SURAT_TEGURAN_VALIDITY_PERIOD;

  const dateSpanText =
    entries.length > 1
      ? entrySummary.firstDate &&
        entrySummary.lastDate &&
        entrySummary.firstDate !== entrySummary.lastDate
        ? `${formatDateZeroPaddedId(entrySummary.firstDate)} s.d. ${formatDateZeroPaddedId(
            entrySummary.lastDate,
          )} (${entries.length} kali kejadian)`
        : `${formatDateZeroPaddedId(
            entrySummary.firstDate || details.incidentDate,
          )} (${entries.length} kali kejadian)`
      : incidentLabel;

  const openingText = hasAttachment
    ? `Berdasarkan hasil pemantauan kedisiplinan kerja serta tata tertib di lingkungan ${PMPI_OFFICIAL_ENTITY.companyNameFull}, dengan ini bagian HRGA menerbitkan **${headingTitle}** kepada Saudara/i sehubungan dengan catatan kedisiplinan (**${templateMeta.label}**) pada tanggal **${dateSpanText}**, dengan ringkasan sebagai berikut:`
    : `Berdasarkan hasil pemantauan kedisiplinan kerja serta tata tertib di lingkungan ${PMPI_OFFICIAL_ENTITY.companyNameFull}, dengan ini bagian HRGA menerbitkan **${headingTitle}** kepada Saudara/i sehubungan dengan ketidaksesuaian yang terjadi pada tanggal **${incidentLabel}**, dengan rincian sebagai berikut:`;

  y = drawRichParagraph(doc, {
    text: openingText,
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 10,
    lineHeightMm: 4.5,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 3,
  });

  if (details.ruleReference?.trim()) {
    y = drawAlignedColonField(doc, {
      label: 'Dasar Ketentuan / SOP',
      value: details.ruleReference.trim(),
      labelX: leftX,
      colonX: 62,
      valueX: 66,
      rightMarginX: rightX,
      y,
      fontSize: 9.8,
      lineHeightMm: 4.4,
      labelStyle: 'bold',
      bottomLimitMm: bottomLimit,
      onNewPage,
    });
  }

  y = drawAlignedColonField(doc, {
    label: hasAttachment ? 'Ringkasan Pelanggaran' : 'Uraian Pelanggaran',
    value: details.violationSummary?.trim() || '-',
    labelX: leftX,
    colonX: 62,
    valueX: 66,
    rightMarginX: rightX,
    y,
    fontSize: 9.8,
    lineHeightMm: 4.4,
    labelStyle: 'bold',
    bottomLimitMm: bottomLimit,
    onNewPage,
  });

  if (hasAttachment) {
    y = drawAlignedColonField(doc, {
      label: 'Lampiran',
      value: templateMeta.attachmentLabel,
      labelX: leftX,
      colonX: 62,
      valueX: 66,
      rightMarginX: rightX,
      y,
      fontSize: 9.8,
      lineHeightMm: 4.4,
      labelStyle: 'bold',
      bottomLimitMm: bottomLimit,
      onNewPage,
    });
  }

  const resolvedSupervisor =
    details.directSupervisor?.trim() ||
    identity.directSupervisorPosition ||
    supervisorPositionFallback?.trim() ||
    '';

  y += 3;
  const rawExpectationText =
    details.correctiveExpectation?.trim() ||
    'Saudara/i diharapkan segera melakukan perbaikan disiplin, mematuhi jam kerja serta Standar Operasional Prosedur (SOP) yang berlaku, dan berkoordinasi aktif dengan atasan langsung.';
  const normalizedExpectationText = /[.!?]$/.test(rawExpectationText)
    ? rawExpectationText
    : `${rawExpectationText}.`;

  const confirmationParagraph = buildSuratTeguranConfirmationParagraph({
    confirmationDeadline: details.confirmationDeadline,
    directSupervisor: resolvedSupervisor,
    legacyScheduleNote: details.summonScheduleNote,
  });

  y = drawRichParagraph(doc, {
    text: `**Arahan Perbaikan & Pembinaan:** ${normalizedExpectationText} ${confirmationParagraph}`,
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 10,
    lineHeightMm: 4.5,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 3,
  });

  y = drawRichParagraph(doc, {
    text: buildSuratTeguranValidityAndEscalationParagraph(
      validityLabel,
      details.priorSpLevel,
    ),
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 10,
    lineHeightMm: 4.5,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 3,
  });

  y = drawRichParagraph(doc, {
    text: 'Demikian Surat Teguran ini disampaikan untuk menjadi perhatian dan dilaksanakan sebagaimana mestinya.',
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 10,
    lineHeightMm: 4.5,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 8,
  });

  const qrSigner = resolveSuratTeguranQrSigner({
    representativeEmployeeNumber: details.representativeEmployeeNumber,
    representativeName: details.representativeName,
    representativeTitle: details.representativeTitle,
    representativeRecord,
  });

  const teguranExtraSig = resolveAdditionalSignatureColumns({
    category: 'surat-teguran',
    signatureConfig: request.signatureConfig,
    approverFallbackTitle:
      details.directSupervisor?.trim() ||
      identity.directSupervisorPosition ||
      supervisorPositionFallback?.trim() ||
      resolveDefaultSupervisorPosition(identity.position) ||
      undefined,
    approverFallbackName: supervisorNameFallback,
  });

  y = ensurePdfPageSpace(doc, y, 48, { bottomLimitMm: bottomLimit, onNewPage });
  drawHrgaCityDateByCount(doc, {
    text: `${resolveDocumentIssueCity(request.issueCity)}, ${
      request.requestDate ? formatDateZeroPaddedId(request.requestDate) : '................'
    }`,
    leftX,
    rightX,
    y,
    fontSize: 10,
    signerCount: 1 + teguranExtraSig.orderedAdditionalColumns.length,
  });
  y += 4.8;

  if (teguranExtraSig.orderedAdditionalColumns.length > 0) {
    const sigH = 22.5;
    const sigW = sigH * MARIA_DINI_SIGNATURE_ASPECT_RATIO;
    y = drawHrgaSignatureColumnsGrid(doc, {
      columns: [
        {
          headerLines: ['**Diterbitkan oleh,**'],
          visual:
            qrSigner.signatureType === 'image'
              ? {
                  kind: 'image',
                  dataUrl: MARIA_DINI_SIGNATURE_DATA_URL,
                  widthMm: sigW,
                  heightMm: sigH,
                  topGapMm: 1.5,
                }
              : {
                  kind: 'qr',
                  data: qrSigner.qrText,
                  sizeMm: 23,
                  topGapMm: 1.0,
                },
          nameText: `**__${qrSigner.name}__**`,
          roleLines: [`*${qrSigner.title}*`],
        },
        ...teguranExtraSig.orderedAdditionalColumns.map((col) => ({
          headerLines: [col.header],
          nameText: col.signerName
            ? `**__${col.signerName}__**`
            : '(.................................)',
          roleLines: col.roleTitle ? [col.roleTitle] : [],
        })),
      ],
      leftX,
      rightX,
      y,
      gapHeightMm: 29.5,
      fontSize: 10,
      lineHeightMm: 4.5,
    });
  } else {
    drawRichLeftLine(doc, {
      text: '**Diterbitkan oleh,**',
      x: leftX,
      y,
      fontSize: 10,
    });

    if (qrSigner.signatureType === 'image') {
      const sigH = 22.5;
      const sigW = sigH * MARIA_DINI_SIGNATURE_ASPECT_RATIO;
      doc.addImage(
        MARIA_DINI_SIGNATURE_DATA_URL,
        'PNG',
        leftX + 1.5,
        y + 3,
        sigW,
        sigH,
      );
    } else {
      // TTD QR untuk Pejabat Penanda Tangan lain (3 baris: ID, Nama Pejabat, Jabatan + logo tengah)
      drawPdfQrCode(doc, {
        data: qrSigner.qrText,
        x: leftX,
        y: y + 2.5,
        sizeMm: 23,
      });
    }

    y += 29.5;
    drawRichLeftLine(doc, { text: `**__${qrSigner.name}__**`, x: leftX, y, fontSize: 10 });
    y += 4.5;
    drawRichLeftLine(doc, { text: `*${qrSigner.title}*`, x: leftX, y, fontSize: 10 });
  }

  const teguranTembusan = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  drawDocumentTembusanPdf(doc, {
    lines: teguranTembusan,
    leftX,
    startY: y + 14,
    maxWidthMm: maxWidth,
    bottomLimitMm: bottomLimit,
    newPageTopY: 24,
  });

  if (hasAttachment) {
    doc.addPage();
    let ay = 20;

    drawRichLeftLine(doc, {
      text: `**${toPdfSafeText(templateMeta.attachmentTitle)}**`,
      x: leftX,
      y: ay,
      fontSize: 11,
    });
    ay += 7;

    const isLateMode =
      details.teguranTemplate === 'KETERLAMBATAN' ||
      (!details.teguranTemplate &&
        entries.some((entry) => entry.actualTime || typeof entry.lateMinutes === 'number'));
    const hasLateNotes =
      isLateMode && entries.some((entry) => Boolean(entry.note?.trim()));

    interface TableCol {
      header: string;
      width: number;
      align: 'left' | 'center';
    }

    const columns: readonly TableCol[] = isLateMode
      ? hasLateNotes
        ? [
            { header: 'No.', width: 10, align: 'center' },
            { header: 'Hari / Tanggal', width: 42, align: 'left' },
            { header: 'Jadwal', width: 18, align: 'center' },
            { header: 'Jam Hadir', width: 20, align: 'center' },
            { header: 'Terlambat', width: 24, align: 'center' },
            { header: 'Keterangan', width: 56, align: 'left' },
          ]
        : [
            { header: 'No.', width: 12, align: 'center' },
            { header: 'Hari / Tanggal', width: 68, align: 'left' },
            { header: 'Jadwal', width: 28, align: 'center' },
            { header: 'Jam Hadir', width: 28, align: 'center' },
            { header: 'Terlambat', width: 34, align: 'center' },
          ]
      : [
          { header: 'No.', width: 10, align: 'center' },
          { header: 'Hari / Tanggal', width: 46, align: 'left' },
          { header: 'Waktu', width: 24, align: 'center' },
          { header: 'Uraian / Keterangan', width: 90, align: 'left' },
        ];

    const tableHeaderBlue: [number, number, number] = [29, 78, 216];
    const tableHeaderBorderBlue: [number, number, number] = [30, 64, 175];
    const tableHeaderDividerBlue: [number, number, number] = [96, 165, 250];
    const tableWidth = columns.reduce((sum, col) => sum + col.width, 0);
    const drawAttachmentTableHeader = (headerY: number): number => {
      const headerH = 7.5;
      doc.setFillColor(...tableHeaderBlue);
      doc.setDrawColor(...tableHeaderBorderBlue);
      doc.setLineWidth(0.35);
      doc.rect(leftX, headerY, tableWidth, headerH, 'FD');

      let colX = leftX;
      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(...PDF_COLORS.white);

      columns.forEach((col, colIdx) => {
        if (colIdx > 0) {
          doc.setDrawColor(...tableHeaderDividerBlue);
          doc.setLineWidth(0.25);
          doc.line(colX, headerY, colX, headerY + headerH);
        }
        const textX = col.align === 'center' ? colX + col.width / 2 : colX + 2.2;
        doc.text(toPdfSafeText(col.header), textX, headerY + 5, {
          align: col.align === 'center' ? 'center' : 'left',
        });
        colX += col.width;
      });
      return headerY + headerH;
    };

    ay = drawAttachmentTableHeader(ay);

    const hasNoteColumn = !isLateMode || hasLateNotes;
    const noteColWidth = hasNoteColumn ? columns[columns.length - 1].width : 0;
    entries.forEach((entry, idx) => {
      const weekday = formatWeekdayShortId(entry.date);
      const formattedDate = `${weekday ? `${weekday}, ` : ''}${formatDateZeroPaddedId(
        entry.date,
      )}`;
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(8.8);
      const noteLines = hasNoteColumn
        ? doc.splitTextToSize(
            toPdfSafeText(entry.note?.trim() || '-'),
            noteColWidth - 4.4,
          )
        : [];
      const rowH = hasNoteColumn ? Math.max(7, noteLines.length * 4 + 2.8) : 7.5;

      if (ay + rowH > 266) {
        doc.addPage();
        ay = 20;
        drawRichLeftLine(doc, {
          text: `**${toPdfSafeText(templateMeta.attachmentTitle)}** (lanjutan)`,
          x: leftX,
          y: ay,
          fontSize: 10,
        });
        ay += 5.5;
        ay = drawAttachmentTableHeader(ay);
      }

      if (idx % 2 === 1) {
        doc.setFillColor(...PDF_COLORS.surfaceSubtle);
        doc.setDrawColor(...PDF_COLORS.border);
        doc.setLineWidth(0.25);
        doc.rect(leftX, ay, tableWidth, rowH, 'FD');
      } else {
        doc.setDrawColor(...PDF_COLORS.border);
        doc.setLineWidth(0.25);
        doc.rect(leftX, ay, tableWidth, rowH, 'S');
      }

      const cellValues = isLateMode
        ? hasLateNotes
          ? [
              String(idx + 1),
              formattedDate,
              entry.scheduledTime?.trim() || '08:00',
              entry.actualTime?.trim() || '-',
              typeof entry.lateMinutes === 'number'
                ? `${entry.lateMinutes} menit`
                : '-',
              noteLines,
            ]
          : [
              String(idx + 1),
              formattedDate,
              entry.scheduledTime?.trim() || '08:00',
              entry.actualTime?.trim() || '-',
              typeof entry.lateMinutes === 'number'
                ? `${entry.lateMinutes} menit`
                : '-',
            ]
        : [
            String(idx + 1),
            formattedDate,
            entry.actualTime?.trim() || '-',
            noteLines,
          ];

      let colX = leftX;
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(...PDF_COLORS.inkBlack);

      columns.forEach((col, colIdx) => {
        if (colIdx > 0) {
          doc.setDrawColor(...PDF_COLORS.border);
          doc.line(colX, ay, colX, ay + rowH);
        }
        const val = cellValues[colIdx];
        if (Array.isArray(val)) {
          doc.text(val, colX + 2.2, ay + 4.7, { lineHeightFactor: 1.15 });
        } else {
          const textX = col.align === 'center' ? colX + col.width / 2 : colX + 2.2;
          doc.text(toPdfSafeText(val), textX, ay + 4.7, {
            align: col.align === 'center' ? 'center' : 'left',
          });
        }
        colX += col.width;
      });

      ay += rowH;
    });

    // Summary footer row inside table
    const summaryRowH = 7.5;
    if (ay + summaryRowH > 266) {
      doc.addPage();
      ay = 20;
    }
    doc.setFillColor(...tableHeaderBlue);
    doc.setDrawColor(...tableHeaderBorderBlue);
    doc.setLineWidth(0.35);
    doc.rect(leftX, ay, tableWidth, summaryRowH, 'FD');
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(...PDF_COLORS.white);
    doc.text(
      toPdfSafeText(`Total Kejadian Tercatat: ${entrySummary.count} kali`),
      leftX + 2.5,
      ay + 5,
    );
    if (isLateMode && entrySummary.totalLateMinutes > 0) {
      doc.text(
        toPdfSafeText(
          `Total Akumulasi Keterlambatan: ${entrySummary.totalLateMinutes} menit`,
        ),
        leftX + tableWidth - 2.5,
        ay + 5,
        { align: 'right' },
      );
    }

    stampSimplePageXofYFooter(doc, rightX, 285);
  }

  const pageCount = doc.getNumberOfPages();
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename: makePdfFilename(request),
    pageCount,
    title: `Surat Teguran - ${identity.fullName}`,
  };
}

// ---------------------------------------------------------------------------
// 9b. Surat Peringatan Karyawan HRGA (1 Page with Kop Surat)
// ---------------------------------------------------------------------------
export function buildSuratPeringatanHrgaPdf(
  request: Extract<SubmissionRequest, { category: 'surat-peringatan-hrga' }>,
  companyName: string,
  employeeRecord?: EmployeeRecord | null,
  supervisorNameFallback?: string | null,
  supervisorPositionFallback?: string | null,
): GeneratedHrgaPdfResult {
  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: request.details.employeeSnapshot,
    employeeRecord,
  });
  const details = request.details;
  const letterNumber =
    details.letterNumber?.trim() ||
    generateHrgaOfficialLetterNumber(
      'surat-peringatan-hrga',
      request.requestDate,
      request.documentNumber,
    );

  const rawRecipientName = details.recipientNameOverride?.trim() || identity.fullName || '-';
  const properRecipientName = formatContractPersonName(rawRecipientName) || rawRecipientName;
  const upperRecipientName = rawRecipientName.toUpperCase();
  const recipientNik =
    details.recipientNik?.trim() ||
    details.employeeSnapshot?.employeeCode?.trim() ||
    employeeRecord?.employeeCode?.trim() ||
    (identity.employeeCode &&
    identity.employeeCode !== '-' &&
    identity.employeeCode !== identity.nationalId
      ? identity.employeeCode
      : '') ||
    '-';
  const upperRecipientSection = (
    details.recipientSection?.trim() ||
    identity.department ||
    '-'
  ).toUpperCase();

  const doc = createA4PdfDoc({
    title: `Surat Peringatan - ${properRecipientName}`,
    subject: `Surat Peringatan (${letterNumber})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  const leftX = 24;
  const rightX = 188;
  const maxWidth = rightX - leftX;
  const bottomLimit = 272;
  const onNewPage = () => 24;
  let y = drawPmpiKopSurat(doc, 9);

  const spHeadingText = 'S U R A T   P E R I N G A T A N';
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  const spHeadingWidth = doc.getTextWidth(spHeadingText);
  const spHeadingX = doc.internal.pageSize.getWidth() / 2 - spHeadingWidth / 2;
  doc.text(spHeadingText, spHeadingX, y);
  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.setLineWidth(0.32);
  doc.line(spHeadingX, y + 1.0, spHeadingX + spHeadingWidth, y + 1.0);
  y += 4.9;
  drawRichCenteredLine(doc, {
    text: `**No. ${stripLetterNumberDisplayPrefix(letterNumber)}**`,
    y,
    fontSize: 10,
  });
  y += 9.5;

  drawRichLeftLine(doc, { text: 'Kepada Yth,', x: leftX, y, fontSize: 10 });
  y += 7;

  const recipientRows: Array<{ label: string; value: string }> = [
    { label: 'Saudara/Saudari', value: upperRecipientName },
    { label: 'NIK', value: recipientNik },
    { label: 'Bagian', value: upperRecipientSection },
  ];

  const rowLabelX = leftX + 5;
  const colonX = 63;
  const ruleStartX = 66;
  const valueStartX = 67.5;
  const valueMaxWidth = rightX - valueStartX;

  for (const row of recipientRows) {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(toPdfSafeText(row.label), rowLabelX, y);
    doc.text(':', colonX, y);

    const wrapped = doc.splitTextToSize(toPdfSafeText(row.value), valueMaxWidth);
    const lines = wrapped.length > 0 ? wrapped : ['-'];
    lines.forEach((line: string, lineIdx: number) => {
      const lineY = y + lineIdx * 4.5;
      doc.text(line, valueStartX, lineY);
      doc.setDrawColor(...PDF_COLORS.inkBlack);
      doc.setLineWidth(0.22);
      doc.line(ruleStartX, lineY + 1.5, rightX, lineY + 1.5);
    });
    y += Math.max(6.8, lines.length * 4.5 + 2.3);
  }

  y += 2.2;
  drawRichLeftLine(doc, {
    text: 'Sehubungan Sdr/Sdri. telah melakukan kesalahan dengan kronologi sbb.',
    x: leftX,
    y,
    fontSize: 10,
  });
  y += 5.2;

  const chronologyParagraphs = splitSpChronologyParagraphs(details.chronology);
  for (const paragraph of chronologyParagraphs.length > 0 ? chronologyParagraphs : ['-']) {
    y = drawRichParagraph(doc, {
      text: paragraph,
      x: leftX,
      y,
      maxWidthMm: maxWidth,
      fontSize: 10,
      lineHeightMm: 4.5,
      align: 'justify',
      firstLineIndentMm: 12.5,
      bottomLimitMm: bottomLimit,
      onNewPage,
      spaceAfterMm: 3.4,
    });
  }

  y = drawRichParagraph(doc, {
    text: buildSpLegalBasisParagraph({
      typeCode: details.typeCode,
      spLabelOverride: details.spLabelOverride,
      violationBasis: details.violationBasis,
      ruleReference: details.ruleReference,
      ruleQuote: details.ruleQuote,
    }),
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 10,
    lineHeightMm: 4.5,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 3.5,
  });

  y = drawRichParagraph(doc, {
    text: resolveSpGuidanceParagraph(details.guidanceText),
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 10,
    lineHeightMm: 4.5,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 3.8,
  });

  y = drawRichParagraph(doc, {
    text: buildSpValidityParagraph(details.validityPeriod),
    x: leftX,
    y,
    maxWidthMm: maxWidth,
    fontSize: 10,
    lineHeightMm: 4.5,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 7.5,
  });

  const spExtraSig = resolveAdditionalSignatureColumns({
    category: 'surat-peringatan-hrga',
    signatureConfig: request.signatureConfig,
    approverFallbackTitle:
      identity.directSupervisorPosition ||
      supervisorPositionFallback?.trim() ||
      resolveDefaultSupervisorPosition(identity.position) ||
      undefined,
    approverFallbackName: supervisorNameFallback,
  });

  const minFooterHeight = spExtraSig.orderedAdditionalColumns.length > 0 ? 78 : 50;
  y = ensurePdfPageSpace(doc, y, minFooterHeight, {
    bottomLimitMm: bottomLimit,
    onNewPage,
  });

  drawRichLeftLine(doc, {
    text: `${resolveDocumentIssueCity(request.issueCity)}, ${
      request.requestDate ? formatDateZeroPaddedId(request.requestDate) : '................'
    }`,
    x: leftX,
    y,
    fontSize: 10,
  });

  const headerY = y + 7;
  const issuerColX = 76;
  const tembusanColX = 125;
  const tembusanColonX = 137;
  const tembusanValueX = 143;
  const tembusanWidth = rightX - tembusanValueX;

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('Penerima SP', leftX, headerY);
  doc.text('Dibuat oleh,', issuerColX, headerY);
  doc.text('Tembusan', tembusanColX, headerY);

  const rawTembusan =
    request.ccList === undefined
      ? [DEFAULT_SP_HRGA_TEMBUSAN_TEXT]
      : parseTembusanItems(request.ccList)
          .map((line) => line.replace(/^[-–—•*]\s*/, '').trim())
          .filter(Boolean);
  const tembusanSlotCount = Math.max(3, rawTembusan.length);
  const tembusanStartY = headerY + 5.8;
  const tembusanPitch = 6.0;

  for (let idx = 0; idx < tembusanSlotCount; idx++) {
    const rowY = tembusanStartY + idx * tembusanPitch;
    if (idx === 0) {
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(10);
      doc.text(':', tembusanColonX, rowY);
    }
    const itemText = rawTembusan[idx] ?? '';
    if (itemText) {
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(10);
      const clipped = doc.splitTextToSize(toPdfSafeText(itemText), tembusanWidth)[0] ?? '';
      doc.text(clipped, tembusanValueX, rowY);
    }
    doc.setDrawColor(...PDF_COLORS.inkBlack);
    doc.setLineWidth(0.22);
    doc.line(tembusanValueX, rowY + 1.3, rightX, rowY + 1.3);
  }

  const lastRuleY = tembusanStartY + (tembusanSlotCount - 1) * tembusanPitch + 1.3;
  const nameY = Math.max(headerY + 23.5, lastRuleY + 4.2);

  drawRichLeftLine(doc, {
    text: `**${properRecipientName}**`,
    x: leftX,
    y: nameY,
    fontSize: 10,
  });

  const resolvedIssuerName =
    formatContractPersonName(
      details.issuerName?.trim() || supervisorNameFallback?.trim() || '',
    ) || '(...........................)';
  const resolvedIssuerTitle =
    details.issuerTitle?.trim() ||
    (details.issuerName?.trim() ? '' : supervisorPositionFallback?.trim() || '');

  const safeIssuerName = toPdfSafeText(resolvedIssuerName);
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(safeIssuerName, issuerColX, nameY);
  const issuerNameWidth = doc.getTextWidth(safeIssuerName);
  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.setLineWidth(0.25);
  doc.line(issuerColX, nameY + 1.0, issuerColX + issuerNameWidth, nameY + 1.0);
  if (resolvedIssuerTitle) {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(toPdfSafeText(resolvedIssuerTitle), issuerColX, nameY + 4.4);
  }

  if (spExtraSig.orderedAdditionalColumns.length > 0) {
    drawHrgaBilateralExtraSignersRow(doc, {
      additionalColumns: spExtraSig.orderedAdditionalColumns,
      leftX,
      rightX,
      y: nameY + 6,
      fontSize: 10,
      bottomLimitMm: bottomLimit,
      onNewPage,
    });
  }

  const pageCount = doc.getNumberOfPages();
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename: makePdfFilename(request),
    pageCount,
    title: `Surat Peringatan - ${properRecipientName}`,
  };
}

// ---------------------------------------------------------------------------
// 10. Surat Umum HRGA (Manual Freeform Official Letter with Kop Surat)
// ---------------------------------------------------------------------------
export function buildSuratUmumPdf(
  request: Extract<SubmissionRequest, { category: 'surat-umum' }>,
  companyName: string,
  employeeRecord?: EmployeeRecord | null,
  supervisorPositionFallback?: string | null,
  supervisorNameFallback?: string | null,
): GeneratedHrgaPdfResult {
  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: request.details.employeeSnapshot,
    employeeRecord,
  });
  const details = request.details;
  const letterNumber =
    details.letterNumber?.trim() ||
    generateHrgaOfficialLetterNumber(
      'surat-umum',
      request.requestDate,
      request.documentNumber,
    );
  const customTitle = details.letterTitle?.trim() ?? '';
  const subjectText = details.letterSubject?.trim() || 'Pemberitahuan Resmi';
  const attachmentText = details.attachmentLabel?.trim() || '-';
  const recipientName = details.recipientName?.trim() || identity.fullName || '-';
  const recipientAddress = details.recipientAddress?.trim() || 'Di Tempat';
  const salutation = details.salutation?.trim() || 'Dengan hormat,';
  const dateLabel = request.requestDate
    ? formatDateZeroPaddedId(request.requestDate)
    : '................';

  const doc = createA4PdfDoc({
    title: `${customTitle || subjectText} - ${recipientName}`,
    subject: `Surat Umum HRGA (${letterNumber})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  const leftX = 20;
  const rightX = 190;
  const maxWidth = rightX - leftX;
  const bottomLimit = 268;
  const onNewPage = () => 22;
  let y = drawPmpiKopSurat(doc, 9);

  if (customTitle) {
    drawRichCenteredLine(doc, {
      text: `**__${customTitle.toUpperCase()}__**`,
      y,
      fontSize: 12,
    });
    y += 5;
    drawRichCenteredLine(doc, {
      text: `**${stripLetterNumberDisplayPrefix(letterNumber)}**`,
      y,
      fontSize: 10,
    });
    y += 7;

    if (details.attachmentLabel?.trim()) {
      y = drawAlignedColonField(doc, {
        label: 'Lampiran',
        value: attachmentText,
        labelX: leftX,
        colonX: 40,
        valueX: 43,
        rightMarginX: rightX,
        y,
        fontSize: 10,
        lineHeightMm: 4.3,
      });
    }
    y = drawAlignedColonField(doc, {
      label: 'Perihal',
      value: subjectText,
      labelX: leftX,
      colonX: 40,
      valueX: 43,
      rightMarginX: rightX,
      y,
      fontSize: 10,
      lineHeightMm: 4.3,
      valueStyle: 'bold',
    });
    y += 4;
  } else {
    y = drawAlignedColonField(doc, {
      label: 'Nomor',
      value: stripLetterNumberDisplayPrefix(letterNumber),
      labelX: leftX,
      colonX: 40,
      valueX: 43,
      rightMarginX: rightX,
      y,
      fontSize: 10,
      lineHeightMm: 4.3,
    });
    y = drawAlignedColonField(doc, {
      label: 'Lampiran',
      value: attachmentText,
      labelX: leftX,
      colonX: 40,
      valueX: 43,
      rightMarginX: rightX,
      y,
      fontSize: 10,
      lineHeightMm: 4.3,
    });
    y = drawAlignedColonField(doc, {
      label: 'Perihal',
      value: subjectText,
      labelX: leftX,
      colonX: 40,
      valueX: 43,
      rightMarginX: rightX,
      y,
      fontSize: 10,
      lineHeightMm: 4.3,
      valueStyle: 'bold',
    });
    y += 5;
  }

  // Recipient block
  drawRichLeftLine(doc, { text: 'Kepada Yth.', x: leftX, y, fontSize: 10 });
  y += 4.5;
  drawRichLeftLine(doc, { text: `**${recipientName}**`, x: leftX, y, fontSize: 10 });
  y += 4.5;
  for (const addrLine of recipientAddress.split(/\r?\n/)) {
    const cleanAddr = addrLine.trim();
    if (!cleanAddr) continue;
    y = drawRichParagraph(doc, {
      text: cleanAddr,
      x: leftX,
      y,
      maxWidthMm: 120,
      fontSize: 10,
      lineHeightMm: 4.3,
      align: 'left',
      bottomLimitMm: bottomLimit,
      onNewPage,
      spaceAfterMm: 0.4,
    });
  }

  y += 4.5;
  drawRichLeftLine(doc, { text: salutation, x: leftX, y, fontSize: 10 });
  y += 6;

  // Manual body paragraphs + numbered/bulleted lines
  const bodyBlocks = details.bodyContent
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);

  for (const block of bodyBlocks) {
    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const hasListLine = lines.some(
      (line) => /^(\d+\.|[a-z]\.|[-•])\s+/i.test(line),
    );

    if (!hasListLine) {
      y = drawRichParagraph(doc, {
        text: lines.join(' '),
        x: leftX,
        y,
        maxWidthMm: maxWidth,
        fontSize: 10,
        lineHeightMm: 4.6,
        align: 'justify',
        bottomLimitMm: bottomLimit,
        onNewPage,
        spaceAfterMm: 2.8,
      });
    } else {
      for (const line of lines) {
        const numMatch = line.match(/^(\d+\.)\s+(.*)$/);
        const letterMatch = line.match(/^([a-z]\.)\s+(.*)$/i);
        const bulletMatch = line.match(/^[-•]\s+(.*)$/);

        if (numMatch) {
          y = drawRichParagraph(doc, {
            text: numMatch[2],
            x: leftX,
            y,
            maxWidthMm: maxWidth,
            fontSize: 10,
            lineHeightMm: 4.5,
            prefix: numMatch[1],
            hangingIndentMm: 7,
            align: 'justify',
            bottomLimitMm: bottomLimit,
            onNewPage,
            spaceAfterMm: 1.2,
          });
        } else if (letterMatch) {
          y = drawRichParagraph(doc, {
            text: letterMatch[2],
            x: leftX + 6,
            y,
            maxWidthMm: maxWidth - 6,
            fontSize: 10,
            lineHeightMm: 4.5,
            prefix: letterMatch[1],
            hangingIndentMm: 6.5,
            align: 'justify',
            bottomLimitMm: bottomLimit,
            onNewPage,
            spaceAfterMm: 1.2,
          });
        } else if (bulletMatch) {
          y = drawRichParagraph(doc, {
            text: bulletMatch[1],
            x: leftX,
            y,
            maxWidthMm: maxWidth,
            fontSize: 10,
            lineHeightMm: 4.5,
            prefix: '-',
            hangingIndentMm: 6,
            align: 'justify',
            bottomLimitMm: bottomLimit,
            onNewPage,
            spaceAfterMm: 1.2,
          });
        } else {
          y = drawRichParagraph(doc, {
            text: line,
            x: leftX,
            y,
            maxWidthMm: maxWidth,
            fontSize: 10,
            lineHeightMm: 4.6,
            align: 'justify',
            bottomLimitMm: bottomLimit,
            onNewPage,
            spaceAfterMm: 1.5,
          });
        }
      }
      y += 1.6;
    }
  }

  const closingText =
    details.closingContent?.trim() ||
    'Demikian surat ini kami sampaikan. Atas perhatian dan kerja sama yang baik, kami ucapkan terima kasih.';

  y = drawRichParagraph(doc, {
    text: closingText,
    x: leftX,
    y: y + 1,
    maxWidthMm: maxWidth,
    fontSize: 10,
    lineHeightMm: 4.6,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 8,
  });

  const repName = formatContractPersonName(
    details.representativeName?.trim() || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName,
  );
  const repTitle =
    details.representativeTitle?.trim() || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerTitle;

  const suratUmumExtraSig = resolveAdditionalSignatureColumns({
    category: 'surat-umum',
    signatureConfig: request.signatureConfig,
    approverFallbackTitle:
      supervisorPositionFallback?.trim() ||
      identity.directSupervisorPosition ||
      resolveDefaultSupervisorPosition(identity.position) ||
      undefined,
    approverFallbackName: supervisorNameFallback,
  });

  y = ensurePdfPageSpace(doc, y, 44, { bottomLimitMm: bottomLimit, onNewPage });
  drawHrgaCityDateByCount(doc, {
    text: `${resolveDocumentIssueCity(request.issueCity)}, ${dateLabel}`,
    leftX,
    rightX,
    y,
    fontSize: 10,
    signerCount: 1 + suratUmumExtraSig.orderedAdditionalColumns.length,
  });
  y += 4.6;

  if (suratUmumExtraSig.orderedAdditionalColumns.length > 0) {
    y = drawHrgaSignatureColumnsGrid(doc, {
      columns: [
        {
          headerLines: ['Hormat kami,', `**${PMPI_OFFICIAL_ENTITY.companyNameFull}**`],
          nameText: `**__${repName}__**`,
          roleLines: [repTitle],
        },
        ...suratUmumExtraSig.orderedAdditionalColumns.map((col) => ({
          headerLines: [col.header],
          nameText: col.signerName
            ? `**__${col.signerName}__**`
            : '(.................................)',
          roleLines: col.roleTitle ? [col.roleTitle] : [],
        })),
      ],
      leftX,
      rightX,
      y,
      gapHeightMm: 22,
      fontSize: 10,
      lineHeightMm: 4.5,
    });
  } else {
    drawRichLeftLine(doc, { text: 'Hormat kami,', x: leftX, y, fontSize: 10 });
    y += 4.6;
    drawRichLeftLine(doc, {
      text: `**${PMPI_OFFICIAL_ENTITY.companyNameFull}**`,
      x: leftX,
      y,
      fontSize: 10,
    });
    y += 22;
    drawRichLeftLine(doc, { text: `**__${repName}__**`, x: leftX, y, fontSize: 10 });
    y += 4.5;
    drawRichLeftLine(doc, { text: repTitle, x: leftX, y, fontSize: 10 });
  }

  const rawCcList = details.ccList?.trim() || request.ccList?.trim() || '';
  const ccItems = rawCcList
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (ccItems.length > 0) {
    const tembusanPointIndentMm = 6; // ~0,6 cm agar rapi dan tidak terlalu jauh
    y += 16;
    y = ensurePdfPageSpace(doc, y, 10 + ccItems.length * 4.8, {
      bottomLimitMm: bottomLimit,
      onNewPage,
    });
    drawRichLeftLine(doc, {
      text: 'Tembusan :',
      x: leftX,
      y,
      fontSize: 9.5,
      color: PDF_COLORS.inkBlack,
    });
    y += 4.8;
    ccItems.forEach((ccItem, index) => {
      const stripped = ccItem
        .replace(/^\d+[.)]\s*/, '')
        .replace(/\*\*/g, '')
        .trim();
      y = drawRichParagraph(doc, {
        text: stripped,
        x: leftX + tembusanPointIndentMm,
        y,
        maxWidthMm: maxWidth - tembusanPointIndentMm,
        fontSize: 9.5,
        lineHeightMm: 4.4,
        prefix: `${index + 1}.`,
        prefixStyle: 'normal',
        hangingIndentMm: 5.5,
        color: PDF_COLORS.inkBlack,
        align: 'left',
        bottomLimitMm: bottomLimit,
        onNewPage,
        spaceAfterMm: 0.5,
      });
    });
  }

  const pageCount =
    doc.getNumberOfPages() > 1
      ? stampSimplePageXofYFooter(doc, rightX, 283)
      : doc.getNumberOfPages();
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename: makePdfFilename(request),
    pageCount,
    title: `${customTitle || subjectText} - ${recipientName}`,
  };
}

function renderFreeformRichBodyAndFooter(params: {
  doc: ReturnType<typeof createA4PdfDoc>;
  category: 'internal-memo' | 'surat-pemberitahuan';
  bodyContent: string;
  closingContent?: string;
  defaultClosing: string;
  ccList?: string;
  representativeName?: string;
  representativeTitle?: string;
  issueCity?: string;
  dateLabel: string;
  signatureConfig?: SubmissionRequest['signatureConfig'];
  supervisorPositionFallback?: string | null;
  supervisorNameFallback?: string | null;
  identity: ReturnType<typeof resolveHrgaEmployeeIdentity>;
  leftX: number;
  rightX: number;
  startY: number;
  bottomLimit: number;
  onNewPage: () => number;
}): void {
  const {
    doc,
    category,
    bodyContent,
    closingContent,
    defaultClosing,
    ccList,
    representativeName,
    representativeTitle,
    issueCity,
    dateLabel,
    signatureConfig,
    supervisorPositionFallback,
    supervisorNameFallback,
    identity,
    leftX,
    rightX,
    bottomLimit,
    onNewPage,
  } = params;
  const maxWidth = rightX - leftX;
  let y = params.startY;

  const bodyBlocks = bodyContent
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);

  for (const block of bodyBlocks) {
    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const hasListLine = lines.some((line) => /^(\d+\.|[a-z]\.|[-•])\s+/i.test(line));

    if (!hasListLine) {
      y = drawRichParagraph(doc, {
        text: lines.join(' '),
        x: leftX,
        y,
        maxWidthMm: maxWidth,
        fontSize: 10,
        lineHeightMm: 4.6,
        align: 'justify',
        bottomLimitMm: bottomLimit,
        onNewPage,
        spaceAfterMm: 2.8,
      });
    } else {
      for (const line of lines) {
        const numMatch = line.match(/^(\d+\.)\s+(.*)$/);
        const letterMatch = line.match(/^([a-z]\.)\s+(.*)$/i);
        const bulletMatch = line.match(/^[-•]\s+(.*)$/);

        if (numMatch) {
          y = drawRichParagraph(doc, {
            text: numMatch[2],
            x: leftX,
            y,
            maxWidthMm: maxWidth,
            fontSize: 10,
            lineHeightMm: 4.5,
            prefix: numMatch[1],
            hangingIndentMm: 7,
            align: 'justify',
            bottomLimitMm: bottomLimit,
            onNewPage,
            spaceAfterMm: 1.2,
          });
        } else if (letterMatch) {
          y = drawRichParagraph(doc, {
            text: letterMatch[2],
            x: leftX + 6,
            y,
            maxWidthMm: maxWidth - 6,
            fontSize: 10,
            lineHeightMm: 4.5,
            prefix: letterMatch[1],
            hangingIndentMm: 6.5,
            align: 'justify',
            bottomLimitMm: bottomLimit,
            onNewPage,
            spaceAfterMm: 1.2,
          });
        } else if (bulletMatch) {
          y = drawRichParagraph(doc, {
            text: bulletMatch[1],
            x: leftX,
            y,
            maxWidthMm: maxWidth,
            fontSize: 10,
            lineHeightMm: 4.5,
            prefix: '-',
            hangingIndentMm: 6,
            align: 'justify',
            bottomLimitMm: bottomLimit,
            onNewPage,
            spaceAfterMm: 1.2,
          });
        } else {
          y = drawRichParagraph(doc, {
            text: line,
            x: leftX,
            y,
            maxWidthMm: maxWidth,
            fontSize: 10,
            lineHeightMm: 4.6,
            align: 'justify',
            bottomLimitMm: bottomLimit,
            onNewPage,
            spaceAfterMm: 1.5,
          });
        }
      }
      y += 1.6;
    }
  }

  const closingText = closingContent?.trim() || defaultClosing;
  y = drawRichParagraph(doc, {
    text: closingText,
    x: leftX,
    y: y + 1,
    maxWidthMm: maxWidth,
    fontSize: 10,
    lineHeightMm: 4.6,
    align: 'justify',
    bottomLimitMm: bottomLimit,
    onNewPage,
    spaceAfterMm: 8,
  });

  const repName = formatContractPersonName(
    representativeName?.trim() || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName,
  );
  const repTitle =
    representativeTitle?.trim() || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerTitle;

  const extraSig = resolveAdditionalSignatureColumns({
    category,
    signatureConfig,
    approverFallbackTitle:
      supervisorPositionFallback?.trim() ||
      identity.directSupervisorPosition ||
      resolveDefaultSupervisorPosition(identity.position) ||
      undefined,
    approverFallbackName: supervisorNameFallback,
  });

  y = ensurePdfPageSpace(doc, y, 44, { bottomLimitMm: bottomLimit, onNewPage });
  drawHrgaCityDateByCount(doc, {
    text: `${resolveDocumentIssueCity(issueCity)}, ${dateLabel}`,
    leftX,
    rightX,
    y,
    fontSize: 10,
    signerCount: 1 + extraSig.orderedAdditionalColumns.length,
  });
  y += 4.6;

  if (extraSig.orderedAdditionalColumns.length > 0) {
    y = drawHrgaSignatureColumnsGrid(doc, {
      columns: [
        {
          headerLines: ['Hormat kami,', `**${PMPI_OFFICIAL_ENTITY.companyNameFull}**`],
          nameText: `**__${repName}__**`,
          roleLines: [repTitle],
        },
        ...extraSig.orderedAdditionalColumns.map((col) => ({
          headerLines: [col.header],
          nameText: col.signerName
            ? `**__${col.signerName}__**`
            : '(.................................)',
          roleLines: col.roleTitle ? [col.roleTitle] : [],
        })),
      ],
      leftX,
      rightX,
      y,
      gapHeightMm: 22,
      fontSize: 10,
      lineHeightMm: 4.5,
    });
  } else {
    drawRichLeftLine(doc, { text: 'Hormat kami,', x: leftX, y, fontSize: 10 });
    y += 4.6;
    drawRichLeftLine(doc, {
      text: `**${PMPI_OFFICIAL_ENTITY.companyNameFull}**`,
      x: leftX,
      y,
      fontSize: 10,
    });
    y += 22;
    drawRichLeftLine(doc, { text: `**__${repName}__**`, x: leftX, y, fontSize: 10 });
    y += 4.5;
    drawRichLeftLine(doc, { text: repTitle, x: leftX, y, fontSize: 10 });
  }

  const ccItems = (ccList ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (ccItems.length > 0) {
    const tembusanPointIndentMm = 6;
    y += 16;
    y = ensurePdfPageSpace(doc, y, 10 + ccItems.length * 4.8, {
      bottomLimitMm: bottomLimit,
      onNewPage,
    });
    drawRichLeftLine(doc, {
      text: 'Tembusan :',
      x: leftX,
      y,
      fontSize: 9.5,
      color: PDF_COLORS.inkBlack,
    });
    y += 4.8;
    ccItems.forEach((ccItem, index) => {
      const stripped = ccItem
        .replace(/^\d+[.)]\s*/, '')
        .replace(/\*\*/g, '')
        .trim();
      y = drawRichParagraph(doc, {
        text: stripped,
        x: leftX + tembusanPointIndentMm,
        y,
        maxWidthMm: maxWidth - tembusanPointIndentMm,
        fontSize: 9.5,
        lineHeightMm: 4.4,
        prefix: `${index + 1}.`,
        prefixStyle: 'normal',
        hangingIndentMm: 5.5,
        color: PDF_COLORS.inkBlack,
        align: 'left',
        bottomLimitMm: bottomLimit,
        onNewPage,
        spaceAfterMm: 0.5,
      });
    });
  }
}

// ---------------------------------------------------------------------------
// 10b. Surat Internal Memo HRGA
// ---------------------------------------------------------------------------
export function buildInternalMemoPdf(
  request: Extract<SubmissionRequest, { category: 'internal-memo' }>,
  companyName: string,
  employeeRecord?: EmployeeRecord | null,
  supervisorPositionFallback?: string | null,
  supervisorNameFallback?: string | null,
): GeneratedHrgaPdfResult {
  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: request.details.employeeSnapshot,
    employeeRecord,
  });
  const details = request.details;
  const letterNumber =
    details.letterNumber?.trim() ||
    generateHrgaOfficialLetterNumber(
      'internal-memo',
      request.requestDate,
      request.documentNumber,
    );
  const memoTitle = details.letterTitle?.trim() || 'INTERNAL MEMO';
  const subjectText = details.letterSubject?.trim() || 'Memo Internal';
  const recipientName = details.recipientName?.trim() || identity.fullName || '-';
  const senderUnit = details.senderUnit?.trim() || 'HRGA Department';
  const dateLabel = request.requestDate
    ? formatDateZeroPaddedId(request.requestDate)
    : '................';

  const doc = createA4PdfDoc({
    title: `${memoTitle} - ${recipientName}`,
    subject: `Internal Memo HRGA (${letterNumber})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  const leftX = 20;
  const rightX = 190;
  const bottomLimit = 268;
  const onNewPage = () => 22;
  let y = drawPmpiKopSurat(doc, 9);

  drawRichCenteredLine(doc, {
    text: `**__${memoTitle.toUpperCase()}__**`,
    y,
    fontSize: 12.5,
  });
  y += 5;
  drawRichCenteredLine(doc, {
    text: `**${stripLetterNumberDisplayPrefix(letterNumber)}**`,
    y,
    fontSize: 10,
  });
  y += 6;

  // Classic bordered Internal Memo header block
  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.setLineWidth(0.45);
  doc.line(leftX, y, rightX, y);
  y += 4.5;

  y = drawAlignedColonField(doc, {
    label: 'Kepada',
    value: recipientName,
    labelX: leftX,
    colonX: 44,
    valueX: 47,
    rightMarginX: rightX,
    y,
    fontSize: 10,
    lineHeightMm: 4.4,
    valueStyle: 'bold',
  });
  y = drawAlignedColonField(doc, {
    label: 'Dari',
    value: senderUnit,
    labelX: leftX,
    colonX: 44,
    valueX: 47,
    rightMarginX: rightX,
    y,
    fontSize: 10,
    lineHeightMm: 4.4,
  });
  y = drawAlignedColonField(doc, {
    label: 'Tanggal',
    value: dateLabel,
    labelX: leftX,
    colonX: 44,
    valueX: 47,
    rightMarginX: rightX,
    y,
    fontSize: 10,
    lineHeightMm: 4.4,
  });
  y = drawAlignedColonField(doc, {
    label: 'Perihal',
    value: subjectText,
    labelX: leftX,
    colonX: 44,
    valueX: 47,
    rightMarginX: rightX,
    y,
    fontSize: 10,
    lineHeightMm: 4.4,
    valueStyle: 'bold',
  });
  if (details.attachmentLabel?.trim()) {
    y = drawAlignedColonField(doc, {
      label: 'Lampiran',
      value: details.attachmentLabel.trim(),
      labelX: leftX,
      colonX: 44,
      valueX: 47,
      rightMarginX: rightX,
      y,
      fontSize: 10,
      lineHeightMm: 4.4,
    });
  }

  y += 1.5;
  doc.setLineWidth(0.3);
  doc.line(leftX, y, rightX, y);
  y += 7;

  renderFreeformRichBodyAndFooter({
    doc,
    category: 'internal-memo',
    bodyContent: details.bodyContent,
    closingContent: details.closingContent,
    defaultClosing:
      'Demikian Internal Memo ini kami sampaikan untuk menjadi perhatian dan dilaksanakan sebagaimana mestinya. Atas kerja sama yang baik, kami ucapkan terima kasih.',
    ccList: details.ccList?.trim() || request.ccList?.trim() || '',
    representativeName: details.representativeName,
    representativeTitle: details.representativeTitle,
    issueCity: request.issueCity,
    dateLabel,
    signatureConfig: request.signatureConfig,
    supervisorPositionFallback,
    supervisorNameFallback,
    identity,
    leftX,
    rightX,
    startY: y,
    bottomLimit,
    onNewPage,
  });

  const pageCount =
    doc.getNumberOfPages() > 1
      ? stampSimplePageXofYFooter(doc, rightX, 283)
      : doc.getNumberOfPages();
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename: makePdfFilename(request),
    pageCount,
    title: `${memoTitle} - ${recipientName}`,
  };
}

// ---------------------------------------------------------------------------
// 10c. Surat Pemberitahuan Resmi HRGA
// ---------------------------------------------------------------------------
export function buildSuratPemberitahuanPdf(
  request: Extract<SubmissionRequest, { category: 'surat-pemberitahuan' }>,
  companyName: string,
  employeeRecord?: EmployeeRecord | null,
  supervisorPositionFallback?: string | null,
  supervisorNameFallback?: string | null,
): GeneratedHrgaPdfResult {
  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: request.details.employeeSnapshot,
    employeeRecord,
  });
  const details = request.details;
  const letterNumber =
    details.letterNumber?.trim() ||
    generateHrgaOfficialLetterNumber(
      'surat-pemberitahuan',
      request.requestDate,
      request.documentNumber,
    );
  const titleText = details.letterTitle?.trim() || 'SURAT PEMBERITAHUAN';
  const subjectText = details.letterSubject?.trim() || 'Pemberitahuan Resmi';
  const attachmentText = details.attachmentLabel?.trim() || '-';
  const recipientName = details.recipientName?.trim() || identity.fullName || '-';
  const recipientAddress = details.recipientAddress?.trim() || 'Di Tempat';
  const salutation = details.salutation?.trim() || 'Dengan hormat,';
  const dateLabel = request.requestDate
    ? formatDateZeroPaddedId(request.requestDate)
    : '................';

  const doc = createA4PdfDoc({
    title: `${titleText} - ${recipientName}`,
    subject: `Surat Pemberitahuan HRGA (${letterNumber})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  const leftX = 20;
  const rightX = 190;
  const bottomLimit = 268;
  const onNewPage = () => 22;
  let y = drawPmpiKopSurat(doc, 9);

  drawRichCenteredLine(doc, {
    text: `**__${titleText.toUpperCase()}__**`,
    y,
    fontSize: 12,
  });
  y += 5;
  drawRichCenteredLine(doc, {
    text: `**${stripLetterNumberDisplayPrefix(letterNumber)}**`,
    y,
    fontSize: 10,
  });
  y += 7;

  if (details.attachmentLabel?.trim()) {
    y = drawAlignedColonField(doc, {
      label: 'Lampiran',
      value: attachmentText,
      labelX: leftX,
      colonX: 40,
      valueX: 43,
      rightMarginX: rightX,
      y,
      fontSize: 10,
      lineHeightMm: 4.3,
    });
  }
  y = drawAlignedColonField(doc, {
    label: 'Perihal',
    value: subjectText,
    labelX: leftX,
    colonX: 40,
    valueX: 43,
    rightMarginX: rightX,
    y,
    fontSize: 10,
    lineHeightMm: 4.3,
    valueStyle: 'bold',
  });
  y += 4.5;

  // Recipient block
  drawRichLeftLine(doc, { text: 'Kepada Yth.', x: leftX, y, fontSize: 10 });
  y += 4.5;
  drawRichLeftLine(doc, { text: `**${recipientName}**`, x: leftX, y, fontSize: 10 });
  y += 4.5;
  for (const addrLine of recipientAddress.split(/\r?\n/)) {
    const cleanAddr = addrLine.trim();
    if (!cleanAddr) continue;
    y = drawRichParagraph(doc, {
      text: cleanAddr,
      x: leftX,
      y,
      maxWidthMm: 120,
      fontSize: 10,
      lineHeightMm: 4.3,
      align: 'left',
      bottomLimitMm: bottomLimit,
      onNewPage,
      spaceAfterMm: 0.4,
    });
  }

  y += 4.5;
  drawRichLeftLine(doc, { text: salutation, x: leftX, y, fontSize: 10 });
  y += 6;

  renderFreeformRichBodyAndFooter({
    doc,
    category: 'surat-pemberitahuan',
    bodyContent: details.bodyContent,
    closingContent: details.closingContent,
    defaultClosing:
      'Demikian surat pemberitahuan ini kami sampaikan. Atas perhatian dan kerja sama yang baik, kami ucapkan terima kasih.',
    ccList: details.ccList?.trim() || request.ccList?.trim() || '',
    representativeName: details.representativeName,
    representativeTitle: details.representativeTitle,
    issueCity: request.issueCity,
    dateLabel,
    signatureConfig: request.signatureConfig,
    supervisorPositionFallback,
    supervisorNameFallback,
    identity,
    leftX,
    rightX,
    startY: y,
    bottomLimit,
    onNewPage,
  });

  const pageCount =
    doc.getNumberOfPages() > 1
      ? stampSimplePageXofYFooter(doc, rightX, 283)
      : doc.getNumberOfPages();
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename: makePdfFilename(request),
    pageCount,
    title: `${titleText} - ${recipientName}`,
  };
}

// ---------------------------------------------------------------------------
// 11. Form Checklist Kelengkapan Dokumen (4-up boxed layout per A4 page)
// ---------------------------------------------------------------------------
export interface FormChecklistBoxInput {
  fullName?: string;
  employeeNumber?: string;
  position?: string;
  department?: string;
  joinDate?: string;
  requestDate?: string;
  documentNumber?: string;
  representativeName?: string;
  representativeTitle?: string;
  checklistItems?: readonly Partial<FormChecklistItem>[];
  isBlankTemplate?: boolean;
}

function drawFormChecklistBox(
  doc: jsPDF,
  boxX: number,
  boxY: number,
  boxW: number,
  input: FormChecklistBoxInput,
): void {
  const padX = 3.5;
  const innerX = boxX + padX;
  const innerW = boxW - padX * 2;
  const rightEdge = innerX + innerW;

  // Header inside box (no outer per-card outline; A4 quarter dividers + table borders frame the layout)
  const logoW = 27;
  const logoH = logoW / (640 / 136);
  doc.addImage(PMPI_PKWT_LOGO_DATA_URL, 'PNG', innerX, boxY + 2.6, logoW, logoH);

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('FORM CHECKLIST', rightEdge, boxY + 5.4, { align: 'right' });

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text('Kelengkapan Dokumen Karyawan', rightEdge, boxY + 8.6, { align: 'right' });

  const headerRuleY = boxY + 10.6;
  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.setLineWidth(0.3);
  doc.line(innerX, headerRuleY, rightEdge, headerRuleY);

  // Identity & Bergabung Pada block
  const fullName = input.fullName?.trim()
    ? formatContractPersonName(input.fullName)
    : '';
  const nik = input.employeeNumber?.trim() || '';
  const position = input.position?.trim() || '';
  const department = input.department?.trim() || '';
  const joinDateText = input.joinDate?.trim()
    ? formatDateZeroPaddedId(input.joinDate.trim())
    : '';
  const emptyDots = '..........................................';

  const infoStartY = headerRuleY + 4.8;
  const lineStep = 4.4;
  const labelX = innerX;
  const colonX = innerX + 21.5;
  const valX = innerX + 23.4;
  const maxInfoW = rightEdge - valX;

  const infoRows: Array<{ label: string; value: string; bold?: boolean }> = [
    { label: 'Nama', value: fullName || emptyDots, bold: Boolean(fullName) },
    {
      label: 'Jabatan / Dept',
      value:
        [position, department].filter(Boolean).join(' / ') || emptyDots,
    },
    { label: 'ID / NIK', value: nik || emptyDots },
    {
      label: 'Bergabung Pada',
      value: joinDateText || emptyDots,
      bold: Boolean(joinDateText),
    },
  ];

  infoRows.forEach((row, idx) => {
    const ry = infoStartY + idx * lineStep;
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(row.label, labelX, ry);
    doc.text(':', colonX, ry);

    doc.setFont(PDF_FONT_FAMILY, row.bold ? 'bold' : 'normal');
    const safeVal = toPdfSafeText(row.value);
    const lines = doc.splitTextToSize(safeVal, maxInfoW);
    doc.text(lines[0] ?? safeVal, valX, ry);
  });

  // Checklist table (4 columns: No | Nama Dokumen | Checklist (tengah) | Keterangan (kanan, lebih lebar))
  const tableY = infoStartY + infoRows.length * lineStep + 1.4;
  const colNoW = 6.0;
  const colNameW = 32.5;
  const colCheckW = 12.5;
  const colNoteW = innerW - colNoW - colNameW - colCheckW; // 38mm

  const colNoX = innerX;
  const colNameX = colNoX + colNoW;
  const colCheckX = colNameX + colNameW;
  const colNoteX = colCheckX + colCheckW;

  const headerRowH = 6.2;
  const items = input.isBlankTemplate
    ? mergeFormChecklistItems([])
    : mergeFormChecklistItems(input.checklistItems);
  const bodyRowH = 7.2;
  const totalTableH = headerRowH + items.length * bodyRowH;

  // Blue table header background
  const headerBlue: [number, number, number] = [29, 78, 216];
  const headerDividerBlue: [number, number, number] = [147, 197, 253];
  doc.setFillColor(...headerBlue);
  doc.rect(innerX, tableY, innerW, headerRowH, 'F');

  // Column dividers inside blue header
  doc.setDrawColor(...headerDividerBlue);
  doc.setLineWidth(0.2);
  doc.line(colNameX, tableY, colNameX, tableY + headerRowH);
  doc.line(colCheckX, tableY, colCheckX, tableY + headerRowH);
  doc.line(colNoteX, tableY, colNoteX, tableY + headerRowH);

  // Outer table border & body column dividers
  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.setLineWidth(0.24);
  doc.rect(innerX, tableY, innerW, totalTableH);
  doc.line(colNameX, tableY + headerRowH, colNameX, tableY + totalTableH);
  doc.line(colCheckX, tableY + headerRowH, colCheckX, tableY + totalTableH);
  doc.line(colNoteX, tableY + headerRowH, colNoteX, tableY + totalTableH);

  // Header labels in crisp white bold
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(...PDF_COLORS.white);
  const headerTextY = tableY + 4.2;
  doc.text('No', colNoX + colNoW / 2, headerTextY, { align: 'center' });
  doc.text('Nama Dokumen', colNameX + 1.4, headerTextY);
  doc.text('Checklist', colCheckX + colCheckW / 2, headerTextY, { align: 'center' });
  doc.text('Keterangan', colNoteX + 1.4, headerTextY);

  // Header bottom border
  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.line(innerX, tableY + headerRowH, rightEdge, tableY + headerRowH);

  // 13 checklist rows
  items.forEach((item, idx) => {
    const rowTop = tableY + headerRowH + idx * bodyRowH;
    const rowBottom = rowTop + bodyRowH;
    if (idx < items.length - 1) {
      doc.setDrawColor(...PDF_COLORS.border);
      doc.setLineWidth(0.18);
      doc.line(innerX, rowBottom, rightEdge, rowBottom);
    }

    // No
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(String(idx + 1), colNoX + colNoW / 2, rowTop + 4.7, { align: 'center' });

    // Dokumen label
    const safeLabel = toPdfSafeText(item.label);
    let labelFontSize = 6.5;
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(labelFontSize);
    if (doc.getTextWidth(safeLabel) > colNameW - 2.6) {
      labelFontSize = 5.9;
      doc.setFontSize(labelFontSize);
    }
    doc.text(safeLabel, colNameX + 1.4, rowTop + 4.7);

    // Checklist vector box centered in middle column
    const cbSize = 3.3;
    const cbX = colCheckX + (colCheckW - cbSize) / 2;
    const cbY = rowTop + (bodyRowH - cbSize) / 2;
    doc.setDrawColor(...PDF_COLORS.inkBlack);
    doc.setLineWidth(0.25);
    doc.rect(cbX, cbY, cbSize, cbSize);

    if (!input.isBlankTemplate && item.checked) {
      doc.setDrawColor(...PDF_COLORS.inkBlack);
      doc.setLineWidth(0.48);
      doc.line(cbX + 0.65, cbY + 1.75, cbX + 1.38, cbY + 2.55);
      doc.line(cbX + 1.38, cbY + 2.55, cbX + 2.72, cbY + 0.8);
    }

    // Keterangan (kanan)
    const noteText = !input.isBlankTemplate ? toPdfSafeText(item.note?.trim() ?? '') : '';
    if (noteText) {
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(5.8);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      const noteLines = doc.splitTextToSize(noteText, colNoteW - 2.4) as string[];
      if (noteLines.length === 1) {
        doc.text(noteLines[0], colNoteX + 1.3, rowTop + 4.6);
      } else {
        doc.text(noteLines[0], colNoteX + 1.3, rowTop + 3.0);
        doc.text(noteLines[1], colNoteX + 1.3, rowTop + 5.7);
      }
    }
  });
}

function drawFourUpFormChecklistPages(
  doc: jsPDF,
  boxes: readonly FormChecklistBoxInput[],
): void {
  const marginX = 7;
  const marginY = 7;
  const gapX = 4;
  const gapY = 4;
  const boxW = (210 - marginX * 2 - gapX) / 2; // 96mm
  const boxH = (297 - marginY * 2 - gapY) / 2; // 139.5mm

  const totalPages = Math.max(1, Math.ceil(boxes.length / 4));

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    if (pageIdx > 0) {
      doc.addPage();
    }

    // Subtle dashed lines dividing the A4 sheet into 4 quadrants
    doc.setDrawColor(156, 163, 175);
    doc.setLineWidth(0.25);
    doc.setLineDashPattern([2, 2], 0);
    doc.line(105, 0, 105, 297);
    doc.line(0, 148.5, 210, 148.5);
    doc.setLineDashPattern([], 0);

    for (let slot = 0; slot < 4; slot++) {
      const col = slot % 2;
      const row = Math.floor(slot / 2);
      const bx = marginX + col * (boxW + gapX);
      const by = marginY + row * (boxH + gapY);
      const item = boxes[pageIdx * 4 + slot] ?? { isBlankTemplate: true };
      drawFormChecklistBox(doc, bx, by, boxW, item);
    }
  }
}

export function buildFormChecklistPdf(
  request: Extract<SubmissionRequest, { category: 'form-checklist' }>,
  companyName: string,
  employeeRecord?: EmployeeRecord | null,
): GeneratedHrgaPdfResult {
  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: request.details.employeeSnapshot,
    employeeRecord,
  });

  const doc = createA4PdfDoc({
    title: `Form Checklist - ${identity.fullName || 'Karyawan'}`,
    subject: `Form Checklist Kelengkapan Dokumen (${request.documentNumber})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  const firstBox: FormChecklistBoxInput = {
    fullName: identity.fullName,
    employeeNumber: request.employee.employeeNumber || identity.employeeCode || identity.nationalId,
    position: identity.position,
    department: identity.department,
    joinDate:
      request.details.joinDate ||
      employeeRecord?.joinDate ||
      employeeRecord?.employmentStartDate ||
      '',
    requestDate: request.requestDate,
    documentNumber: request.documentNumber,
    representativeName: request.details.representativeName,
    representativeTitle: request.details.representativeTitle,
    checklistItems: request.details.checklistItems,
    isBlankTemplate: false,
  };

  drawFourUpFormChecklistPages(doc, [firstBox]);

  const pageCount = doc.getNumberOfPages();
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename: makePdfFilename(request),
    pageCount,
    title: `Form Checklist - ${identity.fullName || request.documentNumber}`,
  };
}

export function buildFormChecklistBatchPdf(params: {
  boxes: readonly FormChecklistBoxInput[];
  companyName: string;
  filename?: string;
  title?: string;
}): GeneratedHrgaPdfResult {
  const doc = createA4PdfDoc({
    title: params.title ?? 'Form Checklist Semua Karyawan',
    subject: 'Form Checklist Kelengkapan Dokumen Karyawan (4 per A4)',
    author: params.companyName,
    creator: `${params.companyName} PDF Generator`,
  });

  drawFourUpFormChecklistPages(doc, params.boxes);

  const pageCount = doc.getNumberOfPages();
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename:
      params.filename ??
      buildBatchPdfFilename({
        category: 'form-checklist',
        scopeLabel: 'Semua-Karyawan',
      }),
    pageCount,
    title: params.title ?? 'Form Checklist Semua Karyawan',
  };
}

// ---------------------------------------------------------------------------
// Dispatcher for all 12 HRGA document categories
// ---------------------------------------------------------------------------
export function buildHrgaSubmissionPdf(
  payload: SubmissionDocumentPdfPayload,
): GeneratedHrgaPdfResult | null {
  const { request, companyName, employeeRecord, subtypeLabel } = payload;

  switch (request.category) {
    case 'surat-pkwt':
      return buildPkwtPdf(request, companyName, employeeRecord);
    case 'surat-offering':
      return buildOfferingPdf(
        request,
        companyName,
        employeeRecord,
        payload.supervisorPosition,
        payload.supervisorName,
      );
    case 'pakta-integritas':
      return buildPaktaIntegritasPdf(
        request,
        companyName,
        employeeRecord,
        payload.supervisorName,
      );
    case 'perjanjian-kerahasiaan':
      return buildPerjanjianKerahasiaanPdf(request, companyName, employeeRecord);
    case 'pb-kompensasi':
      return buildPbKompensasiPdf(request, companyName, employeeRecord);
    case 'surat-phk':
      return buildPbPhkPdf(request, companyName, employeeRecord);
    case 'surat-referensi':
      return buildReferensiKerjaPdf(
        request,
        companyName,
        employeeRecord,
        payload.supervisorName,
      );
    case 'sk-kerja':
      return buildSkKerjaPdf(
        request,
        companyName,
        employeeRecord,
        payload.supervisorName,
      );
    case 'surat-teguran':
      return buildSuratTeguranPdf(
        request,
        companyName,
        employeeRecord,
        payload.representativeRecord,
        payload.supervisorPosition,
        payload.supervisorName,
      );
    case 'surat-peringatan-hrga':
      return buildSuratPeringatanHrgaPdf(
        request,
        companyName,
        employeeRecord,
        payload.supervisorName,
        payload.supervisorPosition,
      );
    case 'surat-umum':
      return buildSuratUmumPdf(
        request,
        companyName,
        employeeRecord,
        payload.supervisorPosition,
        payload.supervisorName,
      );
    case 'internal-memo':
      return buildInternalMemoPdf(
        request,
        companyName,
        employeeRecord,
        payload.supervisorPosition,
        payload.supervisorName,
      );
    case 'surat-pemberitahuan':
      return buildSuratPemberitahuanPdf(
        request,
        companyName,
        employeeRecord,
        payload.supervisorPosition,
        payload.supervisorName,
      );
    case 'form-checklist':
      return buildFormChecklistPdf(request, companyName, employeeRecord);
    case 'checklist-interview':
      return buildInterviewChecklistPdf(request, companyName, subtypeLabel);
    case 'checklist-daily':
      return buildDailyChecklistPdf(request, companyName, {
        employeeRecord,
        workWeek: payload.workWeek,
        holidays: payload.holidays,
        workWeekSummary: payload.workWeekSummary,
      });
    case 'notulensi':
      return buildNotulensiPdf(request, companyName, employeeRecord);
    case 'daily-report':
      return buildDailyReportPdf(request, companyName, employeeRecord);
    default:
      return null;
  }
}
