import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { type PostHistoryItem } from "@/lib/api";
import { useTaskStream } from "@/hooks/use-task-stream";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ActivityLog } from "@/components/activity-log";
import { Loader2, Sparkles, XCircle } from "lucide-react";

interface Props {
  pitchTask: PostHistoryItem;
}

export function PitchSessionCard({ pitchTask }: Props) {
  const queryClient = useQueryClient();
  const active = pitchTask.status === "running" || pitchTask.status === "pending";
  const stream = useTaskStream(active ? pitchTask.id : null);

  const status = stream.status || pitchTask.status;
  const log = stream.activityLog.length > 0 ? stream.activityLog : pitchTask.activity_log || [];

  useEffect(() => {
    if (stream.status === "completed") {
      queryClient.invalidateQueries({ queryKey: ["posts", "ideas"] });
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
    } else if (stream.status === "failed") {
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
    }
  }, [stream.status, queryClient]);

  // Once complete, this card disappears — idea card takes over via the list.
  // Only render while running/pending/failed.
  if (status === "completed") return null;

  return (
    <Card className="border-primary/30">
      <CardContent className="py-4 space-y-3">
        <div className="flex items-center gap-3">
          {status === "failed" ? (
            <XCircle className="h-5 w-5 text-destructive shrink-0" />
          ) : (
            <Loader2 className="h-5 w-5 animate-spin text-primary shrink-0" />
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              <p className="text-sm font-medium">
                {status === "failed" ? "Idea generation failed" : "Generating new blog post idea..."}
              </p>
              {stream.isConnected && (
                <Badge variant="outline" className="text-[10px] gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />
                  Live
                </Badge>
              )}
            </div>
            {status === "failed" && pitchTask.error_message && (
              <p className="text-xs text-destructive mt-1">{pitchTask.error_message}</p>
            )}
          </div>
        </div>
        {log.length > 0 && <ActivityLog entries={log} compact />}
      </CardContent>
    </Card>
  );
}
