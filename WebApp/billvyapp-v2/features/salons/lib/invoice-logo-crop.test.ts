import { describe, expect, it } from 'vitest';
import { DEFAULT_LOGO, logoGeometry } from './invoice-logo-crop';
describe('Invoice logo framing', () => {
  it('fits a wide wordmark without cutting its sides', () => {
    const g = logoGeometry(2400, 300, DEFAULT_LOGO);
    expect(g.scale * 2400).toBe(1600); expect(g.scale * 300).toBeLessThan(800);
  });
  it('fits a square logo without stretching', () => {
    const g = logoGeometry(1000, 1000, DEFAULT_LOGO);
    expect(g.scale).toBe(.8); expect([g.x, g.y]).toEqual([800, 400]);
  });
  it('uses rotated dimensions and fills the frame when crop is selected', () => {
    expect(logoGeometry(2000, 500, { ...DEFAULT_LOGO, rotation: 90 }).scale).toBe(.4);
    expect(logoGeometry(2000, 500, { ...DEFAULT_LOGO, fit: false }).scale).toBe(1.6);
  });
});
