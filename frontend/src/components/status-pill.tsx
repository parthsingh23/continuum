type StatusPillProps = {
  status: "online" | "offline" | "syncing";
};

const labels: Record<StatusPillProps["status"], string> = {
  online: "All changes synced",
  offline: "Working offline",
  syncing: "Syncing changes",
};

export function StatusPill({ status }: StatusPillProps) {
  const dotClass = status === "online" ? "bg-emerald-400" : status === "offline" ? "bg-amber-400" : "bg-blue-400";

  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-300">
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dotClass}`} />
      {labels[status]}
    </span>
  );
}
