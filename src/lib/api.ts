// Always use relative /api path — Vite proxy forwards to backend in dev
const API_BASE = "/api";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options?.headers },
    ...options,
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: "Request failed" }));
    throw new Error(error.detail || `HTTP ${res.status}`);
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

// Auth
export const authApi = {
  signup: (data: { email: string; password: string; name: string }) =>
    request("/auth/signup", { method: "POST", body: JSON.stringify(data) }),
  login: (data: { email: string; password: string }) =>
    request<{ access_token: string }>("/auth/login", { method: "POST", body: JSON.stringify(data) }),
  logout: () => request("/auth/logout", { method: "POST" }),
  me: () => request<User>("/auth/me"),
};

// GitHub
export const githubApi = {
  connect: () => request<{ url: string }>("/github/connect"),
  status: () => request<GitHubConnection>("/github/status"),
  repos: () => request<Repo[]>("/github/repos"),
  selectRepo: (repo_full_name: string) =>
    request<GitHubConnection>("/github/select-repo", {
      method: "POST",
      body: JSON.stringify({ repo_full_name }),
    }),
  branches: () => request<Array<{ name: string; protected: boolean }>>("/github/branches"),
  updateSettings: (data: { branch?: string }) =>
    request("/github/settings", { method: "POST", body: JSON.stringify(data) }),
  analyze: () => request<{ task_id: number }>("/github/analyze", { method: "POST" }),
  verifyAnalysis: (verified: boolean, user_instructions?: string | null) =>
    request("/github/verify-analysis", {
      method: "POST",
      body: JSON.stringify({ verified, user_instructions }),
    }),
  disconnect: () => request("/github/disconnect", { method: "DELETE" }),
};

// Search Console
export const searchConsoleApi = {
  connect: () => request<{ url: string }>("/search-console/connect"),
  status: () => request<SearchConsoleConnection>("/search-console/status"),
  sites: () => request<SearchConsoleSite[]>("/search-console/sites"),
  selectSite: (site_url: string, site_name: string) =>
    request<SearchConsoleConnection>("/search-console/select-site", {
      method: "POST",
      body: JSON.stringify({ site_url, site_name }),
    }),
  disconnect: () => request("/search-console/disconnect", { method: "DELETE" }),
};

// Posts — improve existing + generate new
export const postsApi = {
  improve: {
    analyze: (filename: string) =>
      request<{ task_id: number }>("/posts/improve/analyze", {
        method: "POST",
        body: JSON.stringify({ filename }),
      }),
    apply: (filename: string, approved_findings: Finding[], analyze_task_id?: number) =>
      request<{ task_id: number }>("/posts/improve/apply", {
        method: "POST",
        body: JSON.stringify({ filename, approved_findings, analyze_task_id }),
      }),
  },
  generate: {
    pitch: () => request<{ task_id: number }>("/posts/generate/pitch", { method: "POST" }),
    create: (data: { title: string; rationale?: string; sections?: string[]; notes?: string; pitch_task_id?: number }) =>
      request<{ task_id: number }>("/posts/generate/create", {
        method: "POST",
        body: JSON.stringify(data),
      }),
  },
  ideas: {
    list: () => request<Idea[]>("/posts/ideas"),
    delete: (ideaId: number) => request(`/posts/ideas/${ideaId}/with-generations`, { method: "DELETE" }),
  },
  chat: {
    send: (message: string, generation_task_id: number, history?: Array<{ role: string; content: string }>) =>
      request<{ task_id: number }>("/posts/chat", {
        method: "POST",
        body: JSON.stringify({ message, generation_task_id, history }),
      }),
  },
  generations: {
    closePr: (taskId: number) => request(`/posts/generations/${taskId}/close-pr`, { method: "POST" }),
    delete: (taskId: number) => request(`/posts/generations/${taskId}`, { method: "DELETE" }),
  },
  history: () => request<PostHistoryItem[]>("/posts/history"),
};

// Unified task system
export const taskApi = {
  get: (taskId: number) => request<BackgroundTask>(`/tasks/${taskId}`),
  streamUrl: (taskId: number) => `${API_BASE}/tasks/${taskId}/stream`,
  active: (taskType: string) => request<BackgroundTask | null>(`/tasks/active/${taskType}`),
};

// Types
export interface User {
  id: number;
  email: string;
  name: string;
  created_at: string;
}

export interface ProductContext {
  name: string;
  description: string;
  target_audience: string;
  key_features: string[];
  industry: string;
}

export interface RepoAnalysis {
  product?: ProductContext;
  ssg: string;
  ssg_version?: string | null;
  ci_cd?: string;
  content_directory: string;
  file_naming?: string;
  frontmatter?: {
    required_fields?: string[];
    field_details?: Record<string, string>;
    constant_fields?: Record<string, string>;
    optional_fields?: string[];
  };
  body_format?: {
    type?: string;
    description?: string;
    image_handling?: string;
    internal_links?: string;
  };
  body_structure?: {
    section_template?: string;
    opening_pattern?: string;
    closing_pattern?: string;
    list_usage?: string;
    image_placement?: string;
    uses_callouts?: boolean;
    uses_tables?: boolean;
    uses_blockquotes?: boolean;
    uses_faq_block?: boolean;
    uses_cta_links?: boolean;
    rich_components?: string[];
  };
  markup_examples?: {
    frontmatter?: string;
    section_template?: string;
    faq_block?: string;
    table?: string;
    callout?: string;
    blockquote?: string;
    cta_link?: string;
  };
  writing_style?: {
    tone?: string;
    avg_word_count?: number;
    uses_code_blocks?: boolean;
    uses_images?: boolean;
  };
  existing_posts?: Array<{
    filename: string;
    title: string;
  }>;
  warnings?: string[];
  summary: string;
}

export interface GitHubConnection {
  connected: boolean;
  github_username: string | null;
  repo_full_name: string | null;
  repo_default_branch: string | null;
  detected_ssg: string | null;
  content_directory: string | null;
  connected_at: string | null;
  repo_analysis: RepoAnalysis | null;
  analysis_verified: boolean;
  user_instructions: string | null;
}

export interface SearchConsoleConnection {
  connected: boolean;
  site_url: string | null;
  site_name: string | null;
  connected_at: string | null;
}

export interface Repo {
  full_name: string;
  name: string;
  default_branch: string;
  description: string | null;
  html_url: string;
}

export interface SearchConsoleSite {
  site_url: string;
  permission_level: string;
}

export interface ActivityLogEntry {
  timestamp: string;
  message: string;
  type: "info" | "success" | "warning" | "tool" | "thinking";
}

export interface BackgroundTask {
  id: number;
  task_type: string;
  status: string;
  current_step: string | null;
  result: Record<string, any> | null;
  error_message: string | null;
  activity_log: ActivityLogEntry[];
  meta: Record<string, any>;
  started_at: string;
  completed_at: string | null;
}

export interface PostHistoryItem {
  id: number;
  task_type: string;
  status: string;
  current_step: string | null;
  result: Record<string, any> | null;
  error_message: string | null;
  activity_log: ActivityLogEntry[];
  meta: Record<string, any>;
  started_at: string;
  completed_at: string | null;
}

export interface SectionSpec {
  heading: string;
  kind: "prose" | "steps" | "table" | "checklist" | "faq" | "code" | "comparison" | "callout";
  intent: string;
}

export interface ProductTieIn {
  section_index: number;
  angle: string;
}

export interface BlogPitch {
  title: string;
  rationale: string;
  target_audience: string;
  archetype: string;
  hook: string;
  promise: string;
  sections: string[];
  section_specs: SectionSpec[];
  product_tie_in: ProductTieIn;
  search_intent: string;
  primary_keyword: string;
  secondary_keywords: string[];
  long_tail_variants: string[];
  serp_feature_target: string;
  aeo_angle: string;
  estimated_words: number;
  seo_keywords: string[];
}

export interface IdeaGeneration {
  id: number;
  status: string;
  pr_url: string | null;
  pr_closed: boolean;
  generated_title: string | null;
  created_at: string | null;
  activity_log: ActivityLogEntry[];
  error_message: string | null;
}

export interface Idea {
  id: number;
  title: string;
  rationale: string;
  target_audience: string;
  archetype: string;
  hook: string;
  promise: string;
  sections: string[];
  section_specs: SectionSpec[];
  product_tie_in: ProductTieIn;
  search_intent: string;
  primary_keyword: string;
  secondary_keywords: string[];
  long_tail_variants: string[];
  serp_feature_target: string;
  aeo_angle: string;
  seo_keywords: string[];
  estimated_words: number | null;
  status: "active" | "archived";
  created_at: string | null;
  activity_log: ActivityLogEntry[];
  generations: IdeaGeneration[];
}

export interface Finding {
  category: "seo" | "aeo" | "content" | "technical";
  severity: "high" | "medium" | "low";
  issue: string;
  suggestion: string;
  current: string | null;
  proposed: string | null;
}

export interface SearchPerformance {
  page_url: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
  queries: Array<{
    query: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }>;
}
