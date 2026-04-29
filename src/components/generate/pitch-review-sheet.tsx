import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postsApi, type Idea } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from "@/components/ui/sheet";
import { Loader2, Sparkles, Plus, X } from "lucide-react";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  idea: Idea | null;
}

export function PitchReviewSheet({ open, onOpenChange, idea }: Props) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(() => idea?.title || "");
  // Editable headings derived from the pitch's section_outline. The per-row
  // kind/intent metadata stays attached via index lookup into idea.section_outline
  // — kept on the pitch task result, not part of the editable state.
  const [sections, setSections] = useState<string[]>(
    () => (idea?.section_outline ?? []).map((s) => s.heading),
  );
  const [notes, setNotes] = useState("");

  const approve = useMutation({
    mutationFn: () => {
      if (!idea) throw new Error("No idea");
      return postsApi.generate.create({
        title,
        rationale: idea.rationale,
        sections,
        notes,
        pitch_task_id: idea.id,
      });
    },
    onSuccess: () => {
      toast.success("Generating full post...");
      queryClient.invalidateQueries({ queryKey: ["posts", "ideas"] });
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
      onOpenChange(false);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (!idea) return null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full data-[side=right]:sm:max-w-2xl data-[side=right]:lg:max-w-3xl data-[side=right]:xl:max-w-4xl flex flex-col gap-0 p-0">
        <SheetHeader className="px-6 pt-6 pb-4 border-b">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <SheetTitle className="text-base">Review & generate post</SheetTitle>
          </div>
          <SheetDescription className="text-xs">
            Edit the title, sections, or add notes, then approve to generate the full post.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
          <div className="space-y-1.5">
            <Label className="text-sm font-medium">Title</Label>
            <Textarea
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              rows={2}
              className="text-sm resize-none"
              onFocus={(e) => e.currentTarget.setSelectionRange(0, 0)}
            />
          </div>

          {idea.rationale && (
            <div className="rounded-lg border bg-muted/30 p-3 text-sm">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">
                Why this topic
              </p>
              <p>{idea.rationale}</p>
            </div>
          )}

          {idea.target_audience && (
            <div className="rounded-lg border bg-muted/30 p-3 text-sm">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">
                Target audience
              </p>
              <p>{idea.target_audience}</p>
            </div>
          )}

          {(idea.archetype || idea.hook || idea.promise) && (
            <div className="rounded-lg border bg-muted/30 p-3 space-y-3 text-sm">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Strategic blueprint
              </p>
              {idea.archetype && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Archetype</span>
                  <Badge variant="secondary" className="text-[10px] capitalize">
                    {idea.archetype.replace(/_/g, " ")}
                  </Badge>
                </div>
              )}
              {idea.hook && (
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Hook</p>
                  <p className="text-sm leading-relaxed">{idea.hook}</p>
                </div>
              )}
              {idea.promise && (
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Promise to the reader</p>
                  <p className="text-sm leading-relaxed">{idea.promise}</p>
                </div>
              )}
              {idea.product_tie_in?.angle && (
                <div className="border-t border-border pt-3">
                  <p className="text-xs text-muted-foreground mb-1">
                    Product moment
                    {typeof idea.product_tie_in.section_index === "number" && (
                      <> · section {idea.product_tie_in.section_index + 1}</>
                    )}
                  </p>
                  <p className="text-sm leading-relaxed">{idea.product_tie_in.angle}</p>
                </div>
              )}
            </div>
          )}

          {(idea.primary_keyword || idea.aeo_angle || idea.search_intent) && (
            <div className="rounded-lg border bg-primary/5 p-3 space-y-3 text-sm">
              <div className="flex items-center gap-2">
                <p className="text-xs font-medium text-primary uppercase tracking-wider">
                  SEO / AEO targets
                </p>
                <Badge variant="outline" className="text-[9px] px-1 py-0 h-4">
                  pitch-driven
                </Badge>
              </div>
              {idea.primary_keyword && (
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Primary keyword</p>
                  <Badge variant="default" className="text-xs font-mono">{idea.primary_keyword}</Badge>
                </div>
              )}
              {idea.secondary_keywords && idea.secondary_keywords.length > 0 && (
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Secondary keywords</p>
                  <div className="flex flex-wrap gap-1">
                    {idea.secondary_keywords.map((kw) => (
                      <Badge key={kw} variant="secondary" className="text-[10px]">{kw}</Badge>
                    ))}
                  </div>
                </div>
              )}
              {idea.long_tail_variants && idea.long_tail_variants.length > 0 && (
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Long-tail variants</p>
                  <div className="flex flex-wrap gap-1">
                    {idea.long_tail_variants.map((kw) => (
                      <Badge key={kw} variant="outline" className="text-[10px]">{kw}</Badge>
                    ))}
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                {idea.search_intent && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Search intent</p>
                    <Badge variant="secondary" className="text-[10px] capitalize">
                      {idea.search_intent}
                    </Badge>
                  </div>
                )}
                {idea.serp_feature_target && idea.serp_feature_target !== "none" && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">SERP feature</p>
                    <Badge variant="secondary" className="text-[10px]">
                      {idea.serp_feature_target.replace(/_/g, " ")}
                    </Badge>
                  </div>
                )}
              </div>
              {idea.aeo_angle && (
                <div className="border-t border-border pt-3">
                  <p className="text-xs text-muted-foreground mb-1">AEO citation angle</p>
                  <p className="text-sm leading-relaxed">{idea.aeo_angle}</p>
                </div>
              )}
            </div>
          )}

          {idea.research_targets && idea.research_targets.length > 0 && (
            <div className="rounded-lg border bg-muted/30 p-3 space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Research targets
                </p>
                <Badge variant="outline" className="text-[9px] px-1 py-0 h-4">
                  the writer will fetch these before composing
                </Badge>
              </div>
              <ul className="text-sm space-y-1 list-disc pl-5 leading-relaxed">
                {idea.research_targets.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-2">
            <Label className="text-sm font-medium">Sections / Outline</Label>
            <p className="text-xs text-muted-foreground">
              Each section's shape (prose, table, checklist, etc.) is set by the pitch agent and shown as a badge.
            </p>
            {sections.map((section, i) => {
              const spec = idea.section_outline?.[i];
              return (
                <div key={i} className="space-y-1">
                  <div className="flex gap-2 items-center">
                    <span className="text-xs text-muted-foreground w-5 text-right shrink-0">{i + 1}.</span>
                    <Input
                      value={section}
                      onChange={(e) => {
                        const updated = [...sections];
                        updated[i] = e.target.value;
                        setSections(updated);
                      }}
                      className="text-sm"
                    />
                    {spec?.kind && (
                      <Badge variant="outline" className="text-[10px] shrink-0">
                        {spec.kind}
                      </Badge>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 text-muted-foreground"
                      onClick={() => setSections(sections.filter((_, idx) => idx !== i))}
                      aria-label="Remove section"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  {spec?.intent && (
                    <p className="text-[11px] text-muted-foreground pl-7 leading-snug">{spec.intent}</p>
                  )}
                </div>
              );
            })}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSections([...sections, ""])}
              className="text-xs"
            >
              <Plus className="h-3 w-3 mr-1" /> Add section
            </Button>
          </div>

          <div className="space-y-1.5">
            <Label className="text-sm font-medium">Additional notes (optional)</Label>
            <Textarea
              placeholder="Any specific instructions for generation..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="text-sm"
            />
          </div>

        </div>

        <SheetFooter className="px-6 py-4 border-t">
          <Button
            onClick={() => approve.mutate()}
            disabled={approve.isPending || !title.trim()}
            className="w-full sm:w-auto"
          >
            {approve.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
            Approve & Generate
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
