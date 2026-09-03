import generatePayload from 'promptpay-qr';

/**
 * Build a PromptPay QR payload string for the given target and amount.
 *
 * The payload can be rendered into a QR code that Thai banking apps can scan.
 * The receiver is the branch's configured PromptPay number (`promptpay_no`),
 * which may be a mobile number (10 digits), citizen/tax ID (13 digits), or an
 * e-Wallet ID (15 digits). The scanned amount is set from the sale total.
 *
 * @throws Error if the target or amount is invalid.
 */
export function buildPromptPayPayload(target: string, amount: number): string {
  const id = target.replace(/[^0-9]/g, '');
  if (id.length !== 10 && id.length !== 13 && id.length !== 15) {
    throw new Error('Invalid PromptPay target');
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Invalid PromptPay amount');
  }
  return generatePayload(id, { amount });
}
