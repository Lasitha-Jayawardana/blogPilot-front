import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postsApi, type Finding } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

interface Props {
  analyzeTaskId: number;
  filename: string;
  findings: Finding[];
  summary?: string;
  overallScore?: number | null;
  searchPerformance?: {
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  } | null;
}

const severityColors: Record<string, string> = {
  high: "bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-200 dark:border-red-900",
  medium: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-900",
  low: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-200 dark:border-blue-900",
};

const categoryColors: Record<string, string> = {
  seo: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  aeo: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
  content: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
  technical: "bg-slate-100 text-slate-800 dark:bg-slate-900 dark:text-slate-200",
};

const severityOrder: Record<string, number> = { high: 0, medium: 1, low: 2 };

export function FindingsPanel({
  analyzeTaskId,
  filename,
  findings,
  summary,
  overallScore,
  searchPerformance,
}: Props) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Set<number>>(() => new Set());

  const sorted = [...findings].sort(
    (a, b) => (severityOrder[a.severity] ?? 3) - (severityOrder[b.severity] ?? 3)
  );

  const toggle = (i: number) => {
    const next = new Set(selected);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    setSelected(next);
  };

  const apply = useMutation({
    mutationFn: () => {
      const approved = findings.filter((_, i) => selected.has(i));
      return postsApi.improve.apply(filename, approved, analyzeTaskId);
    },
    onSuccess: () => {
      toast.success("Applying improvements...");
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="space-y-3 pt-3 border-t">
      {(summary || overallScore != null) && (
        <div className="flex items-start justify-between gap-4">
          {summary && <p className="text-xs text-muted-foreground flex-1">{summary}</p>}
          {overallScore != null && (
            <div
              className={`text-xl font-bold shrink-0 ${
                overallScore >= 70 ? "text-green-600" : overallScore >= 40 ? "text-amber-600" : "text-red-600"
              }`}
            >
              {overallScore}
              <span className="text-xs text-muted-foreground font-normal">/100</span>
            </div>
          )}
        </div>
      )}

      {searchPerformance && (
        <div className="grid grid-cols-4 gap-2 text-center">
          {[
            { label: "Clicks", value: searchPerformance.clicks },
            { label: "Impressions", value: searchPerformance.impressions },
            { label: "CTR", value: `${searchPerformance.ctr}%` },
            { label: "Position", value: searchPerformance.position },
          ].map((m) => (
            <div key={m.label} className="rounded-lg border p-2">
              <p className="text-[10px] text-muted-foreground">{m.label}</p>
              <p className="text-sm font-semibold">{m.value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">
          {findings.length} finding{findings.length !== 1 ? "s" : ""}
          <span className="text-muted-foreground font-normal"> · {selected.size} selected</span>
        </p>
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSelected(new Set(findings.map((_, i) => i)))}
            className="text-xs h-7"
          >
            Select all
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())} className="text-xs h-7">
            Clear
          </Button>
        </div>
      </div>

      <div className="space-y-2 max-h-96 overflow-y-auto">
        {sorted.map((f) => {
          const originalIdx = findings.indexOf(f);
          const isSelected = selected.has(originalIdx);
          return (
            <label
              key={originalIdx}
              className={`flex gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                isSelected ? "bg-primary/5 border-primary/30" : "hover:bg-muted/50"
              }`}
            >
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => toggle(originalIdx)}
                className="mt-1 shrink-0"
              />
              <div className="flex-1 space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium border ${severityColors[f.severity]}`}>
                    {f.severity}
                  </span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${categoryColors[f.category]}`}>
                    {f.category}
                  </span>
                </div>
                <p className="text-sm font-medium">{f.issue}</p>
                <p className="text-xs text-muted-foreground">{f.suggestion}</p>
                {f.proposed && (
                  <p className="text-xs font-mono bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-200 rounded px-2 py-1 mt-1 break-words">
                    {f.proposed}
                  </p>
                )}
              </div>
            </label>
          );
        })}
        {findings.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-6">No findings to review.</p>
        )}
      </div>

      <div className="flex justify-end pt-1">
        <Button onClick={() => apply.mutate()} disabled={selected.size === 0 || apply.isPending}>
          {apply.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
          Apply {selected.size} Improvement{selected.size !== 1 ? "s" : ""}
        </Button>
      </div>
    </div>
  );
}
