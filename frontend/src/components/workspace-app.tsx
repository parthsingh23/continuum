"use client";

import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  deleteWorkspace,
  listWorkspaces,
  putWorkspace,
  replaceWorkspaces,
} from "@/lib/workspace-db";
import type { Workspace, WorkspaceBackup, WorkspaceTask } from "@/lib/workspace-types";

function makeWorkspace(title: string): Workspace {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title,
    note: "",
    tasks: [],
    createdAt: now,
    updatedAt: now,
  };
}

function downloadBackup(workspaces: Workspace[]) {
  const backup: WorkspaceBackup = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    workspaces,
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `continuum-backup-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function validateBackup(value: unknown): value is WorkspaceBackup {
  if (!value || typeof value !== "object") return false;
  const backup = value as Partial<WorkspaceBackup>;
  return backup.schemaVersion === 1 &&
    Array.isArray(backup.workspaces) &&
    backup.workspaces.every((item) =>
      item && typeof item.id === "string" &&
      typeof item.title === "string" &&
      typeof item.note === "string" &&
      Array.isArray(item.tasks) &&
      typeof item.createdAt === "string" &&
      typeof item.updatedAt === "string"
    );
}

export default function WorkspaceApp() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [online, setOnline] = useState(false);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("Loading your local workspaces…");
  const [error, setError] = useState("");

  const activeWorkspace = useMemo(
    () => workspaces.find((workspace) => workspace.id === activeId) ?? null,
    [workspaces, activeId],
  );

  useEffect(() => {
    let alive = true;
    const refresh = () => setOnline(navigator.onLine);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    listWorkspaces()
      .then((items) => {
        if (!alive) return;
        setWorkspaces(items);
        setActiveId(items[0]?.id ?? null);
        setMessage(items.length ? "Local workspaces loaded from this browser." : "Create a workspace to get started.");
      })
      .catch((reason: unknown) => {
        if (alive) setError(reason instanceof Error ? reason.message : "Local storage could not be opened.");
      })
      .finally(() => {
        if (alive) setReady(true);
      });

    return () => {
      alive = false;
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
    };
  }, []);

  const persist = useCallback(async (next: Workspace[], successMessage: string) => {
    setError("");
    try {
      const sorted = [...next].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const previous = workspaces;
      setWorkspaces(sorted);
      await Promise.all(sorted.map((workspace) => putWorkspace(workspace)));
      const nextIds = new Set(sorted.map((workspace) => workspace.id));
      await Promise.all(previous.filter((workspace) => !nextIds.has(workspace.id)).map((workspace) => deleteWorkspace(workspace.id)));
      setMessage(successMessage);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not persist your changes.");
      try {
        setWorkspaces(await listWorkspaces());
      } catch {
        // Preserve the original persistence error for the user.
      }
    }
  }, [workspaces]);

  async function createWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    const workspace = makeWorkspace(title);
    try {
      await putWorkspace(workspace);
      setWorkspaces((current) => [workspace, ...current]);
      setActiveId(workspace.id);
      setNewTitle("");
      setMessage("Workspace saved locally.");
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create workspace.");
    }
  }

  async function updateActive(patch: Partial<Pick<Workspace, "title" | "note" | "tasks">>) {
    if (!activeWorkspace) return;
    const updated = { ...activeWorkspace, ...patch, updatedAt: new Date().toISOString() };
    const next = workspaces.map((workspace) => workspace.id === updated.id ? updated : workspace);
    await persist(next, "Changes saved to this browser.");
  }

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = taskTitle.trim();
    if (!title || !activeWorkspace) return;
    const task: WorkspaceTask = { id: crypto.randomUUID(), title, completed: false };
    await updateActive({ tasks: [...activeWorkspace.tasks, task] });
    setTaskTitle("");
  }

  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!validateBackup(parsed)) throw new Error("This file is not a supported Continuum backup.");
      await replaceWorkspaces(parsed.workspaces);
      setWorkspaces(parsed.workspaces);
      setActiveId(parsed.workspaces[0]?.id ?? null);
      setMessage(`Imported ${parsed.workspaces.length} workspace(s).`);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not import this backup.");
    }
  }

  async function removeActive() {
    if (!activeWorkspace) return;
    if (!window.confirm(`Delete “${activeWorkspace.title}” from this browser? This cannot be undone.`)) return;
    try {
      await deleteWorkspace(activeWorkspace.id);
      const remaining = workspaces.filter((workspace) => workspace.id !== activeWorkspace.id);
      setWorkspaces(remaining);
      setActiveId(remaining[0]?.id ?? null);
      setMessage("Workspace deleted from this browser.");
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete workspace.");
    }
  }

  return (
    <main className="min-h-screen px-5 py-6 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <Link href="/" className="text-xl font-semibold tracking-tight">continuum<span className="text-indigo-300">.</span></Link>
          <div className="flex flex-wrap items-center gap-3">
            <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs ${online ? "border-emerald-400/20 text-emerald-200" : "border-amber-400/20 text-amber-200"}`}>
              <span className={`h-2 w-2 rounded-full ${online ? "bg-emerald-400" : "bg-amber-400"}`} />
              {online ? "Browser online · local mode" : "Offline · local mode"}
            </span>
            <span className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-400">IndexedDB storage</span>
          </div>
        </header>

        <section className="grid gap-8 py-10 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="space-y-5">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300">Your space</p>
              <h1 className="text-3xl font-semibold tracking-tight">Keep your flow.</h1>
              <p className="mt-2 text-sm leading-6 text-slate-400">Notes and tasks stay in this browser, even when the network disappears.</p>
            </div>

            <form onSubmit={createWorkspace} className="flex gap-2">
              <input aria-label="New workspace name" value={newTitle} onChange={(event) => setNewTitle(event.target.value)} placeholder="Workspace name" maxLength={80} className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm outline-none focus:border-indigo-300/60" />
              <button disabled={!ready || !newTitle.trim()} className="rounded-xl bg-indigo-300 px-3 text-sm font-semibold text-slate-950 disabled:opacity-40" aria-label="Create workspace">＋</button>
            </form>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500"><span>WORKSPACES</span><span>{workspaces.length}</span></div>
              {workspaces.length === 0 && <p className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-slate-500">No workspaces yet.</p>}
              {workspaces.map((workspace) => (
                <button key={workspace.id} onClick={() => setActiveId(workspace.id)} className={`w-full rounded-xl border p-3 text-left transition ${activeId === workspace.id ? "border-indigo-300/40 bg-indigo-300/10" : "border-white/10 bg-white/[0.025] hover:bg-white/[0.06]"}`}>
                  <span className="block truncate text-sm font-medium">{workspace.title}</span>
                  <span className="mt-1 block text-xs text-slate-500">{workspace.tasks.filter((task) => task.completed).length}/{workspace.tasks.length} tasks done</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 border-t border-white/10 pt-5">
              <button onClick={() => downloadBackup(workspaces)} disabled={!workspaces.length} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 disabled:opacity-40">Export backup</button>
              <label className="cursor-pointer rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/[0.05]">Import backup<input type="file" accept="application/json,.json" onChange={importBackup} className="sr-only" /></label>
            </div>
          </aside>

          <section className="min-w-0">
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300">Workspace editor</p>
                <h2 className="text-2xl font-semibold tracking-tight">{activeWorkspace?.title ?? "Nothing open yet"}</h2>
                <p className="mt-1 text-sm text-slate-500">Every edit is written to local browser storage.</p>
              </div>
              {activeWorkspace && <button onClick={removeActive} className="rounded-lg border border-rose-400/20 px-3 py-2 text-xs text-rose-200 hover:bg-rose-400/10">Delete workspace</button>}
            </div>

            {activeWorkspace ? (
              <div className="grid gap-5 xl:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                  <label className="mb-2 block text-sm font-medium" htmlFor="workspace-title">Workspace title</label>
                  <input id="workspace-title" value={activeWorkspace.title} maxLength={80} onChange={(event) => void updateActive({ title: event.target.value })} className="mb-5 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm outline-none focus:border-indigo-300/60" />
                  <label className="mb-2 block text-sm font-medium" htmlFor="workspace-note">Notes</label>
                  <textarea id="workspace-note" value={activeWorkspace.note} maxLength={20000} onChange={(event) => void updateActive({ note: event.target.value })} placeholder="Capture context, decisions, links, and the next thing to do…" className="min-h-64 w-full resize-y rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm leading-6 outline-none focus:border-indigo-300/60" />
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                  <div className="mb-4 flex items-center justify-between"><h3 className="text-sm font-semibold">Tasks</h3><span className="text-xs text-slate-500">{activeWorkspace.tasks.filter((task) => task.completed).length} of {activeWorkspace.tasks.length} complete</span></div>
                  <form onSubmit={addTask} className="mb-4 flex gap-2">
                    <input value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} placeholder="Add a task…" maxLength={160} className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm outline-none focus:border-indigo-300/60" />
                    <button disabled={!taskTitle.trim()} className="rounded-xl bg-indigo-300 px-4 text-sm font-semibold text-slate-950 disabled:opacity-40">Add</button>
                  </form>
                  <div className="space-y-2">
                    {activeWorkspace.tasks.map((task) => (
                      <label key={task.id} className="flex items-center gap-3 rounded-xl border border-white/5 bg-black/10 p-3">
                        <input type="checkbox" checked={task.completed} onChange={(event) => void updateActive({ tasks: activeWorkspace.tasks.map((item) => item.id === task.id ? { ...item, completed: event.target.checked } : item) })} className="h-4 w-4 accent-indigo-300" />
                        <span className={`min-w-0 flex-1 text-sm ${task.completed ? "text-slate-500 line-through" : "text-slate-200"}`}>{task.title}</span>
                        <button type="button" aria-label={`Remove ${task.title}`} onClick={() => void updateActive({ tasks: activeWorkspace.tasks.filter((item) => item.id !== task.id) })} className="text-xs text-slate-500 hover:text-rose-200">Remove</button>
                      </label>
                    ))}
                    {activeWorkspace.tasks.length === 0 && <p className="rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-slate-500">No tasks. Add the next action above.</p>}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid min-h-80 place-items-center rounded-2xl border border-dashed border-white/10 p-8 text-center">
                <div><p className="text-lg font-medium">Start with a workspace</p><p className="mt-2 text-sm text-slate-500">Create one from the left panel. It will be saved locally.</p></div>
              </div>
            )}

            <div role="status" aria-live="polite" className="mt-5 rounded-xl border border-white/10 bg-white/[0.025] px-4 py-3 text-xs text-slate-400">{ready ? message : "Opening local database…"}</div>
            {error && <p role="alert" className="mt-2 rounded-xl border border-rose-400/20 bg-rose-400/5 px-4 py-3 text-xs text-rose-200">{error}</p>}
            <div className="mt-6 rounded-xl border border-amber-300/15 bg-amber-300/[0.04] p-4 text-xs leading-5 text-amber-100/80">
              Local-first prototype: this browser stores your work in IndexedDB. Online status does not mean remote sync. Export a backup before clearing site data or changing browser profiles.
            </div>
          </section>
        </section>

        <footer className="border-t border-white/10 py-5 text-xs text-slate-600">Continuum · WD-01 StateSync Web · Local persistence demo</footer>
      </div>
    </main>
  );
}
