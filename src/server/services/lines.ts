import type { RelationRef, Target } from '../../shared/ops.ts';
import type { Line } from '../repositories/memory-file.ts';

/** Edits on the lines of a memory file (mcp-knowledge-graph's JSONL). They change `lines` and return it. */

const entity = (lines: Line[], name: string) => lines.find((line) => line.type === 'entity' && line.name === name);

/** The observations list of an entity line, when it has one. */
const observationsOf = (line: Line | undefined): unknown[] | undefined =>
  line && Array.isArray(line.observations) ? line.observations : undefined;

const sameRelation = (line: Line, target: RelationRef) =>
  line.type === 'relation' &&
  line.from === target.from &&
  line.to === target.to &&
  line.relationType === target.relationType;

/** Removes the target. An entity takes its relations with it, as the MCP server's delete_entities does. */
export function remove(lines: Line[], target: Target): Line[] {
  if (target.kind === 'entity') {
    return lines.filter(
      (line) =>
        !(line.type === 'entity' && line.name === target.name) &&
        !(line.type === 'relation' && (line.from === target.name || line.to === target.name)),
    );
  }
  if (target.kind === 'observation') {
    observationsOf(entity(lines, target.name))?.splice(target.index, 1);
    return lines;
  }
  return lines.filter((line) => !sameRelation(line, target));
}

/** Replaces an observation's text, renames an entity (and its relations), or rewrites a relation. */
export function edit(lines: Line[], target: Target, value: string | RelationRef): Line[] {
  if (target.kind === 'observation' && typeof value === 'string') {
    const observations = observationsOf(entity(lines, target.name));
    if (observations) observations[target.index] = value;
  } else if (target.kind === 'entity' && typeof value === 'string' && value !== target.name) {
    if (entity(lines, value)) throw new Error(`an entity named "${value}" already exists`);
    for (const line of lines) {
      if (line.type === 'entity' && line.name === target.name) line.name = value;
      if (line.type === 'relation' && line.from === target.name) line.from = value;
      if (line.type === 'relation' && line.to === target.name) line.to = value;
    }
  } else if (target.kind === 'relation' && typeof value === 'object') {
    const found = lines.find((line) => sameRelation(line, target));
    if (found) Object.assign(found, value);
  }
  return lines;
}

export function addObservation(lines: Line[], name: string, text: string): Line[] {
  const found = entity(lines, name);
  if (!found) throw new Error(`no entity named "${name}"`);
  found.observations = [...(observationsOf(found) ?? []), text];
  return lines;
}

export function addEntity(lines: Line[], name: string, entityType: string): Line[] {
  if (entity(lines, name)) throw new Error(`an entity named "${name}" already exists`);
  // Entities before relations, as the MCP server writes them.
  const firstRelation = lines.findIndex((line) => line.type === 'relation');
  const line: Line = { type: 'entity', name, entityType, observations: [] };
  if (firstRelation === -1) lines.push(line);
  else lines.splice(firstRelation, 0, line);
  return lines;
}

export function addRelation(lines: Line[], relation: RelationRef): Line[] {
  if (lines.some((line) => sameRelation(line, relation))) return lines;
  lines.push({ type: 'relation', ...relation });
  return lines;
}
