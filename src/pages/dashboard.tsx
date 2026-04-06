import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { githubApi, searchConsoleApi, postsApi, taskApi, type ActivityLogEntry, type GitHubConnection, type Finding } from "@/lib/api";
import { useTaskStream } from "@/hooks/use-task-stream";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "sonner";
import {
  GitBranch,
  BarChart3,
  Sparkles,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Loader2,
  FolderGit2,
  Unplug,
  ArrowRight,
  Terminal,
  AlertTriangle,
  Wrench,
  Info,
  FileText,
  Eye,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";


export function DashboardPage() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("github") === "connected") {
      toast.success("GitHub connected successfully");
      queryClient.invalidateQueries({ queryKey: ["github", "status"] });
      window.history.replaceState({}, "", "/dashboard");
    } else if (params.get("github") === "error") {
      toast.error("Failed to connect GitHub");
      window.history.replaceState({}, "", "/dashboard");
    }
    if (params.get("google") === "connected") {
      toast.success("Search Console connected successfully");
      queryClient.invalidateQueries({ queryKey: ["search-console", "status"] });
      window.history.replaceState({}, "", "/dashboard");
    } else if (params.get("google") === "error") {
      toast.error("Failed to connect Google Analytics");
      window.history.replaceState({}, "", "/dashboard");
    }
  }, [queryClient]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground mt-1">
          Connect your services and generate AI-powered blog posts
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <GitHubCard />
        <SearchConsoleCard />
      </div>

      <RepoAnalysisSection />
      <Separator />
      <PostsSection />
      <Separator />
      <HistorySection />
    </div>
  );
}

function RepoSettings({ status }: { status: GitHubConnection }) {
  const queryClient = useQueryClient();

  const { data: branches, isLoading: branchesLoading } = useQuery({
    queryKey: ["github", "branches"],
    queryFn: githubApi.branches,
    enabled: !!status.repo_full_name,
  });

  const updateSettings = useMutation({
    mutationFn: githubApi.updateSettings,
    onMutate: async (data) => {
      // Optimistic update — immediately reflect the change in UI
      await queryClient.cancelQueries({ queryKey: ["github", "status"] });
      const previous = queryClient.getQueryData<GitHubConnection>(["github", "status"]);
      if (previous) {
        queryClient.setQueryData(["github", "status"], {
          ...previous,
          repo_default_branch: data.branch ?? previous.repo_default_branch,
          content_directory: data.content_directory ?? previous.content_directory,
          analysis_verified: false,
        });
      }
      return { previous };
    },
    onError: (_err, _data, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["github", "status"], context.previous);
      }
      toast.error("Failed to update settings");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["github", "status"] });
      toast.success("Settings updated");
    },
  });

  return (
    <div className="space-y-3 rounded-lg border p-3 text-sm">
      {/* Repo name */}
      <div className="flex items-center gap-2">
        <FolderGit2 className="h-4 w-4 text-muted-foreground shrink-0" />
        <span className="font-medium">{status.repo_full_name}</span>
        {status.detected_ssg && (
          <Badge variant="outline" className="text-xs ml-auto">{status.detected_ssg}</Badge>
        )}
      </div>

      {/* Branch selector */}
      <div className="flex items-center gap-3">
        <Label className="text-xs text-muted-foreground w-16 shrink-0">Branch</Label>
        {branchesLoading ? (
          <Skeleton className="h-8 w-40" />
        ) : (
          <select
            value={status.repo_default_branch || ""}
            onChange={(e) => updateSettings.mutate({ branch: e.target.value })}
            className="h-8 rounded-md border bg-background px-2 text-xs w-full max-w-[200px] cursor-pointer hover:border-primary/50 transition-colors"
          >
            {branches?.map((b) => (
              <option key={b.name} value={b.name}>
                {b.name}{b.protected ? " (protected)" : ""}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Content directory */}
      <div className="flex items-center gap-3">
        <Label className="text-xs text-muted-foreground w-16 shrink-0">Content</Label>
        <Input
          defaultValue={status.content_directory || ""}
          onBlur={(e) => {
            const val = e.target.value.trim();
            if (val !== status.content_directory) {
              updateSettings.mutate({ content_directory: val });
            }
          }}
          placeholder="e.g. content/posts"
          className="h-8 text-xs font-mono max-w-[200px]"
        />
      </div>
    </div>
  );
}

function GitHubCard() {
  const queryClient = useQueryClient();
  const [showRepoDialog, setShowRepoDialog] = useState(false);
  const [repoSearch, setRepoSearch] = useState("");
  const [selectedOrg, setSelectedOrg] = useState<string | null>(null);

  const { data: status, isLoading } = useQuery({
    queryKey: ["github", "status"],
    queryFn: githubApi.status,
  });

  const { data: repos, isLoading: reposLoading } = useQuery({
    queryKey: ["github", "repos"],
    queryFn: githubApi.repos,
    enabled: showRepoDialog && !!status?.connected,
  });

  const selectRepo = useMutation({
    mutationFn: githubApi.selectRepo,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["github", "status"] });
      setShowRepoDialog(false);
      toast.success("Repository selected — running analysis...");
    },
  });

  const disconnect = useMutation({
    mutationFn: githubApi.disconnect,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["github", "status"] });
      toast.success("GitHub disconnected");
    },
  });

  const handleConnect = async () => {
    const data = await githubApi.connect();
    window.location.href = data.url;
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-48" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <GitBranch className="h-5 w-5" />
              <CardTitle className="text-lg">GitHub</CardTitle>
            </div>
            <Badge variant={status?.connected ? "default" : "secondary"}>
              {status?.connected ? "Connected" : "Not connected"}
            </Badge>
          </div>
          <CardDescription>
            Connect your GitHub account to push generated posts
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {status?.connected ? (
            <>
              {status.repo_full_name ? (
                <RepoSettings status={status} />
              ) : (
                <Alert>
                  <AlertDescription>
                    No repository selected.{" "}
                    <button
                      onClick={() => setShowRepoDialog(true)}
                      className="underline font-medium cursor-pointer hover:text-primary transition-colors"
                    >
                      Select a repo
                    </button>
                  </AlertDescription>
                </Alert>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowRepoDialog(true)}
                >
                  {status.repo_full_name ? "Change repo" : "Select repo"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleConnect}
                >
                  Re-authorize
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => disconnect.mutate()}
                  disabled={disconnect.isPending}
                >
                  <Unplug className="mr-1.5 h-3.5 w-3.5" />
                  Disconnect
                </Button>
              </div>
            </>
          ) : (
            <Button onClick={handleConnect} className="w-full">
              <GitBranch className="mr-2 h-4 w-4" />
              Connect GitHub
            </Button>
          )}
        </CardContent>
      </Card>

      <Dialog open={showRepoDialog} onOpenChange={(open) => {
        setShowRepoDialog(open);
        if (!open) { setRepoSearch(""); setSelectedOrg(null); }
      }}>
        <DialogContent className="max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Select a repository</DialogTitle>
            <DialogDescription>
              Choose the blog repository where posts will be created
            </DialogDescription>
          </DialogHeader>

          {reposLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : (() => {
            const orgs = Array.from(new Set(repos?.map((r) => r.full_name.split("/")[0]) ?? [])).sort();
            const filtered = repos?.filter((r) => {
              const matchOrg = !selectedOrg || r.full_name.startsWith(selectedOrg + "/");
              const matchSearch = !repoSearch || r.full_name.toLowerCase().includes(repoSearch.toLowerCase())
                || (r.description?.toLowerCase().includes(repoSearch.toLowerCase()));
              return matchOrg && matchSearch;
            });

            return (
              <>
                {/* Org filter tabs */}
                {orgs.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      onClick={() => setSelectedOrg(null)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer transition-all duration-150 active:scale-95 ${
                        !selectedOrg ? "bg-primary text-primary-foreground border-primary" : "hover:bg-accent"
                      }`}
                    >
                      All ({repos?.length ?? 0})
                    </button>
                    {orgs.map((org) => {
                      const count = repos?.filter((r) => r.full_name.startsWith(org + "/")).length ?? 0;
                      return (
                        <button
                          key={org}
                          onClick={() => setSelectedOrg(selectedOrg === org ? null : org)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer transition-all duration-150 active:scale-95 ${
                            selectedOrg === org ? "bg-primary text-primary-foreground border-primary" : "hover:bg-accent"
                          }`}
                        >
                          {org} ({count})
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Search */}
                <Input
                  placeholder="Search repositories..."
                  value={repoSearch}
                  onChange={(e) => setRepoSearch(e.target.value)}
                  className="h-9"
                />

                {/* Repo list */}
                <div className="space-y-1.5 overflow-y-auto max-h-[50vh] pr-1">
                  {filtered?.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-6">
                      No repositories found
                    </p>
                  ) : (
                    filtered?.map((repo) => (
                      <button
                        key={repo.full_name}
                        onClick={() => selectRepo.mutate(repo.full_name)}
                        disabled={selectRepo.isPending}
                        className="flex w-full items-center justify-between rounded-lg border p-3 text-left cursor-pointer hover:bg-accent hover:border-accent-foreground/20 active:scale-[0.99] transition-all duration-150"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-sm truncate">{repo.full_name}</p>
                          {repo.description && (
                            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                              {repo.description}
                            </p>
                          )}
                        </div>
                        <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0 ml-2" />
                      </button>
                    ))
                  )}
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
    </>
  );
}

function SearchConsoleCard() {
  const queryClient = useQueryClient();
  const [showSiteDialog, setShowSiteDialog] = useState(false);

  const { data: status, isLoading } = useQuery({
    queryKey: ["search-console", "status"],
    queryFn: searchConsoleApi.status,
  });

  const { data: sites, isLoading: sitesLoading } = useQuery({
    queryKey: ["search-console", "sites"],
    queryFn: searchConsoleApi.sites,
    enabled: showSiteDialog && !!status?.connected,
  });

  const selectSite = useMutation({
    mutationFn: ({ url, name }: { url: string; name: string }) =>
      searchConsoleApi.selectSite(url, name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["search-console", "status"] });
      setShowSiteDialog(false);
      toast.success("Search Console site connected");
    },
  });

  const disconnect = useMutation({
    mutationFn: searchConsoleApi.disconnect,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["search-console", "status"] });
      toast.success("Search Console disconnected");
    },
  });

  const handleConnect = async () => {
    const data = await searchConsoleApi.connect();
    window.location.href = data.url;
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-48" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              <CardTitle className="text-lg">Search Console</CardTitle>
            </div>
            <Badge variant={status?.connected ? "default" : "secondary"}>
              {status?.connected ? "Connected" : "Not connected"}
            </Badge>
          </div>
          <CardDescription>
            Connect Google Search Console for SEO insights and content strategy
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {status?.connected ? (
            <>
              {status.site_url ? (
                <div className="rounded-lg border p-3 text-sm">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">{status.site_name || status.site_url}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 font-mono">
                    {status.site_url}
                  </p>
                </div>
              ) : (
                <Alert>
                  <AlertDescription>
                    No site selected.{" "}
                    <button onClick={() => setShowSiteDialog(true)} className="underline font-medium cursor-pointer hover:text-primary transition-colors">
                      Select a site
                    </button>
                  </AlertDescription>
                </Alert>
              )}
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setShowSiteDialog(true)}>
                  {status.site_url ? "Change site" : "Select site"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>
                  <Unplug className="mr-1.5 h-3.5 w-3.5" />
                  Disconnect
                </Button>
              </div>
            </>
          ) : (
            <Button onClick={handleConnect} className="w-full">
              <BarChart3 className="mr-2 h-4 w-4" />
              Connect Search Console
            </Button>
          )}
        </CardContent>
      </Card>

      <Dialog open={showSiteDialog} onOpenChange={setShowSiteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Select a Search Console site</DialogTitle>
            <DialogDescription>Choose the site that matches your blog</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {sitesLoading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))
            ) : (
              sites?.map((site) => (
                <button
                  key={site.site_url}
                  onClick={() => selectSite.mutate({ url: site.site_url, name: site.site_url })}
                  disabled={selectSite.isPending}
                  className="flex w-full items-center justify-between rounded-lg border p-3 text-left cursor-pointer hover:bg-accent hover:border-accent-foreground/20 active:scale-[0.99] transition-all duration-150"
                >
                  <div>
                    <p className="font-medium text-sm font-mono">{site.site_url}</p>
                    <p className="text-xs text-muted-foreground">{site.permission_level}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                </button>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function RepoAnalysisSection() {
  const queryClient = useQueryClient();
  const [instructions, setInstructions] = useState("");
  const [showInstructions, setShowInstructions] = useState(false);
  const [analysisTaskId, setAnalysisTaskId] = useState<number | null>(null);

  const { data: status } = useQuery({
    queryKey: ["github", "status"],
    queryFn: githubApi.status,
  });

  // Check for active analysis task on mount
  const { data: activeAnalysis } = useQuery({
    queryKey: ["tasks", "active", "repo_analysis"],
    queryFn: () => taskApi.active("repo_analysis"),
    enabled: !!status?.connected && !!status?.repo_full_name,
  });

  useEffect(() => {
    if (activeAnalysis && !analysisTaskId) {
      setAnalysisTaskId(activeAnalysis.id);
    }
  }, [activeAnalysis, analysisTaskId]);

  // SSE stream for analysis task
  const analysisStream = useTaskStream(analysisTaskId);

  useEffect(() => {
    if (analysisStream.status === "completed") {
      queryClient.invalidateQueries({ queryKey: ["github", "status"] });
      queryClient.invalidateQueries({ queryKey: ["tasks", "active", "repo_analysis"] });
      toast.success("Repository analysis complete");
      setAnalysisTaskId(null);
    } else if (analysisStream.status === "failed") {
      toast.error(analysisStream.errorMessage || "Analysis failed");
      setAnalysisTaskId(null);
    }
  }, [analysisStream.status, analysisStream.errorMessage, queryClient]);

  const analyzeMutation = useMutation({
    mutationFn: githubApi.analyze,
    onSuccess: (data: { task_id: number }) => {
      setAnalysisTaskId(data.task_id);
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const verifyMutation = useMutation({
    mutationFn: ({ verified, userInstructions }: { verified: boolean; userInstructions?: string | null }) =>
      githubApi.verifyAnalysis(verified, userInstructions),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["github", "status"] });
      toast.success("Analysis confirmed — you can now generate blog posts");
    },
  });

  // Don't show if no repo selected
  if (!status?.connected || !status?.repo_full_name) return null;

  const isAnalyzing = analysisTaskId && analysisStream.status === "running";
  const analysis = status.repo_analysis;
  const isVerified = status.analysis_verified;

  // Show analysis in progress or "Run Analysis" button
  if (!analysis || isAnalyzing) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Eye className="h-5 w-5" />
            <CardTitle className="text-lg">Repository Analysis</CardTitle>
            {isAnalyzing && analysisStream.isConnected && (
              <Badge variant="outline" className="text-xs gap-1 ml-auto">
                <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />
                Live
              </Badge>
            )}
          </div>
          <CardDescription>
            {isAnalyzing ? "Analyzing your repository..." : "Before generating posts, BlogPilot needs to analyze how your blog works"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isAnalyzing ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                <span className="text-sm font-medium">{analysisStream.currentStep === "analyzing" ? "Claude Agent is reading your repository..." : "Connecting..."}</span>
              </div>
              <ActivityLog entries={analysisStream.activityLog} />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4 py-4">
              <p className="text-sm text-muted-foreground text-center max-w-md">
                The AI agent will read your repository to understand your blog's technology, content structure,
                frontmatter format, writing style, and deployment setup.
              </p>
              <Button
                onClick={() => analyzeMutation.mutate()}
                disabled={analyzeMutation.isPending}
              >
                {analyzeMutation.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Eye className="mr-2 h-4 w-4" />
              )}
              {analyzeMutation.isPending ? "Starting analysis..." : "Analyze Repository"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  // Show analysis results
  return (
    <Card className={isVerified ? "border-green-200" : "border-amber-200"}>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Eye className="h-5 w-5" />
            <CardTitle className="text-lg">Repository Analysis</CardTitle>
          </div>
          {isVerified ? (
            <Badge variant="default" className="bg-green-600">
              <ShieldCheck className="mr-1 h-3 w-3" />
              Verified
            </Badge>
          ) : (
            <Badge variant="secondary" className="bg-amber-100 text-amber-800 border-amber-300">
              Needs verification
            </Badge>
          )}
        </div>
        <CardDescription className="line-clamp-3">{analysis.summary}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Product context */}
        {analysis.product && (
          <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 space-y-1">
            <p className="text-xs font-medium text-primary uppercase tracking-wider">Product</p>
            <p className="text-sm font-semibold">{analysis.product.name}</p>
            <p className="text-sm text-muted-foreground">{analysis.product.description}</p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {analysis.product.key_features?.map((f) => (
                <Badge key={f} variant="outline" className="text-xs">{f}</Badge>
              ))}
            </div>
          </div>
        )}

        {/* Key findings grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-lg border p-3 space-y-1">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Technology</p>
            <p className="text-sm font-medium">{analysis.ssg}{analysis.ssg_version ? ` (${analysis.ssg_version})` : ""}</p>
          </div>
          <div className="rounded-lg border p-3 space-y-1">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Content Directory</p>
            <p className="text-sm font-medium font-mono">{analysis.content_directory || "Not detected"}</p>
          </div>
          <div className="rounded-lg border p-3 space-y-1">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">File Naming</p>
            <p className="text-sm font-medium font-mono">{analysis.file_naming || "Not detected"}</p>
          </div>
          <div className="rounded-lg border p-3 space-y-1">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">CI/CD</p>
            <p className="text-sm font-medium">{analysis.ci_cd || "Not detected"}</p>
          </div>
        </div>

        {/* Frontmatter fields */}
        {analysis.frontmatter?.required_fields && (
          <div className="rounded-lg border p-3 space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Frontmatter Fields</p>
            <div className="flex flex-wrap gap-1.5">
              {analysis.frontmatter.required_fields.map((field: string) => (
                <Badge key={field} variant="default" className="text-xs">{field}</Badge>
              ))}
            </div>
            {analysis.frontmatter.field_details && (
              <div className="mt-2 space-y-1">
                {Object.entries(analysis.frontmatter.field_details).map(([key, val]) => (
                  <p key={key} className="text-xs text-muted-foreground">
                    <span className="font-mono font-medium">{key}</span>: {val as string}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Writing style */}
        {analysis.writing_style && (
          <div className="rounded-lg border p-3 space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Writing Style</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
              {analysis.writing_style.tone && (
                <div><span className="text-muted-foreground">Tone:</span> {analysis.writing_style.tone}</div>
              )}
              {analysis.writing_style.avg_word_count && (
                <div><span className="text-muted-foreground">Avg length:</span> ~{analysis.writing_style.avg_word_count} words</div>
              )}
              {analysis.writing_style.uses_code_blocks !== undefined && (
                <div><span className="text-muted-foreground">Code blocks:</span> {analysis.writing_style.uses_code_blocks ? "Yes" : "No"}</div>
              )}
              {analysis.writing_style.uses_images !== undefined && (
                <div><span className="text-muted-foreground">Images:</span> {analysis.writing_style.uses_images ? "Yes" : "No"}</div>
              )}
            </div>
          </div>
        )}

        {/* Existing posts */}
        {analysis.existing_posts && analysis.existing_posts.length > 0 && (
          <div className="rounded-lg border p-3 space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Existing Blog Posts ({analysis.existing_posts.length})
            </p>
            {analysis.existing_posts.map((post, i) => (
              <div key={i} className="flex items-center gap-2 text-xs">
                <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <span className="font-medium">{post.title}</span>
                <span className="text-muted-foreground font-mono">({post.filename})</span>
              </div>
            ))}
          </div>
        )}

        {/* Warnings */}
        {analysis.warnings && analysis.warnings.length > 0 && (
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              <ul className="list-disc pl-4 space-y-1 text-sm">
                {analysis.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        {/* User instructions */}
        {status.user_instructions && isVerified && (
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 space-y-1">
            <p className="text-xs font-medium text-blue-700 uppercase tracking-wider flex items-center gap-1">
              <MessageSquare className="h-3 w-3" /> Your Instructions
            </p>
            <p className="text-sm text-blue-900">{status.user_instructions}</p>
          </div>
        )}

        {/* Action buttons */}
        {!isVerified ? (
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <button
                onClick={() => setShowInstructions(!showInstructions)}
                className="text-sm text-primary hover:underline flex items-center gap-1 cursor-pointer transition-colors duration-150"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                {showInstructions ? "Hide instructions" : "Add custom instructions (optional)"}
              </button>
              {showInstructions && (
                <div className="space-y-2">
                  <Label htmlFor="instructions" className="text-sm">
                    Tell the agent anything it should know about your blog setup
                  </Label>
                  <Textarea
                    id="instructions"
                    placeholder="e.g. 'We use a custom shortcode for images: {{< img src=&quot;...&quot; >}}. Posts need a `draft: false` field to be published. The build runs on Netlify and deploys to example.com.'"
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    rows={3}
                  />
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                onClick={() => verifyMutation.mutate({
                  verified: true,
                  userInstructions: instructions || null,
                })}
                disabled={verifyMutation.isPending}
              >
                {verifyMutation.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="mr-2 h-4 w-4" />
                )}
                Confirm & Proceed
              </Button>
              <Button
                variant="outline"
                onClick={() => analyzeMutation.mutate()}
                disabled={analyzeMutation.isPending}
              >
                <RefreshCw className="mr-2 h-4 w-4" />
                Re-analyze
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => analyzeMutation.mutate()}
              disabled={analyzeMutation.isPending}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Re-analyze
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowInstructions(true);
                verifyMutation.mutate({ verified: false });
              }}
            >
              <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
              Update instructions
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function PostsSection() {
  const [activeTab, setActiveTab] = useState<"improve" | "generate">("improve");
  const { data: ghStatus } = useQuery({ queryKey: ["github", "status"], queryFn: githubApi.status });
  const canOperate = ghStatus?.connected && ghStatus?.repo_full_name && ghStatus?.analysis_verified;
  const existingPosts = ghStatus?.repo_analysis?.existing_posts || [];

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold tracking-tight">Blog Posts</h2>
      <div className="flex gap-1 border-b">
        <button
          onClick={() => setActiveTab("improve")}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeTab === "improve" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
        >
          Improve Existing
        </button>
        <button
          onClick={() => setActiveTab("generate")}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${activeTab === "generate" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
        >
          Generate New
        </button>
      </div>

      {activeTab === "improve" ? (
        <ImproveTab canOperate={!!canOperate} existingPosts={existingPosts} />
      ) : (
        <GenerateTab canOperate={!!canOperate} />
      )}
    </div>
  );
}


function ImproveTab({ canOperate, existingPosts }: { canOperate: boolean; existingPosts: Array<{ filename: string; title: string }> }) {
  const queryClient = useQueryClient();
  const [selectedPost, setSelectedPost] = useState<string | null>(null);
  const [analyzeTaskId, setAnalyzeTaskId] = useState<number | null>(null);
  const [applyTaskId, setApplyTaskId] = useState<number | null>(null);
  const [selectedFindings, setSelectedFindings] = useState<Set<number>>(new Set());

  const analyzeStream = useTaskStream(analyzeTaskId);
  const applyStream = useTaskStream(applyTaskId);

  const startAnalysis = useMutation({
    mutationFn: (filename: string) => postsApi.improve.analyze(filename),
    onSuccess: (data) => {
      setAnalyzeTaskId(data.task_id);
      setApplyTaskId(null);
      setSelectedFindings(new Set());
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const startApply = useMutation({
    mutationFn: () => {
      const findings = (analyzeStream.result?.findings as Finding[]) || [];
      const approved = findings.filter((_: Finding, i: number) => selectedFindings.has(i));
      return postsApi.improve.apply(selectedPost!, approved);
    },
    onSuccess: (data) => {
      setApplyTaskId(data.task_id);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  useEffect(() => {
    if (analyzeStream.status === "failed") {
      toast.error(analyzeStream.errorMessage || "Analysis failed");
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
    }
  }, [analyzeStream.status, analyzeStream.errorMessage, queryClient]);

  useEffect(() => {
    if (applyStream.status === "completed") {
      toast.success("Improvements applied — PR created!");
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
    } else if (applyStream.status === "failed") {
      toast.error(applyStream.errorMessage || "Failed to apply improvements");
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
    }
  }, [applyStream.status, applyStream.errorMessage, queryClient]);

  const handleReset = () => {
    setSelectedPost(null);
    setAnalyzeTaskId(null);
    setApplyTaskId(null);
    setSelectedFindings(new Set());
    analyzeStream.reset();
    applyStream.reset();
  };

  const isAnalyzing = analyzeTaskId && analyzeStream.status === "running";
  const analysisReady = analyzeStream.status === "completed" && analyzeStream.result?.phase === "analysis";
  const isApplying = applyTaskId && applyStream.status === "running";
  const isApplied = applyStream.status === "completed" && applyStream.result?.pr_url;
  const findings = (analyzeStream.result?.findings as Finding[]) || [];

  const severityOrder = { high: 0, medium: 1, low: 2 };
  const sortedFindings = [...findings].sort((a, b) => (severityOrder[a.severity] ?? 3) - (severityOrder[b.severity] ?? 3));

  const toggleFinding = (i: number) => {
    const next = new Set(selectedFindings);
    if (next.has(i)) next.delete(i); else next.add(i);
    setSelectedFindings(next);
  };

  const selectAll = () => setSelectedFindings(new Set(findings.map((_: Finding, i: number) => i)));

  // Applied — show PR link
  if (isApplied) {
    return (
      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-green-600" />
            <div>
              <p className="font-medium">Improvements applied!</p>
              <p className="text-sm text-muted-foreground">{applyStream.result?.changes_applied} changes applied to {selectedPost}</p>
            </div>
          </div>
          {applyStream.activityLog.length > 0 && <ActivityLog entries={applyStream.activityLog} />}
          <div className="flex gap-3">
            <a href={applyStream.result?.pr_url} target="_blank" rel="noopener noreferrer">
              <Button><ExternalLink className="mr-2 h-4 w-4" />View Pull Request</Button>
            </a>
            <Button variant="outline" onClick={handleReset}>Analyze another post</Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Applying improvements
  if (isApplying) {
    return (
      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <span className="font-medium">Applying improvements & creating PR...</span>
            {applyStream.isConnected && (
              <Badge variant="outline" className="text-xs gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />Live
              </Badge>
            )}
          </div>
          <ActivityLog entries={applyStream.activityLog} />
        </CardContent>
      </Card>
    );
  }

  // Analysis results — show findings with checkboxes
  if (analysisReady && selectedPost) {
    const severityColors = {
      high: "bg-red-100 text-red-800 border-red-200",
      medium: "bg-amber-100 text-amber-800 border-amber-200",
      low: "bg-blue-100 text-blue-800 border-blue-200",
    };
    const categoryColors = {
      seo: "bg-emerald-100 text-emerald-800",
      aeo: "bg-violet-100 text-violet-800",
      content: "bg-sky-100 text-sky-800",
      technical: "bg-slate-100 text-slate-800",
    };

    return (
      <div className="space-y-4">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">{analyzeStream.result?.post_title || selectedPost}</CardTitle>
                <CardDescription>
                  {analyzeStream.result?.summary}
                </CardDescription>
              </div>
              {analyzeStream.result?.overall_score != null && (
                <div className={`text-2xl font-bold ${(analyzeStream.result.overall_score as number) >= 70 ? "text-green-600" : (analyzeStream.result.overall_score as number) >= 40 ? "text-amber-600" : "text-red-600"}`}>
                  {analyzeStream.result.overall_score}/100
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {/* Search performance */}
            {analyzeStream.result?.search_performance && (
              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  { label: "Clicks", value: analyzeStream.result.search_performance.clicks },
                  { label: "Impressions", value: analyzeStream.result.search_performance.impressions },
                  { label: "CTR", value: `${analyzeStream.result.search_performance.ctr}%` },
                  { label: "Position", value: analyzeStream.result.search_performance.position },
                ].map((m) => (
                  <div key={m.label} className="rounded-lg border p-2">
                    <p className="text-xs text-muted-foreground">{m.label}</p>
                    <p className="text-sm font-semibold">{m.value}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Findings with checkboxes */}
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">{findings.length} findings</p>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={selectAll} className="text-xs">Select all</Button>
                <Button variant="ghost" size="sm" onClick={() => setSelectedFindings(new Set())} className="text-xs">Clear</Button>
              </div>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto">
              {sortedFindings.map((f, sortedIdx) => {
                const originalIdx = findings.indexOf(f);
                return (
                  <label
                    key={sortedIdx}
                    className={`flex gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${selectedFindings.has(originalIdx) ? "bg-primary/5 border-primary/30" : "hover:bg-muted/50"}`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedFindings.has(originalIdx)}
                      onChange={() => toggleFinding(originalIdx)}
                      className="mt-1 shrink-0"
                    />
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${severityColors[f.severity]}`}>{f.severity}</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${categoryColors[f.category]}`}>{f.category}</span>
                      </div>
                      <p className="text-sm font-medium">{f.issue}</p>
                      <p className="text-xs text-muted-foreground">{f.suggestion}</p>
                      {f.proposed && (
                        <p className="text-xs font-mono bg-green-50 text-green-800 rounded px-2 py-1 mt-1">{f.proposed}</p>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="flex gap-3 pt-2">
              <Button onClick={() => startApply.mutate()} disabled={selectedFindings.size === 0 || startApply.isPending}>
                {startApply.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                Apply {selectedFindings.size} Improvement{selectedFindings.size !== 1 ? "s" : ""}
              </Button>
              <Button variant="outline" onClick={handleReset}>Analyze another</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Analyzing — show progress
  if (isAnalyzing) {
    return (
      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <span className="font-medium">Analyzing {selectedPost} for SEO/AEO improvements...</span>
            {analyzeStream.isConnected && (
              <Badge variant="outline" className="text-xs gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />Live
              </Badge>
            )}
          </div>
          <ActivityLog entries={analyzeStream.activityLog} />
        </CardContent>
      </Card>
    );
  }

  // Post list — select a post to analyze
  if (!canOperate) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          Connect GitHub and verify repository analysis to get started.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Select a post to analyze</CardTitle>
        <CardDescription>Choose an existing blog post for SEO/AEO analysis and improvement suggestions</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {existingPosts.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">No posts found. Run repository analysis first.</p>
        ) : (
          <div className="space-y-1 max-h-64 overflow-y-auto">
            {existingPosts.map((post) => (
              <button
                key={post.filename}
                onClick={() => setSelectedPost(post.filename)}
                className={`w-full flex items-center gap-3 p-3 rounded-lg text-left transition-colors ${selectedPost === post.filename ? "bg-primary/10 border border-primary/30" : "hover:bg-muted/50 border border-transparent"}`}
              >
                <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{post.title}</p>
                  <p className="text-xs text-muted-foreground font-mono truncate">{post.filename}</p>
                </div>
                {selectedPost === post.filename && <ArrowRight className="h-4 w-4 text-primary shrink-0" />}
              </button>
            ))}
          </div>
        )}
        {selectedPost && (
          <div className="pt-3 border-t">
            <Button
              onClick={() => startAnalysis.mutate(selectedPost)}
              disabled={startAnalysis.isPending}
            >
              {startAnalysis.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Eye className="mr-2 h-4 w-4" />}
              Analyze for SEO/AEO
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}


function GenerateTab({ canOperate }: { canOperate: boolean }) {
  const queryClient = useQueryClient();
  const [pitchTaskId, setPitchTaskId] = useState<number | null>(null);
  const [genTaskId, setGenTaskId] = useState<number | null>(null);
  const [editedPitch, setEditedPitch] = useState<{ title: string; sections: string[]; rationale: string; notes: string } | null>(null);

  const { data: history } = useQuery({ queryKey: ["posts", "history"], queryFn: postsApi.history });

  useEffect(() => {
    if (pitchTaskId || genTaskId) return;
    if (!history?.length) return;

    // Resume running tasks
    const running = history.find((r) => r.status === "running" || r.status === "pending");
    if (running) {
      if (running.task_type === "generate_pitch") setPitchTaskId(running.id);
      else if (running.task_type === "generate_create") setGenTaskId(running.id);
      return;
    }

    // Resume most recent completed generation (show PR link)
    const recentGen = history.find((r) => r.task_type === "generate_create" && r.status === "completed" && r.result?.pr_url);
    if (recentGen) {
      setGenTaskId(recentGen.id);
      return;
    }

    // Resume pitch awaiting approval
    const pitch = history.find((r) => r.task_type === "generate_pitch" && r.status === "completed" && r.result?.phase === "pitch");
    if (pitch) {
      setPitchTaskId(pitch.id);
    }
  }, [history, pitchTaskId, genTaskId]);

  const pitchStream = useTaskStream(pitchTaskId);
  const genStream = useTaskStream(genTaskId);

  useEffect(() => {
    if (pitchStream.status === "completed" && pitchStream.result?.phase === "pitch" && !editedPitch) {
      setEditedPitch({
        title: pitchStream.result.title || "",
        sections: pitchStream.result.sections || [],
        rationale: pitchStream.result.rationale || "",
        notes: "",
      });
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
    } else if (pitchStream.status === "failed") {
      toast.error(pitchStream.errorMessage || "Failed to generate idea");
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
    }
  }, [pitchStream.status, pitchStream.result, pitchStream.errorMessage, editedPitch, queryClient]);

  useEffect(() => {
    if (genStream.status === "completed") {
      toast.success("Blog post published as PR!");
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
    } else if (genStream.status === "failed") {
      toast.error(genStream.errorMessage || "Generation failed");
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
    }
  }, [genStream.status, genStream.errorMessage, queryClient]);

  const startPitch = useMutation({
    mutationFn: postsApi.generate.pitch,
    onSuccess: (data) => { setPitchTaskId(data.task_id); setGenTaskId(null); setEditedPitch(null); },
    onError: (error: Error) => toast.error(error.message),
  });

  const approvePitch = useMutation({
    mutationFn: () => postsApi.generate.create(editedPitch!),
    onSuccess: (data) => { setGenTaskId(data.task_id); toast.success("Generating full post and creating PR..."); },
    onError: (error: Error) => toast.error(error.message),
  });

  const isPitching = pitchTaskId && pitchStream.status === "running";
  const isPitchReady = pitchStream.status === "completed" && pitchStream.result?.phase === "pitch" && editedPitch;
  const isGenerating = genTaskId && genStream.status === "running";
  const isPublished = genStream.status === "completed" && genStream.result?.pr_url;

  const handleReset = () => {
    // Dismiss the completed pitch in backend so it won't be recovered
    if (pitchTaskId && pitchStream.status === "completed") {
      taskApi.dismiss(pitchTaskId).catch(() => {});
    }
    if (genTaskId && genStream.status === "completed") {
      taskApi.dismiss(genTaskId).catch(() => {});
    }
    setPitchTaskId(null); setGenTaskId(null); setEditedPitch(null);
    pitchStream.reset(); genStream.reset();
    queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
  };

  return (
    <Card>
      <CardContent className="pt-6">
        {isPitching ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              <span className="font-medium">Generating blog post idea...</span>
              {pitchStream.isConnected && (
                <Badge variant="outline" className="text-xs gap-1"><span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />Live</Badge>
              )}
            </div>
            <ActivityLog entries={pitchStream.activityLog} />
          </div>

        ) : isPitchReady && !isGenerating && !isPublished ? (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <Sparkles className="h-5 w-5 text-primary" />
              <div>
                <p className="font-medium">Blog post idea — review before generating</p>
                <p className="text-sm text-muted-foreground">Edit the title, sections, or add notes, then approve</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Title</Label>
              <Input value={editedPitch.title} onChange={(e) => setEditedPitch({ ...editedPitch, title: e.target.value })} />
            </div>

            {editedPitch.rationale && (
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Why this topic</p>
                <p>{editedPitch.rationale}</p>
              </div>
            )}

            {pitchStream.result?.target_audience && (
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Target audience</p>
                <p>{pitchStream.result.target_audience}</p>
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-sm font-medium">Sections / Outline</Label>
              {editedPitch.sections.map((section, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <span className="text-xs text-muted-foreground w-5 text-right shrink-0">{i + 1}.</span>
                  <Input
                    value={section}
                    onChange={(e) => { const updated = [...editedPitch.sections]; updated[i] = e.target.value; setEditedPitch({ ...editedPitch, sections: updated }); }}
                    className="text-sm"
                  />
                </div>
              ))}
              <Button variant="ghost" size="sm" onClick={() => setEditedPitch({ ...editedPitch, sections: [...editedPitch.sections, ""] })} className="text-xs">+ Add section</Button>
            </div>

            {(pitchStream.result?.seo_keywords as string[] | undefined)?.length ? (
              <div className="flex flex-wrap gap-1.5">
                <span className="text-xs text-muted-foreground mr-1">SEO keywords:</span>
                {(pitchStream.result!.seo_keywords as string[]).map((kw: string) => (
                  <Badge key={kw} variant="outline" className="text-xs">{kw}</Badge>
                ))}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Additional notes (optional)</Label>
              <Textarea placeholder="Any specific instructions..." value={editedPitch.notes} onChange={(e) => setEditedPitch({ ...editedPitch, notes: e.target.value })} rows={2} className="text-sm" />
            </div>

            <div className="flex gap-3 pt-1">
              <Button onClick={() => approvePitch.mutate()} disabled={approvePitch.isPending || !editedPitch.title}>
                {approvePitch.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                Approve & Generate
              </Button>
              <Button variant="outline" onClick={() => startPitch.mutate()} disabled={startPitch.isPending}><RefreshCw className="mr-2 h-4 w-4" />New idea</Button>
              <Button variant="ghost" onClick={handleReset}>Discard</Button>
            </div>
          </div>

        ) : isGenerating ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              <span className="font-medium">Writing full post & creating PR...</span>
              {genStream.isConnected && (
                <Badge variant="outline" className="text-xs gap-1"><span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />Live</Badge>
              )}
            </div>
            <ActivityLog entries={genStream.activityLog} />
          </div>

        ) : isPublished ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              <div>
                <p className="font-medium">Pull request created!</p>
                <p className="text-sm text-muted-foreground">{genStream.result?.generated_title}</p>
              </div>
            </div>
            {genStream.activityLog.length > 0 && <ActivityLog entries={genStream.activityLog} />}
            <div className="flex gap-3">
              <a href={genStream.result?.pr_url} target="_blank" rel="noopener noreferrer">
                <Button><ExternalLink className="mr-2 h-4 w-4" />View Pull Request</Button>
              </a>
              <Button variant="outline" onClick={handleReset}>Generate another</Button>
            </div>
          </div>

        ) : pitchStream.status === "failed" || genStream.status === "failed" ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <XCircle className="h-5 w-5 text-destructive" />
              <div>
                <p className="font-medium">Failed</p>
                <p className="text-sm text-muted-foreground">{pitchStream.errorMessage || genStream.errorMessage}</p>
              </div>
            </div>
            <Button variant="outline" onClick={handleReset}>Try again</Button>
          </div>

        ) : (
          <div className="flex flex-col items-center gap-4 py-4">
            <div className="text-center">
              <Sparkles className="h-10 w-10 text-primary mx-auto mb-3" />
              <p className="font-medium">Ready to generate a new blog post</p>
              <p className="text-sm text-muted-foreground mt-1">BlogPilot will propose an idea for you to review, then generate the full post</p>
            </div>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger>
                  <span>
                    <Button size="lg" onClick={() => startPitch.mutate()} disabled={!canOperate || startPitch.isPending}>
                      {startPitch.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                      Generate Idea
                    </Button>
                  </span>
                </TooltipTrigger>
                {!canOperate && (
                  <TooltipContent><p>Verify the repository analysis first</p></TooltipContent>
                )}
              </Tooltip>
            </TooltipProvider>
          </div>
        )}
      </CardContent>
    </Card>
  );
}


function HistorySection() {
  const queryClient = useQueryClient();
  const { data: history, isLoading } = useQuery({
    queryKey: ["posts", "history"],
    queryFn: postsApi.history,
  });

  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  // Auto-reset confirm states after 3 seconds
  useEffect(() => {
    if (confirmDelete !== null) {
      const t = setTimeout(() => setConfirmDelete(null), 3000);
      return () => clearTimeout(t);
    }
  }, [confirmDelete]);
  useEffect(() => {
    if (confirmClear) {
      const t = setTimeout(() => setConfirmClear(false), 3000);
      return () => clearTimeout(t);
    }
  }, [confirmClear]);

  const deleteItem = useMutation({
    mutationFn: (taskId: number) => postsApi.deleteHistoryItem(taskId),
    onSuccess: () => {
      setConfirmDelete(null);
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
      toast.success("Deleted");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const clearAll = useMutation({
    mutationFn: postsApi.clearHistory,
    onSuccess: (data) => {
      setConfirmClear(false);
      queryClient.invalidateQueries({ queryKey: ["posts", "history"] });
      toast.success(`Cleared ${data.deleted} items`);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const taskLabels: Record<string, string> = {
    improve_analyze: "SEO Analysis",
    improve_apply: "Improvements Applied",
    generate_pitch: "Blog Post Idea",
    generate_create: "Blog Post Generated",
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold tracking-tight">History</h2>
        {history && history.length > 0 && (
          confirmClear ? (
            <Button variant="destructive" size="sm" onClick={() => clearAll.mutate()} disabled={clearAll.isPending} className="text-xs">
              {clearAll.isPending ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null}
              Confirm clear all?
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)} className="text-xs text-muted-foreground">
              Clear all
            </Button>
          )
        )}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : !history?.length ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            No activity yet. Improve an existing post or generate a new one to get started.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {history.map((run) => {
            const hasPr = !!run.result?.pr_url;
            const isConfirming = confirmDelete === run.id;
            const canDelete = run.status !== "running" && run.status !== "pending";

            return (
              <Card key={run.id}>
                <CardContent className="flex items-center justify-between py-4">
                  <div className="flex items-center gap-4">
                    {run.status === "completed" ? (
                      <CheckCircle2 className="h-5 w-5 text-green-600" />
                    ) : run.status === "failed" ? (
                      <XCircle className="h-5 w-5 text-destructive" />
                    ) : (
                      <Loader2 className="h-5 w-5 animate-spin text-primary" />
                    )}
                    <div>
                      <p className="font-medium text-sm">
                        {run.result?.generated_title || run.result?.post_title || run.result?.title || run.meta?.filename || taskLabels[run.task_type] || run.task_type}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        <span className="font-medium">{taskLabels[run.task_type] || run.task_type}</span>
                        {" — "}
                        {new Date(run.started_at).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={run.status === "completed" ? "default" : run.status === "failed" ? "destructive" : "secondary"}>
                      {run.status}
                    </Badge>
                    {hasPr && (
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <a href={run.result!.pr_url} target="_blank" rel="noopener noreferrer">
                              <Button variant="ghost" size="sm"><ExternalLink className="h-4 w-4" /></Button>
                            </a>
                          </TooltipTrigger>
                          <TooltipContent><p>View pull request</p></TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    )}
                    {canDelete && (
                      isConfirming ? (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => deleteItem.mutate(run.id)}
                          disabled={deleteItem.isPending}
                          className="text-xs"
                        >
                          {deleteItem.isPending ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null}
                          {hasPr ? "Close PR & delete?" : "Delete?"}
                        </Button>
                      ) : (
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setConfirmDelete(run.id)}
                                className="text-muted-foreground hover:text-destructive"
                              >
                                <XCircle className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent><p>{hasPr ? "Delete and close PR" : "Delete from history"}</p></TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      )
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ActivityLog({ entries }: { entries: ActivityLogEntry[] }) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [entries.length]);

  if (entries.length === 0) return null;

  const iconMap = {
    info: <Info className="h-3.5 w-3.5 text-blue-500 shrink-0" />,
    success: <CheckCircle2 className="h-3.5 w-3.5 text-green-600 shrink-0" />,
    warning: <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />,
    tool: <Wrench className="h-3.5 w-3.5 text-violet-500 shrink-0" />,
  };

  return (
    <div className="rounded-lg border bg-muted/30">
      <div className="flex items-center gap-2 px-3 py-2 border-b">
        <Terminal className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-xs font-medium text-muted-foreground">Activity Log</span>
      </div>
      <div ref={scrollRef} className="max-h-48 overflow-y-auto p-2 space-y-1">
        {entries.map((entry, i) => (
          <div key={i} className="flex items-start gap-2 px-1.5 py-1 rounded text-xs">
            <span className="mt-0.5">
              {iconMap[entry.type] || iconMap.info}
            </span>
            <span className="text-muted-foreground min-w-[52px] tabular-nums shrink-0">
              {new Date(entry.timestamp).toLocaleTimeString("en-US", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
            </span>
            <span className={entry.type === "success" ? "text-green-700" : entry.type === "warning" ? "text-amber-700" : "text-foreground"}>
              {entry.message}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
