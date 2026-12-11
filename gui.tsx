/**
 * Memory desktop part: a global and a project memory button in the session
 * header (and the titlebar on the start screen), each opening a dialog to
 * browse and edit that memory. The window has no filesystem access, so it
 * reads and edits through the RPC in rpc.ts.
 */
import { createEffect, createSignal, For, on as track, onCleanup, Show } from "solid-js";
import { Command, Plugin, Slot, TitlebarItem, type MountedSession } from "@opencode/plugin/gui";
import { formatRelation, parseRelation, type Target } from "./memory.ts";
import { installLeader } from "./leader.ts";
import { MemoryConfig } from "./rpc.ts";

type Counts = { e: number; o: number; r: number } | null;
type Graph = {
  entities: { name: string; type: string; observations: string[] }[];
  relations: { from: string; to: string; type: string }[];
};
type Scope = "global" | "project";
type Summary = { global: Counts; project: Counts; hasProject: boolean };
type Row =
  | { kind: "entity"; entity: Graph["entities"][number] }
  | { kind: "observation"; entity: Graph["entities"][number]; index: number; text: string }
  | { kind: "relations" }
  | { kind: "relation"; relation: Graph["relations"][number] };

const COLOR = {
  global: "var(--icon-info-base, #9ccfd8)",
  project: "var(--icon-warning-base, #f6c177)",
  entity: "var(--icon-interactive-base, #c4a7e7)",
  relation: "var(--icon-critical-base, #ebbcba)",
  muted: "var(--text-weak, #6e6a86)",
};
const SELECTED = "var(--surface-raised-base-hover, rgba(128,128,128,.2))";
const HEIGHT = "clamp(220px, calc(100vh - 560px), 560px)";
const DOUBLE_TAP_MS = 600;

const fmt = (c: Counts | undefined) => (c ? `${c.e}e ${c.o}o ${c.r}r` : "none");
/** The project folder for a window without a session (start screen, draft): from the route, else the latest session's. */
const decodeDir = (segment: string | undefined): string | undefined => {
  if (!segment) return undefined;
  try {
    const text = atob(decodeURIComponent(segment).replace(/-/g, "+").replace(/_/g, "/"));
    const decoded = new TextDecoder().decode(Uint8Array.from(text, (c) => c.charCodeAt(0)));
    return decoded.startsWith("/") ? decoded : undefined;
  } catch {
    return undefined;
  }
};
const errorText = (error: unknown) => String((error as Error)?.message ?? error);

const rowsOf = (graph: Graph | undefined): Row[] => {
  const rows: Row[] = [];
  for (const entity of graph?.entities ?? []) {
    rows.push({ kind: "entity", entity });
    entity.observations.forEach((text, index) => rows.push({ kind: "observation", entity, index, text }));
  }
  if (graph) rows.push({ kind: "relations" });
  for (const relation of graph?.relations ?? []) rows.push({ kind: "relation", relation });
  return rows;
};
const targetOf = (row: Row | undefined): Target | undefined => {
  if (row?.kind === "entity") return { kind: "entity", name: row.entity.name };
  if (row?.kind === "observation") return { kind: "observation", name: row.entity.name, index: row.index };
  if (row?.kind === "relation") return { kind: "relation", from: row.relation.from, to: row.relation.to, relationType: row.relation.type };
  return undefined;
};

export default Plugin.define({
  setup(ctx) {
    const [store, update] = ctx.storage.memory("memory-ticker", { initial: { summaries: {} as Record<string, Summary> } });
    const rpc = () => ctx.client.rpc(MemoryConfig) as any;
    const key = (session: MountedSession | undefined) => session?.id ?? "home";
    const dirOf = (session: MountedSession | undefined): string | undefined =>
      session?.directory ??
      decodeDir(ctx.router.path().split("?")[0]!.split("/").filter(Boolean)[0]) ??
      (ctx.sessions.list()[0] as any)?.location?.directory;

    const refreshSummary = async (session: MountedSession | undefined) => {
      try {
        const reply = await rpc().summary({ directory: dirOf(session) });
        update((d) => void (d.summaries[key(session)] = reply as Summary));
      } catch {
        // The server registers its RPC a moment after start; the poll retries.
      }
    };
    const poll = setInterval(() => void refreshSummary(ctx.sessions.current()), 5000);
    void refreshSummary(ctx.sessions.current());

    // ----------------------------------------------------------------- dialog

    const Modal = (props: { scope: Scope; session: MountedSession | undefined; close: () => void }) => {
      const ui = ctx.ui;
      const [graph, setGraph] = createSignal<Graph | undefined>();
      const [exists, setExists] = createSignal(true);
      const [selected, setSelected] = createSignal(0);
      const rows = () => rowsOf(graph());
      const current = () => rows()[selected()];
      let body: HTMLDivElement | undefined;
      let pendingD = 0;
      let pendingG = 0;
      let subOpen = 0;
      const sub = async <T,>(work: () => Promise<T>): Promise<T> => {
        subOpen++;
        try {
          return await work();
        } finally {
          subOpen--;
        }
      };
      const title = props.scope === "global" ? "Global memory" : "Project memory";
      const accent = props.scope === "global" ? COLOR.global : COLOR.project;
      const obsCount = () => graph()?.entities.reduce((n, e) => n + e.observations.length, 0) ?? 0;

      const load = async () => {
        try {
          const reply = await rpc().graph({ scope: props.scope, directory: dirOf(props.session) });
          setExists(!!reply?.exists);
          setGraph(reply?.graph);
        } catch (error) {
          ctx.toast.show({ variant: "error", title: "Memory", description: errorText(error) });
        }
      };
      void load();

      createEffect(
        track(selected, () => queueMicrotask(() => body?.querySelector('[data-selected="true"]')?.scrollIntoView({ block: "nearest" }))),
      );
      const move = (delta: number) => setSelected(Math.max(0, Math.min(Math.max(0, rows().length - 1), selected() + delta)));

      /** Applies one change on the server, shows problems, and selects `at` afterwards. */
      const mutate = async (op: Record<string, unknown>, at: number) => {
        try {
          const reply = await rpc().mutate({ scope: props.scope, directory: dirOf(props.session), op });
          if (reply?.graph) setGraph(reply.graph);
          if (!reply?.ok) ctx.toast.show({ variant: "error", title: "Memory", description: String(reply?.error ?? "Nothing changed.") });
          setSelected(Math.max(0, Math.min(at, rows().length - 1)));
          void refreshSummary(props.session);
        } catch (error) {
          ctx.toast.show({ variant: "error", title: "Memory", description: errorText(error) });
        }
      };
      const ask = (options: { title: string; description?: string; placeholder?: string; value?: string }) =>
        sub(() => ctx.dialogs.prompt(options)).then((value) => value?.trim() || undefined);

      const remove = async () => {
        const row = current();
        const target = targetOf(row);
        if (!target || row?.kind === "relations") return;
        if (row?.kind === "entity") {
          const ok = await sub(() =>
            ctx.dialogs.confirm({
              title: `Delete ${row.entity.name}?`,
              description: `Removes the entity, its ${row.entity.observations.length} observations and its relations.`,
              confirm: "Delete",
              cancel: "Cancel",
              danger: true,
            }),
          );
          if (!ok) return;
        }
        await mutate({ type: "remove", target }, selected());
      };

      const edit = async () => {
        const row = current();
        const at = selected();
        if (row?.kind === "observation") {
          const value = await ask({ title: `Edit observation of ${row.entity.name}`, value: row.text });
          if (value) await mutate({ type: "edit", target: targetOf(row), value }, at);
        } else if (row?.kind === "entity") {
          const value = await ask({ title: "Rename entity", description: "Its relations follow the new name.", value: row.entity.name });
          if (value) await mutate({ type: "edit", target: targetOf(row), value }, at);
        } else if (row?.kind === "relation") {
          const value = await ask({ title: "Edit relation", description: "from --type--> to", value: formatRelation({ ...row.relation, relationType: row.relation.type }) });
          const relation = value ? parseRelation(value) : undefined;
          if (value && !relation) ctx.toast.show({ variant: "error", title: "Memory", description: "Write it as: from --type--> to" });
          if (relation) await mutate({ type: "edit", target: targetOf(row), value: relation }, at);
        }
      };

      const addNewEntity = async () => {
        const name = await ask({ title: "New entity", placeholder: "name" });
        if (!name) return;
        const type = await ask({ title: `Type of ${name}`, placeholder: "person, project, tool, …" });
        if (!type) return;
        const index = rows().findIndex((r) => r.kind === "relations");
        await mutate({ type: "addEntity", name, entityType: type }, index === -1 ? rows().length : index);
      };
      /** On an entity or observation: a new observation. On relations: a new relation. Elsewhere: a new entity. */
      const add = async () => {
        const row = current();
        if (row?.kind === "entity" || row?.kind === "observation") {
          const value = await ask({ title: `New observation for ${row.entity.name}` });
          const end = rows().findIndex((r) => r.kind === "entity" && r.entity === row.entity) + row.entity.observations.length + 1;
          if (value) await mutate({ type: "addObservation", name: row.entity.name, text: value }, end);
        } else if (row?.kind === "relations" || row?.kind === "relation") {
          const value = await ask({ title: "New relation", description: "from --type--> to", placeholder: "peter --develops--> opencode" });
          const relation = value ? parseRelation(value) : undefined;
          if (value && !relation) ctx.toast.show({ variant: "error", title: "Memory", description: "Write it as: from --type--> to" });
          if (relation) await mutate({ type: "addRelation", relation }, rows().length);
        } else await addNewEntity();
      };

      const onKey = (e: KeyboardEvent) => {
        if (e.metaKey || e.altKey) return;
        const k = e.key;
        if (e.ctrlKey) {
          if (k === "d") move(10);
          else if (k === "u") move(-10);
          else return;
          return e.preventDefault();
        }
        if (k === "j" || k === "ArrowDown") move(1);
        else if (k === "k" || k === "ArrowUp") move(-1);
        else if (k === "PageDown") move(10);
        else if (k === "PageUp") move(-10);
        else if (k === "g") {
          const now = Date.now();
          if (now - pendingG < DOUBLE_TAP_MS) {
            pendingG = 0;
            move(-100000);
          } else pendingG = now;
        } else if (k === "G" || k === "End") move(100000);
        else if (k === "Home") move(-100000);
        else if (k === "d") {
          const now = Date.now();
          if (now - pendingD < DOUBLE_TAP_MS) {
            pendingD = 0;
            void remove();
          } else pendingD = now;
        } else if (k === "e") void edit();
        else if (k === "a") void add();
        else if (k === "A") void addNewEntity();
        else return;
        e.preventDefault();
      };
      // On the document, so keys keep working after a click on a footer button moved focus away.
      const onDocKey = (e: KeyboardEvent) => {
        if (subOpen > 0) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest?.('input, textarea, select, [role="menu"], [role="listbox"], [contenteditable="true"]')) return;
        if ((e.key === "Enter" || e.key === " ") && target?.closest?.("button")) return;
        onKey(e);
      };
      document.addEventListener("keydown", onDocKey);
      onCleanup(() => document.removeEventListener("keydown", onDocKey));

      const muted = { color: COLOR.muted } as const;
      const rowStyle = (index: number) => ({ display: "flex", gap: "8px", padding: "3px 4px", cursor: "pointer", background: index === selected() ? SELECTED : "none" });
      // The action column is always laid out (hidden when not selected or hovered), so rows never change height or width.
      const [hovered, setHovered] = createSignal(-1);
      const actions = (index: number) => (
        <span style={{ "margin-left": "auto", display: "flex", gap: "2px", "flex-shrink": 0, width: "60px", "justify-content": "flex-end", visibility: index === selected() || index === hovered() ? "visible" : "hidden" }}>
          <Show when={rows()[index]?.kind !== "relations"}>
            <ui.Tooltip value="Edit" keys={["e"]}>
              <ui.IconButton icon="edit" label="Edit" variant="ghost" size="small" onClick={() => { setSelected(index); void edit(); }} />
            </ui.Tooltip>
            <ui.Tooltip value="Delete" keys={["d", "d"]}>
              <ui.IconButton icon="trash" label="Delete" variant="ghost" size="small" onClick={() => { setSelected(index); void remove(); }} />
            </ui.Tooltip>
          </Show>
        </span>
      );

      const items: any[] = [
        { label: "Close", keys: ["esc"], onSelect: () => props.close() },
        { label: "Edit selected", keys: ["e"], onSelect: () => void edit() },
        { label: "Add (observation, relation or entity)", keys: ["a"], onSelect: () => void add() },
        { label: "Add entity", keys: ["A"], onSelect: () => void addNewEntity() },
        { label: "Delete selected", keys: ["d", "d"], onSelect: () => void remove() },
        { type: "separator" },
        { label: "Move down / up", keys: ["j", "k"], disabled: true, onSelect: () => {} },
        { label: "Top / bottom", keys: ["g", "g", "G"], disabled: true, onSelect: () => {} },
        { label: "Page down / up", keys: ["PgDn", "PgUp"], disabled: true, onSelect: () => {} },
      ];

      return (
        <ui.Dialog
          size="x-large"
          title={title}
          description={
            exists() && graph()
              ? `${graph()!.entities.length} entities · ${obsCount()} observations · ${graph()!.relations.length} relations`
              : "no memory file"
          }
          footer={
            <div style={{ display: "flex", gap: "8px", "justify-content": "flex-end", "align-items": "center", width: "100%" }}>
              <ui.Button variant="ghost" size="normal" onClick={() => void addNewEntity()}>add entity (A)</ui.Button>
              <ui.Button variant="ghost" size="normal" onClick={() => void add()}>add (a)</ui.Button>
              <ui.Menu label="more" trigger="button" icon="menu" placement="top-end" items={items} />
            </div>
          }
        >
          <div ref={(el) => (body = el)} style={{ height: HEIGHT, "overflow-y": "auto", outline: "none" }}>
            <For each={rows()}>
              {(row, index) => {
                if (row.kind === "entity") {
                  return (
                    <div data-selected={index() === selected()} style={{ ...rowStyle(index()), "margin-top": index() === 0 ? "0" : "10px" }} onClick={() => setSelected(index())} onMouseEnter={() => setHovered(index())} onMouseLeave={() => setHovered(-1)}>
                      <b style={{ color: COLOR.entity }}>{`◆ ${row.entity.name}`}</b>
                      <span style={muted}>{`[${row.entity.type}]`}</span>
                      {actions(index())}
                    </div>
                  );
                }
                if (row.kind === "observation") {
                  return (
                    <div data-selected={index() === selected()} style={{ ...rowStyle(index()), "padding-left": "20px" }} onClick={() => setSelected(index())} onMouseEnter={() => setHovered(index())} onMouseLeave={() => setHovered(-1)}>
                      <span style={{ color: accent, "flex-shrink": 0 }}>›</span>
                      <span style={{ "white-space": "pre-wrap", "word-break": "break-word" }}>{row.text}</span>
                      {actions(index())}
                    </div>
                  );
                }
                if (row.kind === "relations") {
                  return (
                    <div data-selected={index() === selected()} style={{ ...rowStyle(index()), "margin-top": "10px" }} onClick={() => setSelected(index())} onMouseEnter={() => setHovered(index())} onMouseLeave={() => setHovered(-1)}>
                      <b style={{ color: COLOR.relation }}>⇄ Relations</b>
                    </div>
                  );
                }
                return (
                  <div data-selected={index() === selected()} style={{ ...rowStyle(index()), "padding-left": "20px" }} onClick={() => setSelected(index())} onMouseEnter={() => setHovered(index())} onMouseLeave={() => setHovered(-1)}>
                    <span style={{ color: COLOR.entity }}>{row.relation.from}</span>
                    <span style={muted}>──</span>
                    <span style={{ color: COLOR.relation }}>{row.relation.type}</span>
                    <span style={muted}>──▶</span>
                    <span style={{ color: COLOR.entity }}>{row.relation.to}</span>
                    {actions(index())}
                  </div>
                );
              }}
            </For>
            <Show when={!exists()}>
              <div style={muted}>No memory file found.</div>
            </Show>
            <Show when={exists() && (graph()?.entities.length ?? 1) === 0}>
              <div style={muted}>Empty. Press A to add an entity.</div>
            </Show>
          </div>
        </ui.Dialog>
      );
    };

    const openModal = (scope: Scope, session: MountedSession | undefined) => {
      ctx.dialogs.open((dialog) => <Modal scope={scope} session={session} close={dialog.close} />);
    };

    // ------------------------------------------------------------- entry points

    // In a session: two buttons in the header, next to the context and details buttons.
    ctx.add(Slot, {
      at: "session.header",
      order: -8,
      render: (input) => {
        createEffect(track(() => input.session.id, () => void refreshSummary(input.session)));
        const summary = () => store.summaries[key(input.session)];
        return (
          <>
            <ctx.ui.Tooltip value={`Global memory · ${fmt(summary()?.global)}`}>
              <ctx.ui.IconButton icon="globe" label="Global memory" variant="ghost" onClick={() => openModal("global", input.session)} />
            </ctx.ui.Tooltip>
            <ctx.ui.Tooltip value={`Project memory · ${summary()?.hasProject ? fmt(summary()?.project) : "no .aim folder"}`}>
              <ctx.ui.IconButton
                icon={summary()?.hasProject ? "folder" : "folder-add-left"}
                label="Project memory"
                variant="ghost"
                onClick={() => openModal("project", input.session)}
              />
            </ctx.ui.Tooltip>
          </>
        );
      },
    });

    // On the start screen, where there is no session.
    ctx.add(TitlebarItem, (): TitlebarItem | undefined => {
      if (ctx.sessions.current()) return undefined;
      return { id: "global", label: `Memory ${fmt(store.summaries.home?.global)}`, icon: "globe", run: () => openModal("global", undefined) };
    });
    ctx.add(TitlebarItem, (): TitlebarItem | undefined => {
      if (ctx.sessions.current() || !store.summaries.home?.hasProject) return undefined;
      return { id: "project", label: `Project ${fmt(store.summaries.home?.project)}`, icon: "folder", run: () => openModal("project", undefined) };
    });

    ctx.add(Command, () => ({ id: "project", title: "Show project memory", group: "Memory", slash: { name: "memory" }, run: () => openModal("project", ctx.sessions.current()) }));
    ctx.add(Command, () => ({ id: "global", title: "Show global memory", group: "Memory", slash: { name: "memory-global" }, run: () => openModal("global", ctx.sessions.current()) }));

    // The TUI's `<leader>k` and `<leader>shift+k` (options `projectKeybind` / `globalKeybind`, `leader` for the chord).
    const option = (name: string, fallback: string) => (typeof ctx.options[name] === "string" ? (ctx.options[name] as string) : fallback);
    const offKeys = installLeader(ctx.options.leader as string | undefined, [
      { bind: option("projectKeybind", "<leader>k"), run: () => openModal("project", ctx.sessions.current()) },
      { bind: option("globalKeybind", "<leader>shift+k"), run: () => openModal("global", ctx.sessions.current()) },
    ]);

    return () => {
      clearInterval(poll);
      offKeys();
    };
  },
});
