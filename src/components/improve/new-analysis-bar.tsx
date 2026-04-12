import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { postsApi } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Eye, FileText, Loader2, ChevronsUpDown } from "lucide-react";
import { toast } from "sonner";

interface Props {
  existingPosts: Array<{ filename: string; title: string }>;
  canOperate: boolean;
}

export function NewAnalysisBar({ existingPosts, canOperate }: Props) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const startAnalysis = useMutation({
    mutationFn: (filename: string) => postsApi.improve.analyze(filename),
    onSuccess: () => {
      toast.success("Analysis started");
      setSelected(null);
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const selectedPost = selected ? existingPosts.find((p) => p.filename === selected) : null;

  if (!canOperate) {
    return (
      <Card>
        <CardContent className="py-6 text-center text-sm text-muted-foreground">
          Connect GitHub and verify repository analysis to get started.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="py-4">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
              render={
                <Button
                  variant="outline"
                  aria-expanded={open}
                  className="flex-1 justify-between font-normal"
                  disabled={existingPosts.length === 0}
                />
              }
            >
              <span className="flex items-center gap-2 min-w-0">
                <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                <span className="truncate">
                  {selectedPost ? selectedPost.title : existingPosts.length === 0 ? "No posts found — run repo analysis" : "Select a post to analyze..."}
                </span>
              </span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </PopoverTrigger>
            <PopoverContent className="p-0 w-[--radix-popover-trigger-width]" align="start">
              <Command>
                <CommandInput placeholder="Search posts..." />
                <CommandList>
                  <CommandEmpty>No posts found.</CommandEmpty>
                  <CommandGroup>
                    {existingPosts.map((post) => (
                      <CommandItem
                        key={post.filename}
                        value={`${post.title} ${post.filename}`}
                        onSelect={() => {
                          setSelected(post.filename);
                          setOpen(false);
                        }}
                      >
                        <div className="flex flex-col min-w-0">
                          <span className="truncate text-sm">{post.title}</span>
                          <span className="truncate text-[10px] text-muted-foreground font-mono">{post.filename}</span>
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>

          <Button
            onClick={() => selected && startAnalysis.mutate(selected)}
            disabled={!selected || startAnalysis.isPending}
            className="sm:w-auto"
          >
            {startAnalysis.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Eye className="mr-2 h-4 w-4" />}
            Analyze
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
