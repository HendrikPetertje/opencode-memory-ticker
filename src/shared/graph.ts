import { field, isRecord } from './values.ts';

export interface Counts {
  e: number;
  o: number;
  r: number;
}
export interface Entity {
  name: string;
  type: string;
  observations: string[];
}
export interface Relation {
  from: string;
  to: string;
  type: string;
}
export interface Graph {
  entities: Entity[];
  relations: Relation[];
}
export type Scope = 'global' | 'project';

/** What the footer and the header buttons show: the counts of both memories. */
export interface Summary {
  global: Counts | null;
  project: Counts | null;
  hasProject: boolean;
}

export function countsOf(graph: Graph | undefined): Counts | null {
  if (!graph) return null;
  return {
    e: graph.entities.length,
    o: graph.entities.reduce((n, entity) => n + entity.observations.length, 0),
    r: graph.relations.length,
  };
}

/** `3e 12o 4r`; `empty` is shown when the memory doesn't exist. */
export const formatCounts = (counts: Counts | null | undefined, empty: string) =>
  counts ? `${counts.e}e ${counts.o}o ${counts.r}r` : empty;

export const emptyGraph = (): Graph => ({ entities: [], relations: [] });

const isCounts = (value: unknown): value is Counts =>
  typeof field(value, 'e') === 'number' &&
  typeof field(value, 'o') === 'number' &&
  typeof field(value, 'r') === 'number';

export const isGraph = (value: unknown): value is Graph =>
  isRecord(value) && Array.isArray(value.entities) && Array.isArray(value.relations);

/** The `summary` reply. */
export function parseSummary(reply: unknown): Summary {
  const global = field(reply, 'global');
  const project = field(reply, 'project');
  return {
    global: isCounts(global) ? global : null,
    project: isCounts(project) ? project : null,
    hasProject: field(reply, 'hasProject') === true,
  };
}

/** The `graph` reply: the memory, or none when its file doesn't exist. */
export function parseGraphReply(reply: unknown): { exists: boolean; graph: Graph | undefined } {
  const graph = field(reply, 'graph');
  return { exists: field(reply, 'exists') === true, graph: isGraph(graph) ? graph : undefined };
}

/** The `mutate` reply: whether it worked (else why not) and the memory as it is now. */
export function parseMutateReply(reply: unknown): { ok: boolean; error: string | undefined; graph: Graph | undefined } {
  const graph = field(reply, 'graph');
  const error = field(reply, 'error');
  return {
    ok: field(reply, 'ok') === true,
    error: typeof error === 'string' ? error : undefined,
    graph: isGraph(graph) ? graph : undefined,
  };
}
