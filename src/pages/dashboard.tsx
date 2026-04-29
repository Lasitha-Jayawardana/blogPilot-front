import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { githubApi, searchConsoleApi, taskApi, type GitHubConnection, type RepoAnalysis } from "@/lib/api";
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
  const [liveUrl, setLiveUrl] = useState(status.live_sample_url ?? "");

  // Keep input in sync if status updates from the server
  useEffect(() => {
    setLiveUrl(status.live_sample_url ?? "");
  }, [status.live_sample_url]);

  const { data: branches, isLoading: branchesLoading } = useQuery({
    queryKey: ["github", "branches"],
    queryFn: githubApi.branches,
    enabled: !!status.repo_full_name,
  });

  const updateSettings = useMutation({
    mutationFn: githubApi.updateSettings,
    onMutate: async (data) => {
      await queryClient.cancelQueries({ queryKey: ["github", "status"] });
      const previous = queryClient.getQueryData<GitHubConnection>(["github", "status"]);
      if (previous) {
        const branchChanged = data.branch !== undefined && data.branch !== previous.repo_default_branch;
        queryClient.setQueryData(["github", "status"], {
          ...previous,
          repo_default_branch: data.branch ?? previous.repo_default_branch,
          live_sample_url: data.live_sample_url ?? previous.live_sample_url,
          // Only invalidate analysis when something analysis-impacting changes;
          // changing the live sample URL alone shouldn't reset verification.
          analysis_verified: branchChanged ? false : previous.analysis_verified,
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

  const persistLiveUrl = () => {
    const trimmed = liveUrl.trim();
    if (trimmed === (status.live_sample_url ?? "")) return; // no change
    updateSettings.mutate({ live_sample_url: trimmed });
  };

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

      {/* Live sample URL — used by the mechanism agent to spot-validate
          analysis claims against actual rendered HTML on the deployed site.
          Optional; saving on blur to avoid noisy mutation traffic. */}
      <div className="space-y-1">
        <Label className="text-xs text-muted-foreground">Live blog post URL (optional)</Label>
        <Input
          type="url"
          inputMode="url"
          placeholder="https://yourblog.com/blog/any-published-post"
          value={liveUrl}
          onChange={(e) => setLiveUrl(e.target.value)}
          onBlur={persistLiveUrl}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.currentTarget.blur();
            }
          }}
          className="h-8 text-xs"
        />
        <p className="text-[11px] text-muted-foreground leading-snug">
          Paste any one published post URL from your live deployed site. The analyzer uses it to spot-validate its findings against the rendered HTML — code captures intent, the live page is ground truth. Pick a post that uses your richest frontmatter (FAQs, key insights, hero image, etc.) for best results.
        </p>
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

// One-line summary derived from the analysis — replaces the agent-emitted
// `summary` field that the new 3-phase analysis doesn't produce.
function analysisSummary(a: RepoAnalysis): string {
  const m = a.mechanism;
  if (!m?.has_blog_system) return "No blog system detected.";
  const parts: string[] = [];
  if (m.ssg) parts.push(m.ssg);
  if (m.language) parts.push(m.language);
  parts.push(`${a.inventory?.length ?? 0} post${(a.inventory?.length ?? 0) === 1 ? "" : "s"}`);
  if (m.content_directory) parts.push(`in ${m.content_directory}`);
  return parts.join(" · ");
}

function FieldCell({ label, value, mono }: { label: string; value?: string | null; mono?: boolean }) {
  return (
    <div className="rounded-lg border p-3 space-y-1">
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</p>
      <p className={`text-sm font-medium ${mono ? "font-mono" : ""}`}>{value || "Not detected"}</p>
    </div>
  );
}

// Renders a {field: description} dictionary as chip + description rows.
// Pass `label` to add a sectionheading; omit to render entries inline.
function FieldList({
  label,
  entries,
  variant,
}: {
  label?: string;
  entries: [string, string][];
  variant: "default" | "secondary";
}) {
  if (!entries.length) return null;
  return (
    <div className="space-y-1.5">
      {label && <p className="text-[11px] font-medium text-muted-foreground">{label}</p>}
      <div className="flex flex-wrap gap-1.5">
        {entries.map(([key]) => (
          <Badge key={key} variant={variant} className="text-xs">{key}</Badge>
        ))}
      </div>
      <div className="space-y-0.5 pt-1">
        {entries.map(([key, desc]) => desc && (
          <p key={key} className="text-xs text-muted-foreground">
            <span className="font-mono font-medium">{key}</span>: {desc}
          </p>
        ))}
      </div>
    </div>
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
                The AI agent will read your repository to understand your product, exactly how the blog publishes posts, and your existing post inventory.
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
          {analysisSummary(analysis)}
        </CardDescription>
      </CardHeader>
      {sectionExpanded && (
      <CardContent className="space-y-4">
        {/* Product — always shown */}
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

        {/* No-blog-system case — short-circuit with a clear notice */}
        {!analysis.mechanism?.has_blog_system && (
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              No blog system detected in this repository.
              {analysis.mechanism?.language ? ` Detected primary language: ${analysis.mechanism.language}.` : ""} Connect a repository with a static-site-generator blog (Hugo, Astro, Next.js, Jekyll, etc.) to enable post generation.
            </AlertDescription>
          </Alert>
        )}

        {analysis.mechanism?.has_blog_system && (() => {
          const m = analysis.mechanism;
          const inventory = analysis.inventory ?? [];
          return (
            <>
              {/* Tech stack */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <FieldCell label="Technology" value={m.ssg ? `${m.ssg}${m.ssg_version ? ` (${m.ssg_version})` : ""}` : null} />
                <FieldCell label="Language" value={m.language} />
                <FieldCell label="Body Format" value={m.body_format} mono />
                <FieldCell label="CI/CD" value={m.ci_cd} />
              </div>

              {/* Content layout */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <FieldCell label="Content Directory" value={m.content_directory} mono />
                <FieldCell label="File Naming" value={m.file_naming} mono />
                <FieldCell label="Internal Link Pattern" value={m.internal_link_pattern} mono />
              </div>

              {/* Frontmatter schema */}
              {m.frontmatter_schema && (() => {
                const fs = m.frontmatter_schema;
                const required = Object.entries(fs.required ?? {});
                const optional = Object.entries(fs.optional ?? {});
                const constants = Object.entries(fs.constants ?? {});
                if (!required.length && !optional.length && !constants.length) return null;
                return (
                  <div className="rounded-lg border p-3 space-y-3">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Frontmatter Schema</p>

                    {required.length > 0 && (
                      <FieldList label="Required" entries={required} variant="default" />
                    )}

                    {optional.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t">
                        <div className="flex items-center gap-2">
                          <p className="text-[11px] font-medium text-muted-foreground">Optional</p>
                          <Badge variant="outline" className="text-[9px] px-1 py-0 h-4">
                            unlocks UI components
                          </Badge>
                        </div>
                        <FieldList entries={optional} variant="secondary" />
                        <p className="text-[11px] text-muted-foreground italic pt-0.5">
                          Populating these in generated posts is the single biggest visual upgrade.
                        </p>
                      </div>
                    )}

                    {constants.length > 0 && (
                      <div className="space-y-0.5 pt-2 border-t">
                        <p className="text-[11px] font-medium text-muted-foreground">Fixed values (same in every post)</p>
                        {constants.map(([key, val]) => (
                          <p key={key} className="text-xs text-muted-foreground">
                            <span className="font-mono font-medium">{key}</span>: &quot;{val}&quot;
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Image system — local-first */}
              {m.image_system && (m.image_system.local_image_dir || m.image_system.markup_template) && (
                <div className="rounded-lg border p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Image System</p>
                    <Badge variant="outline" className="text-[9px] px-1 py-0 h-4">images committed locally</Badge>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-muted-foreground">Commit to:</span>{" "}
                      <span className="font-mono">{m.image_system.local_image_dir || "—"}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Served at:</span>{" "}
                      <span className="font-mono">{m.image_system.local_url_prefix || "—"}</span>
                    </div>
                    {m.image_system.frontmatter_image_field && m.image_system.frontmatter_image_field !== "null" && (
                      <div>
                        <span className="text-muted-foreground">Frontmatter field:</span>{" "}
                        <span className="font-mono">{m.image_system.frontmatter_image_field}</span>
                      </div>
                    )}
                  </div>
                  {m.image_system.markup_template && (
                    <details className="rounded border bg-muted/20 px-2 py-1.5">
                      <summary className="text-[11px] font-medium cursor-pointer text-muted-foreground hover:text-foreground">
                        Image markup template
                      </summary>
                      <pre className="text-[10px] mt-2 overflow-x-auto whitespace-pre-wrap font-mono leading-relaxed text-foreground/80">
                        {m.image_system.markup_template}
                      </pre>
                    </details>
                  )}
                </div>
              )}

              {/* What the layout adds around posts */}
              {m.wrapping_components && (
                <div className="rounded-lg border p-3 space-y-1">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Layout adds around posts</p>
                  <p className="text-[11px] text-muted-foreground">
                    These render automatically — generated posts won't duplicate them.
                  </p>
                  <p className="text-sm pt-1">{m.wrapping_components}</p>
                </div>
              )}

              {/* How a new post is added — collapsible to reduce noise */}
              {m.how_to_create_new_post && (
                <details className="rounded-lg border p-3">
                  <summary className="text-xs font-medium text-muted-foreground uppercase tracking-wider cursor-pointer hover:text-foreground">
                    How a new post is added
                  </summary>
                  <p className="text-sm mt-2 whitespace-pre-wrap leading-relaxed">{m.how_to_create_new_post}</p>
                </details>
              )}

              {/* Existing posts inventory */}
              {inventory.length > 0 && (
                <div className="rounded-lg border p-3 space-y-2">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Existing Blog Posts ({inventory.length})
                  </p>
                  <div className="space-y-1 max-h-64 overflow-y-auto">
                    {inventory.map((post, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs">
                        <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span className="font-medium truncate">{post.title || post.slug || post.filename}</span>
                        <span className="text-muted-foreground font-mono shrink-0">({post.filename})</span>
                        {post.date && (
                          <span className="text-muted-foreground text-[10px] ml-auto shrink-0">{post.date}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          );
        })()}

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
  // Inventory entries can have a null title (e.g. when frontmatter parse fell
  // back to filename); ImproveTab expects a string, so coalesce here.
  const existingPosts = (ghStatus?.repo_analysis?.inventory ?? []).map((p) => ({
    filename: p.filename,
    title: p.title || p.filename,
  }));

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

