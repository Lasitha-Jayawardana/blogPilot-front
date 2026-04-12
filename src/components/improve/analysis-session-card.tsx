import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { type PostHistoryItem, type Finding } from "@/lib/api";
import { useTaskStream } from "@/hooks/use-task-stream";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ActivityLog } from "@/components/activity-log";
import { FindingsPanel } from "./findings-panel";
import {
  CheckCircle2,
  XCircle,
  Loader2,
  ExternalLink,
  FileText,
  ChevronDown,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

interface Props {
  analyzeTask: PostHistoryItem;
  applyTask: PostHistoryItem | null;
}

type SessionStatus = "analyzing" | "ready" | "applying" | "applied" | "failed" | "apply-failed";

function deriveStatus(analyze: PostHistoryItem, apply: PostHistoryItem | null): SessionStatus {
  if (apply) {
    if (apply.status === "completed" && apply.result?.pr_url) return "applied";
    if (apply.status === "failed") return "apply-failed";
    if (apply.status === "running" || apply.status === "pending") return "applying";
  }
  if (analyze.status === "running" || analyze.status === "pending") return "analyzing";
  if (analyze.status === "failed") return "failed";
  if (analyze.status === "completed") return "ready";
  return "analyzing";
}

function StatusBadge({ status }: { status: SessionStatus }) {
  const config = {
    analyzing: { label: "Analyzing", className: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200", icon: <Loader2 className="h-3 w-3 animate-spin" /> },
    ready: { label: "Ready to review", className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200", icon: <Sparkles className="h-3 w-3" /> },
    applying: { label: "Applying", className: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200", icon: <Loader2 className="h-3 w-3 animate-spin" /> },
    applied: { label: "Applied", className: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200", icon: <CheckCircle2 className="h-3 w-3" /> },
    failed: { label: "Analysis failed", className: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200", icon: <XCircle className="h-3 w-3" /> },
    "apply-failed": { label: "Apply failed", className: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200", icon: <XCircle className="h-3 w-3" /> },
  }[status];
  return (
    <Badge variant="outline" className={`gap-1 text-[10px] font-medium border-transparent ${config.className}`}>
      {config.icon}
      {config.label}
    </Badge>
  );
}

function formatTime(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function AnalysisSessionCard({ analyzeTask, applyTask }: Props) {
  const queryClient = useQueryClient();
  // Auto-expand ready sessions so findings are immediately visible
  const [expanded, setExpanded] = useState(() => analyzeTask.status === "completed");

  const analyzeActive = analyzeTask.status === "running" || analyzeTask.status === "pending";
  const applyActive = applyTask && (applyTask.status === "running" || applyTask.status === "pending");

  const analyzeStream = useTaskStream(analyzeActive ? analyzeTask.id : null);
  const applyStream = useTaskStream(applyActive ? applyTask!.id : null);

  const analyzeResult = analyzeStream.result || analyzeTask.result || {};
  const analyzeLog = analyzeStream.activityLog.length > 0 ? analyzeStream.activityLog : analyzeTask.activity_log || [];
  const analyzeStatusLive = analyzeStream.status || analyzeTask.status;

  const applyResult = applyStream.result || applyTask?.result || {};
  const applyLog = applyStream.activityLog.length > 0 ? applyStream.activityLog : applyTask?.activity_log || [];
  const applyStatusLive = applyStream.status || applyTask?.status || null;

  useEffect(() => {
    if (analyzeStream.status === "completed" || analyzeStream.status === "failed") {
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
    }
  }, [analyzeStream.status, queryClient]);

  useEffect(() => {
    if (applyStream.status === "completed") {
      toast.success("Improvements applied — PR created!");
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
    } else if (applyStream.status === "failed") {
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
    }
  }, [applyStream.status, queryClient]);

  const status: SessionStatus = deriveStatus(
    { ...analyzeTask, status: analyzeStatusLive, result: analyzeResult, activity_log: analyzeLog },
    applyTask ? { ...applyTask, status: applyStatusLive || applyTask.status, result: applyResult, activity_log: applyLog } : null
  );

  const filename = (analyzeTask.meta?.filename as string) || "Unknown file";
  const postTitle = (analyzeResult.post_title as string) || filename;
  const findings: Finding[] = (analyzeResult.findings as Finding[]) || [];
  const overallScore = analyzeResult.overall_score as number | null | undefined;
  const summary = analyzeResult.summary as string | undefined;
  const searchPerformance = (analyzeResult.search_performance as {
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  } | undefined) ?? null;

  const isStreaming = status === "analyzing" || status === "applying";
  const hasExpandableContent =
    status === "ready" ||
    status === "applied" ||
    status === "failed" ||
    status === "apply-failed" ||
    analyzeLog.length > 0 ||
    applyLog.length > 0;

  return (
    <Card className={expanded ? "border-primary/30" : ""}>
      <CardContent className="py-4 space-y-3">
        <button
          type="button"
          onClick={() => hasExpandableContent && setExpanded(!expanded)}
          className={`w-full text-left flex items-start gap-3 ${hasExpandableContent ? "cursor-pointer" : "cursor-default"}`}
          disabled={!hasExpandableContent}
        >
          <FileText className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-medium truncate">{postTitle}</p>
              <StatusBadge status={status} />
              {(analyzeStream.isConnected || applyStream.isConnected) && (
                <Badge variant="outline" className="text-[10px] gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />
                  Live
                </Badge>
              )}
            </div>
            <p className="text-[10px] text-muted-foreground font-mono truncate">{filename}</p>
            <div className="flex items-center gap-3 mt-1 text-[10px] text-muted-foreground">
              <span>{formatTime(analyzeTask.started_at)}</span>
              {findings.length > 0 && status !== "analyzing" && (
                <span>
                  {findings.length} finding{findings.length !== 1 ? "s" : ""}
                </span>
              )}
              {overallScore != null && status !== "analyzing" && (
                <span className={overallScore >= 70 ? "text-green-600" : overallScore >= 40 ? "text-amber-600" : "text-red-600"}>
                  Score: {overallScore}/100
                </span>
              )}
              {status === "applied" && applyResult?.changes_applied != null && (
                <span className="text-green-600">{applyResult.changes_applied as number} applied</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {status === "applied" && applyResult?.pr_url && (
              <a
                href={applyResult.pr_url as string}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
              >
                <Button size="sm" variant="outline">
                  <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                  PR
                </Button>
              </a>
            )}
            {hasExpandableContent && (
              <ChevronDown
                className={`h-4 w-4 text-muted-foreground transition-transform ${expanded ? "rotate-180" : ""}`}
              />
            )}
          </div>
        </button>

        {/* Live streaming log — always visible while running */}
        {isStreaming && (
          <div className="pl-8">
            <ActivityLog entries={status === "analyzing" ? analyzeLog : applyLog} compact />
          </div>
        )}

        {/* Expanded content — findings, logs, errors */}
        {expanded && !isStreaming && (
          <div className="pl-8 space-y-3">
            {status === "ready" && findings.length > 0 && (
              <FindingsPanel
                analyzeTaskId={analyzeTask.id}
                filename={filename}
                findings={findings}
                summary={summary}
                overallScore={overallScore}
                searchPerformance={searchPerformance}
              />
            )}

            {status === "applied" && (
              <div className="pt-3 border-t space-y-3">
                {summary && <p className="text-xs text-muted-foreground">{summary}</p>}
                {applyResult?.changes_applied != null && (
                  <p className="text-sm">
                    <span className="font-medium text-green-600">{applyResult.changes_applied as number}</span>{" "}
                    improvements applied to <span className="font-mono text-xs">{filename}</span>
                  </p>
                )}
              </div>
            )}

            {(status === "failed" || status === "apply-failed") && (
              <div className="pt-3 border-t">
                <p className="text-xs text-destructive">
                  {analyzeTask.error_message || applyTask?.error_message || "Task failed"}
                </p>
              </div>
            )}

            {(analyzeLog.length > 0 || applyLog.length > 0) && (
              <div className="pt-3 border-t space-y-2">
                {analyzeLog.length > 0 && (
                  <ActivityLog
                    entries={analyzeLog}
                    title="Analysis log"
                    compact
                    collapsible
                    defaultOpen={false}
                  />
                )}
                {applyLog.length > 0 && (
                  <ActivityLog
                    entries={applyLog}
                    title="Apply log"
                    compact
                    collapsible
                    defaultOpen={false}
                  />
                )}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
