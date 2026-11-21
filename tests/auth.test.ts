import { randomUUID } from 'node:crypto';
import { exportSPKI, generateKeyPair, SignJWT } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { createJwtVerifier, type VerifyToken } from '../src/http/auth.js';

describe('JWT de tickets', () => {
  let keys: Awaited<ReturnType<typeof generateKeyPair>>;
  let verify: VerifyToken;
  const issuer = 'tickets-ci-auth';
  const audience = 'tickets-ci';

  beforeAll(async () => {
    keys = await generateKeyPair('RS256');
    verify = await createJwtVerifier({ publicKeyPem: await exportSPKI(keys.publicKey), issuer, audience });
  });

  const sign = (options: { issuer?: string; audience?: string; expired?: boolean; role?: boolean; subject?: string } = {}) =>
    new SignJWT(options.role === false ? {} : { role: 'customer' })
      .setProtectedHeader({ alg: 'RS256' }).setSubject(options.subject ?? randomUUID())
      .setIssuer(options.issuer ?? issuer).setAudience(options.audience ?? audience)
      .setExpirationTime(options.expired ? Math.floor(Date.now() / 1000) - 60 : '5m').sign(keys.privateKey);

  it('acepta un token firmado y devuelve la identidad del comprador', async () => {
    const id = randomUUID();
    await expect(verify(await sign({ subject: id }))).resolves.toEqual({ id, role: 'customer' });
  });

  it.each([{ expired: true }, { issuer: 'other' }, { audience: 'other' }, { role: false }, { subject: 'invalid' }])
    ('rechaza claims inválidos: %j', async (options) => {
      await expect(verify(await sign(options))).rejects.toBeDefined();
    });

  it('rechaza una firma de otra clave', async () => {
    const other = await generateKeyPair('RS256');
    const token = await new SignJWT({ role: 'customer' }).setProtectedHeader({ alg: 'RS256' })
      .setSubject(randomUUID()).setIssuer(issuer).setAudience(audience).setExpirationTime('5m').sign(other.privateKey);
    await expect(verify(token)).rejects.toBeDefined();
  });
});
