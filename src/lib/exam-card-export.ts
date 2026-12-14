import { jsPDF } from 'jspdf';
import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import type { InstitutionSettings, Participant } from '../types/cbt';
import { BRIGHT_KOP_THEMES, type KopColorTheme } from './exam-card-themes';

export type CardOrientation = 'landscape' | 'portrait';

export interface ExportExamCardsOptions {
  cards: Participant[];
  themeByParticipantId: Record<string, KopColorTheme>;
  institution: InstitutionSettings;
  orientation: CardOrientation;
  subjectLine: string;
  roomName: string;
  scheduleSummary: string;
  signerTitle: string;
  selectedClassLevel: string;
}

interface PreparedRasterImage {
  dataUrl: string;
  bytes: Uint8Array;
  format: 'PNG' | 'JPEG';
}

const MM_TO_TWIPS = 56.6929;

function mm(value: number): number {
  return Math.round(value * MM_TO_TWIPS);
}

// Deterministic lightweight visual barcode pattern derived from exam_number
export function buildBarcodePattern(code: string): number[] {
  const clean = (code || 'CBT-001').toUpperCase();
  const bars: number[] = [2, 1, 2];
  for (let i = 0; i < clean.length; i++) {
    const ch = clean.charCodeAt(i);
    bars.push((ch % 3) + 1);
    bars.push(((ch >> 2) % 2) + 1);
    bars.push(((ch >> 4) % 3) + 1);
  }
  bars.push(2, 1, 2);
  return bars.slice(0, 36);
}

export function formatCardClassName(
  participantClassName: string,
  selectedClassLevel: string,
): string {
  const base = participantClassName.trim();
  const picked = selectedClassLevel.trim();
  if (!picked) return base || '-';
  if (!base) return picked;
  if (base.toLowerCase().includes(picked.toLowerCase())) return base;
  return `${picked} · ${base}`;
}

function isSafeImageUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function fetchImageToCanvas(
  url: string,
  targetW: number,
  targetH: number,
  fit: 'cover' | 'contain',
  mime: 'image/png' | 'image/jpeg',
  bgHex: string,
): Promise<PreparedRasterImage | null> {
  if (!isSafeImageUrl(url)) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const bitmapUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = bitmapUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, targetW, targetH);

      const srcRatio = img.width / img.height;
      const dstRatio = targetW / targetH;

      if (fit === 'cover') {
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;
        if (srcRatio > dstRatio) {
          sw = img.height * dstRatio;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / dstRatio;
          sy = (img.height - sh) / 2;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
      } else {
        const pad = Math.round(targetW * 0.06);
        const availW = targetW - pad * 2;
        const availH = targetH - pad * 2;
        let dw = availW;
        let dh = availH;
        if (srcRatio > dstRatio) {
          dh = availW / srcRatio;
        } else {
          dw = availH * srcRatio;
        }
        const dx = (targetW - dw) / 2;
        const dy = (targetH - dh) / 2;
        ctx.drawImage(img, 0, 0, img.width, img.height, dx, dy, dw, dh);
      }

      const dataUrl =
        mime === 'image/png'
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', 0.92);
      return {
        dataUrl,
        bytes: dataUrlToBytes(dataUrl),
        format: mime === 'image/png' ? 'PNG' : 'JPEG',
      };
    } finally {
      URL.revokeObjectURL(bitmapUrl);
    }
  } catch {
    return null;
  }
}

function createFallbackKopLogo(schoolName: string): PreparedRasterImage {
  const size = 160;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, size - 20, size - 20);

    const initials =
      schoolName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join('') || 'CBT';

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, size / 2, size / 2 + 2);
  }
  const dataUrl = canvas.toDataURL('image/png');
  return {
    dataUrl,
    bytes: dataUrlToBytes(dataUrl),
    format: 'PNG',
  };
}

function createPhotoPlaceholderPng(): PreparedRasterImage {
  const w = 180;
  const h = 240;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    ctx.fillStyle = '#94A3B8';
    ctx.beginPath();
    ctx.arc(w / 2, 78, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w / 2, 162, 46, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#475569';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('FOTO 2x3', w / 2, 206);
  }
  const dataUrl = canvas.toDataURL('image/png');
  return {
    dataUrl,
    bytes: dataUrlToBytes(dataUrl),
    format: 'PNG',
  };
}

function createBarcodePng(examNumber: string, bgHexWithHash: string): PreparedRasterImage {
  const w = 260;
  const h = 44;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHexWithHash;
    ctx.fillRect(0, 0, w, h);

    const pattern = buildBarcodePattern(examNumber);
    let x = 4;
    ctx.fillStyle = '#0F172A';
    pattern.forEach((barUnit, idx) => {
      const barW = barUnit * 3;
      if (idx % 2 === 0 && x + barW < w - 4) {
        ctx.fillRect(x, 4, barW, h - 8);
      }
      x += barW + 2.5;
    });
  }
  const dataUrl = canvas.toDataURL('image/png');
  return {
    dataUrl,
    bytes: dataUrlToBytes(dataUrl),
    format: 'PNG',
  };
}

async function prepareKopLogo(institution: InstitutionSettings): Promise<PreparedRasterImage> {
  const loaded = await fetchImageToCanvas(
    institution.logo_url,
    160,
    160,
    'cover',
    'image/png',
    '#FFFFFF',
  );
  return loaded ?? createFallbackKopLogo(institution.school_name);
}

async function prepareParticipantPhotos(
  cards: Participant[],
): Promise<Map<string, PreparedRasterImage>> {
  const map = new Map<string, PreparedRasterImage>();
  await Promise.all(
    cards.map(async (p) => {
      if (p.photo_url) {
        const loaded = await fetchImageToCanvas(
          p.photo_url,
          240,
          320,
          'cover',
          'image/jpeg',
          '#F1F5F9',
        );
        if (loaded) map.set(p.id, loaded);
      }
    }),
  );
  return map;
}

export async function exportExamCardsPdf(options: ExportExamCardsOptions): Promise<void> {
  const {
    cards,
    themeByParticipantId,
    institution,
    orientation,
    subjectLine,
    roomName,
    scheduleSummary,
    signerTitle,
    selectedClassLevel,
  } = options;
  if (cards.length === 0) return;

  const [kopLogo, photoCache] = await Promise.all([
    prepareKopLogo(institution),
    prepareParticipantPhotos(cards),
  ]);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const pageHeight = 297;

  // Exact ISO/IEC 7810 ID-1 (CR80) ID Card dimensions in millimeters
  const cardW = orientation === 'landscape' ? 85.6 : 53.98;
  const cardH = orientation === 'landscape' ? 53.98 : 85.6;
  const cols = orientation === 'landscape' ? 2 : 3;
  const rows = orientation === 'landscape' ? 4 : 3;
  const gapX = orientation === 'landscape' ? 10 : 8;
  const gapY = orientation === 'landscape' ? 10 : 8;
  const totalGridW = cols * cardW + (cols - 1) * gapX;
  const totalGridH = rows * cardH + (rows - 1) * gapY;
  const marginX = (pageWidth - totalGridW) / 2;
  const marginY = (pageHeight - totalGridH) / 2;
  const perPage = cols * rows;

  cards.forEach((p, idx) => {
    if (idx > 0 && idx % perPage === 0) {
      doc.addPage();
    }
    const slot = idx % perPage;
    const col = slot % cols;
    const row = Math.floor(slot / cols);
    const x = marginX + col * (cardW + gapX);
    const y = marginY + row * (cardH + gapY);
    const theme =
      themeByParticipantId[p.id] ?? BRIGHT_KOP_THEMES[idx % BRIGHT_KOP_THEMES.length];

    // Card white surface
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, y, cardW, cardH, 2.5, 2.5, 'F');

    // Header banner (Bright Vivid Kop Color matching screen preview 1:1)
    const headerH = orientation === 'landscape' ? 13 : 15.5;
    doc.setFillColor(...theme.headerRgb);
    doc.roundedRect(x, y, cardW, headerH, 2.5, 2.5, 'F');
    doc.rect(x, y + headerH - 2.5, cardW, 2.5, 'F');

    // Accent vibrant stripe under header
    doc.setFillColor(...theme.accentRgb);
    doc.rect(x, y + headerH, cardW, 1.15, 'F');

    // Soft tinted footer background matching screen preview
    const footerH = orientation === 'landscape' ? 8.8 : 10.5;
    doc.setFillColor(...theme.footerBgRgb);
    doc.roundedRect(x, y + cardH - footerH, cardW, footerH, 2.5, 2.5, 'F');
    doc.rect(x, y + cardH - footerH, cardW, 2.5, 'F');
    doc.setDrawColor(...theme.badgeBorderRgb);
    doc.setLineWidth(0.2);
    doc.line(x, y + cardH - footerH, x + cardW, y + cardH - footerH);

    // Outer card border tinted with theme accent
    doc.setDrawColor(...theme.accentRgb);
    doc.setLineWidth(0.35);
    doc.roundedRect(x, y, cardW, cardH, 2.5, 2.5, 'S');

    // Institutional Kop Logo (White framed badge on left of kop header)
    const logoSize = orientation === 'landscape' ? 8.6 : 8;
    const logoX = x + (orientation === 'landscape' ? 3 : 2.3);
    const logoY = y + (headerH - logoSize) / 2;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(0.3);
    doc.roundedRect(logoX - 0.4, logoY - 0.4, logoSize + 0.8, logoSize + 0.8, 1.2, 1.2, 'FD');
    doc.addImage(kopLogo.dataUrl, kopLogo.format, logoX, logoY, logoSize, logoSize);

    // Left-aligned Header Text matching screen preview 1:1
    const textX = logoX + logoSize + 2.4;
    doc.setTextColor(...theme.titleRgb);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(orientation === 'landscape' ? 7.2 : 5.7);
    doc.text(
      'KARTU PESERTA UJIAN CBT',
      textX,
      y + (orientation === 'landscape' ? 4.8 : 5.6),
    );
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(orientation === 'landscape' ? 5.8 : 4.9);
    doc.setTextColor(...theme.schoolRgb);
    doc.text(
      institution.school_name.slice(0, orientation === 'landscape' ? 32 : 23),
      textX,
      y + (orientation === 'landscape' ? 8.3 : 9.4),
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(orientation === 'landscape' ? 5 : 4.4);
    doc.setTextColor(...theme.eventRgb);
    doc.text(
      `${institution.exam_event_name.slice(0, orientation === 'landscape' ? 28 : 19)} · ${institution.academic_year}`,
      textX,
      y + (orientation === 'landscape' ? 11.2 : 12.7),
    );

    const loadedPhoto = photoCache.get(p.id);
    const displayClass = formatCardClassName(p.class_name, selectedClassLevel);

    if (orientation === 'landscape') {
      // Photo box 16mm x 21mm on left
      const photoX = x + 3.5;
      const photoY = y + headerH + 3.4;
      const photoW = 16;
      const photoH = 21;
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.roundedRect(photoX, photoY, photoW, photoH, 1.2, 1.2, 'FD');

      if (loadedPhoto) {
        doc.addImage(
          loadedPhoto.dataUrl,
          loadedPhoto.format,
          photoX + 0.3,
          photoY + 0.3,
          photoW - 0.6,
          photoH - 0.6,
        );
      } else {
        doc.setTextColor(100, 116, 139);
        doc.setFontSize(5.5);
        doc.text('FOTO', photoX + photoW / 2, photoY + 9.5, { align: 'center' });
        doc.text('2 x 3', photoX + photoW / 2, photoY + 12.8, { align: 'center' });
      }

      // Details column on right
      const infoX = photoX + photoW + 3.5;
      const maxTextW = cardW - (infoX - x) - 3;

      // Exam number highlight box matching theme tint
      doc.setFillColor(...theme.badgeBgRgb);
      doc.setDrawColor(...theme.badgeBorderRgb);
      doc.setLineWidth(0.25);
      doc.roundedRect(infoX, photoY, maxTextW, 6.2, 1, 1, 'FD');
      doc.setFont('courier', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...theme.badgeTextRgb);
      doc.text(`NO: ${p.exam_number}`, infoX + 2, photoY + 4.3);

      // Name, Class, Subject, Room
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(15, 23, 42);
      doc.text(p.full_name.slice(0, 28), infoX, photoY + 10.6);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(71, 85, 105);
      doc.text(`Kelas : ${displayClass.slice(0, 32)}`, infoX, photoY + 14.3);
      doc.text(`Ujian : ${subjectLine.slice(0, 30)}`, infoX, photoY + 17.6);
      doc.text(`Ruang : ${roomName.slice(0, 28)}`, infoX, photoY + 20.9);
      doc.setFontSize(5.4);
      doc.text(scheduleSummary.slice(0, 38), infoX, photoY + 24.2);

      // Barcode & signature footer
      const barY = y + cardH - 6.8;
      const pattern = buildBarcodePattern(p.exam_number);
      let bx = x + 3.5;
      doc.setFillColor(15, 23, 42);
      pattern.forEach((w, bi) => {
        const barW = w * 0.42;
        if (bi % 2 === 0 && bx + barW < x + 46) {
          doc.rect(bx, barY, barW, 4.6, 'F');
        }
        bx += barW + 0.35;
      });

      doc.setFont('helvetica', 'italic');
      doc.setFontSize(5.2);
      doc.setTextColor(71, 85, 105);
      doc.text(signerTitle.slice(0, 26), x + cardW - 3.5, y + cardH - 3.2, {
        align: 'right',
      });
    } else {
      // Portrait CR80 layout (53.98 x 85.6 mm)
      const photoW = 18;
      const photoH = 23;
      const photoX = x + (cardW - photoW) / 2;
      const photoY = y + headerH + 3.4;
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.roundedRect(photoX, photoY, photoW, photoH, 1.5, 1.5, 'FD');

      if (loadedPhoto) {
        doc.addImage(
          loadedPhoto.dataUrl,
          loadedPhoto.format,
          photoX + 0.3,
          photoY + 0.3,
          photoW - 0.6,
          photoH - 0.6,
        );
      } else {
        doc.setTextColor(100, 116, 139);
        doc.setFontSize(5.5);
        doc.text('FOTO 2 x 3', x + cardW / 2, photoY + 12.2, { align: 'center' });
      }

      // Exam number box matching theme tint
      const boxY = photoY + photoH + 3.2;
      doc.setFillColor(...theme.badgeBgRgb);
      doc.setDrawColor(...theme.badgeBorderRgb);
      doc.setLineWidth(0.25);
      doc.roundedRect(x + 4, boxY, cardW - 8, 6.2, 1, 1, 'FD');
      doc.setFont('courier', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...theme.badgeTextRgb);
      doc.text(p.exam_number, x + cardW / 2, boxY + 4.3, { align: 'center' });

      // Participant info
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(15, 23, 42);
      doc.text(p.full_name.slice(0, 24), x + cardW / 2, boxY + 11.1, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.8);
      doc.setTextColor(71, 85, 105);
      doc.text(displayClass.slice(0, 28), x + cardW / 2, boxY + 14.9, { align: 'center' });
      doc.text(`Ujian: ${subjectLine.slice(0, 24)}`, x + cardW / 2, boxY + 18.6, {
        align: 'center',
      });
      doc.text(`Ruang: ${roomName.slice(0, 24)}`, x + cardW / 2, boxY + 22.1, {
        align: 'center',
      });
      doc.setFontSize(5.2);
      doc.text(scheduleSummary.slice(0, 32), x + cardW / 2, boxY + 25.5, {
        align: 'center',
      });

      // Bottom barcode
      const barY = y + cardH - 8.6;
      const pattern = buildBarcodePattern(p.exam_number);
      let bx = x + 6;
      doc.setFillColor(15, 23, 42);
      pattern.forEach((w, bi) => {
        const barW = w * 0.4;
        if (bi % 2 === 0 && bx + barW < x + cardW - 6) {
          doc.rect(bx, barY, barW, 4.2, 'F');
        }
        bx += barW + 0.35;
      });
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(5);
      doc.setTextColor(71, 85, 105);
      doc.text(signerTitle.slice(0, 28), x + cardW / 2, y + cardH - 1.8, { align: 'center' });
    }
  });

  const filename = `Kartu_Ujian_ID_Card_${orientation}_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
}

const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };

function buildWordCardTable(
  participant: Participant,
  theme: KopColorTheme,
  kopLogo: PreparedRasterImage,
  photo: PreparedRasterImage,
  barcode: PreparedRasterImage,
  options: ExportExamCardsOptions,
): Table {
  const {
    institution,
    orientation,
    subjectLine,
    roomName,
    scheduleSummary,
    signerTitle,
    selectedClassLevel,
  } = options;
  const displayClass = formatCardClassName(participant.class_name, selectedClassLevel);
  const isLandscape = orientation === 'landscape';
  const cardWidthTwips = mm(isLandscape ? 85.6 : 53.98);
  const logoColTwips = mm(isLandscape ? 13 : 11);
  const headerTextColTwips = cardWidthTwips - logoColTwips;

  const cardOuterBorder = {
    style: BorderStyle.SINGLE,
    size: 8,
    color: theme.accentHex,
  };

  // Row 1: Bright Vivid Kop Header with Embedded Kop Logo
  const kopHeaderTable = new Table({
    width: { size: cardWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    borders: {
      top: NO_BORDER,
      left: NO_BORDER,
      right: NO_BORDER,
      bottom: { style: BorderStyle.SINGLE, size: 18, color: theme.accentHex },
      insideHorizontal: NO_BORDER,
      insideVertical: NO_BORDER,
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: logoColTwips, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.CLEAR, fill: theme.headerHex, color: 'auto' },
            margins: { top: 60, bottom: 60, left: 80, right: 40 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  new ImageRun({
                    type: 'png',
                    data: kopLogo.bytes,
                    transformation: {
                      width: isLandscape ? 30 : 25,
                      height: isLandscape ? 30 : 25,
                    },
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: headerTextColTwips, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.CLEAR, fill: theme.headerHex, color: 'auto' },
            margins: { top: 55, bottom: 55, left: 40, right: 80 },
            children: [
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { before: 0, after: 15 },
                children: [
                  new TextRun({
                    text: 'KARTU PESERTA UJIAN CBT',
                    bold: true,
                    color: theme.titleHex,
                    font: 'Arial',
                    size: isLandscape ? 15 : 12,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { before: 0, after: 10 },
                children: [
                  new TextRun({
                    text: institution.school_name.slice(0, isLandscape ? 34 : 24),
                    bold: true,
                    color: theme.schoolHex,
                    font: 'Arial',
                    size: isLandscape ? 12 : 10,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: `${institution.exam_event_name.slice(0, isLandscape ? 28 : 20)} · ${institution.academic_year}`,
                    color: theme.eventHex,
                    font: 'Arial',
                    size: isLandscape ? 10 : 9,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // Row 2: Card Body (Landscape 2-col vs Portrait centered)
  const bodyContent: Array<Table | Paragraph> = [];

  if (isLandscape) {
    const photoColW = mm(20);
    const infoColW = cardWidthTwips - photoColW;
    bodyContent.push(
      new Table({
        width: { size: cardWidthTwips, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        borders: {
          top: NO_BORDER,
          bottom: NO_BORDER,
          left: NO_BORDER,
          right: NO_BORDER,
          insideHorizontal: NO_BORDER,
          insideVertical: NO_BORDER,
        },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: photoColW, type: WidthType.DXA },
                verticalAlign: VerticalAlign.CENTER,
                shading: { type: ShadingType.CLEAR, fill: 'FFFFFF', color: 'auto' },
                margins: { top: 80, bottom: 70, left: 85, right: 50 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 0 },
                    children: [
                      new ImageRun({
                        type: photo.format === 'PNG' ? 'png' : 'jpg',
                        data: photo.bytes,
                        transformation: { width: 58, height: 76 },
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: infoColW, type: WidthType.DXA },
                verticalAlign: VerticalAlign.TOP,
                shading: { type: ShadingType.CLEAR, fill: 'FFFFFF', color: 'auto' },
                margins: { top: 75, bottom: 60, left: 40, right: 85 },
                children: [
                  new Paragraph({
                    shading: { type: ShadingType.CLEAR, fill: theme.badgeBgHex, color: 'auto' },
                    border: {
                      top: { style: BorderStyle.SINGLE, size: 4, color: theme.badgeBorderHex },
                      bottom: { style: BorderStyle.SINGLE, size: 4, color: theme.badgeBorderHex },
                      left: { style: BorderStyle.SINGLE, size: 4, color: theme.badgeBorderHex },
                      right: { style: BorderStyle.SINGLE, size: 4, color: theme.badgeBorderHex },
                    },
                    spacing: { before: 0, after: 45 },
                    children: [
                      new TextRun({
                        text: ` NO: ${participant.exam_number}`,
                        bold: true,
                        color: theme.badgeTextHex,
                        font: 'Courier New',
                        size: 15,
                      }),
                    ],
                  }),
                  new Paragraph({
                    spacing: { before: 0, after: 25 },
                    children: [
                      new TextRun({
                        text: participant.full_name.slice(0, 30),
                        bold: true,
                        color: '0F172A',
                        font: 'Arial',
                        size: 16,
                      }),
                    ],
                  }),
                  new Paragraph({
                    spacing: { before: 0, after: 15 },
                    children: [
                      new TextRun({
                        text: `Kelas : ${displayClass.slice(0, 34)}`,
                        color: '475569',
                        font: 'Arial',
                        size: 12,
                      }),
                    ],
                  }),
                  new Paragraph({
                    spacing: { before: 0, after: 15 },
                    children: [
                      new TextRun({
                        text: `Ujian : ${subjectLine.slice(0, 32)}`,
                        color: '1E293B',
                        bold: true,
                        font: 'Arial',
                        size: 12,
                      }),
                    ],
                  }),
                  new Paragraph({
                    spacing: { before: 0, after: 15 },
                    children: [
                      new TextRun({
                        text: `Ruang : ${roomName.slice(0, 30)}`,
                        color: '475569',
                        font: 'Arial',
                        size: 12,
                      }),
                    ],
                  }),
                  new Paragraph({
                    spacing: { before: 0, after: 0 },
                    children: [
                      new TextRun({
                        text: scheduleSummary.slice(0, 40),
                        color: '64748B',
                        font: 'Courier New',
                        size: 10,
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    );
  } else {
    bodyContent.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 70, after: 55 },
        children: [
          new ImageRun({
            type: photo.format === 'PNG' ? 'png' : 'jpg',
            data: photo.bytes,
            transformation: { width: 62, height: 80 },
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        shading: { type: ShadingType.CLEAR, fill: theme.badgeBgHex, color: 'auto' },
        border: {
          top: { style: BorderStyle.SINGLE, size: 4, color: theme.badgeBorderHex },
          bottom: { style: BorderStyle.SINGLE, size: 4, color: theme.badgeBorderHex },
          left: { style: BorderStyle.SINGLE, size: 4, color: theme.badgeBorderHex },
          right: { style: BorderStyle.SINGLE, size: 4, color: theme.badgeBorderHex },
        },
        spacing: { before: 0, after: 45 },
        children: [
          new TextRun({
            text: participant.exam_number,
            bold: true,
            color: theme.badgeTextHex,
            font: 'Courier New',
            size: 14,
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 20 },
        children: [
          new TextRun({
            text: participant.full_name.slice(0, 24),
            bold: true,
            color: '0F172A',
            font: 'Arial',
            size: 15,
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 20 },
        children: [
          new TextRun({
            text: displayClass.slice(0, 28),
            color: '475569',
            font: 'Arial',
            size: 11,
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 15 },
        children: [
          new TextRun({
            text: `Ujian: ${subjectLine.slice(0, 24)}`,
            bold: true,
            color: '1E293B',
            font: 'Arial',
            size: 11,
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 15 },
        children: [
          new TextRun({
            text: `Ruang: ${roomName.slice(0, 24)}`,
            color: '475569',
            font: 'Arial',
            size: 11,
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 55 },
        children: [
          new TextRun({
            text: scheduleSummary.slice(0, 32),
            color: '64748B',
            font: 'Courier New',
            size: 9,
          }),
        ],
      }),
    );
  }

  // Row 3: Barcode & Signer Footer matching theme tint
  const footerLeftW = Math.round(cardWidthTwips * 0.54);
  const footerRightW = cardWidthTwips - footerLeftW;
  const footerTable = new Table({
    width: { size: cardWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: theme.badgeBorderHex },
      bottom: NO_BORDER,
      left: NO_BORDER,
      right: NO_BORDER,
      insideHorizontal: NO_BORDER,
      insideVertical: NO_BORDER,
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: footerLeftW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.CLEAR, fill: theme.footerBgHex, color: 'auto' },
            margins: { top: 40, bottom: 40, left: 80, right: 30 },
            children: [
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { before: 0, after: 0 },
                children: [
                  new ImageRun({
                    type: 'png',
                    data: barcode.bytes,
                    transformation: {
                      width: isLandscape ? 115 : 85,
                      height: 16,
                    },
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: footerRightW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            shading: { type: ShadingType.CLEAR, fill: theme.footerBgHex, color: 'auto' },
            margins: { top: 40, bottom: 40, left: 20, right: 80 },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: signerTitle.slice(0, isLandscape ? 26 : 18),
                    italics: true,
                    color: '475569',
                    font: 'Arial',
                    size: isLandscape ? 10 : 9,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // Outer CR80 Card Container
  return new Table({
    width: { size: cardWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    borders: {
      top: cardOuterBorder,
      bottom: cardOuterBorder,
      left: cardOuterBorder,
      right: cardOuterBorder,
      insideHorizontal: NO_BORDER,
      insideVertical: NO_BORDER,
    },
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: cardWidthTwips, type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, fill: 'FFFFFF', color: 'auto' },
            margins: { top: 0, bottom: 0, left: 0, right: 0 },
            children: [kopHeaderTable, ...bodyContent, footerTable],
          }),
        ],
      }),
    ],
  });
}

export async function exportExamCardsWord(options: ExportExamCardsOptions): Promise<void> {
  const { cards, themeByParticipantId, institution, orientation } = options;
  if (cards.length === 0) return;

  const [kopLogo, photoCache] = await Promise.all([
    prepareKopLogo(institution),
    prepareParticipantPhotos(cards),
  ]);
  const fallbackPhoto = createPhotoPlaceholderPng();

  const isLandscape = orientation === 'landscape';
  const cols = isLandscape ? 2 : 3;
  const cardW = mm(isLandscape ? 85.6 : 53.98);
  const gapW = mm(isLandscape ? 8 : 6);

  const gridRows: TableRow[] = [];

  for (let i = 0; i < cards.length; i += cols) {
    const slice = cards.slice(i, i + cols);
    const cells: TableCell[] = [];

    for (let c = 0; c < cols; c++) {
      if (c > 0) {
        cells.push(
          new TableCell({
            width: { size: gapW, type: WidthType.DXA },
            borders: { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER },
            children: [new Paragraph({ text: '' })],
          }),
        );
      }
      const participant = slice[c];
      if (participant) {
        const theme =
          themeByParticipantId[participant.id] ??
          BRIGHT_KOP_THEMES[(i + c) % BRIGHT_KOP_THEMES.length];
        const photo = photoCache.get(participant.id) ?? fallbackPhoto;
        const barcode = createBarcodePng(participant.exam_number, `#${theme.footerBgHex}`);
        const cardTable = buildWordCardTable(
          participant,
          theme,
          kopLogo,
          photo,
          barcode,
          options,
        );
        cells.push(
          new TableCell({
            width: { size: cardW, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            borders: { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER },
            margins: { top: 0, bottom: mm(6), left: 0, right: 0 },
            children: [cardTable, new Paragraph({ spacing: { before: 0, after: 0 } })],
          }),
        );
      } else {
        cells.push(
          new TableCell({
            width: { size: cardW, type: WidthType.DXA },
            borders: { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER },
            children: [new Paragraph({ text: '' })],
          }),
        );
      }
    }

    gridRows.push(new TableRow({ cantSplit: true, children: cells }));
  }

  const totalTableW = cols * cardW + (cols - 1) * gapW;

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: mm(210),
              height: mm(297),
            },
            margin: {
              top: mm(11),
              bottom: mm(11),
              left: mm(11),
              right: mm(11),
            },
          },
        },
        children: [
          new Table({
            width: { size: totalTableW, type: WidthType.DXA },
            alignment: AlignmentType.CENTER,
            layout: TableLayoutType.FIXED,
            borders: {
              top: NO_BORDER,
              bottom: NO_BORDER,
              left: NO_BORDER,
              right: NO_BORDER,
              insideHorizontal: NO_BORDER,
              insideVertical: NO_BORDER,
            },
            rows: gridRows,
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = `Kartu_Ujian_ID_Card_${orientation}_${new Date().toISOString().slice(0, 10)}.docx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    URL.revokeObjectURL(url);
  }
}
