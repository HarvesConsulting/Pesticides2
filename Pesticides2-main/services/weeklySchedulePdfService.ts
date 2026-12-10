import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CropType, OperationalTreatmentStatus, TankMixCompatibilityDatabase } from '../types';
import {
  OperationalWeekScheduleBucket,
  parseLocalDate,
  WeekScheduleBucket,
  WeeklySprayProductItem,
} from './weeklyScheduleService';
import { addCyrillicFont } from './pdfFontService';
import { formatAmount, localizeRate } from './calculationService';
import { getProductResistanceSummary } from './resistanceService';
import { formatCompactMixingOrderLine } from './tankMixCalculatorService';
import { Language } from '../contexts/LanguageContext';

export interface WeeklyPdfExportOptions {
  language: Language;
  title: string;
  filterSummary?: string;
  filename: string;
  compatibilityDb?: TankMixCompatibilityDatabase;
  labels: {
    generatedAt: string;
    filterLabel: string;
    weekHeader: (weekNumber: number, range: string) => string;
    fieldsList: string;
    fieldsBadge: (count: number) => string;
    spraysBadge: (count: number) => string;
    productTotalsTitle: string;
    colProduct: string;
    colActiveIngredient: string;
    colManufacturer: string;
    colTotalNeed: string;
    colDate: string;
    colFieldCrop: string;
    colStage: string;
    colStatus: string;
    colProductsRates: string;
    colNotesFact: string;
    colRate: string;
    colAmount: string;
    manualReference: string;
    cancelledBadge: string;
    baseDateRef: (date: string) => string;
    actualDateLabel: string;
    actualAreaLabel: string;
    actualProductsTitle: string;
    modNoteLabel: string;
    execNoteLabel: string;
    pageFooter: (page: number, total: number) => string;
  };
  getCropLabel: (crop: CropType) => string;
  getStageLabel: (crop: CropType, treatmentNumber: number) => string;
  getStatusLabel?: (status: OperationalTreatmentStatus) => string;
}

type DocWithAutoTable = jsPDF & {
  lastAutoTable?: {
    finalY?: number;
  };
};

function sanitizePdfText(value: string): string {
  return value
    .replace(/\u2194/g, '<->')
    .replace(/[\u202f\u00a0]/g, ' ')
    .trim();
}

function formatDateByLocale(date: Date, language: Language): string {
  const locale = language === 'uk' ? 'uk-UA' : 'en-US';
  return date.toLocaleDateString(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatDayByLocale(date: Date, language: Language): string {
  const locale = language === 'uk' ? 'uk-UA' : 'en-US';
  return date.toLocaleDateString(locale, {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatIsoDate(iso: string | undefined, language: Language): string {
  const parsed = parseLocalDate(iso);
  return parsed ? formatDateByLocale(parsed, language) : iso || '—';
}

function formatProductLine(
  item: WeeklySprayProductItem,
  language: Language,
  manualRefLabel: string
): string {
  const isUk = language === 'uk';
  const name = isUk
    ? item.product.productName
    : item.product.activeIngredientEN || item.product.activeIngredient;
  const res = getProductResistanceSummary(item.product);
  const resStr = res.displayBadge ? ` [${res.displayBadge}]` : '';
  const rateStr = localizeRate(item.rate, language) || manualRefLabel;
  const amountStr = item.amount
    ? formatAmount(item.amount.value, item.amount.unit, language)
    : '—';
  return sanitizePdfText(`• ${name}${resStr}: ${rateStr} — ${amountStr}`);
}

async function initPdfDocument(): Promise<{ doc: DocWithAutoTable; fontName: string }> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  }) as DocWithAutoTable;

  const fontLoaded = await addCyrillicFont(doc);
  const fontName = fontLoaded ? 'Roboto' : 'helvetica';
  doc.setFont(fontName, 'normal');
  return { doc, fontName };
}

function drawDocumentHeader(
  doc: DocWithAutoTable,
  fontName: string,
  options: WeeklyPdfExportOptions
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;
  const now = new Date();
  const locale = options.language === 'uk' ? 'uk-UA' : 'en-US';
  const generatedStr = now.toLocaleString(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  doc.setFont(fontName, 'normal');
  doc.setFillColor(15, 118, 110); // teal-700
  doc.rect(margin, 10, pageWidth - margin * 2, 13, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.text(sanitizePdfText(options.title), margin + 4, 18);

  doc.setFontSize(8.5);
  const rightMeta = sanitizePdfText(`${options.labels.generatedAt}: ${generatedStr}`);
  doc.text(rightMeta, pageWidth - margin - 4, 18, { align: 'right' });

  let cursorY = 27;
  if (options.filterSummary) {
    doc.setTextColor(71, 85, 105);
    doc.setFontSize(8.5);
    doc.text(
      sanitizePdfText(`${options.labels.filterLabel}: ${options.filterSummary}`),
      margin,
      cursorY
    );
    cursorY += 5;
  }

  return cursorY;
}

function drawWeekSectionHeader(
  doc: DocWithAutoTable,
  fontName: string,
  startY: number,
  weekNumber: number,
  weekStart: Date,
  weekEnd: Date,
  fieldsSummaryText: string,
  fieldsCount: number,
  eventsCount: number,
  options: WeeklyPdfExportOptions
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;
  const maxWidth = pageWidth - margin * 2;
  const range = `${formatDateByLocale(weekStart, options.language)} – ${formatDateByLocale(
    weekEnd,
    options.language
  )}`;

  doc.setFont(fontName, 'normal');
  doc.setFillColor(240, 253, 250); // teal-50
  doc.setDrawColor(153, 246, 228); // teal-200
  doc.roundedRect(margin, startY, maxWidth, 14, 2, 2, 'FD');

  doc.setTextColor(17, 94, 89); // teal-800
  doc.setFontSize(11);
  doc.text(
    sanitizePdfText(options.labels.weekHeader(weekNumber, range)),
    margin + 3.5,
    startY + 6
  );

  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  const badgeText = sanitizePdfText(
    `${options.labels.fieldsBadge(fieldsCount)}  •  ${options.labels.spraysBadge(eventsCount)}`
  );
  doc.text(badgeText, pageWidth - margin - 3.5, startY + 6, { align: 'right' });

  const fieldsLine = sanitizePdfText(`${options.labels.fieldsList}: ${fieldsSummaryText}`);
  const wrappedFields = doc.splitTextToSize(fieldsLine, maxWidth - 7);
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(wrappedFields[0] || '', margin + 3.5, startY + 11.2);

  return startY + 17;
}

function addPageFooters(
  doc: DocWithAutoTable,
  fontName: string,
  options: WeeklyPdfExportOptions
): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;

  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    doc.setFont(fontName, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      sanitizePdfText(options.labels.pageFooter(i, totalPages)),
      pageWidth - margin,
      pageHeight - 6,
      { align: 'right' }
    );
  }
}

export async function exportOperationalWeeksToPdf(
  weeks: OperationalWeekScheduleBucket[],
  options: WeeklyPdfExportOptions
): Promise<void> {
  if (weeks.length === 0) return;

  const { doc, fontName } = await initPdfDocument();
  const margin = 12;

  weeks.forEach((week, weekIdx) => {
    if (weekIdx > 0) {
      doc.addPage();
    }

    let cursorY = drawDocumentHeader(doc, fontName, options);

    const fieldsText = week.fieldsSummary
      .map(
        (f) =>
          `${f.fieldName} (${options.getCropLabel(f.cropType)}, ${f.area} ${f.areaUnit})`
      )
      .join('; ');

    cursorY = drawWeekSectionHeader(
      doc,
      fontName,
      cursorY,
      week.weekNumber,
      week.weekStart,
      week.weekEnd,
      fieldsText,
      week.fieldsSummary.length,
      week.events.length,
      options
    );

    if (week.productTotals.length > 0) {
      doc.setFont(fontName, 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(30, 41, 59);
      doc.text(sanitizePdfText(options.labels.productTotalsTitle), margin, cursorY);
      cursorY += 2;

      const totalsBody = week.productTotals.map((item) => {
        const isUk = options.language === 'uk';
        const displayName = isUk
          ? item.product.productName
          : item.product.activeIngredientEN || item.product.activeIngredient;
        const aiText = isUk
          ? item.product.activeIngredient
          : item.product.activeIngredientEN || item.product.activeIngredient;
        const res = getProductResistanceSummary(item.product);
        const aiWithRes = res.displayBadge ? `${aiText} [${res.displayBadge}]` : aiText;

        return [
          sanitizePdfText(displayName),
          sanitizePdfText(aiWithRes || '—'),
          sanitizePdfText(item.manufacturer || '—'),
          sanitizePdfText(formatAmount(item.totalValue, item.unit, options.language)),
        ];
      });

      autoTable(doc, {
        startY: cursorY,
        margin: { left: margin, right: margin },
        head: [
          [
            sanitizePdfText(options.labels.colProduct),
            sanitizePdfText(options.labels.colActiveIngredient),
            sanitizePdfText(options.labels.colManufacturer),
            sanitizePdfText(options.labels.colTotalNeed),
          ],
        ],
        body: totalsBody,
        theme: 'grid',
        styles: {
          font: fontName,
          fontStyle: 'normal',
          fontSize: 8,
          cellPadding: 2,
          textColor: [30, 41, 59],
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
        },
        headStyles: {
          font: fontName,
          fontStyle: 'normal',
          fillColor: [241, 245, 249],
          textColor: [15, 23, 42],
          fontSize: 8,
        },
        columnStyles: {
          3: { halign: 'right' },
        },
      });

      cursorY = (doc.lastAutoTable?.finalY ?? cursorY) + 5;
    }

    const eventsBody = week.events.map((ev) => {
      const isCancelled = Boolean(ev.treatment.isCancelled);
      const isExecuted = ev.status === 'executed' || ev.status === 'executed_modified';

      const dateParts = [formatDayByLocale(ev.date, options.language)];
      if (ev.baseDateISO && ev.baseDateISO !== ev.dateISO) {
        dateParts.push(
          options.labels.baseDateRef(formatIsoDate(ev.baseDateISO, options.language))
        );
      }

      const fieldText = `${ev.fieldName}\n${options.getCropLabel(ev.cropType)}${
        ev.hybridName ? ` (${ev.hybridName})` : ''
      } • ${ev.area} ${ev.areaUnit}`;

      const statusParts = [
        options.getStatusLabel ? options.getStatusLabel(ev.status) : ev.status,
      ];
      if (isCancelled) {
        statusParts.push(`[${options.labels.cancelledBadge}]`);
      }

      const productLines = ev.products.map((p) =>
        formatProductLine(p, options.language, options.labels.manualReference)
      );
      if (ev.products.length >= 2 && !isCancelled) {
        const mixLine = formatCompactMixingOrderLine(
          ev.products.map((p) => p.product),
          options.compatibilityDb,
          options.language
        );
        if (mixLine) {
          productLines.push(mixLine);
        }
      }
      if (ev.actualProductItems.length > 0) {
        productLines.push(`— ${options.labels.actualProductsTitle}:`);
        ev.actualProductItems.forEach((ap) => {
          productLines.push(
            formatProductLine(ap, options.language, options.labels.manualReference)
          );
        });
      }

      const notesParts: string[] = [];
      if (isExecuted) {
        notesParts.push(
          `${options.labels.actualDateLabel}: ${formatIsoDate(
            ev.treatment.actualDate || ev.dateISO,
            options.language
          )}`
        );
        notesParts.push(
          `${options.labels.actualAreaLabel}: ${ev.treatment.actualArea ?? ev.area} ${ev.areaUnit}`
        );
      }
      if (ev.treatment.modificationNote) {
        notesParts.push(`${options.labels.modNoteLabel}: ${ev.treatment.modificationNote}`);
      }
      if (ev.treatment.executionNote) {
        notesParts.push(`${options.labels.execNoteLabel}: ${ev.treatment.executionNote}`);
      }

      const stageLabel = options.getStageLabel(ev.cropType, ev.treatmentNumber);
      const stageWithInterim = ev.treatment.isInterimTreatment
        ? `${stageLabel}\n[${options.language === 'uk' ? 'Проміжна' : 'Interim'}]`
        : stageLabel;

      return [
        sanitizePdfText(dateParts.join('\n')),
        sanitizePdfText(fieldText),
        sanitizePdfText(stageWithInterim),
        sanitizePdfText(statusParts.join('\n')),
        sanitizePdfText(productLines.join('\n') || '—'),
        sanitizePdfText(notesParts.join('\n') || '—'),
      ];
    });

    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      head: [
        [
          sanitizePdfText(options.labels.colDate),
          sanitizePdfText(options.labels.colFieldCrop),
          sanitizePdfText(options.labels.colStage),
          sanitizePdfText(options.labels.colStatus),
          sanitizePdfText(options.labels.colProductsRates),
          sanitizePdfText(options.labels.colNotesFact),
        ],
      ],
      body: eventsBody,
      theme: 'grid',
      styles: {
        font: fontName,
        fontStyle: 'normal',
        fontSize: 7.8,
        cellPadding: 2.2,
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        overflow: 'linebreak',
      },
      headStyles: {
        font: fontName,
        fontStyle: 'normal',
        fillColor: [15, 118, 110],
        textColor: [255, 255, 255],
        fontSize: 8,
      },
      columnStyles: {
        0: { cellWidth: 28 },
        1: { cellWidth: 44 },
        2: { cellWidth: 28 },
        3: { cellWidth: 32 },
        4: { cellWidth: 85 },
        5: { cellWidth: 'auto' },
      },
    });
  });

  addPageFooters(doc, fontName, options);
  doc.save(options.filename);
}

export async function exportBaseWeeksToPdf(
  weeks: WeekScheduleBucket[],
  options: WeeklyPdfExportOptions
): Promise<void> {
  if (weeks.length === 0) return;

  const { doc, fontName } = await initPdfDocument();
  const margin = 12;

  weeks.forEach((week, weekIdx) => {
    if (weekIdx > 0) {
      doc.addPage();
    }

    let cursorY = drawDocumentHeader(doc, fontName, options);

    const fieldsText = week.fieldsSummary
      .map(
        (f) =>
          `${f.fieldName} (${options.getCropLabel(f.cropType)}, ${f.area} ${f.areaUnit})`
      )
      .join('; ');

    cursorY = drawWeekSectionHeader(
      doc,
      fontName,
      cursorY,
      week.weekNumber,
      week.weekStart,
      week.weekEnd,
      fieldsText,
      week.fieldsSummary.length,
      week.events.length,
      options
    );

    if (week.productTotals.length > 0) {
      doc.setFont(fontName, 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(30, 41, 59);
      doc.text(sanitizePdfText(options.labels.productTotalsTitle), margin, cursorY);
      cursorY += 2;

      const totalsBody = week.productTotals.map((item) => {
        const isUk = options.language === 'uk';
        const displayName = isUk
          ? item.product.productName
          : item.product.activeIngredientEN || item.product.activeIngredient;
        const aiText = isUk
          ? item.product.activeIngredient
          : item.product.activeIngredientEN || item.product.activeIngredient;
        const res = getProductResistanceSummary(item.product);
        const aiWithRes = res.displayBadge ? `${aiText} [${res.displayBadge}]` : aiText;

        return [
          sanitizePdfText(displayName),
          sanitizePdfText(aiWithRes || '—'),
          sanitizePdfText(item.manufacturer || '—'),
          sanitizePdfText(formatAmount(item.totalValue, item.unit, options.language)),
        ];
      });

      autoTable(doc, {
        startY: cursorY,
        margin: { left: margin, right: margin },
        head: [
          [
            sanitizePdfText(options.labels.colProduct),
            sanitizePdfText(options.labels.colActiveIngredient),
            sanitizePdfText(options.labels.colManufacturer),
            sanitizePdfText(options.labels.colTotalNeed),
          ],
        ],
        body: totalsBody,
        theme: 'grid',
        styles: {
          font: fontName,
          fontStyle: 'normal',
          fontSize: 8,
          cellPadding: 2,
          textColor: [30, 41, 59],
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
        },
        headStyles: {
          font: fontName,
          fontStyle: 'normal',
          fillColor: [241, 245, 249],
          textColor: [15, 23, 42],
          fontSize: 8,
        },
        columnStyles: {
          3: { halign: 'right' },
        },
      });

      cursorY = (doc.lastAutoTable?.finalY ?? cursorY) + 5;
    }

    const eventsBody: string[][] = [];
    week.events.forEach((ev) => {
      const dateStr = formatDayByLocale(ev.date, options.language);
      const fieldText = `${ev.fieldName}\n${options.getCropLabel(ev.cropType)}${
        ev.hybridName ? ` (${ev.hybridName})` : ''
      } • ${ev.area} ${ev.areaUnit}`;
      const stageStr = options.getStageLabel(ev.cropType, ev.treatmentNumber);

      if (ev.products.length === 0) {
        eventsBody.push([
          sanitizePdfText(dateStr),
          sanitizePdfText(fieldText),
          sanitizePdfText(stageStr),
          '—',
          '—',
          '—',
        ]);
      } else {
        ev.products.forEach((pItem, idx) => {
          const isUk = options.language === 'uk';
          const displayName = isUk
            ? pItem.product.productName
            : pItem.product.activeIngredientEN || pItem.product.activeIngredient;
          const res = getProductResistanceSummary(pItem.product);
          const aiSub = isUk ? pItem.product.activeIngredient : '';
          let prodCell = `${displayName}${res.displayBadge ? ` [${res.displayBadge}]` : ''}${
            aiSub ? `\n${aiSub}` : ''
          }${pItem.manufacturer ? ` • ${pItem.manufacturer}` : ''}`;

          if (idx === ev.products.length - 1 && ev.products.length >= 2) {
            const mixLine = formatCompactMixingOrderLine(
              ev.products.map((p) => p.product),
              options.compatibilityDb,
              options.language
            );
            if (mixLine) {
              prodCell += `\n${mixLine}`;
            }
          }

          eventsBody.push([
            idx === 0 ? sanitizePdfText(dateStr) : '',
            idx === 0 ? sanitizePdfText(fieldText) : '',
            idx === 0 ? sanitizePdfText(stageStr) : '',
            sanitizePdfText(prodCell),
            sanitizePdfText(localizeRate(pItem.rate, options.language) || options.labels.manualReference),
            sanitizePdfText(
              pItem.amount
                ? formatAmount(pItem.amount.value, pItem.amount.unit, options.language)
                : '—'
            ),
          ]);
        });
      }
    });

    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      head: [
        [
          sanitizePdfText(options.labels.colDate),
          sanitizePdfText(options.labels.colFieldCrop),
          sanitizePdfText(options.labels.colStage),
          sanitizePdfText(options.labels.colProduct),
          sanitizePdfText(options.labels.colRate),
          sanitizePdfText(options.labels.colAmount),
        ],
      ],
      body: eventsBody,
      theme: 'grid',
      styles: {
        font: fontName,
        fontStyle: 'normal',
        fontSize: 8,
        cellPadding: 2.2,
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        overflow: 'linebreak',
      },
      headStyles: {
        font: fontName,
        fontStyle: 'normal',
        fillColor: [15, 118, 110],
        textColor: [255, 255, 255],
        fontSize: 8,
      },
      columnStyles: {
        0: { cellWidth: 28 },
        1: { cellWidth: 50 },
        2: { cellWidth: 32 },
        3: { cellWidth: 'auto' },
        4: { cellWidth: 34 },
        5: { cellWidth: 28, halign: 'right' },
      },
    });
  });

  addPageFooters(doc, fontName, options);
  doc.save(options.filename);
}
