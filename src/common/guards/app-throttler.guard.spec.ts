import { describe, expect, it } from 'vitest';
import { clientAddress } from './app-throttler.guard.js';

const req = (headers: Record<string, any>, address = '10.0.0.1') => ({ headers, socket: { remoteAddress: address } });

describe('clientAddress', () => {
  it('uses the socket address by default', () => {
    expect(clientAddress(req({}), false)).toBe('10.0.0.1');
  });

  it('ignores X-Forwarded-For unless the proxy is trusted', () => {
    expect(clientAddress(req({ 'x-forwarded-for': '1.2.3.4' }), false)).toBe('10.0.0.1');
  });

  it('uses the first X-Forwarded-For entry when the proxy is trusted', () => {
    expect(clientAddress(req({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }), true)).toBe('1.2.3.4');
  });

  it('falls back to the socket address when the header is missing', () => {
    expect(clientAddress(req({}), true)).toBe('10.0.0.1');
  });

  it('prefers req.ip when the adapter sets it', () => {
    expect(clientAddress({ ip: '9.9.9.9', headers: {}, socket: { remoteAddress: '10.0.0.1' } }, false)).toBe('9.9.9.9');
  });

  it('returns unknown when nothing is available', () => {
    expect(clientAddress({}, false)).toBe('unknown');
  });
});
