import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { postsApi, type PostHistoryItem } from "@/lib/api";
import { NewAnalysisBar } from "./new-analysis-bar";
import { AnalysisSessionCard } from "./analysis-session-card";
import { Card, CardContent } from "@/components/ui/card";
import { Eye } from "lucide-react";

interface Props {
  canOperate: boolean;
  existingPosts: Array<{ filename: string; title: string }>;
}

const MAX_SESSIONS = 10;

export function ImproveTab({ canOperate, existingPosts }: Props) {
  const { data: history } = useQuery({
    queryKey: ["posts", "history"],
    queryFn: postsApi.history,
    refetchInterval: (query) => {
      const items = (query.state.data as PostHistoryItem[] | undefined) || [];
      const hasActive = items.some(
        (t) => (t.task_type === "improve_analyze" || t.task_type === "improve_apply") && (t.status === "running" || t.status === "pending")
      );
      return hasActive ? 4000 : false;
    },
  });

  const sessions = useMemo(() => {
    const items = history || [];
    const analyzeTasks = items.filter((t) => t.task_type === "improve_analyze");
    const applyTasks = items.filter((t) => t.task_type === "improve_apply");

    return analyzeTasks.slice(0, MAX_SESSIONS).map((analyze) => {
      // Prefer robust FK-like link via meta.analyze_task_id
      const linkedApply = applyTasks
        .filter((a) => {
          const linkedId = a.meta?.analyze_task_id;
          if (linkedId) return linkedId === analyze.id;
          // Fallback: match by filename AND started_at within reasonable window after analyze
          return (
            a.meta?.filename === analyze.meta?.filename &&
            new Date(a.started_at).getTime() >= new Date(analyze.started_at).getTime()
          );
        })
        .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())[0];
      return { analyze, apply: linkedApply || null };
    });
  }, [history]);

  return (
    <div className="space-y-4">
      <NewAnalysisBar existingPosts={existingPosts} canOperate={canOperate} />

      {sessions.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            <Eye className="h-8 w-8 mx-auto mb-3 text-muted-foreground/40" />
            <p className="text-sm">No analysis sessions yet.</p>
            <p className="text-xs mt-1">Select a post above and run your first analysis.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {sessions.map(({ analyze, apply }) => (
            <AnalysisSessionCard key={analyze.id} analyzeTask={analyze} applyTask={apply} />
          ))}
        </div>
      )}
    </div>
  );
}
