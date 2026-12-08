import { BadRequestException, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit-logs/audit.service';
import { EventService } from '../event/event.service';
import { PERMISSIONS as P } from '../common/permissions';
import type { AuthUser, ClientInfo } from '../common/request-context';
import { buildParticipantWhere, ParticipantFilter, participantInclude, serializeParticipant } from '../participants/participant-query';

export type ExportFormat = 'csv' | 'xlsx' | 'pdf';
export type ReportType = 'participants' | 'checkins';

const MAX_ROWS = 50_000;
const LAGOS = 'Africa/Lagos';
const GREEN = '#0B6B3A';

interface Column {
  header: string;
  width: number; // Excel character width; PDF uses relative weights
  /** PDF relative weight when it should differ from the Excel width (narrow landscape page). */
  pdf?: number;
  value: (r: Row) => string;
}

type Row = ReturnType<typeof serializeParticipant>;

const fmtDateTime = (d: Date | string | null) =>
  d ? new Date(d).toLocaleString('en-GB', { timeZone: LAGOS, year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';

const COLUMNS: Record<ReportType, Column[]> = {
  participants: [
    { header: 'Reg. Number', width: 18, pdf: 24, value: (r) => r.registrationNumber },
    { header: 'Title', width: 8, pdf: 9, value: (r) => r.title ?? '' },
    { header: 'Full Name', width: 28, value: (r) => r.fullName },
    { header: 'Designation', width: 24, pdf: 21, value: (r) => r.designation },
    { header: 'Organisation', width: 30, value: (r) => r.organisationName },
    { header: 'Stakeholder Sector', width: 28, pdf: 25, value: (r) => r.sector?.label ?? '' },
    { header: 'LGA', width: 18, value: (r) => r.lga?.label ?? '' },
    { header: 'Email', width: 28, pdf: 24, value: (r) => r.email ?? '' },
    { header: 'Phone', width: 16, pdf: 23, value: (r) => r.phone ?? '' },
    { header: 'Registered', width: 18, value: (r) => fmtDateTime(r.createdAt) },
    { header: 'Status', width: 12, pdf: 17, value: (r) => r.status },
    { header: 'Checked In', width: 10, pdf: 15, value: (r) => (r.checkedIn ? 'Yes' : 'No') },
  ],
  checkins: [
    { header: 'Reg. Number', width: 18, pdf: 24, value: (r) => r.registrationNumber },
    { header: 'Full Name', width: 28, value: (r) => [r.title, r.fullName].filter(Boolean).join(' ') },
    { header: 'Organisation', width: 30, value: (r) => r.organisationName },
    { header: 'Stakeholder Sector', width: 28, value: (r) => r.sector?.label ?? '' },
    { header: 'LGA', width: 18, value: (r) => r.lga?.label ?? '' },
    { header: 'Checked In', width: 10, pdf: 15, value: (r) => (r.checkedIn ? 'Yes' : 'No') },
    { header: 'Check-in Time', width: 18, value: (r) => fmtDateTime(r.checkedInAt) },
    { header: 'Checked In By', width: 22, value: (r) => r.checkedInBy?.fullName ?? '' },
  ],
};

/** Neutralise spreadsheet formula injection (=, +, -, @, tab, CR at the start of a cell). */
export function safeCell(v: string): string {
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
}

export function toCsv(headers: string[], rows: string[][]): string {
  const esc = (v: string) => {
    const s = safeCell(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + [headers, ...rows].map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n';
}

function fontPath(file: string): string {
  return path.join(path.dirname(require.resolve('dejavu-fonts-ttf/package.json')), 'ttf', file);
}

@Injectable()
export class ExportsService {
  constructor(private readonly prisma: PrismaService, private readonly events: EventService, private readonly audit: AuditService) {}

  async export(report: ReportType, format: ExportFormat, filter: ParticipantFilter, user: AuthUser, client: ClientInfo) {
    const event = await this.events.current();
    const where = buildParticipantWhere(event.id, filter);
    const total = await this.prisma.participant.count({ where });
    if (total > MAX_ROWS) {
      throw new BadRequestException({ code: 'TOO_MANY_ROWS', message: `This export has ${total} rows; narrow the filters to ${MAX_ROWS} or fewer.` });
    }
    const records = await this.prisma.participant.findMany({
      where,
      include: participantInclude,
      orderBy: report === 'checkins' ? [{ checkedInAt: { sort: 'asc', nulls: 'last' } }, { registrationSeq: 'asc' }] : [{ registrationSeq: 'asc' }],
    });
    const canView = user.permissions.has(P.PARTICIPANTS_VIEW_CONTACT);
    const rows = records.map((r) => serializeParticipant(r, canView));
    const columns = COLUMNS[report];
    const filters = await this.describeFilters(filter);
    const title = report === 'checkins' ? 'Check-in Report' : 'Participant Register';
    const stamp = new Date();
    const fileBase = `${event.registrationPrefix}-${report}-${stamp.toISOString().slice(0, 10)}`;

    let body: Buffer;
    let mime: string;
    if (format === 'csv') {
      body = Buffer.from(toCsv(columns.map((c) => c.header), rows.map((r) => columns.map((c) => c.value(r)))), 'utf8');
      mime = 'text/csv; charset=utf-8';
    } else if (format === 'xlsx') {
      body = await this.xlsx(event, title, columns, rows, filters, stamp);
      mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    } else {
      body = await this.pdf(event, title, columns, rows, filters, stamp, report);
      mime = 'application/pdf';
    }

    await this.audit.log({
      action: 'export.generated',
      actor: user,
      client,
      resourceType: 'participants',
      metadata: { report, format, rows: rows.length, filters, contactMasked: !canView },
    });
    return { body, mime, filename: `${fileBase}.${format}` };
  }

  /** Human-readable description of the active filters for report headers and the audit log. */
  async describeFilters(f: ParticipantFilter): Promise<string[]> {
    const out: string[] = [];
    const labels = async (ids?: string[]) =>
      ids?.length ? (await this.prisma.lookupOption.findMany({ where: { id: { in: ids } }, select: { label: true } })).map((o) => o.label).join(', ') : '';
    if (f.ids?.length) out.push(`Selected records: ${f.ids.length}`);
    if (f.q) out.push(`Search: "${f.q}"`);
    if (f.sectorIds?.length) out.push(`Sector: ${await labels(f.sectorIds)}`);
    if (f.lgaIds?.length) out.push(`LGA: ${await labels(f.lgaIds)}`);
    if (f.organisationIds?.length) out.push(`Organisation: ${await labels(f.organisationIds)}`);
    if (f.organisation) out.push(`Organisation contains: "${f.organisation}"`);
    if (f.status?.length) out.push(`Status: ${f.status.join(', ')}`);
    if (f.source) out.push(`Source: ${f.source === 'ADMIN' ? 'Manual (admin)' : 'Public form'}`);
    if (f.checkedIn !== undefined) out.push(`Checked in: ${f.checkedIn ? 'Yes' : 'No'}`);
    if (f.from || f.to) out.push(`Registered: ${f.from ?? 'start'} to ${f.to ?? 'today'}`);
    if (f.archived === 'only') out.push('Archived records only');
    if (f.archived === 'include') out.push('Including archived records');
    return out.length ? out : ['None (all active registrations)'];
  }

  private async xlsx(
    event: { title: string; organisers: string },
    title: string,
    columns: Column[],
    rows: Row[],
    filters: string[],
    stamp: Date,
  ): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'BIT–CNII 2026 Registration Portal';
    wb.created = stamp;
    const ws = wb.addWorksheet(title.slice(0, 31), { views: [{ state: 'frozen', ySplit: 6 }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } });
    ws.columns = columns.map((c) => ({ width: c.width }));

    const lastCol = columns.length;
    const banner = (row: number, text: string, opts: Partial<ExcelJS.Font>) => {
      ws.mergeCells(row, 1, row, lastCol);
      const cell = ws.getCell(row, 1);
      cell.value = text;
      cell.font = { name: 'Calibri', ...opts };
      cell.alignment = { vertical: 'middle', wrapText: true };
    };
    banner(1, event.title, { bold: true, size: 14, color: { argb: 'FF0B6B3A' } });
    ws.getRow(1).height = 36;
    banner(2, `Organised by ${event.organisers}`, { size: 10, italic: true });
    banner(3, `${title} — generated ${fmtDateTime(stamp)} (WAT) — ${rows.length} record${rows.length === 1 ? '' : 's'}`, { size: 10, bold: true });
    banner(4, `Filters: ${filters.join(' | ')}`, { size: 9, color: { argb: 'FF475569' } });

    const header = ws.getRow(6);
    columns.forEach((c, i) => {
      const cell = header.getCell(i + 1);
      cell.value = c.header;
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B6B3A' } };
      cell.alignment = { vertical: 'middle' };
      cell.border = { bottom: { style: 'thin', color: { argb: 'FFC9A227' } } };
    });
    header.height = 20;
    rows.forEach((r, idx) => {
      const row = ws.addRow(columns.map((c) => safeCell(c.value(r))));
      if (idx % 2 === 1) row.eachCell((cell) => (cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F2' } }));
    });
    ws.autoFilter = { from: { row: 6, column: 1 }, to: { row: 6 + rows.length, column: lastCol } };
    ws.headerFooter.oddFooter = '&LBIT–CNII 2026&RPage &P of &N';
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  private pdf(
    event: { title: string; organisers: string; shortTitle: string },
    title: string,
    columns: Column[],
    rows: Row[],
    filters: string[],
    stamp: Date,
    report: ReportType,
  ): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margins: { top: 36, bottom: 48, left: 32, right: 32 }, bufferPages: true, info: { Title: `${event.shortTitle} — ${title}`, Author: 'Ogun State Bureau of Information Technology' } });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.registerFont('body', fontPath('DejaVuSans.ttf'));
      doc.registerFont('bold', fontPath('DejaVuSans-Bold.ttf'));

      const left = doc.page.margins.left;
      const width = doc.page.width - left - doc.page.margins.right;
      // Official logos (Ogun State, BIT, NCC); any missing file is simply skipped.
      const LOGO = 44;
      const logos = [
        { file: 'ogun-crest.jpg', shape: 'circle' },
        { file: 'bit-logo.jpeg', shape: 'circle' },
        { file: 'ncc-logo.jpg', shape: 'rounded' },
      ].map((l) => ({ ...l, path: path.resolve(process.cwd(), 'assets/brand', l.file) })).filter((l) => existsSync(l.path));

      // Title block (first page)
      let y = doc.page.margins.top;
      let lx = left;
      for (const l of logos) {
        doc.save();
        if (l.shape === 'circle') doc.circle(lx + LOGO / 2, y + LOGO / 2, LOGO / 2 - 1).clip();
        else doc.roundedRect(lx, y, LOGO, LOGO, 5).clip();
        doc.image(l.path, lx, y, { cover: [LOGO, LOGO], align: 'center', valign: 'center' }).restore();
        lx += LOGO + 6;
      }
      const tx = logos.length ? lx + 6 : left;
      doc.font('bold').fontSize(12).fillColor(GREEN).text(event.title, tx, y, { width: width - (tx - left) });
      doc.font('body').fontSize(8.5).fillColor('#334155').text(`Organised by ${event.organisers}`, tx, doc.y + 2, { width: width - (tx - left) });
      y = Math.max(doc.y, y + 50) + 8;
      doc.font('bold').fontSize(11).fillColor('#0f172a').text(`${title}`, left, y);
      doc.font('body').fontSize(8).fillColor('#475569')
        .text(`Generated ${fmtDateTime(stamp)} (WAT)  •  ${rows.length} record${rows.length === 1 ? '' : 's'}`, left, doc.y + 1)
        .text(`Filters: ${filters.join('  |  ')}`, left, doc.y + 1, { width });
      y = doc.y + 8;

      // Table
      const fontSize = report === 'checkins' ? 8 : 7;
      const totalWeight = columns.reduce((s, c) => s + (c.pdf ?? c.width), 0) + 4;
      const numW = (4 / totalWeight) * width;
      const colW = columns.map((c) => ((c.pdf ?? c.width) / totalWeight) * width);
      const pad = 3;
      const bottom = () => doc.page.height - doc.page.margins.bottom;

      const drawHeader = () => {
        doc.font('bold').fontSize(fontSize);
        const h = Math.max(...columns.map((c, i) => doc.heightOfString(c.header, { width: colW[i] - pad * 2 }))) + pad * 2;
        doc.rect(left, y, width, h).fill(GREEN);
        doc.fillColor('#ffffff').text('#', left + pad, y + pad, { width: numW - pad * 2 });
        let x = left + numW;
        columns.forEach((c, i) => {
          doc.text(c.header, x + pad, y + pad, { width: colW[i] - pad * 2 });
          x += colW[i];
        });
        y += h;
      };
      drawHeader();

      rows.forEach((r, idx) => {
        doc.font('body').fontSize(fontSize);
        const values = columns.map((c) => c.value(r));
        const h = Math.max(...values.map((v, i) => doc.heightOfString(v || ' ', { width: colW[i] - pad * 2 }))) + pad * 2;
        if (y + h > bottom()) {
          doc.addPage();
          y = doc.page.margins.top;
          drawHeader();
          doc.font('body').fontSize(fontSize);
        }
        if (idx % 2 === 1) doc.rect(left, y, width, h).fill('#f1f5f2');
        doc.fillColor('#0f172a').text(String(idx + 1), left + pad, y + pad, { width: numW - pad * 2 });
        let x = left + numW;
        values.forEach((v, i) => {
          doc.text(v, x + pad, y + pad, { width: colW[i] - pad * 2 });
          x += colW[i];
        });
        doc.moveTo(left, y + h).lineTo(left + width, y + h).lineWidth(0.3).strokeColor('#cbd5e1').stroke();
        y += h;
      });
      if (rows.length === 0) {
        doc.font('body').fontSize(9).fillColor('#475569').text('No records match the selected filters.', left, y + 10);
      }

      // Header/footer on every page
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        const fy = doc.page.height - doc.page.margins.bottom + 16;
        doc.font('body').fontSize(7).fillColor('#64748b');
        doc.text(`${event.shortTitle} — ${title} — Confidential: contains personal data`, left, fy, { width: width / 1.5, lineBreak: false });
        doc.text(`Page ${i - range.start + 1} of ${range.count}`, left, fy, { width, align: 'right', lineBreak: false });
        doc.moveTo(left, fy - 4).lineTo(left + width, fy - 4).lineWidth(0.5).strokeColor('#C9A227').stroke();
      }
      doc.end();
    });
  }
}
