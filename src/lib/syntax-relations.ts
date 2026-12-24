import type { SyntaxContextExample } from './syntax-context';

// Plain-language names for the most common ALKSNIS relation labels.
const relationNames: Record<string, string> = {
  Atr: 'pažyminys',
  Obj: 'papildinys',
  Adv: 'aplinkybė',
  Sub: 'veiksnys',
  Pred: 'tarinys',
  App: 'priedėlis',
  Par: 'įterpinys',
  Coord: 'sujungimas',
  AuxP: 'prielinksnis',
  AuxC: 'jungtukas'
};

export function relationName(relation: string) {
  const [label, ...rest] = relation.split('_');
  const name = relationNames[label];
  if (!name) return '';
  return rest.includes('Co') ? `${name}, vienarūšis` : name;
}

export function directionLabel(direction: SyntaxContextExample['direction']) {
  if (direction === 'head') return 'lema – pagrindinis žodis';
  if (direction === 'root') return 'lema – sakinio šaknis';
  return 'lema – priklausomasis žodis';
}
