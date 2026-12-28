import autoTable from 'jspdf-autotable';
import { formatDateOnlyId } from '../lib/date-only';
import { formatContentStatusLabel } from '../lib/formatters';
import {
  createA4PdfDoc,
  drawPdfA4Header,
  drawPdfCalloutNotice,
  drawPdfListItems,
  drawPdfMetadataGrid,
  drawPdfParagraphs,
  drawPdfSectionTitle,
  stampPdfA4Footers,
  type PdfMetadataItem,
} from './pdf-layout';
import type { SopDocumentPdfPayload } from './types';

export function buildSopDocumentPdf(payload: SopDocumentPdfPayload): {
  bytes: Uint8Array;
  filename: string;
  pageCount: number;
  title: string;
} {
  const { document: sopDoc, companyName } = payload;

  const doc = createA4PdfDoc({
    title: sopDoc.title,
    subject: `${sopDoc.category} - ${companyName}`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  const rightLines: string[] = [];
  if (sopDoc.documentNumber) {
    rightLines.push(`No. Dokumen: ${sopDoc.documentNumber}`);
  }
  if (sopDoc.revision) {
    rightLines.push(`Revisi: ${sopDoc.revision}`);
  }
  if (sopDoc.effectiveDate) {
    rightLines.push(`Berlaku: ${formatDateOnlyId(sopDoc.effectiveDate)}`);
  }

  let currentY = drawPdfA4Header(doc, {
    companyName,
    title: sopDoc.title,
    subtitle: sopDoc.summary,
    rightLines,
  });

  const metadataItems: PdfMetadataItem[] = [
    { label: 'Kategori', value: sopDoc.category },
    { label: 'Status Dokumen', value: formatContentStatusLabel(sopDoc.contentStatus) },
  ];
  if (sopDoc.documentNumber) {
    metadataItems.push({ label: 'Nomor Dokumen', value: sopDoc.documentNumber });
  }
  if (sopDoc.revision) {
    metadataItems.push({ label: 'Revisi', value: sopDoc.revision });
  }
  if (sopDoc.effectiveDate) {
    metadataItems.push({
      label: 'Tanggal Berlaku',
      value: formatDateOnlyId(sopDoc.effectiveDate),
    });
  }
  if (sopDoc.owner) {
    metadataItems.push({ label: 'Unit Pemilik', value: sopDoc.owner });
  }

  const metadataColumns = metadataItems.length <= 2 ? 2 : 3;
  currentY = drawPdfMetadataGrid(doc, currentY, metadataItems, metadataColumns);

  if (sopDoc.contentStatus === 'proposed-draft') {
    currentY = drawPdfCalloutNotice(
      doc,
      currentY,
      'Catatan: Isi dokumen ini adalah draf usulan awal, bukan kebijakan resmi perusahaan. Dokumen memerlukan peninjauan, penyesuaian, dan pengesahan internal sebelum diberlakukan.',
    );
  }

  for (const section of sopDoc.contentSections) {
    currentY = drawPdfSectionTitle(doc, currentY, section.heading);

    if (section.paragraphs?.length) {
      currentY = drawPdfParagraphs(doc, currentY, section.paragraphs);
    }

    if (section.orderedSteps?.length) {
      currentY = drawPdfListItems(doc, currentY, section.orderedSteps, true);
    }

    if (section.bullets?.length) {
      currentY = drawPdfListItems(doc, currentY, section.bullets, false);
    }

    if (section.tables?.length) {
      for (const table of section.tables) {
        if (table.caption) {
          currentY = drawPdfParagraphs(doc, currentY, [table.caption]);
        }
        autoTable(doc, {
          startY: currentY,
          head: [table.headers],
          body: table.rows,
          margin: { left: 16, right: 16, top: 20, bottom: 20 },
          styles: {
            fontSize: 7.6,
            cellPadding: 2.2,
            textColor: [24, 30, 38],
            lineColor: [215, 222, 232],
            lineWidth: 0.2,
            valign: 'top',
          },
          headStyles: {
            fillColor: [240, 244, 250],
            textColor: [24, 30, 38],
            fontStyle: 'bold',
          },
          alternateRowStyles: {
            fillColor: [250, 251, 253],
          },
        });
        const finalY = (doc as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
        currentY = (typeof finalY === 'number' ? finalY : currentY) + 4;
      }
    }

    currentY += 2;
  }

  const pageCount = stampPdfA4Footers(
    doc,
    `${companyName} - ${sopDoc.title}`,
    sopDoc.documentNumber ?? formatContentStatusLabel(sopDoc.contentStatus),
  );

  const buffer = doc.output('arraybuffer');
  const safeSlug = sopDoc.slug.replace(/[^a-z0-9-]+/gi, '-').replace(/^-|-$/g, '');

  return {
    bytes: new Uint8Array(buffer),
    filename: `sop-${safeSlug || 'dokumen'}.pdf`,
    pageCount,
    title: sopDoc.title,
  };
}
