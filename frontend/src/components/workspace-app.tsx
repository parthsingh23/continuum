"use client";

import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  deleteWorkspace,
  listPendingSync,
  listWorkspaces,
  putWorkspace,
  removePendingSync,
  replaceWorkspaces,
  saveWorkspaceAndQueue,
} from "@/lib/workspace-db";
import type { PendingSync, Workspace, WorkspaceBackup, WorkspaceContext, WorkspaceTask } from "@/lib/workspace-types";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1").replace(/\/$/, "");

type RemoteUser = { id: string; email: string };
type RemoteWorkspace = { id: string; version: number; title: string; state: { note?: string; tasks?: WorkspaceTask[]; context?: WorkspaceContext }; created_at: string; updated_at: string; idempotent_replay?: boolean };
type RemoteSnapshot = { version: number; title: string; state: { note?: string; tasks?: WorkspaceTask[]; context?: WorkspaceContext } };

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail = body?.detail;
    const error = new Error(detail?.code ?? detail?.message ?? `API request failed (${response.status})`);
    Object.assign(error, { status: response.status, detail });
    throw error;
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function defaultWorkspaceContext(): WorkspaceContext {
  return {
    activePanel: "workspace",
    workflowStage: "draft",
    selectedComponents: [],
    navigationPath: ["Home", "Workspace"],
    unsavedDraft: "",
    temporaryCalculation: { expression: "", result: "" },
    lastFocusedField: "workspace-title",
    inProgressAction: { label: "", currentStep: 0, totalSteps: 0 },
  };
}
function normalizeWorkspaceContext(context?: Partial<WorkspaceContext>): WorkspaceContext {
  const defaults = defaultWorkspaceContext();
  return {
    ...defaults,
    ...context,
    temporaryCalculation: { ...defaults.temporaryCalculation, ...context?.temporaryCalculation },
    inProgressAction: { ...defaults.inProgressAction, ...context?.inProgressAction },
  };
}

function makeWorkspace(title: string): Workspace {
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), title, note: "", tasks: [], context: defaultWorkspaceContext(), createdAt: now, updatedAt: now };
}

function downloadBackup(workspaces: Workspace[]) {
  const backup: WorkspaceBackup = { schemaVersion: 1, exportedAt: new Date().toISOString(), workspaces };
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
  return backup.schemaVersion === 1 && Array.isArray(backup.workspaces) &&
    backup.workspaces.every((item) =>
      item && typeof item.id === "string" && typeof item.title === "string" &&
      typeof item.note === "string" && Array.isArray(item.tasks) &&
      typeof item.createdAt === "string" && typeof item.updatedAt === "string"
    );
}

export default function WorkspaceApp() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [user, setUser] = useState<RemoteUser | null>(null);
  const [snapshots, setSnapshots] = useState<RemoteSnapshot[]>([]);
  const [conflict, setConflict] = useState<{ currentVersion: number; currentState: { title: string; note?: string; tasks?: WorkspaceTask[]; context?: WorkspaceContext } } | null>(null);
  const [online, setOnline] = useState(false);
  const [ready, setReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [message, setMessage] = useState("Loading your local workspaces…");
  const [error, setError] = useState("");

  const activeWorkspace = useMemo(
    () => workspaces.find((workspace) => workspace.id === activeId) ?? null,
    [workspaces, activeId],
  );

  const activeContext = normalizeWorkspaceContext(activeWorkspace?.context);

  const refreshPending = useCallback(async () => {
    setPendingCount((await listPendingSync()).length);
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {
        setMessage("Offline app shell could not be registered in this browser.");
      });
    }
    let alive = true;
    const refreshNetwork = () => setOnline(navigator.onLine);
    window.addEventListener("online", refreshNetwork);
    window.addEventListener("offline", refreshNetwork);
    refreshNetwork();

    Promise.all([listWorkspaces(), listPendingSync()])
      .then(([items, pending]) => {
        if (!alive) return;
        setWorkspaces(items);
        setActiveId(items[0]?.id ?? null);
        setPendingCount(pending.length);
        setMessage(items.length ? "Local workspaces loaded from IndexedDB." : "Create a workspace to get started.");
      })
      .catch((reason: unknown) => {
        if (alive) setError(reason instanceof Error ? reason.message : "Local storage could not be opened.");
      })
      .finally(() => { if (alive) setReady(true); });

    if (navigator.onLine) {
      apiRequest<RemoteUser>("/auth/me").then((current) => {
        if (alive) setUser(current);
      }).catch(() => { /* A signed-out session is normal. */ });
    }
    return () => {
      alive = false;
      window.removeEventListener("online", refreshNetwork);
      window.removeEventListener("offline", refreshNetwork);
    };
  }, []);

  const persist = useCallback(async (updated: Workspace, successMessage: string) => {
    setError("");
    try {
      await saveWorkspaceAndQueue(updated);
      setWorkspaces((current) => current.map((item) => item.id === updated.id ? updated : item)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
      await refreshPending();
      setMessage(successMessage);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not persist your changes.");
    }
  }, [refreshPending]);

  async function authenticate(mode: "login" | "register") {
    setError("");
    try {
      const current = await apiRequest<RemoteUser>(`/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setUser(current);
      setPassword("");
      setMessage(`Signed in as ${current.email}. Local changes are ready to sync.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Authentication failed.");
    }
  }

  async function signOut() {
    try {
      await apiRequest<void>("/auth/logout", { method: "POST" });
      setUser(null);
      setSnapshots([]);
      setMessage("Signed out. Your local workspaces remain on this device.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not sign out.");
    }
  }

  async function restoreCloud() {
    if (!user || !online) return;
    setError("");
    try {
      const [remoteRows, localRows, pendingRows] = await Promise.all([
        apiRequest<RemoteWorkspace[]>("/workspaces"),
        listWorkspaces(),
        listPendingSync(),
      ]);
      const pendingIds = new Set(pendingRows.map((item) => item.workspaceId));
      const localById = new Map(localRows.map((item) => [item.id, item]));
      const merged = [...localRows];
      for (const remote of remoteRows) {
        const existing = localById.get(remote.id);
        if (existing && pendingIds.has(existing.id)) continue;
        const restored: Workspace = {
          id: remote.id,
          title: remote.title,
          note: remote.state.note ?? "",
          tasks: remote.state.tasks ?? [],
          context: normalizeWorkspaceContext(remote.state.context),
          createdAt: existing?.createdAt ?? remote.created_at,
          updatedAt: remote.updated_at,
          remoteId: remote.id,
          remoteVersion: remote.version,
        };
        if (existing) {
          const index = merged.findIndex((item) => item.id === existing.id);
          merged[index] = restored;
        } else {
          merged.push(restored);
        }
        await putWorkspace(restored);
      }
      merged.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      setWorkspaces(merged);
      setActiveId((current) => current ?? merged[0]?.id ?? null);
      setMessage(`Restored ${remoteRows.length} server workspace(s). Local pending edits were preserved.`);
      await loadSnapshots(merged.find((item) => item.id === activeId) ?? merged[0] ?? null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not restore server workspaces.");
    }
  }

  async function syncAll() {
    if (!user || !online || syncing) return;
    setSyncing(true);
    setError("");
    let completed = 0;
    try {
      const pending: PendingSync[] = await listPendingSync();
      for (const operation of pending) {
        const local = (await listWorkspaces()).find((item) => item.id === operation.workspaceId);
        if (!local) {
          await removePendingSync(operation.workspaceId);
          continue;
        }
        let remote: RemoteWorkspace;
        if (!local.remoteId) {
          remote = await apiRequest<RemoteWorkspace>("/workspaces", {
            method: "POST",
            body: JSON.stringify({
              id: local.id,
              title: operation.title,
              state: operation.state,
            }),
          });
          // If a previous create committed but its response was lost, a later
          // remote version may include another device's edits. Never overwrite it.
          if (remote.idempotent_replay && remote.version > 1) {
            const retryConflict = new Error("A previous create was committed and the server has since advanced.");
            Object.assign(retryConflict, {
              detail: {
                code: "VERSION_CONFLICT",
                current_version: remote.version,
                current_state: { title: remote.title, ...remote.state },
              },
            });
            throw retryConflict;
          }
          // A retried create at version 1 can safely receive this device's queued edits.
          if (remote.title !== operation.title || remote.state.note !== operation.state.note ||
              JSON.stringify(remote.state.tasks ?? []) !== JSON.stringify(operation.state.tasks ?? []) ||
              JSON.stringify(normalizeWorkspaceContext(remote.state.context)) !== JSON.stringify(normalizeWorkspaceContext(operation.state.context))) {
            remote = await apiRequest<RemoteWorkspace>(`/workspaces/${remote.id}/sync`, {
              method: "POST",
              body: JSON.stringify({
                operation_id: operation.operationId,
                expected_version: remote.version,
                title: operation.title,
                state: operation.state,
              }),
            });
          }
        } else {
          remote = await apiRequest<RemoteWorkspace>(`/workspaces/${local.remoteId}/sync`, {
            method: "POST",
            body: JSON.stringify({
              operation_id: operation.operationId,
              expected_version: operation.expectedVersion,
              title: operation.title,
              state: operation.state,
            }),
          });
        }
        const acknowledged: Workspace = {
          ...local,
          remoteId: remote.id,
          remoteVersion: remote.version,
        };
        await putWorkspace(acknowledged);
        setWorkspaces((current) => current.map((item) => item.id === local.id ? acknowledged : item));
        await removePendingSync(local.id);
        completed += 1;
      }
      await refreshPending();
      setConflict(null);
      setMessage(completed ? `Synced ${completed} workspace update(s) with the server.` : "Everything is already synchronized.");
      const latestActive = (await listWorkspaces()).find((item) => item.id === activeId) ?? null;
      await loadSnapshots(latestActive);
    } catch (reason) {
      const detail = (reason as Error & { detail?: { code?: string; current_version?: number; current_state?: { title: string; note?: string; tasks?: WorkspaceTask[] } } }).detail;
      if (detail?.code === "VERSION_CONFLICT") {
        setConflict({ currentVersion: detail.current_version ?? 1, currentState: detail.current_state ?? { title: "Remote version" } });
        setError(`Sync conflict: server is at version ${detail.current_version}. Your local changes remain safely queued.`);
      } else {
        setError(reason instanceof Error ? reason.message : "Sync failed. Your local outbox has been retained.");
      }
      await refreshPending();
    } finally {
      setSyncing(false);
    }
  }

  async function loadSnapshots(workspace: Workspace | null) {
    if (!workspace?.remoteId || !user) {
      setSnapshots([]);
      return;
    }
    try {
      const rows = await apiRequest<RemoteSnapshot[]>(`/workspaces/${workspace.remoteId}/snapshots`);
      setSnapshots(rows);
    } catch {
      setSnapshots([]);
    }
  }

  async function restoreSnapshot(version: number) {
    if (!activeWorkspace?.remoteId || !activeWorkspace.remoteVersion) return;
    try {
      const result = await apiRequest<RemoteWorkspace>(
        `/workspaces/${activeWorkspace.remoteId}/snapshots/${version}/restore`,
        {
          method: "POST",
          body: JSON.stringify({
            operation_id: crypto.randomUUID(),
            expected_version: activeWorkspace.remoteVersion,
            title: activeWorkspace.title,
            state: { note: activeWorkspace.note, tasks: activeWorkspace.tasks },
          }),
        },
      );
      const restored: Workspace = {
        ...activeWorkspace,
        title: result.title,
        note: result.state.note ?? "",
        tasks: result.state.tasks ?? [],
        context: normalizeWorkspaceContext(result.state.context),
        remoteVersion: result.version,
        updatedAt: new Date().toISOString(),
      };
      await putWorkspace(restored);
      await removePendingSync(restored.id);
      setWorkspaces((current) => current.map((item) => item.id === restored.id ? restored : item));
      setMessage(`Restored server snapshot v${version} as new version v${result.version}.`);
      await loadSnapshots(restored);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Snapshot restore failed.");
    }
  }

  async function resolveConflict(choice: "remote" | "local") {
    if (!activeWorkspace || !conflict) return;
    if (choice === "remote") {
      const accepted: Workspace = {
        ...activeWorkspace,
        title: conflict.currentState.title,
        note: conflict.currentState.note ?? "",
        tasks: conflict.currentState.tasks ?? [],
        context: normalizeWorkspaceContext(conflict.currentState.context),
        remoteVersion: conflict.currentVersion,
        updatedAt: new Date().toISOString(),
      };
      await putWorkspace(accepted);
      await removePendingSync(accepted.id);
      setWorkspaces((current) => current.map((item) => item.id === accepted.id ? accepted : item));
      setConflict(null);
      await refreshPending();
      setError("");
      setMessage("Accepted the server version. Your previous local draft was not uploaded.");
      return;
    }
    const rebased: Workspace = { ...activeWorkspace, remoteVersion: conflict.currentVersion };
    await putWorkspace(rebased);
    await removePendingSync(rebased.id);
    await saveWorkspaceAndQueue(rebased);
    setWorkspaces((current) => current.map((item) => item.id === rebased.id ? rebased : item));
    setConflict(null);
    setError("");
    await refreshPending();
    setMessage("Local changes are queued against the latest server version. Sync again to apply them.");
  }

  async function createWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    const workspace = makeWorkspace(title);
    try {
      await saveWorkspaceAndQueue(workspace);
      setWorkspaces((current) => [workspace, ...current]);
      setActiveId(workspace.id);
      setNewTitle("");
      await refreshPending();
      setMessage("Workspace saved locally and queued for synchronization.");
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create workspace.");
    }
  }

  async function updateActive(patch: Partial<Pick<Workspace, "title" | "note" | "tasks" | "context">>) {
    if (!activeWorkspace) return;
    const updated = { ...activeWorkspace, ...patch, updatedAt: new Date().toISOString() };
    await persist(updated, "Saved locally. Remote sync is queued.");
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
      const imported = parsed.workspaces.map((workspace) => ({
        ...workspace,
        remoteId: undefined,
        remoteVersion: undefined,
        context: normalizeWorkspaceContext(workspace.context),
      }));
      await replaceWorkspaces(imported);
      for (const workspace of imported) await saveWorkspaceAndQueue(workspace);
      setWorkspaces(imported);
      setActiveId(imported[0]?.id ?? null);
      await refreshPending();
      setMessage(`Imported ${imported.length} workspace(s). They are queued for sync.`);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not import this backup.");
    }
  }

  async function removeActive() {
    if (!activeWorkspace) return;
    if (!window.confirm(`Delete “${activeWorkspace.title}” from this browser and server? This cannot be undone.`)) return;
    if (activeWorkspace.remoteId && (!user || !online)) {
      setError("Sign in and reconnect before deleting a workspace that has already synchronized.");
      return;
    }
    try {
      if (activeWorkspace.remoteId && user && online) {
        await apiRequest<void>(`/workspaces/${activeWorkspace.remoteId}`, { method: "DELETE" });
      }
      await deleteWorkspace(activeWorkspace.id);
      await removePendingSync(activeWorkspace.id);
      const remaining = workspaces.filter((workspace) => workspace.id !== activeWorkspace.id);
      setWorkspaces(remaining);
      setActiveId(remaining[0]?.id ?? null);
      await refreshPending();
      setMessage("Workspace deleted from this device and, when connected, the server.");
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete workspace.");
    }
  }

  useEffect(() => {
    void loadSnapshots(activeWorkspace);
  // Snapshot list follows the selected workspace and authentication state.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, user?.id]);

  return (
    <main className="min-h-screen px-5 py-6 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <span className="text-xl font-semibold tracking-tight">continuum<span className="text-indigo-300">.</span></span>
          <div className="flex flex-wrap items-center gap-3">
            <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs ${online ? "border-emerald-400/20 text-emerald-200" : "border-amber-400/20 text-amber-200"}`}>
              <span className={`h-2 w-2 rounded-full ${online ? "bg-emerald-400" : "bg-amber-400"}`} />
              {online ? "Online" : "Offline"}
            </span>
            <span className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-400">Local-first · IndexedDB</span>
          </div>
        </header>

        <section className="grid gap-8 py-10 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="space-y-5">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300">Your space</p>
              <h1 className="text-3xl font-semibold tracking-tight">Keep your flow.</h1>
              <p className="mt-2 text-sm leading-6 text-slate-400">Work offline. Reconnect when ready. Your pending changes stay on this device until acknowledged.</p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              {user ? (
                <div className="space-y-3">
                  <div><p className="text-xs text-slate-500">SIGNED IN</p><p className="mt-1 break-all text-sm">{user.email}</p></div>
                  <div className="flex items-center justify-between gap-3"><button onClick={() => void restoreCloud()} disabled={!online} className="text-xs text-indigo-200 underline disabled:opacity-40">Restore from cloud</button><button onClick={signOut} className="text-xs text-slate-400 underline">Sign out</button></div>
                </div>
              ) : (
                <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void authenticate("login"); }}>
                  <p className="text-sm font-semibold">Connect your account</p>
                  <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email address" className="w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm outline-none focus:border-indigo-300/60" />
                  <input type="password" required minLength={10} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Password (10+ characters)" className="w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm outline-none focus:border-indigo-300/60" />
                  <div className="flex gap-2">
                    <button className="flex-1 rounded-lg bg-indigo-300 px-3 py-2 text-xs font-semibold text-slate-950">Sign in</button>
                    <button type="button" onClick={(event) => {
                      if (event.currentTarget.form?.reportValidity()) void authenticate("register");
                    }} className="rounded-lg border border-white/10 px-3 py-2 text-xs">Create account</button>
                  </div>
                </form>
              )}
              <div className="mt-4 border-t border-white/10 pt-3">
                <button onClick={() => void syncAll()} disabled={!user || !online || syncing || pendingCount === 0} className="w-full rounded-lg bg-indigo-300 px-3 py-2.5 text-sm font-semibold text-slate-950 disabled:cursor-not-allowed disabled:opacity-40">
                  {syncing ? "Syncing…" : `Sync now · ${pendingCount} pending`}
                </button>
                <p className="mt-2 text-[11px] leading-4 text-slate-500">{!user ? "Sign in to synchronize across devices." : !online ? "Reconnect to send queued changes." : pendingCount ? "Pending changes are stored durably in the local outbox." : "All local changes are acknowledged."}</p>
              </div>
            </div>

            <form onSubmit={createWorkspace} className="flex gap-2">
              <input aria-label="New workspace name" value={newTitle} onChange={(event) => setNewTitle(event.target.value)} placeholder="Workspace name" maxLength={80} className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm outline-none focus:border-indigo-300/60" />
              <button disabled={!ready || syncing || !newTitle.trim()} className="rounded-xl bg-indigo-300 px-3 text-sm font-semibold text-slate-950 disabled:opacity-40" aria-label="Create workspace">＋</button>
            </form>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500"><span>WORKSPACES</span><span>{workspaces.length}</span></div>
              {workspaces.length === 0 && <p className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-slate-500">No workspaces yet.</p>}
              {workspaces.map((workspace) => (
                <button disabled={syncing} key={workspace.id} onClick={() => setActiveId(workspace.id)} className={`w-full rounded-xl border p-3 text-left transition ${activeId === workspace.id ? "border-indigo-300/40 bg-indigo-300/10" : "border-white/10 bg-white/[0.025] hover:bg-white/[0.06]"}`}>
                  <span className="block truncate text-sm font-medium">{workspace.title}</span>
                  <span className="mt-1 block text-xs text-slate-500">{workspace.tasks.filter((task) => task.completed).length}/{workspace.tasks.length} tasks · {workspace.remoteVersion ? `server v${workspace.remoteVersion}` : "local only"}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 border-t border-white/10 pt-5">
              <button onClick={() => downloadBackup(workspaces)} disabled={!workspaces.length} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 disabled:opacity-40">Export backup</button>
              <label className="cursor-pointer rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/[0.05]">Import backup<input disabled={syncing} type="file" accept="application/json,.json" onChange={importBackup} className="sr-only" /></label>
            </div>
          </aside>

          <section className="min-w-0">
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300">Workspace editor</p>
                <h2 className="text-2xl font-semibold tracking-tight">{activeWorkspace?.title ?? "Nothing open yet"}</h2>
                <p className="mt-1 text-sm text-slate-500">Local edits are immediate. Server updates require an acknowledgement.</p>
              </div>
              {activeWorkspace && <button disabled={syncing} onClick={removeActive} className="rounded-lg border border-rose-400/20 px-3 py-2 text-xs text-rose-200 hover:bg-rose-400/10">Delete workspace</button>}
            </div>

            {activeWorkspace && (
              <nav aria-label="Workspace sections" className="mb-5 flex flex-wrap gap-2">
                {([
                  ["workspace", "Workspace"],
                  ["activity", "Activity"],
                  ["recovery", "Recovery"],
                ] as const).map(([panel, label]) => (
                  <button key={panel} onClick={() => void updateActive({
                    context: {
                      ...activeContext,
                      activePanel: panel,
                      navigationPath: [...activeContext.navigationPath.slice(-3), label],
                    },
                  })} className={activeContext.activePanel === panel ? "rounded-lg border border-indigo-300/40 bg-indigo-300/10 px-3 py-2 text-xs text-indigo-100" : "rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-400"}>
                    {label}
                  </button>
                ))}
              </nav>
            )}

            {activeWorkspace && activeContext.activePanel === "activity" && (
              <div className="mb-5 rounded-2xl border border-indigo-300/20 bg-indigo-300/[0.035] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-200">Recoverable state capsule</p>
                    <p className="mt-1 text-xs text-slate-400">Continuum preserves more than document content: where you were, what you selected, and unfinished work.</p>
                  </div>
                  <span className="rounded-full border border-emerald-300/20 px-2.5 py-1 text-[11px] text-emerald-200">{activeWorkspace.remoteId ? "Remote workspace · owner access rechecked by API" : "Local draft · access checked when synced"}</span>
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div>
                    <p className="mb-2 text-xs text-slate-400">Restored UI position</p>
                    <p className="rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-sm capitalize">{activeContext.activePanel}</p>
                  </div>
                  <div>
                    <label className="mb-2 block text-xs text-slate-400" htmlFor="workflow-stage">Workflow stage</label>
                    <select id="workflow-stage" value={activeContext.workflowStage} onChange={(event) => void updateActive({ context: { ...activeContext, workflowStage: event.target.value as WorkspaceContext["workflowStage"] } })} className="w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-sm">
                      <option value="draft">Draft</option>
                      <option value="in-progress">In progress</option>
                      <option value="review">Review</option>
                    </select>
                  </div>
                </div>
                <div className="mt-4">
                  <p className="mb-2 text-xs text-slate-400">Selected components</p>
                  <div className="flex flex-wrap gap-2">
                    {["Brief", "Dataset", "Analysis", "Dashboard", "Report"].map((component) => {
                      const selected = activeContext.selectedComponents.includes(component);
                      return <button key={component} onClick={() => {
                        const selectedComponents = selected ? activeContext.selectedComponents.filter((item) => item !== component) : [...activeContext.selectedComponents, component];
                        void updateActive({ context: { ...activeContext, selectedComponents } });
                      }} className={selected ? "rounded-full border border-indigo-300/50 bg-indigo-300/15 px-3 py-1.5 text-xs text-indigo-100" : "rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-400"}>{selected ? "✓ " : "+ "}{component}</button>;
                    })}
                  </div>
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-xs text-slate-400" htmlFor="unfinished-draft">Unfinished work / unsaved draft</label>
                    <textarea id="unfinished-draft" value={activeContext.unsavedDraft} maxLength={4000} onFocus={() => void updateActive({ context: { ...activeContext, lastFocusedField: "unfinished-draft" } })} onChange={(event) => void updateActive({ context: { ...activeContext, unsavedDraft: event.target.value, lastFocusedField: "unfinished-draft" } })} placeholder="Capture an unfinished thought or partial action…" className="min-h-24 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-sm leading-5 outline-none focus:border-indigo-300/60" />
                  </div>
                  <div>
                    <p className="mb-2 text-xs text-slate-400">Temporary calculation</p>
                    <input value={activeContext.temporaryCalculation.expression} onChange={(event) => void updateActive({ context: { ...activeContext, temporaryCalculation: { ...activeContext.temporaryCalculation, expression: event.target.value } } })} placeholder="Expression / working" className="mb-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-sm outline-none focus:border-indigo-300/60" />
                    <input value={activeContext.temporaryCalculation.result} onChange={(event) => void updateActive({ context: { ...activeContext, temporaryCalculation: { ...activeContext.temporaryCalculation, result: event.target.value } } })} placeholder="Intermediate result" className="w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-sm outline-none focus:border-indigo-300/60" />
                  </div>
                </div>
                <div className="mt-4 rounded-xl border border-white/10 bg-black/10 p-3">
                  <p className="mb-2 text-xs text-slate-400">Partially completed action</p>
                  <input value={activeContext.inProgressAction.label} onChange={(event) => void updateActive({ context: { ...activeContext, inProgressAction: { ...activeContext.inProgressAction, label: event.target.value } } })} placeholder="e.g. Review Q3 dataset" className="mb-2 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm outline-none focus:border-indigo-300/60" />
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] text-slate-500">Current step<input type="number" min={0} max={1000} value={activeContext.inProgressAction.currentStep} onChange={(event) => void updateActive({ context: { ...activeContext, inProgressAction: { ...activeContext.inProgressAction, currentStep: Number(event.target.value) } } })} className="mt-1 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-slate-200" /></label>
                    <label className="text-[11px] text-slate-500">Total steps<input type="number" min={0} max={1000} value={activeContext.inProgressAction.totalSteps} onChange={(event) => void updateActive({ context: { ...activeContext, inProgressAction: { ...activeContext.inProgressAction, totalSteps: Number(event.target.value) } } })} className="mt-1 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-slate-200" /></label>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[11px] text-slate-500">
                  <span>Navigation: {activeContext.navigationPath.join(" / ")}</span>
                  <span>Last focused: {activeContext.lastFocusedField}</span>
                </div>
              </div>
            )}
            {activeWorkspace && activeContext.activePanel === "workspace" ? (
              <div className="grid gap-5 xl:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                  <label className="mb-2 block text-sm font-medium" htmlFor="workspace-title">Workspace title</label>
                  <input disabled={syncing} id="workspace-title" onFocus={() => void updateActive({ context: { ...activeContext, lastFocusedField: "workspace-title" } })} value={activeWorkspace.title} maxLength={80} onChange={(event) => void updateActive({ title: event.target.value })} className="mb-5 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm outline-none focus:border-indigo-300/60" />
                  <label className="mb-2 block text-sm font-medium" htmlFor="workspace-note">Notes</label>
                  <textarea disabled={syncing} id="workspace-note" onFocus={() => void updateActive({ context: { ...activeContext, lastFocusedField: "workspace-note" } })} value={activeWorkspace.note} maxLength={20000} onChange={(event) => void updateActive({ note: event.target.value })} placeholder="Capture context, decisions, links, and the next thing to do…" className="min-h-64 w-full resize-y rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm leading-6 outline-none focus:border-indigo-300/60" />
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                  <div className="mb-4 flex items-center justify-between"><h3 className="text-sm font-semibold">Tasks</h3><span className="text-xs text-slate-500">{activeWorkspace.tasks.filter((task) => task.completed).length} of {activeWorkspace.tasks.length} complete</span></div>
                  <form onSubmit={addTask} className="mb-4 flex gap-2">
                    <input disabled={syncing} value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} placeholder="Add a task…" maxLength={160} className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm outline-none focus:border-indigo-300/60" />
                    <button disabled={syncing || !taskTitle.trim()} className="rounded-xl bg-indigo-300 px-4 text-sm font-semibold text-slate-950 disabled:opacity-40">Add</button>
                  </form>
                  <div className="space-y-2">
                    {activeWorkspace.tasks.map((task) => (
                      <label key={task.id} className="flex items-center gap-3 rounded-xl border border-white/5 bg-black/10 p-3">
                        <input disabled={syncing} type="checkbox" checked={task.completed} onChange={(event) => void updateActive({ tasks: activeWorkspace.tasks.map((item) => item.id === task.id ? { ...item, completed: event.target.checked } : item) })} className="h-4 w-4 accent-indigo-300" />
                        <span className={`min-w-0 flex-1 text-sm ${task.completed ? "text-slate-500 line-through" : "text-slate-200"}`}>{task.title}</span>
                        <button disabled={syncing} type="button" aria-label={`Remove ${task.title}`} onClick={() => void updateActive({ tasks: activeWorkspace.tasks.filter((item) => item.id !== task.id) })} className="text-xs text-slate-500 hover:text-rose-200">Remove</button>
                      </label>
                    ))}
                    {activeWorkspace.tasks.length === 0 && <p className="rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-slate-500">No tasks. Add the next action above.</p>}
                  </div>
                </div>
              </div>
            ) : !activeWorkspace ? (
              <div className="grid min-h-80 place-items-center rounded-2xl border border-dashed border-white/10 p-8 text-center"><div><p className="text-lg font-medium">Start with a workspace</p><p className="mt-2 text-sm text-slate-500">Create one from the left panel. It will be saved locally.</p></div></div>
            ) : null}

            {conflict && activeWorkspace && (
              <div className="mt-5 rounded-2xl border border-amber-300/30 bg-amber-300/[0.06] p-5">
                <h3 className="text-sm font-semibold text-amber-100">Version conflict detected</h3>
                <p className="mt-2 text-xs leading-5 text-amber-100/75">The server has a newer version (v{conflict.currentVersion}). Nothing was overwritten. Choose which state should become the next version.</p>
                <div className="mt-3 rounded-lg bg-black/20 p-3 text-xs text-slate-300">
                  <p className="font-medium">Server title: {conflict.currentState.title}</p>
                  <p className="mt-1 text-slate-400">Your local title: {activeWorkspace.title}</p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button onClick={() => void resolveConflict("remote")} className="rounded-lg border border-white/15 px-3 py-2 text-xs">Use server version</button>
                  <button onClick={() => void resolveConflict("local")} className="rounded-lg bg-amber-200 px-3 py-2 text-xs font-semibold text-slate-950">Keep my changes and reapply</button>
                </div>
              </div>
            )}

            {activeWorkspace && activeContext.activePanel === "recovery" && (!activeWorkspace.remoteId || snapshots.length === 0) && (
              <div className="mt-5 rounded-2xl border border-dashed border-white/10 p-6 text-sm text-slate-400">
                {activeWorkspace.remoteId ? "No recovery points have been loaded yet. Reconnect and refresh from cloud." : "Sync this workspace to create server recovery points."}
              </div>
            )}

            {activeWorkspace && activeContext.activePanel === "recovery" && activeWorkspace.remoteId && snapshots.length > 0 && (
              <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                <h3 className="text-sm font-semibold">Server recovery points</h3>
                <p className="mt-1 text-xs text-slate-500">Restoring a snapshot creates a new version. It never rewrites history.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {snapshots.map((snapshot) => (
                    <button key={snapshot.version} onClick={() => void restoreSnapshot(snapshot.version)} disabled={snapshot.version === activeWorkspace.remoteVersion || pendingCount > 0} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 disabled:opacity-40">Restore v{snapshot.version} · {snapshot.title}</button>
                  ))}
                </div>
              </div>
            )}

            <div role="status" aria-live="polite" className="mt-5 rounded-xl border border-white/10 bg-white/[0.025] px-4 py-3 text-xs text-slate-400">{ready ? message : "Opening local database…"}</div>
            {error && <p role="alert" className="mt-2 rounded-xl border border-rose-400/20 bg-rose-400/5 px-4 py-3 text-xs text-rose-200">{error}</p>}
            <div className="mt-6 rounded-xl border border-indigo-300/15 bg-indigo-300/[0.04] p-4 text-xs leading-5 text-indigo-100/80">
              Continuum keeps local changes in IndexedDB and a durable sync outbox. The server acknowledges versioned operations; stale writes are rejected instead of silently overwriting another device.
            </div>
          </section>
        </section>
        <footer className="border-t border-white/10 py-5 text-xs text-slate-600">Continuum · WD-01 StateSync Web · Local-first, versioned synchronization</footer>
      </div>
    </main>
  );
}
