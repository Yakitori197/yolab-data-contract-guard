/**
 * Deterministic type-compatibility rules for old -> new type transitions.
 *
 *  - compatible : consumers of the old type keep working (identity or widening).
 *  - warning    : soft change worth surfacing (string -> mixed, data appearing).
 *  - breaking   : consumers of the old type can break (narrowing / incompatible).
 */
import type { CellType } from '../../shared/types.js';

export type Compatibility = 'compatible' | 'warning' | 'breaking';

export function compareTypes(oldType: CellType, newType: CellType): Compatibility {
  if (oldType === newType) return 'compatible';
  if (newType === 'null') return 'breaking'; // data disappeared entirely
  if (oldType === 'null') return 'warning'; // a previously empty column now has data
  if (oldType === 'mixed') return 'compatible'; // inconsistent -> consistent is an improvement
  if (newType === 'mixed') return oldType === 'string' ? 'warning' : 'breaking';
  if (oldType === 'integer' && newType === 'number') return 'compatible'; // widening
  if (oldType === 'date' && newType === 'datetime') return 'compatible'; // widening
  return 'breaking';
}
