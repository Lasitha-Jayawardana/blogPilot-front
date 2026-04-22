import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postsApi, type IdeaGeneration } from "@/lib/api";
import { useTaskStream } from "@/hooks/use-task-stream";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ActivityLog } from "@/components/activity-log";
import { PostChat } from "@/components/generate/post-chat";
import { CheckCircle2, XCircle, Loader2, ExternalLink, MessageSquare } from "lucide-react";
import { toast } from "sonner";

interface Props {
  generation: IdeaGeneration;
}

function formatTime(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function GenerationRow({ generation }: Props) {
  const queryClient = useQueryClient();
  const [showChat, setShowChat] = useState(false);

  const active = generation.status === "running" || generation.status === "pending";
  const stream = useTaskStream(active ? generation.id : null);

  useEffect(() => {
    if (stream.status === "completed" || stream.status === "failed") {
      queryClient.invalidateQueries({ queryKey: ["posts", "ideas"] });
    }
  }, [stream.status, queryClient]);

  const closePr = useMutation({
    mutationFn: () => postsApi.generations.closePr(generation.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["posts", "ideas"] });
      toast.success("PR closed");
    },
  });

  const deleteGen = useMutation({
    mutationFn: () => postsApi.generations.delete(generation.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["posts", "ideas"] });
      toast.success("Generation deleted");
    },
  });

  const status = stream.status || generation.status;
  const log = stream.activityLog.length > 0 ? stream.activityLog : generation.activity_log || [];

  const statusLabel =
    generation.pr_closed
      ? "PR closed"
      : status === "dismissed"
      ? "Dismissed"
      : status === "failed"
      ? "Failed"
      : status === "completed"
      ? "PR open"
      : status === "running" || status === "pending"
      ? "Generating..."
      : status;

  return (
    <div className="rounded-lg border bg-muted/30 overflow-hidden space-y-2 p-2">
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {status === "completed" && generation.pr_url && !generation.pr_closed ? (
            <CheckCircle2 className="h-4 w-4 text-green-600 shrink-0" />
          ) : generation.pr_closed || status === "dismissed" ? (
            <XCircle className="h-4 w-4 text-muted-foreground shrink-0" />
          ) : status === "failed" ? (
            <XCircle className="h-4 w-4 text-destructive shrink-0" />
          ) : active ? (
            <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
          ) : (
            <XCircle className="h-4 w-4 text-muted-foreground shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium truncate">{generation.generated_title || "Blog Post"}</p>
            <p className="text-[10px] text-muted-foreground flex items-center gap-1.5">
              <span>{statusLabel}</span>
              {generation.created_at && <span>· {formatTime(generation.created_at)}</span>}
              {stream.isConnected && (
                <Badge variant="outline" className="text-[9px] gap-1 py-0 px-1">
                  <span className="h-1 w-1 rounded-full bg-green-500 animate-pulse" />
                  Live
                </Badge>
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {status === "completed" && generation.pr_url && !generation.pr_closed && (
            <>
              <Button
                size="sm"
                variant={showChat ? "secondary" : "ghost"}
                className="h-7 text-xs"
                onClick={() => setShowChat(!showChat)}
              >
                <MessageSquare className="h-3 w-3 mr-1" />
                Chat
              </Button>
              <a href={generation.pr_url} target="_blank" rel="noopener noreferrer">
                <Button size="sm" variant="ghost" className="h-7 text-xs">
                  <ExternalLink className="h-3 w-3 mr-1" />
                  PR
                </Button>
              </a>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs text-muted-foreground"
                onClick={() => closePr.mutate()}
              >
                Close PR
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs text-destructive/60 hover:text-destructive"
            onClick={() => deleteGen.mutate()}
          >
            Delete
          </Button>
        </div>
      </div>

      {status === "failed" && generation.error_message && (
        <p className="text-[10px] text-destructive px-1">{generation.error_message}</p>
      )}

      {log.length > 0 && (
        <ActivityLog
          entries={log}
          title="Generation log"
          compact
          collapsible
          defaultOpen={active}
        />
      )}

      {showChat && (
        <div className="h-[400px]">
          <PostChat
            generationTaskId={generation.id}
            postTitle={generation.generated_title || "Blog Post"}
            onClose={() => setShowChat(false)}
          />
        </div>
      )}
    </div>
  );
}
