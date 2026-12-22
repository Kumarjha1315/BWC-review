import { CASES_SHIFT_1_AND_2 } from './casesShift1to2';
import { CASES_SHIFT_3_AND_4 } from './casesShift3to4';
import { CaseDefinition } from '../types/bwc';

export const ALL_CASES: CaseDefinition[] = [
  ...CASES_SHIFT_1_AND_2,
  ...CASES_SHIFT_3_AND_4,
];

export function getCasesForShift(shift: number): CaseDefinition[] {
  return ALL_CASES.filter((c) => c.shift === shift).sort(
    (a, b) => a.orderInShift - b.orderInShift
  );
}

export function getCaseById(id: string): CaseDefinition | undefined {
  return ALL_CASES.find((c) => c.id === id);
}
