import { existsSync } from 'node:fs';
import { countsOf, emptyGraph } from '../../shared/graph.ts';
import type { Op } from '../../shared/ops.ts';
import { errorText } from '../../shared/values.ts';
import { fileOf, type Line, load, projectDir, readLines, writeLines } from '../repositories/memory-file.ts';
import type { WindowInput } from '../types.ts';
import { addEntity, addObservation, addRelation, edit, remove } from './lines.ts';

/** What the windows ask about the memories: where, how big, what is in them, and changes to them. */
export function createMemory(globalDir: string, watchFor: (directory: string | undefined) => void) {
  const scopeOf = (input: WindowInput | undefined) => (input?.scope === 'project' ? 'project' : 'global');
  const directoryOf = (input: WindowInput | undefined) =>
    typeof input?.directory === 'string' ? input.directory : undefined;

  const summary = (input: WindowInput | undefined) => {
    const directory = directoryOf(input);
    watchFor(directory);
    return {
      global: countsOf(load(fileOf('global', directory, globalDir))),
      project: countsOf(load(fileOf('project', directory, globalDir))),
      hasProject: !!projectDir(directory, globalDir),
      globalPath: globalDir,
    };
  };

  const graph = (input: WindowInput | undefined) => {
    const directory = directoryOf(input);
    watchFor(directory);
    const loaded = load(fileOf(scopeOf(input), directory, globalDir));
    return { exists: !!loaded, graph: loaded ?? emptyGraph() };
  };

  /** Applies one change to the file; throws a readable message on problems. */
  const apply = (file: string | undefined, op: Op): void => {
    if (!file || !existsSync(file)) throw new Error('no memory file yet; let the agent store something first');
    const lines = readLines(file);
    writeLines(file, change(lines, op));
  };

  const change = (lines: Line[], op: Op): Line[] => {
    switch (op.type) {
      case 'remove':
        return remove(lines, op.target);
      case 'edit':
        return edit(lines, op.target, op.value);
      case 'addObservation':
        return addObservation(lines, op.name, op.text);
      case 'addEntity':
        return addEntity(lines, op.name, op.entityType);
      case 'addRelation':
        return addRelation(lines, op.relation);
    }
  };

  const mutate = (input: WindowInput | undefined) => {
    const file = fileOf(scopeOf(input), directoryOf(input), globalDir);
    try {
      // The op comes from our own windows; a malformed one fails below or changes nothing.
      apply(file, input?.op as Op);
    } catch (error) {
      return { ok: false, error: errorText(error), graph: load(file) ?? emptyGraph() };
    }
    return { ok: true, graph: load(file) ?? emptyGraph() };
  };

  return { globalDir: () => ({ path: globalDir }), summary, graph, mutate };
}

export type MemoryService = ReturnType<typeof createMemory>;
