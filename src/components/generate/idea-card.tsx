import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postsApi, type Idea } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ActivityLog } from "@/components/activity-log";
import { GenerationRow } from "./generation-row";
import { Sparkles, ArrowRight, Trash2 } from "lucide-react";
import { toast } from "sonner";

interface Props {
  idea: Idea;
  onReview: (idea: Idea) => void;
}

export function IdeaCard({ idea, onReview }: Props) {
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);

  const deleteIdea = useMutation({
    mutationFn: () => postsApi.ideas.delete(idea.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["posts", "ideas"] });
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
      toast.success("Idea and PRs deleted");
    },
  });

  const hasActiveGeneration = idea.generations.some(
    (g) => g.status === "running" || g.status === "pending"
  );

  return (
    <Card className={expanded || hasActiveGeneration ? "border-primary/30" : ""}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <button className="flex-1 min-w-0 text-left" onClick={() => setExpanded(!expanded)}>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary shrink-0" />
              <CardTitle className="text-sm">{idea.title}</CardTitle>
              <ArrowRight className={`h-3 w-3 text-muted-foreground transition-transform ${expanded ? "rotate-90" : ""}`} />
            </div>
            {!expanded && idea.rationale && (
              <CardDescription className="mt-1 line-clamp-2">{idea.rationale}</CardDescription>
            )}
          </button>
          <div className="flex gap-1 shrink-0">
            <Button size="sm" variant="outline" onClick={() => onReview(idea)}>
              <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              Generate
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive/60 hover:text-destructive"
              onClick={() => deleteIdea.mutate()}
              aria-label="Delete idea"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <div className="flex items-center gap-2 mt-2 flex-wrap">
          {idea.archetype && (
            <Badge variant="secondary" className="text-[10px] capitalize">
              {idea.archetype.replace(/_/g, " ")}
            </Badge>
          )}
          {idea.primary_keyword && (
            <Badge variant="outline" className="text-[10px] font-mono">
              {idea.primary_keyword}
            </Badge>
          )}
          {idea.generations.length > 0 && (
            <Badge variant="secondary" className="text-[10px]">
              {idea.generations.length} generation{idea.generations.length !== 1 ? "s" : ""}
            </Badge>
          )}
          {idea.created_at && (
            <span className="text-[10px] text-muted-foreground ml-auto">
              {new Date(idea.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
            </span>
          )}
        </div>
      </CardHeader>

      {expanded && (
        <CardContent className="pt-0 space-y-3">
          <div className="border-t pt-3 space-y-3">
            {idea.rationale && (
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Why this topic</p>
                <p>{idea.rationale}</p>
              </div>
            )}
            {idea.target_audience && (
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Target audience</p>
                <p>{idea.target_audience}</p>
              </div>
            )}
            {idea.section_outline && idea.section_outline.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Outline</p>
                {idea.section_outline.map((s, i) => (
                  <div key={i} className="flex gap-2 text-sm items-start">
                    <span className="text-xs text-muted-foreground w-5 text-right shrink-0 mt-0.5">{i + 1}.</span>
                    <span className="flex-1">{s.heading}</span>
                    {s.kind && (
                      <Badge variant="outline" className="text-[10px] shrink-0 mt-0.5">
                        {s.kind}
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
            )}

            {idea.activity_log && idea.activity_log.length > 0 && (
              <ActivityLog
                entries={idea.activity_log}
                title="Pitch activity log"
                compact
                collapsible
                defaultOpen={false}
              />
            )}
          </div>
        </CardContent>
      )}

      {idea.generations.length > 0 && (
        <CardContent className="pt-0">
          <div className="border-t pt-3 space-y-2">
            <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
              Generated Posts ({idea.generations.length})
            </p>
            {idea.generations
              .filter((g) => g.status !== "dismissed")
              .map((g) => (
                <GenerationRow key={g.id} generation={g} />
              ))}
          </div>
        </CardContent>
      )}
    </Card>
  );
}

