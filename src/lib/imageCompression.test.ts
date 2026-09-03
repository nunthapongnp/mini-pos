import { describe, it, expect } from 'vitest';
import { scaleDown } from './imageCompression';

/**
 * scaleDown is the pure, browser-independent seam of image compression:
 * it decides the target dimensions for the <=800px budget. The canvas-based
 * encode/compressImage path requires a real browser (Image load + canvas
 * toBlob) and is validated via typecheck, build, and manual browser testing.
 */
describe('scaleDown', () => {
  it('returns original dims when both under MAX_DIM', () => {
    expect(scaleDown(400, 300)).toEqual([400, 300]);
  });

  it('scales down a landscape image proportionally', () => {
    const [w, h] = scaleDown(1600, 1200);
    expect(w).toBe(800);
    expect(h).toBe(600);
  });

  it('scales down a portrait image proportionally', () => {
    const [w, h] = scaleDown(1200, 2400);
    expect(w).toBe(400);
    expect(h).toBe(800);
  });

  it('scales down a square image', () => {
    const [w, h] = scaleDown(2000, 2000);
    expect(w).toBe(800);
    expect(h).toBe(800);
  });

  it('does not upscale small images', () => {
    expect(scaleDown(100, 200)).toEqual([100, 200]);
  });

  it('handles equal-to-MAX_DIM (no change)', () => {
    expect(scaleDown(800, 600)).toEqual([800, 600]);
  });
});
