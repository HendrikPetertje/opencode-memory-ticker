import { formatRelation, type Op, parseRelation } from '../shared/ops.ts';
import { RELATION_ERROR, RELATION_HINT, type Row, targetOf } from '../shared/rows.ts';
import type { State } from './state.ts';

export interface Prompt {
  title: string;
  description?: string;
  placeholder?: string;
  value?: string;
}

/** What the dialog's actions need from the dialog: its rows, the selection, and how to apply and reopen. */
export interface ActionDeps {
  app: State;
  rows: Row[];
  selected: () => number;
  current: () => Row | undefined;
  /** Applies one change on the server, reports problems, and reopens the dialog on `at`. */
  change: (at: number, op: Op) => Promise<void>;
  reopen: (at: number) => void;
  ask: (prompt: Prompt) => Promise<string | undefined>;
}

/** The edit actions of the browse dialog: delete, edit, add. Each ends by reopening the dialog (via `change`/`reopen`). */
export function createMemoryActions({ app, rows, selected, current, change, reopen, ask }: ActionDeps) {
  const { context, toast } = app;

  const remove = async () => {
    const row = current();
    const target = targetOf(row);
    if (!target || row?.kind === 'relations') return;
    if (row?.kind === 'entity') {
      const ok = await context.ui.dialog.confirm({
        title: `Delete ${row.entity.name}?`,
        message: `Removes the entity, its ${row.entity.observations.length} observations and its relations.`,
      });
      if (!ok) return reopen(selected());
    }
    void change(selected(), { type: 'remove', target });
  };

  const edit = async () => {
    const row = current();
    const at = selected();
    const target = targetOf(row);
    if (!target) return;
    if (row?.kind === 'observation') {
      const value = await ask({ title: `Edit observation of ${row.entity.name}`, value: row.text });
      return value ? change(at, { type: 'edit', target, value }) : reopen(at);
    }
    if (row?.kind === 'entity') {
      const value = await ask({
        title: 'Rename entity',
        description: 'Its relations follow the new name.',
        value: row.entity.name,
      });
      return value ? change(at, { type: 'edit', target, value }) : reopen(at);
    }
    if (row?.kind === 'relation') {
      const value = await ask({
        title: 'Edit relation',
        description: RELATION_HINT,
        value: formatRelation({ ...row.relation, relationType: row.relation.type }),
      });
      const relation = value ? parseRelation(value) : undefined;
      if (value && !relation) toast(RELATION_ERROR);
      return relation ? change(at, { type: 'edit', target, value: relation }) : reopen(at);
    }
  };

  const addNewEntity = async () => {
    const at = selected();
    const name = await ask({ title: 'New entity', placeholder: 'name' });
    if (!name) return reopen(at);
    const type = await ask({ title: `Type of ${name}`, placeholder: 'person, project, tool, …' });
    if (!type) return reopen(at);
    const index = rows.findIndex((r) => r.kind === 'relations');
    void change(index === -1 ? rows.length : index, { type: 'addEntity', name, entityType: type });
  };

  /** On an entity or observation: a new observation. On relations: a new relation. Elsewhere: a new entity. */
  const add = async () => {
    const row = current();
    const at = selected();
    if (row?.kind === 'entity' || row?.kind === 'observation') {
      const value = await ask({ title: `New observation for ${row.entity.name}` });
      const end =
        rows.findIndex((r) => r.kind === 'entity' && r.entity === row.entity) + row.entity.observations.length + 1;
      return value ? change(end, { type: 'addObservation', name: row.entity.name, text: value }) : reopen(at);
    }
    if (row?.kind === 'relations' || row?.kind === 'relation') {
      const value = await ask({
        title: 'New relation',
        description: RELATION_HINT,
        placeholder: 'peter --develops--> opencode',
      });
      const relation = value ? parseRelation(value) : undefined;
      if (value && !relation) toast(RELATION_ERROR);
      return relation ? change(rows.length, { type: 'addRelation', relation }) : reopen(at);
    }
    return addNewEntity();
  };

  return { remove, edit, add, addNewEntity };
}
