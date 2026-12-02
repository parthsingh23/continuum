import { StatusPill } from "@/components/status-pill";

const workspaces = [
  { name: "Product launch", detail: "Roadmap, launch notes and open decisions", updated: "Edited just now", progress: 72 },
  { name: "Research library", detail: "Papers, references and reading queue", updated: "Edited 24 min ago", progress: 38 },
  { name: "Personal projects", detail: "Ideas and tasks across active projects", updated: "Edited yesterday", progress: 54 },
];

export default function Home() {
  return (
    <main className="min-h-screen px-6 py-8 sm:px-10 lg:px-16">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-7">
          <a href="#home" className="text-lg font-semibold tracking-tight">continuum<span className="text-indigo-300">.</span></a>
          <div className="flex items-center gap-4"><StatusPill status="online" /><span className="grid h-9 w-9 place-items-center rounded-full bg-indigo-300/15 text-sm font-semibold text-indigo-100">P</span></div>
        </header>

        <section className="py-14">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.22em] text-indigo-300">Your workspace, uninterrupted</p>
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div><h1 className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">Pick up right where you left off.</h1><p className="mt-4 max-w-xl text-base leading-7 text-slate-400">Your work stays close, even when your connection does not.</p></div>
            <button className="rounded-xl bg-indigo-300 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-indigo-200" type="button">＋ New workspace</button>
          </div>
        </section>

        <section aria-labelledby="workspace-heading">
          <div className="mb-5 flex items-center justify-between"><h2 id="workspace-heading" className="text-lg font-semibold">Your workspaces</h2><span className="text-sm text-slate-500">3 workspaces</span></div>
          <div className="grid gap-4 md:grid-cols-3">
            {workspaces.map((workspace) => (
              <article key={workspace.name} className="rounded-2xl border border-white/10 bg-white/[0.035] p-5 transition hover:border-indigo-300/40 hover:bg-white/[0.055]">
                <div className="mb-8 flex items-center justify-between"><span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-300/10 text-lg text-indigo-200">▤</span><span className="text-xs text-slate-500">{workspace.updated}</span></div>
                <h3 className="text-base font-semibold">{workspace.name}</h3><p className="mt-2 min-h-10 text-sm leading-5 text-slate-400">{workspace.detail}</p>
                <div className="mt-6"><div className="mb-2 flex justify-between text-xs text-slate-500"><span>Workspace progress</span><span>{workspace.progress}%</span></div><div className="h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-indigo-300" style={{ width: `${workspace.progress}%` }} /></div></div>
                <button type="button" className="mt-6 text-sm font-medium text-indigo-200 hover:text-indigo-100">Open workspace <span aria-hidden="true">→</span></button>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-10 rounded-2xl border border-indigo-300/15 bg-indigo-300/[0.06] p-6 sm:p-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-semibold">Your work is protected</p><p className="mt-1 text-sm text-slate-400">Local persistence and offline recovery are being built next.</p></div><span className="w-fit rounded-full border border-indigo-200/20 px-3 py-1.5 text-xs text-indigo-200">Foundation preview</span></div>
        </section>
        <footer className="mt-14 border-t border-white/10 pt-6 text-xs text-slate-600">Continuum · StateSync Web · Built to keep your flow moving.</footer>
      </div>
    </main>
  );
}
