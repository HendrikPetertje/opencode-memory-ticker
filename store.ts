/**
 * Reads and edits the `.aim` memory files on the server, for the desktop window (which has no filesystem access).
 * The TUI part reads the files itself and does not use this.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  addEntity,
  addObservation,
  addRelation,
  edit as editLine,
  readLines,
  remove as removeLine,
  writeLines,
  type Target,
} from "./memory.ts";

export const FILE = "memory-current.jsonl";

export type Counts = { e: number; o: number; r: number };
export type Graph = {
  entities: { name: string; type: string; observations: string[] }[];
  relations: { from: string; to: string; type: string }[];
};

/** The nearest `.aim` folder at or above `start`, other than the global one. */
export function projectDir(start: string | undefined, globalDir: string): string | undefined {
  let dir = start;
  while (dir) {
    const candidate = join(dir, ".aim");
    if (candidate !== globalDir && existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

export const fileOf = (scope: string, directory: string | undefined, globalDir: string): string | undefined => {
  if (scope === "global") return join(globalDir, FILE);
  const dir = projectDir(directory, globalDir);
  return dir ? join(dir, FILE) : undefined;
};

export function load(file: string | undefined): Graph | undefined {
  if (!file || !existsSync(file)) return undefined;
  const graph: Graph = { entities: [], relations: [] };
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      const row = JSON.parse(line);
      if (row.type === "entity") graph.entities.push({ name: row.name, type: row.entityType, observations: row.observations ?? [] });
      else if (row.type === "relation") graph.relations.push({ from: row.from, to: row.to, type: row.relationType });
    } catch {}
  }
  return graph;
}

export function counts(graph: Graph | undefined): Counts | null {
  if (!graph) return null;
  return { e: graph.entities.length, o: graph.entities.reduce((n, e) => n + e.observations.length, 0), r: graph.relations.length };
}

export type Op =
  | { type: "remove"; target: Target }
  | { type: "edit"; target: Target; value: string | { from: string; to: string; relationType: string } }
  | { type: "addObservation"; name: string; text: string }
  | { type: "addEntity"; name: string; entityType: string }
  | { type: "addRelation"; relation: { from: string; to: string; relationType: string } };

/** Applies one change to the file; throws a readable message on problems. */
export function apply(file: string | undefined, op: Op): void {
  if (!file || !existsSync(file)) throw new Error("no memory file yet; let the agent store something first");
  const lines = readLines(file);
  switch (op.type) {
    case "remove":
      return writeLines(file, removeLine(lines, op.target));
    case "edit":
      return writeLines(file, editLine(lines, op.target, op.value));
    case "addObservation":
      return writeLines(file, addObservation(lines, op.name, op.text));
    case "addEntity":
      return writeLines(file, addEntity(lines, op.name, op.entityType));
    case "addRelation":
      return writeLines(file, addRelation(lines, op.relation));
  }
}
