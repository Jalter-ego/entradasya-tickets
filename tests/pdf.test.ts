import { mkdtemp, readFile, readdir, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FileTicketPdf, PDF_LAYOUT_VERSION, renderTicket } from '../src/tickets/pdf.js';
import { ticket } from './fixtures.js';

function expectPdf(bytes: Buffer) {
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect(bytes.subarray(-20).toString()).toContain('%%EOF');
  const content = bytes.toString('latin1');
  expect(content.match(/\/Type \/Page\b/g)).toHaveLength(1);
  expect(content).toContain('/Subtype /Image'); // El QR se incorpora como imagen al PDF.
}

describe('PDF de entradas', () => {
  it('genera una entrada PDF completa con una página y QR', async () => {
    expectPdf(await renderTicket(ticket(), 'America/La_Paz'));
  });

  it('admite textos largos y una entrada gratuita sin romper el PDF', async () => {
    const record = ticket();
    record.snapshot.event.title = 'Festival de música y cultura '.repeat(7).slice(0, 200);
    record.snapshot.event.venue = 'Centro cultural '.repeat(15).slice(0, 200);
    record.snapshot.sector.name = 'Preferencia '.repeat(9).slice(0, 100);
    record.snapshot.unitPriceMinor = 0;
    expectPdf(await renderTicket(record, 'America/La_Paz'));
  });
});

describe('almacenamiento de PDF', () => {
  let directory: string;
  let pdf: FileTicketPdf;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'entradasya-tickets-ci-'));
    pdf = new FileTicketPdf(directory, 'America/La_Paz');
    await pdf.ready();
  });
  afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

  it('reutiliza el PDF existente sin sobrescribirlo', async () => {
    const record = ticket();
    const path = await pdf.ensure(record);
    const before = await stat(path);
    const bytes = await readFile(path);
    expect(await pdf.ensure(record)).toBe(path);
    expect((await stat(path)).mtimeMs).toBe(before.mtimeMs);
    expect(await readFile(path)).toEqual(bytes);
    expect(await readdir(directory)).toEqual([`${record.id}.v${PDF_LAYOUT_VERSION}.pdf`]);
  });

  it('regenera un archivo ausente conservando el código de la entrada', async () => {
    const record = ticket(); const code = record.code;
    const path = await pdf.ensure(record);
    await unlink(path);
    expect(await pdf.ensure(record)).toBe(path);
    expect(record.code).toBe(code);
    expectPdf(await readFile(path));
    expect((await readdir(directory)).some((name) => name.endsWith('.tmp'))).toBe(false);
  });

  it('recupera un PDF vacío y publica un archivo completo', async () => {
    const record = ticket();
    const path = join(directory, `${record.id}.v${PDF_LAYOUT_VERSION}.pdf`);
    await writeFile(path, '');
    await pdf.ensure(record);
    expectPdf(await readFile(path));
  });

  it('traduce un fallo de almacenamiento a PDF_UNAVAILABLE', async () => {
    await rm(directory, { recursive: true });
    await expect(pdf.ensure(ticket())).rejects.toMatchObject({ status: 503, code: 'PDF_UNAVAILABLE' });
  });
});
