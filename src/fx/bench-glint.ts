// Sparks and a short light where the wrench lands at the workbench.
import { FLASH, flash } from '../render/renderer';
import { emit, sparks } from './particles';

const rnd = (w: number): number => (Math.random() - 0.5) * w;
export function glint(p: { x: number; y: number; z: number }, n: number, k: number): void {
  for (let i = 0; i < n; i++) emit(sparks, p.x, p.y, p.z, rnd(2.4), 0.5 + Math.random() * 1.4, rnd(2.4), 0.4 + Math.random() * 0.5, 1.5, 0.9, 0.38);
  flash.position.set(p.x, p.y + 0.25, p.z);
  flash.intensity = Math.max(flash.intensity, FLASH.strike * k);
}
