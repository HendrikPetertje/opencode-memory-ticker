import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { emptyGraph, type Graph } from '../../shared/graph.ts';
import { isRecord, stringList } from '../../shared/values.ts';

export const FILE = 'memory-current.jsonl';

/** First line of every mcp-knowledge-graph file. */
export const FILE_MARKER = { type: '_aim', source: 'mcp-knowledge-graph' };

/**
 * One line of the file, as parsed. Lines that aren't entities or relations (the `_aim` marker, anything newer) are
 * kept as they are, and a line that isn't JSON is kept as `__raw`, so writing the file back changes nothing else.
 */
export type Line = Record<string, unknown>;

/** The nearest `.aim` folder at or above `start`, other than the global one. */
export function projectDir(start: string | undefined, globalDir: string): string | undefined {
  let dir = start;
  while (dir) {
    const candidate = join(dir, '.aim');
    if (candidate !== globalDir && existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
  return undefined;
}

export const fileOf = (scope: string, directory: string | undefined, globalDir: string): string | undefined => {
  if (scope === 'global') return join(globalDir, FILE);
  const dir = projectDir(directory, globalDir);
  return dir ? join(dir, FILE) : undefined;
};

export function readLines(file: string): Line[] {
  const lines: Line[] = [];
  for (const text of readFileSync(file, 'utf8').split('\n')) {
    if (!text.trim()) continue;
    try {
      const parsed: unknown = JSON.parse(text);
      lines.push(isRecord(parsed) ? parsed : { __raw: text });
    } catch {
      lines.push({ __raw: text });
    }
  }
  return lines;
}

export function writeLines(file: string, lines: Line[]): void {
  // The MCP server refuses files whose first line isn't its marker.
  const marker = lines.findIndex((line) => line.type === '_aim');
  if (marker === -1) {
    if (lines.length > 0)
      throw new Error("this file has no _aim marker line, so it isn't a memory file; not touching it");
    lines.unshift({ ...FILE_MARKER });
  } else if (marker > 0) {
    lines.unshift(...lines.splice(marker, 1));
  }
  const text = lines.map((line) => (typeof line.__raw === 'string' ? line.__raw : JSON.stringify(line))).join('\n');
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, text ? `${text}\n` : '');
  renameSync(tmp, file);
}

/** The memory in a file, or nothing when the file doesn't exist. */
export function load(file: string | undefined): Graph | undefined {
  if (!file || !existsSync(file)) return undefined;
  const graph = emptyGraph();
  for (const line of readLines(file)) {
    if (line.type === 'entity') {
      graph.entities.push({
        name: String(line.name),
        type: String(line.entityType),
        observations: stringList(line.observations),
      });
    } else if (line.type === 'relation') {
      graph.relations.push({ from: String(line.from), to: String(line.to), type: String(line.relationType) });
    }
  }
  return graph;
}
