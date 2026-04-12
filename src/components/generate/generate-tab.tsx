import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { postsApi, type Idea, type PostHistoryItem } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { PitchSessionCard } from "./pitch-session-card";
import { IdeaCard } from "./idea-card";
import { PitchReviewSheet } from "./pitch-review-sheet";
import { Sparkles, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface Props {
  canOperate: boolean;
}

export function GenerateTab({ canOperate }: Props) {
  const queryClient = useQueryClient();
  const [reviewingIdea, setReviewingIdea] = useState<Idea | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const { data: ideas } = useQuery({
    queryKey: ["posts", "ideas"],
    queryFn: postsApi.ideas.list,
    enabled: canOperate,
    refetchInterval: (query) => {
      const items = (query.state.data as Idea[] | undefined) || [];
      const hasActiveGen = items.some((i) => i.generations.some((g) => g.status === "running" || g.status === "pending"));
      return hasActiveGen ? 4000 : false;
    },
  });

  const { data: history } = useQuery({
    queryKey: ["posts", "history"],
    queryFn: postsApi.history,
    refetchInterval: (query) => {
      const items = (query.state.data as PostHistoryItem[] | undefined) || [];
      const hasActivePitch = items.some((t) => t.task_type === "generate_pitch" && (t.status === "running" || t.status === "pending"));
      return hasActivePitch ? 3000 : false;
    },
  });

  const activePitches = useMemo(() => {
    return (history || []).filter(
      (t) =>
        t.task_type === "generate_pitch" &&
        (t.status === "running" || t.status === "pending" || t.status === "failed")
    );
  }, [history]);

  const startPitch = useMutation({
    mutationFn: postsApi.generate.pitch,
    onSuccess: () => {
      toast.success("Generating new idea...");
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const handleReview = (idea: Idea) => {
    setReviewingIdea(idea);
    setSheetOpen(true);
  };

  const activeIdeas = (ideas || []).filter((i) => i.status === "active");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {activeIdeas.length > 0 ? `${activeIdeas.length} idea${activeIdeas.length !== 1 ? "s" : ""}` : "No ideas yet"}
        </p>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button onClick={() => startPitch.mutate()} disabled={!canOperate || startPitch.isPending} />
              }
            >
              {startPitch.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
              Generate New Idea
            </TooltipTrigger>
            {!canOperate && (
              <TooltipContent>
                <p>Verify the repository analysis first</p>
              </TooltipContent>
            )}
          </Tooltip>
        </TooltipProvider>
      </div>

      {activePitches.map((pitch) => (
        <PitchSessionCard key={pitch.id} pitchTask={pitch} />
      ))}

      {activeIdeas.length === 0 && activePitches.length === 0 && !startPitch.isPending ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            <Sparkles className="h-8 w-8 mx-auto mb-3 text-muted-foreground/50" />
            <p className="text-sm">No blog post ideas yet.</p>
            <p className="text-xs mt-1">Generate your first idea to get started.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {activeIdeas.map((idea) => (
            <IdeaCard key={idea.id} idea={idea} onReview={handleReview} />
          ))}
        </div>
      )}

      <PitchReviewSheet
        key={reviewingIdea?.id ?? "none"}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        idea={reviewingIdea}
      />
    </div>
  );
}
