import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { githubApi, analyticsApi, pipelineApi, taskApi, type ActivityLogEntry, type GitHubConnection } from "@/lib/api";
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
      toast.success("Google Analytics connected successfully");
      queryClient.invalidateQueries({ queryKey: ["analytics", "status"] });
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
        <AnalyticsCard />
      </div>

      <RepoAnalysisSection />
      <Separator />
      <GenerateSection />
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
    onSuccess: () => {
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
            className="h-8 rounded-md border bg-background px-2 text-xs w-full max-w-[200px]"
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
                      className="underline font-medium"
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
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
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
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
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
                        className="flex w-full items-center justify-between rounded-lg border p-3 text-left hover:bg-accent transition-colors"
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

function AnalyticsCard() {
  const queryClient = useQueryClient();
  const [showPropertyDialog, setShowPropertyDialog] = useState(false);

  const { data: status, isLoading } = useQuery({
    queryKey: ["analytics", "status"],
    queryFn: analyticsApi.status,
  });

  const { data: properties, isLoading: propertiesLoading } = useQuery({
    queryKey: ["analytics", "properties"],
    queryFn: analyticsApi.properties,
    enabled: showPropertyDialog && !!status?.connected,
  });

  const selectProperty = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      analyticsApi.selectProperty(id, name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["analytics", "status"] });
      setShowPropertyDialog(false);
      toast.success("GA4 property connected");
    },
  });

  const disconnect = useMutation({
    mutationFn: analyticsApi.disconnect,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["analytics", "status"] });
      toast.success("Google Analytics disconnected");
    },
  });

  const handleConnect = async () => {
    const data = await analyticsApi.connect();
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
              <CardTitle className="text-lg">Google Analytics</CardTitle>
            </div>
            <Badge variant={status?.connected ? "default" : "secondary"}>
              {status?.connected ? "Connected" : "Not connected"}
            </Badge>
          </div>
          <CardDescription>
            Connect GA4 to analyze traffic and optimize content
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {status?.connected ? (
            <>
              {status.ga_property_name ? (
                <div className="rounded-lg border p-3 text-sm">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">{status.ga_property_name}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Property ID: {status.ga_property_id}
                  </p>
                </div>
              ) : (
                <Alert>
                  <AlertDescription>
                    No property selected.{" "}
                    <button
                      onClick={() => setShowPropertyDialog(true)}
                      className="underline font-medium"
                    >
                      Select a property
                    </button>
                  </AlertDescription>
                </Alert>
              )}
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowPropertyDialog(true)}
                >
                  {status.ga_property_name ? "Change property" : "Select property"}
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
              <BarChart3 className="mr-2 h-4 w-4" />
              Connect Google Analytics
            </Button>
          )}
        </CardContent>
      </Card>

      <Dialog open={showPropertyDialog} onOpenChange={setShowPropertyDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Select a GA4 property</DialogTitle>
            <DialogDescription>
              Choose the property that tracks your blog
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {propertiesLoading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))
            ) : (
              properties?.map((prop) => (
                <button
                  key={prop.property_id}
                  onClick={() =>
                    selectProperty.mutate({
                      id: prop.property_id,
                      name: prop.display_name,
                    })
                  }
                  disabled={selectProperty.isPending}
                  className="flex w-full items-center justify-between rounded-lg border p-3 text-left hover:bg-accent transition-colors"
                >
                  <div>
                    <p className="font-medium text-sm">{prop.display_name}</p>
                    <p className="text-xs text-muted-foreground">
                      ID: {prop.property_id}
                    </p>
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
            <p className="text-sm font-medium">{analysis.build_deploy?.ci_cd || "Not detected"}</p>
          </div>
        </div>

        {/* Frontmatter schema */}
        {analysis.frontmatter_schema?.required_fields && (
          <div className="rounded-lg border p-3 space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Frontmatter Fields</p>
            <div className="flex flex-wrap gap-1.5">
              {analysis.frontmatter_schema.required_fields.map((field) => (
                <Badge key={field} variant="default" className="text-xs">{field}</Badge>
              ))}
              {analysis.frontmatter_schema.optional_fields?.map((field) => (
                <Badge key={field} variant="outline" className="text-xs">{field}</Badge>
              ))}
            </div>
            {analysis.frontmatter_schema.field_details && (
              <div className="mt-2 space-y-1">
                {Object.entries(analysis.frontmatter_schema.field_details).map(([key, val]) => (
                  <p key={key} className="text-xs text-muted-foreground">
                    <span className="font-mono font-medium">{key}</span>: {val}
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

        {/* Sample posts */}
        {analysis.sample_posts && analysis.sample_posts.length > 0 && (
          <div className="rounded-lg border p-3 space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Sample Posts Analyzed ({analysis.sample_posts.length})
            </p>
            {analysis.sample_posts.map((post, i) => (
              <div key={i} className="flex items-center gap-2 text-xs">
                <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <span className="font-mono">{post.filename}</span>
                {post.word_count && (
                  <span className="text-muted-foreground">({post.word_count} words)</span>
                )}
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
                className="text-sm text-primary hover:underline flex items-center gap-1"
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

function GenerateSection() {
  const queryClient = useQueryClient();
  const [pitchTaskId, setPitchTaskId] = useState<number | null>(null);
  const [genTaskId, setGenTaskId] = useState<number | null>(null);
  const [editedPitch, setEditedPitch] = useState<{ title: string; sections: string[]; rationale: string; notes: string } | null>(null);

  const { data: ghStatus } = useQuery({ queryKey: ["github", "status"], queryFn: githubApi.status });
  const { data: history } = useQuery({ queryKey: ["pipeline", "history"], queryFn: pipelineApi.history });

  // Resume active tasks on mount
  useEffect(() => {
    if (pitchTaskId || genTaskId) return;
    if (!history?.length) return;

    const running = history.find((r) => r.status === "running");
    if (running) {
      if (running.task_type === "pitch") setPitchTaskId(running.id);
      else if (running.task_type === "generate") setGenTaskId(running.id);
      return;
    }

    // Resume pitch awaiting approval
    const pitch = history.find((r) => r.task_type === "pitch" && r.status === "completed" && r.result?.phase === "pitch");
    if (pitch && !history.some((r) => r.task_type === "generate" && r.status === "completed")) {
      setPitchTaskId(pitch.id);
    }
  }, [history, pitchTaskId, genTaskId]);

  const pitchStream = useTaskStream(pitchTaskId);
  const genStream = useTaskStream(genTaskId);

  // When pitch completes, populate editable pitch
  useEffect(() => {
    if (pitchStream.status === "completed" && pitchStream.result?.phase === "pitch" && !editedPitch) {
      setEditedPitch({
        title: pitchStream.result.title || "",
        sections: pitchStream.result.sections || [],
        rationale: pitchStream.result.rationale || "",
        notes: "",
      });
      queryClient.invalidateQueries({ queryKey: ["pipeline", "history"] });
    } else if (pitchStream.status === "failed") {
      toast.error(pitchStream.errorMessage || "Failed to generate idea");
      queryClient.invalidateQueries({ queryKey: ["pipeline", "history"] });
    }
  }, [pitchStream.status, pitchStream.result, pitchStream.errorMessage, editedPitch, queryClient]);

  // When generation completes
  useEffect(() => {
    if (genStream.status === "completed") {
      toast.success("Blog post published as PR!");
      queryClient.invalidateQueries({ queryKey: ["pipeline", "history"] });
    } else if (genStream.status === "failed") {
      toast.error(genStream.errorMessage || "Generation failed");
      queryClient.invalidateQueries({ queryKey: ["pipeline", "history"] });
    }
  }, [genStream.status, genStream.errorMessage, queryClient]);

  const startPitch = useMutation({
    mutationFn: pipelineApi.pitch,
    onSuccess: (data) => {
      setPitchTaskId(data.task_id);
      setGenTaskId(null);
      setEditedPitch(null);
    },
    onError: (error) => toast.error(error.message),
  });

  const approvePitch = useMutation({
    mutationFn: () => pipelineApi.approve(editedPitch!),
    onSuccess: (data) => {
      setGenTaskId(data.task_id);
      toast.success("Generating full post and creating PR...");
    },
    onError: (error) => toast.error(error.message),
  });

  const canGenerate = ghStatus?.connected && ghStatus?.repo_full_name && ghStatus?.analysis_verified;
  const isPitching = pitchTaskId && pitchStream.status === "running";
  const isPitchReady = pitchStream.status === "completed" && pitchStream.result?.phase === "pitch" && editedPitch;
  const isGenerating = genTaskId && genStream.status === "running";
  const isPublished = genStream.status === "completed" && genStream.result?.pr_url;

  const handleReset = () => {
    setPitchTaskId(null); setGenTaskId(null); setEditedPitch(null);
    pitchStream.reset(); genStream.reset();
  };

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold tracking-tight">Generate Blog Post</h2>

      <Card>
        <CardContent className="pt-6">
          {/* Pitching */}
          {isPitching ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                <span className="font-medium">Generating blog post idea...</span>
                {pitchStream.isConnected && (
                  <Badge variant="outline" className="text-xs gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />
                    Live
                  </Badge>
                )}
              </div>
              <ActivityLog entries={pitchStream.activityLog} />
            </div>

          /* Pitch ready — review the idea */
          ) : isPitchReady && !isGenerating && !isPublished ? (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <Sparkles className="h-5 w-5 text-primary" />
                <div>
                  <p className="font-medium">Blog post idea — review before generating</p>
                  <p className="text-sm text-muted-foreground">Edit the title, sections, or add notes, then approve</p>
                </div>
              </div>

              {/* Title */}
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Title</Label>
                <Input
                  value={editedPitch.title}
                  onChange={(e) => setEditedPitch({ ...editedPitch, title: e.target.value })}
                />
              </div>

              {/* Rationale */}
              {editedPitch.rationale && (
                <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Why this topic</p>
                  <p>{editedPitch.rationale}</p>
                </div>
              )}

              {/* Pitch details from result */}
              {pitchStream.result?.target_audience && (
                <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Target audience</p>
                  <p>{pitchStream.result.target_audience}</p>
                </div>
              )}

              {/* Editable sections */}
              <div className="space-y-2">
                <Label className="text-sm font-medium">Sections / Outline</Label>
                {editedPitch.sections.map((section, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <span className="text-xs text-muted-foreground w-5 text-right shrink-0">{i + 1}.</span>
                    <Input
                      value={section}
                      onChange={(e) => {
                        const updated = [...editedPitch.sections];
                        updated[i] = e.target.value;
                        setEditedPitch({ ...editedPitch, sections: updated });
                      }}
                      className="text-sm"
                    />
                  </div>
                ))}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditedPitch({ ...editedPitch, sections: [...editedPitch.sections, ""] })}
                  className="text-xs"
                >
                  + Add section
                </Button>
              </div>

              {/* SEO keywords */}
              {(pitchStream.result?.seo_keywords as string[] | undefined)?.length ? (
                <div className="flex flex-wrap gap-1.5">
                  <span className="text-xs text-muted-foreground mr-1">SEO keywords:</span>
                  {(pitchStream.result!.seo_keywords as string[]).map((kw: string) => (
                    <Badge key={kw} variant="outline" className="text-xs">{kw}</Badge>
                  ))}
                </div>
              ) : null}

              {/* User notes */}
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Additional notes (optional)</Label>
                <Textarea
                  placeholder="Any specific instructions, links to include, points to emphasize..."
                  value={editedPitch.notes}
                  onChange={(e) => setEditedPitch({ ...editedPitch, notes: e.target.value })}
                  rows={2}
                  className="text-sm"
                />
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-1">
                <Button
                  onClick={() => approvePitch.mutate()}
                  disabled={approvePitch.isPending || !editedPitch.title}
                >
                  {approvePitch.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                  Approve & Generate
                </Button>
                <Button variant="outline" onClick={() => startPitch.mutate()} disabled={startPitch.isPending}>
                  <RefreshCw className="mr-2 h-4 w-4" />
                  New idea
                </Button>
                <Button variant="ghost" onClick={handleReset}>Discard</Button>
              </div>
            </div>

          /* Generating full post + creating PR */
          ) : isGenerating ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                <span className="font-medium">Writing full post & creating PR...</span>
                {genStream.isConnected && (
                  <Badge variant="outline" className="text-xs gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />
                    Live
                  </Badge>
                )}
              </div>
              <ActivityLog entries={genStream.activityLog} />
            </div>

          /* Published */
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

          /* Failed */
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

          /* Idle */
          ) : (
            <div className="flex flex-col items-center gap-4 py-4">
              <div className="text-center">
                <Sparkles className="h-10 w-10 text-primary mx-auto mb-3" />
                <p className="font-medium">Ready to generate a new blog post</p>
                <p className="text-sm text-muted-foreground mt-1">
                  BlogPilot will propose an idea for you to review, then generate the full post
                </p>
              </div>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger>
                    <span>
                      <Button size="lg" onClick={() => startPitch.mutate()} disabled={!canGenerate || startPitch.isPending}>
                        {startPitch.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                        Generate Idea
                      </Button>
                    </span>
                  </TooltipTrigger>
                  {!canGenerate && (
                    <TooltipContent>
                      <p>{!ghStatus?.analysis_verified ? "Verify the repository analysis first" : "Connect GitHub and select a repository first"}</p>
                    </TooltipContent>
                  )}
                </Tooltip>
              </TooltipProvider>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function HistorySection() {
  const { data: history, isLoading } = useQuery({
    queryKey: ["pipeline", "history"],
    queryFn: pipelineApi.history,
  });

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold tracking-tight">Generation History</h2>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : !history?.length ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            No blog posts generated yet. Click "Generate Blog Post" to get started.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {history.map((run) => (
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
                      {run.result?.generated_title || run.result?.title || (run.task_type === "pitch" ? "Blog Post Idea" : "Blog Post Generation")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(run.started_at).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Badge
                    variant={
                      run.status === "completed" ? "default" : run.status === "failed" ? "destructive" : "secondary"
                    }
                  >
                    {run.status}
                  </Badge>
                  {run.result?.pr_url && (
                    <a href={run.result.pr_url} target="_blank" rel="noopener noreferrer">
                      <Button variant="ghost" size="sm">
                        <ExternalLink className="h-4 w-4" />
                      </Button>
                    </a>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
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
