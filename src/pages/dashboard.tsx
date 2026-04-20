import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { githubApi, searchConsoleApi, taskApi, type GitHubConnection } from "@/lib/api";
import { useTaskStream } from "@/hooks/use-task-stream";
import { ImproveTab } from "@/components/improve/improve-tab";
import { GenerateTab } from "@/components/generate/generate-tab";
import { ActivityLog } from "@/components/activity-log";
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
import { toast } from "sonner";
import {
  GitBranch,
  BarChart3,
  ChevronDown,
  Loader2,
  FolderGit2,
  Unplug,
  ArrowRight,
  FileText,
  Eye,
  AlertTriangle,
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
  const [manuallyExpanded, setManuallyExpanded] = useState<boolean | null>(null);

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

  // Show analysis results — collapsed by default once verified
  const sectionExpanded = manuallyExpanded ?? !isVerified;
  return (
    <Card className={isVerified ? "border-green-200" : "border-amber-200"}>
      <CardHeader
        role="button"
        tabIndex={0}
        onClick={() => setManuallyExpanded(!sectionExpanded)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setManuallyExpanded(!sectionExpanded);
          }
        }}
        className="cursor-pointer select-none"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Eye className="h-5 w-5 shrink-0" />
            <CardTitle className="text-lg">Repository Analysis</CardTitle>
          </div>
          <div className="flex items-center gap-2 shrink-0">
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
            <ChevronDown
              className={`h-4 w-4 text-muted-foreground transition-transform ${sectionExpanded ? "rotate-180" : ""}`}
            />
          </div>
        </div>
        <CardDescription className={sectionExpanded ? "line-clamp-3" : "line-clamp-1"}>
          {analysis.summary}
        </CardDescription>
      </CardHeader>
      {sectionExpanded && (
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
        {analysis.frontmatter?.required_fields && (() => {
          const fm = analysis.frontmatter;
          const requiredFields = fm.required_fields ?? [];
          const optionalFields = fm.optional_fields ?? [];
          const fieldDetails = fm.field_details ?? {};
          const requiredSet = new Set(requiredFields);
          const optionalSet = new Set(optionalFields);
          // Details that don't belong to either bucket (legacy analyses that
          // documented optional fields inline in field_details without a
          // separate optional_fields array)
          const unbucketed = Object.entries(fieldDetails).filter(
            ([k]) => !requiredSet.has(k) && !optionalSet.has(k)
          );
          return (
            <div className="rounded-lg border p-3 space-y-3">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Frontmatter Fields</p>

              {/* Required fields */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-muted-foreground">Required</p>
                <div className="flex flex-wrap gap-1.5">
                  {requiredFields.map((field) => (
                    <Badge key={field} variant="default" className="text-xs">{field}</Badge>
                  ))}
                </div>
                {requiredFields.length > 0 && (
                  <div className="space-y-0.5 pt-1">
                    {requiredFields.map((key) => fieldDetails[key] && (
                      <p key={key} className="text-xs text-muted-foreground">
                        <span className="font-mono font-medium">{key}</span>: {fieldDetails[key]}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {/* Optional rich fields — these unlock frontend UI components */}
              {optionalFields.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t">
                  <div className="flex items-center gap-2">
                    <p className="text-[11px] font-medium text-muted-foreground">Optional rich fields</p>
                    <Badge variant="outline" className="text-[9px] px-1 py-0 h-4">
                      unlocks UI components
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {optionalFields.map((field) => (
                      <Badge key={field} variant="secondary" className="text-xs">{field}</Badge>
                    ))}
                  </div>
                  <div className="space-y-0.5 pt-1">
                    {optionalFields.map((key) => fieldDetails[key] && (
                      <p key={key} className="text-xs text-muted-foreground">
                        <span className="font-mono font-medium">{key}</span>: {fieldDetails[key]}
                      </p>
                    ))}
                  </div>
                  <p className="text-[11px] text-muted-foreground italic pt-0.5">
                    Populating these in generated posts is the single biggest visual upgrade.
                  </p>
                </div>
              )}

              {/* Unbucketed legacy field details */}
              {unbucketed.length > 0 && (
                <div className="space-y-0.5 pt-2 border-t">
                  <p className="text-[11px] font-medium text-muted-foreground">Other observed fields</p>
                  {unbucketed.map(([key, val]) => (
                    <p key={key} className="text-xs text-muted-foreground">
                      <span className="font-mono font-medium">{key}</span>: {val as string}
                    </p>
                  ))}
                </div>
              )}

              {/* Constant / fixed-value fields */}
              {fm.constant_fields && Object.keys(fm.constant_fields).length > 0 && (
                <div className="space-y-0.5 pt-2 border-t">
                  <p className="text-[11px] font-medium text-muted-foreground">Fixed values (same in all posts)</p>
                  {Object.entries(fm.constant_fields).map(([key, val]) => (
                    <p key={key} className="text-xs text-muted-foreground">
                      <span className="font-mono font-medium">{key}</span>: &quot;{val as string}&quot;
                    </p>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        {/* Body format */}
        {analysis.body_format && (
          <div className="rounded-lg border p-3 space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Body Content Format</p>
            <div className="space-y-1 text-sm">
              <div><span className="text-muted-foreground">Format:</span> {analysis.body_format.type}</div>
              {analysis.body_format.description && (
                <div className="text-xs text-muted-foreground">{analysis.body_format.description}</div>
              )}
              <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                <div><span className="text-muted-foreground">Images:</span> {analysis.body_format.image_handling}</div>
                <div><span className="text-muted-foreground">Internal links:</span> {analysis.body_format.internal_links}</div>
              </div>
            </div>
          </div>
        )}

        {/* Structural fingerprint — observed visual rhythm of existing posts */}
        {analysis.body_structure && (() => {
          const bs = analysis.body_structure;
          const hasSignal = Boolean(
            bs.section_template || bs.opening_pattern || bs.closing_pattern ||
            bs.list_usage || bs.image_placement ||
            bs.uses_callouts || bs.uses_tables || bs.uses_blockquotes ||
            bs.uses_faq_block || bs.uses_cta_links ||
            (bs.rich_components && bs.rich_components.length > 0)
          );
          if (!hasSignal) return null;
          const flags: Array<[string, boolean | undefined]> = [
            ["callouts", bs.uses_callouts],
            ["tables", bs.uses_tables],
            ["blockquotes", bs.uses_blockquotes],
            ["FAQ block", bs.uses_faq_block],
            ["CTA links", bs.uses_cta_links],
          ];
          const activeFlags = flags.filter(([, v]) => v);
          return (
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 space-y-3">
              <div className="flex items-center gap-2">
                <p className="text-xs font-medium text-primary uppercase tracking-wider">Structural Fingerprint</p>
                <Badge variant="outline" className="text-[9px] px-1 py-0 h-4">
                  drives visual rhythm of generated posts
                </Badge>
              </div>

              {bs.section_template && (
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground mb-0.5">Per-section template</p>
                  <p className="text-xs leading-relaxed">{bs.section_template}</p>
                </div>
              )}

              {bs.opening_pattern && (
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground mb-0.5">Opening pattern</p>
                  <p className="text-xs leading-relaxed">{bs.opening_pattern}</p>
                </div>
              )}

              {bs.closing_pattern && (
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground mb-0.5">Closing pattern</p>
                  <p className="text-xs leading-relaxed">{bs.closing_pattern}</p>
                </div>
              )}

              {(bs.list_usage || bs.image_placement) && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  {bs.list_usage && (
                    <div>
                      <p className="text-[11px] font-medium text-muted-foreground mb-0.5">List density</p>
                      <Badge variant="secondary" className="text-[10px] capitalize">{bs.list_usage}</Badge>
                    </div>
                  )}
                  {bs.image_placement && (
                    <div>
                      <p className="text-[11px] font-medium text-muted-foreground mb-0.5">Image placement</p>
                      <Badge variant="secondary" className="text-[10px]">
                        {bs.image_placement.replace(/_/g, " ")}
                      </Badge>
                    </div>
                  )}
                </div>
              )}

              {activeFlags.length > 0 && (
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground mb-1">Uses</p>
                  <div className="flex flex-wrap gap-1">
                    {activeFlags.map(([label]) => (
                      <Badge key={label} variant="outline" className="text-[10px]">{label}</Badge>
                    ))}
                  </div>
                </div>
              )}

              {bs.rich_components && bs.rich_components.length > 0 && (
                <div>
                  <p className="text-[11px] font-medium text-muted-foreground mb-1">Rich components observed</p>
                  <div className="flex flex-wrap gap-1">
                    {bs.rich_components.map((c) => (
                      <Badge key={c} variant="secondary" className="text-[10px] font-mono">&lt;{c}/&gt;</Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* Markup primitive library — extracted real markup the writer composes from */}
        {analysis.markup_examples && (() => {
          const me = analysis.markup_examples;
          if (!me.frontmatter && !me.section_template) return null;
          const primitives: Array<[string, string | undefined]> = [
            ["Frontmatter (real values)", me.frontmatter],
            ["Section template (placeholder-filled)", me.section_template],
            ["FAQ block", me.faq_block],
            ["Table", me.table],
            ["Callout", me.callout],
            ["Blockquote", me.blockquote],
            ["CTA link", me.cta_link],
          ].filter(([, v]) => v && v.length > 0) as Array<[string, string]>;
          return (
            <div className="rounded-lg border p-3 space-y-3">
              <div className="flex items-center gap-2">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Markup Primitive Library</p>
                <Badge variant="outline" className="text-[9px] px-1 py-0 h-4">
                  what the writer composes from
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Real markup excerpts extracted from this repo. The writer agent uses these as templates — copying tags, classes, and attributes verbatim while substituting your own content for the bracketed placeholders.
              </p>
              <div className="space-y-2">
                {primitives.map(([label, value]) => (
                  <details key={label} className="rounded border bg-muted/20 px-2 py-1.5">
                    <summary className="text-[11px] font-medium cursor-pointer text-muted-foreground hover:text-foreground">
                      {label} <span className="text-[10px] opacity-60">({value.length} chars)</span>
                    </summary>
                    <pre className="text-[10px] mt-2 overflow-x-auto whitespace-pre-wrap font-mono leading-relaxed text-foreground/80">
                      {value}
                    </pre>
                  </details>
                ))}
              </div>
            </div>
          );
        })()}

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
      )}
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

