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
  updateSettings: (data: { branch?: string; content_directory?: string }) =>
    request("/github/settings", { method: "POST", body: JSON.stringify(data) }),
  analyze: () => request<{ task_id: number }>("/github/analyze", { method: "POST" }),
  verifyAnalysis: (verified: boolean, user_instructions?: string | null) =>
    request("/github/verify-analysis", {
      method: "POST",
      body: JSON.stringify({ verified, user_instructions }),
    }),
  disconnect: () => request("/github/disconnect", { method: "DELETE" }),
};

// Analytics
export const analyticsApi = {
  connect: () => request<{ url: string }>("/analytics/connect"),
  status: () => request<GAConnection>("/analytics/status"),
  properties: () => request<GAProperty[]>("/analytics/properties"),
  selectProperty: (property_id: string, property_name: string) =>
    request<GAConnection>("/analytics/select-property", {
      method: "POST",
      body: JSON.stringify({ property_id, property_name }),
    }),
  disconnect: () => request("/analytics/disconnect", { method: "DELETE" }),
};

// Pipeline
export const pipelineApi = {
  pitch: () => request<{ task_id: number }>("/pipeline/pitch", { method: "POST" }),
  approve: (data: { title: string; rationale?: string; sections?: string[]; notes?: string }) =>
    request<{ task_id: number }>("/pipeline/approve", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  history: () => request<PipelineHistoryItem[]>("/pipeline/history"),
};

// Unified task system
export const taskApi = {
  get: (taskId: number) => request<BackgroundTask>(`/tasks/${taskId}`),
  streamUrl: (taskId: number) => `${API_BASE}/tasks/${taskId}/stream`,
  active: (taskType: string) => request<BackgroundTask | null>(`/tasks/active/${taskType}`),
  byType: (taskType: string) => request<BackgroundTask[]>(`/tasks/by-type/${taskType}`),
};

// Types
export interface User {
  id: number;
  email: string;
  name: string;
  created_at: string;
}

export interface RepoAnalysis {
  ssg: string;
  ssg_version?: string | null;
  content_directory: string;
  frontmatter_format?: string;
  frontmatter_schema?: {
    required_fields?: string[];
    optional_fields?: string[];
    field_details?: Record<string, string>;
  };
  file_naming?: string;
  writing_style?: {
    avg_word_count?: number;
    tone?: string;
    uses_images?: boolean;
    uses_code_blocks?: boolean;
    heading_structure?: string;
  };
  build_deploy?: {
    ci_cd?: string;
    build_command?: string;
    notes?: string;
  };
  sample_posts?: Array<{
    filename: string;
    title?: string;
    word_count?: number;
    frontmatter_fields?: string[];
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

export interface GAConnection {
  connected: boolean;
  ga_property_id: string | null;
  ga_property_name: string | null;
  connected_at: string | null;
}

export interface Repo {
  full_name: string;
  name: string;
  default_branch: string;
  description: string | null;
  html_url: string;
}

export interface GAProperty {
  property_id: string;
  display_name: string;
}

export interface ActivityLogEntry {
  timestamp: string;
  message: string;
  type: "info" | "success" | "warning" | "tool";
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

export interface PipelineHistoryItem {
  id: number;
  task_type: string;
  status: string;
  current_step: string | null;
  result: Record<string, any> | null;
  error_message: string | null;
  activity_log: ActivityLogEntry[];
  started_at: string;
  completed_at: string | null;
}

export interface BlogPitch {
  title: string;
  rationale: string;
  target_audience: string;
  sections: string[];
  estimated_words: number;
  seo_keywords: string[];
}
