import { randomBytes, randomUUID } from 'node:crypto';
import type { TicketRecord } from '../src/tickets/repository.js';
import type { IssueInput } from '../src/tickets/validation.js';

export function purchase(overrides: Partial<IssueInput> = {}): IssueInput {
  return {
    orderId: randomUUID(), customerId: randomUUID(), paymentStatus: 'approved',
    quantity: 2, unitPriceMinor: 5000, currency: 'BOB',
    event: { id: randomUUID(), title: 'Concierto de prueba', venue: 'Teatro Central', startsAt: '2026-12-20T23:00:00.000Z' },
    sector: { id: randomUUID(), name: 'General' },
    ...overrides,
  };
}

export function ticket(snapshot = purchase()): TicketRecord {
  return { id: randomUUID(), order_id: snapshot.orderId, customer_id: snapshot.customerId,
    ticket_number: 1, code: randomBytes(32).toString('base64url'), created_at: new Date(), snapshot };
}
