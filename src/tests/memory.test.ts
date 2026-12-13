import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveGlobalDir } from '../server/config.ts';
import { fileOf, load, projectDir, readLines, writeLines } from '../server/repositories/memory-file.ts';
import { addEntity, addObservation, addRelation, edit, remove } from '../server/services/lines.ts';
import { createMemory } from '../server/services/memory.ts';
import { countsOf, formatCounts } from '../shared/graph.ts';
import { formatRelation, parseRelation } from '../shared/ops.ts';
import { rowsOf, targetOf } from '../shared/rows.ts';

const sample = [
  '{"type":"_aim","source":"mcp-knowledge-graph"}',
  '{"type":"entity","name":"peter","entityType":"person","observations":["likes TypeScript","uses vim"]}',
  '{"type":"entity","name":"opencode","entityType":"project","observations":[]}',
  '{"type":"relation","from":"peter","to":"opencode","relationType":"develops"}',
  '',
].join('\n');

const file = () => {
  const path = join(mkdtempSync(join(tmpdir(), 'mem-')), 'memory-current.jsonl');
  writeFileSync(path, sample);
  return path;
};

describe('memory file edits', () => {
  test('round trip keeps unknown lines', () => {
    const path = file();
    writeLines(path, readLines(path));
    expect(readFileSync(path, 'utf8')).toBe(sample);
  });

  test('the _aim marker stays first, and a foreign file is never written', () => {
    const path = file();
    writeLines(path, []);
    expect(readFileSync(path, 'utf8')).toBe('{"type":"_aim","source":"mcp-knowledge-graph"}\n');
    expect(() => writeLines(path, [{ type: 'entity', name: 'x' }])).toThrow();
  });

  test('remove an observation, an entity (with its relations) and a relation', () => {
    const lines = readLines(file());
    remove(lines, { kind: 'observation', name: 'peter', index: 0 });
    expect(lines[1]).toMatchObject({ observations: ['uses vim'] });
    expect(remove(readLines(file()), { kind: 'entity', name: 'opencode' }).some((l) => l.type === 'relation')).toBe(
      false,
    );
    expect(
      remove(readLines(file()), { kind: 'relation', from: 'peter', to: 'opencode', relationType: 'develops' }),
    ).toHaveLength(3);
  });

  test('edit an observation, rename an entity, rewrite a relation', () => {
    const lines = readLines(file());
    edit(lines, { kind: 'observation', name: 'peter', index: 1 }, 'uses neovim');
    expect(lines[1]).toMatchObject({ observations: ['likes TypeScript', 'uses neovim'] });
    edit(lines, { kind: 'entity', name: 'peter' }, 'peva');
    expect(lines[3]).toMatchObject({ from: 'peva' });
    expect(() => edit(lines, { kind: 'entity', name: 'peva' }, 'opencode')).toThrow();
    edit(
      lines,
      { kind: 'relation', from: 'peva', to: 'opencode', relationType: 'develops' },
      { from: 'peva', to: 'opencode', relationType: 'uses' },
    );
    expect(lines[3]).toMatchObject({ relationType: 'uses' });
  });

  test('add an observation, an entity before the relations, and a relation once', () => {
    const lines = readLines(file());
    addObservation(lines, 'opencode', 'V2 only');
    expect(lines[2]).toMatchObject({ observations: ['V2 only'] });
    addEntity(lines, 'bun', 'tool');
    expect(lines[3]).toMatchObject({ type: 'entity', name: 'bun' });
    addRelation(lines, { from: 'opencode', to: 'bun', relationType: 'uses' });
    addRelation(lines, { from: 'opencode', to: 'bun', relationType: 'uses' });
    expect(lines.filter((l) => l.type === 'relation')).toHaveLength(2);
  });

  test('parse relations', () => {
    expect(parseRelation('peter --develops--> opencode')).toEqual({
      from: 'peter',
      relationType: 'develops',
      to: 'opencode',
    });
    expect(parseRelation('peter -works on-> my project')).toEqual({
      from: 'peter',
      relationType: 'works on',
      to: 'my project',
    });
    expect(parseRelation('peter develops opencode')).toEqual({
      from: 'peter',
      relationType: 'develops',
      to: 'opencode',
    });
    expect(parseRelation('nonsense')).toBeUndefined();
  });
});

describe('reading memories', () => {
  test('load builds the graph, and counts and rows follow from it', () => {
    const graph = load(file());
    expect(graph).toEqual({
      entities: [
        { name: 'peter', type: 'person', observations: ['likes TypeScript', 'uses vim'] },
        { name: 'opencode', type: 'project', observations: [] },
      ],
      relations: [{ from: 'peter', to: 'opencode', type: 'develops' }],
    });
    expect(countsOf(graph)).toEqual({ e: 2, o: 2, r: 1 });
    expect(formatCounts(countsOf(graph), 'none')).toBe('2e 2o 1r');
    expect(formatCounts(null, 'none')).toBe('none');
    // peter, 2 observations, opencode, the relations heading, 1 relation
    const rows = rowsOf(graph);
    expect(rows.map((row) => row.kind)).toEqual([
      'entity',
      'observation',
      'observation',
      'entity',
      'relations',
      'relation',
    ]);
    expect(targetOf(rows[1])).toEqual({ kind: 'observation', name: 'peter', index: 0 });
    expect(targetOf(rows[4])).toBeUndefined();
  });

  test('a missing file is no memory', () => {
    expect(load(join(tmpdir(), 'no-such-memory-file.jsonl'))).toBeUndefined();
    expect(load(undefined)).toBeUndefined();
  });

  test('the project memory is the nearest .aim folder that is not the global one', () => {
    const root = mkdtempSync(join(tmpdir(), 'mem-proj-'));
    const global = join(root, 'global');
    mkdirSync(join(root, 'work', '.aim'), { recursive: true });
    mkdirSync(join(root, 'work', 'deep', 'er'), { recursive: true });
    expect(projectDir(join(root, 'work', 'deep', 'er'), global)).toBe(join(root, 'work', '.aim'));
    expect(projectDir(join(root, 'work'), join(root, 'work', '.aim'))).toBeUndefined();
    expect(fileOf('project', join(root, 'work'), global)).toBe(join(root, 'work', '.aim', 'memory-current.jsonl'));
    expect(fileOf('global', undefined, global)).toBe(join(global, 'memory-current.jsonl'));
  });

  test('relations are written the way they are parsed', () => {
    const relation = { from: 'peter', relationType: 'develops', to: 'opencode' };
    expect(parseRelation(formatRelation(relation))).toEqual(relation);
  });
});

describe('the global path option', () => {
  test('defaults to ~/.aim and expands ~', () => {
    expect(resolveGlobalDir(undefined)).toBe(join(homedir(), '.aim'));
    expect(resolveGlobalDir({ globalPath: '  ~/.config/.aim ' })).toBe(join(homedir(), '.config', '.aim'));
    expect(resolveGlobalDir({ globalPath: '/srv/aim' })).toBe('/srv/aim');
    expect(resolveGlobalDir({ globalPath: 42 })).toBe(join(homedir(), '.aim'));
  });
});

describe('the memory service', () => {
  const setup = () => {
    const global = mkdtempSync(join(tmpdir(), 'mem-global-'));
    writeFileSync(join(global, 'memory-current.jsonl'), sample);
    const watched: (string | undefined)[] = [];
    return { global, watched, memory: createMemory(global, (directory) => void watched.push(directory)) };
  };

  test('summary counts both memories and starts watching', () => {
    const { memory, watched } = setup();
    expect(memory.summary({ directory: '/nowhere' })).toEqual({
      global: { e: 2, o: 2, r: 1 },
      project: null,
      hasProject: false,
      globalPath: expect.any(String),
    });
    expect(watched).toEqual(['/nowhere']);
  });

  test('graph says when a memory does not exist', () => {
    const { memory } = setup();
    expect(memory.graph({ scope: 'global' }).exists).toBe(true);
    expect(memory.graph({ scope: 'project', directory: '/nowhere' })).toEqual({
      exists: false,
      graph: { entities: [], relations: [] },
    });
  });

  test('mutate applies an op and returns the new graph, or says why it failed', () => {
    const { memory, global } = setup();
    const added = memory.mutate({
      scope: 'global',
      op: { type: 'addObservation', name: 'opencode', text: 'V2 only' },
    });
    expect(added.ok).toBe(true);
    expect(added.graph?.entities[1]?.observations).toEqual(['V2 only']);
    expect(readFileSync(join(global, 'memory-current.jsonl'), 'utf8')).toContain('V2 only');
    const failed = memory.mutate({ scope: 'global', op: { type: 'addEntity', name: 'peter', entityType: 'person' } });
    expect(failed).toMatchObject({ ok: false, error: 'an entity named "peter" already exists' });
    expect(memory.mutate({ scope: 'project', directory: '/nowhere', op: { type: 'remove' } }).ok).toBe(false);
  });
});
