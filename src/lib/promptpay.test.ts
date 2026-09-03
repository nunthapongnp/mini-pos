import { describe, it, expect } from 'vitest';
import { buildPromptPayPayload } from './promptpay';

/** Recompute EMV CRC16-CCITT (0xFFFF init, poly 0x1021) over the ASCII chars
 *  before the trailing "6304XXXX" and compare to the declared value. */
function validCrc(payload: string): boolean {
  let crc = 0xffff;
  for (const ch of payload.slice(0, -4)) {
    crc ^= ch.charCodeAt(0) << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  const declared = payload.slice(-4);
  return declared === crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Extract the value of a top-level EMV text TLV tag, or null if absent. */
function getTag(payload: string, tag: string): string | null {
  for (let i = 0; i < payload.length;) {
    const t = payload.slice(i, i + 2);
    const len = parseInt(payload.slice(i + 2, i + 4), 10);
    if (t === tag) return payload.slice(i + 4, i + 4 + len);
    i = i + 4 + len;
  }
  return null;
}

/** Extract a sub-tag value from a text TLV value string (e.g. merchant info). */
function getSubTag(value: string, tag: string): string | null {
  for (let i = 0; i < value.length;) {
    const t = value.slice(i, i + 2);
    const len = parseInt(value.slice(i + 2, i + 4), 10);
    if (t === tag) return value.slice(i + 4, i + 4 + len);
    i = i + 4 + len;
  }
  return null;
}

describe('buildPromptPayPayload', () => {
  it('produces a well-formed payload with a valid CRC for a phone number', () => {
    const payload = buildPromptPayPayload('0812345678', 120);
    expect(payload.startsWith('000201')).toBe(true);
    expect(validCrc(payload)).toBe(true);
  });

  it('encodes the amount (tag 54) equal to the total', () => {
    const payload = buildPromptPayPayload('0812345678', 350.5);
    expect(validCrc(payload)).toBe(true);
    expect(getTag(payload, '54')).toBe('350.50');
  });

  it('encodes THB currency (tag 53) and TH country (tag 58)', () => {
    const payload = buildPromptPayPayload('0812345678', 100);
    expect(getTag(payload, '53')).toBe('764');
    expect(getTag(payload, '58')).toBe('TH');
  });

  it('embeds the receiver (Thai merchant info, tag 29)', () => {
    const payload = buildPromptPayPayload('1112034567890', 100);
    const merchant = getTag(payload, '29') ?? '';
    // Thai QR Payment GUID must be present
    expect(merchant.includes('A000000677010111')).toBe(true);
    // The citizen ID must be recoverable from the PromptPay sub-tag
    const id = getSubTag(merchant, '01') ?? getSubTag(merchant, '02');
    expect(id).toBe('1112034567890');
  });

  it('strips spaces/dashes from the target', () => {
    const payload = buildPromptPayPayload('081-234-5678', 99);
    expect(validCrc(payload)).toBe(true);
    expect(getTag(payload, '54')).toBe('99.00');
  });

  it('rejects an invalid target', () => {
    expect(() => buildPromptPayPayload('12345', 100)).toThrow('Invalid PromptPay target');
  });

  it('rejects zero, negative, or non-finite amounts', () => {
    expect(() => buildPromptPayPayload('0812345678', 0)).toThrow('Invalid PromptPay amount');
    expect(() => buildPromptPayPayload('0812345678', -5)).toThrow('Invalid PromptPay amount');
    expect(() => buildPromptPayPayload('0812345678', NaN)).toThrow('Invalid PromptPay amount');
  });
});
