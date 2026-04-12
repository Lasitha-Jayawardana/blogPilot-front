import { useEffect, useRef, useState } from "react";
import { Terminal, CheckCircle2, AlertTriangle, Wrench, Info, BrainCircuit, ChevronDown } from "lucide-react";
import type { ActivityLogEntry } from "@/lib/api";

interface Props {
  entries: ActivityLogEntry[];
  compact?: boolean;
  /** Title shown in the header. Defaults to "Activity log". */
  title?: string;
  /** When true, the panel can be collapsed; header becomes a toggle. */
  collapsible?: boolean;
  /** Initial open state for collapsible panels. Defaults to true. */
  defaultOpen?: boolean;
}

const iconMap = {
  info: <Info className="h-3.5 w-3.5 text-blue-500 shrink-0" />,
  success: <CheckCircle2 className="h-3.5 w-3.5 text-green-600 shrink-0" />,
  warning: <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />,
  tool: <Wrench className="h-3.5 w-3.5 text-violet-500 shrink-0" />,
  thinking: <BrainCircuit className="h-3.5 w-3.5 text-muted-foreground/70 shrink-0" />,
};

export function ActivityLog({
  entries,
  compact = false,
  title = "Activity log",
  collapsible = false,
  defaultOpen = true,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(defaultOpen);

  useEffect(() => {
    if (scrollRef.current && open) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [entries.length, open]);

  if (entries.length === 0) return null;

  const header = (
    <>
      <Terminal className="h-3.5 w-3.5 text-muted-foreground" />
      <span className="text-xs font-medium text-muted-foreground">{title}</span>
      <span className="text-[10px] text-muted-foreground/70 ml-auto">
        {entries.length} {entries.length === 1 ? "entry" : "entries"}
      </span>
      {collapsible && (
        <ChevronDown className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      )}
    </>
  );

  return (
    <div className="rounded-lg border bg-muted/30">
      {collapsible ? (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="w-full flex items-center gap-2 px-3 py-2 border-b border-transparent data-[open]:border-border hover:bg-muted/40 transition-colors"
          data-open={open || undefined}
        >
          {header}
        </button>
      ) : (
        <div className="flex items-center gap-2 px-3 py-2 border-b">{header}</div>
      )}
      {open && (
        <div
          ref={scrollRef}
          className={`${compact ? "max-h-32" : "max-h-48"} overflow-y-auto p-2 space-y-1 ${collapsible ? "border-t" : ""}`}
        >
          {entries.map((entry, i) => (
            <div key={i} className="flex items-start gap-2 px-1.5 py-1 rounded text-xs">
              <span className="mt-0.5">{iconMap[entry.type] || iconMap.info}</span>
              <span className="text-muted-foreground min-w-[52px] tabular-nums shrink-0">
                {new Date(entry.timestamp).toLocaleTimeString("en-US", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </span>
              <span
                className={
                  entry.type === "success"
                    ? "text-green-700 dark:text-green-400"
                    : entry.type === "warning"
                    ? "text-amber-700 dark:text-amber-400"
                    : entry.type === "thinking"
                    ? "text-muted-foreground italic"
                    : "text-foreground"
                }
              >
                {entry.message}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
