import type { Entity, Graph, Relation } from './graph.ts';
import type { Target } from './ops.ts';

/** The lines of the browse dialog: each entity with its observations, then a heading and the relations. */
export type Row =
  | { kind: 'entity'; entity: Entity }
  | { kind: 'observation'; entity: Entity; index: number; text: string }
  | { kind: 'relations' }
  | { kind: 'relation'; relation: Relation };

export function rowsOf(graph: Graph | undefined): Row[] {
  const rows: Row[] = [];
  for (const entity of graph?.entities ?? []) {
    rows.push({ kind: 'entity', entity });
    for (const [index, text] of entity.observations.entries()) rows.push({ kind: 'observation', entity, index, text });
  }
  if (graph) rows.push({ kind: 'relations' });
  for (const relation of graph?.relations ?? []) rows.push({ kind: 'relation', relation });
  return rows;
}

export function targetOf(row: Row | undefined): Target | undefined {
  if (row?.kind === 'entity') return { kind: 'entity', name: row.entity.name };
  if (row?.kind === 'observation') return { kind: 'observation', name: row.entity.name, index: row.index };
  if (row?.kind === 'relation') {
    return { kind: 'relation', from: row.relation.from, to: row.relation.to, relationType: row.relation.type };
  }
  return undefined;
}

/** Two presses within this window count as a double press (`dd`, `gg`). */
export const DOUBLE_TAP_MS = 600;

export const RELATION_HINT = 'from --type--> to';
export const RELATION_ERROR = 'Write it as: from --type--> to';
