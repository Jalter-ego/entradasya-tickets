import { describe, expect, it } from 'vitest';
import { issueSchema, listSchema, validateSchema } from '../src/tickets/validation.js';
import { TicketRepository } from '../src/tickets/repository.js';
import type { Db } from '../src/db.js';
import { purchase } from './fixtures.js';

describe('contrato de tickets', () => {
  it('normaliza la fecha y los textos de una emisión válida', () => {
    const body = purchase();
    body.event.title = '  Concierto  ';
    body.event.startsAt = '2026-12-20T19:00:00-04:00';
    const parsed = issueSchema.parse(body);
    expect(parsed.event.title).toBe('Concierto');
    expect(parsed.event.startsAt).toBe('2026-12-20T23:00:00.000Z');
  });

  it.each([0, 7, 1.5])('rechaza cantidad %s fuera del contrato', (quantity) => {
    expect(issueSchema.safeParse(purchase({ quantity })).success).toBe(false);
  });

  it.each([-1, 50.5, Number.MAX_SAFE_INTEGER])('rechaza precio %s inválido', (unitPriceMinor) => {
    expect(issueSchema.safeParse(purchase({ unitPriceMinor })).success).toBe(false);
  });

  it('rechaza campos adicionales y datos de evento incompletos', () => {
    expect(issueSchema.safeParse({ ...purchase(), token: 'untrusted' }).success).toBe(false);
    expect(issueSchema.safeParse({ ...purchase(), event: { title: 'Evento' } }).success).toBe(false);
  });

  it.each(['pending', 'rejected'] as const)('no emite entradas para un pago %s', async (paymentStatus) => {
    // Debe rechazarse antes de abrir una conexión o persistir entradas.
    const db = { connect: () => { throw new Error('No se debe acceder a la base'); } } as unknown as Db;
    await expect(new TicketRepository(db).issue(purchase({ paymentStatus })))
      .rejects.toMatchObject({ status: 409, code: 'UNPAID_ORDER' });
  });

  it('valida código y evento del control de ingreso', () => {
    expect(validateSchema.safeParse({ code: ' ', eventId: purchase().event.id }).success).toBe(false);
    expect(validateSchema.safeParse({ code: 'test-code', eventId: 'not-an-id' }).success).toBe(false);
  });

  it('limita la paginación y valida el filtro de orden', () => {
    expect(listSchema.parse({})).toEqual({ limit: 50, offset: 0 });
    for (const query of [{ limit: 101 }, { offset: -1 }, { orderId: 'invalid' }]) {
      expect(listSchema.safeParse(query).success).toBe(false);
    }
  });
});
