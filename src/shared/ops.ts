/** What a row in the dialog points at. */
export type Target =
  | { kind: 'entity'; name: string }
  | { kind: 'observation'; name: string; index: number }
  | { kind: 'relation'; from: string; to: string; relationType: string };

export interface RelationRef {
  from: string;
  to: string;
  relationType: string;
}

/** One change the windows ask the server to make. */
export type Op =
  | { type: 'remove'; target: Target }
  | { type: 'edit'; target: Target; value: string | RelationRef }
  | { type: 'addObservation'; name: string; text: string }
  | { type: 'addEntity'; name: string; entityType: string }
  | { type: 'addRelation'; relation: RelationRef };

/** `from --type--> to`, `from -type-> to` or `from type to` (single-word type). */
export function parseRelation(text: string): RelationRef | undefined {
  const arrow = text.match(/^\s*(.+?)\s+-+\s*(.+?)\s*-+>\s+(.+?)\s*$/);
  if (arrow?.[1] && arrow[2] && arrow[3]) return { from: arrow[1], relationType: arrow[2], to: arrow[3] };
  const [from, relationType, to, ...rest] = text.trim().split(/\s+/);
  if (from && relationType && to && rest.length === 0) return { from, relationType, to };
  return undefined;
}

export const formatRelation = (relation: RelationRef) =>
  `${relation.from} --${relation.relationType}--> ${relation.to}`;
