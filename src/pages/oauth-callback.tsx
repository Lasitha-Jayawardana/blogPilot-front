import { useEffect, useRef } from "react";
import { useSearchParams, useNavigate } from "react-router";
import { Loader2 } from "lucide-react";

export function GitHubCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const called = useRef(false);

  useEffect(() => {
    if (called.current) return;
    called.current = true;

    const code = searchParams.get("code");
    const state = searchParams.get("state");
    const error = searchParams.get("error");

    if (error) {
      navigate("/dashboard?github=error");
      return;
    }

    if (code && state) {
      fetch(`/api/github/callback?code=${code}&state=${state}`, {
        credentials: "include",
        redirect: "manual",
      })
        .then((res) => {
          if (res.ok || res.status === 200) {
            navigate("/dashboard?github=connected");
          } else {
            navigate("/dashboard?github=error");
          }
        })
        .catch(() => navigate("/dashboard?github=error"));
    } else {
      navigate("/dashboard");
    }
  }, [searchParams, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center gap-3">
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
      <span className="text-muted-foreground">Connecting GitHub...</span>
    </div>
  );
}

export function GoogleCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const called = useRef(false);

  useEffect(() => {
    if (called.current) return;
    called.current = true;

    const code = searchParams.get("code");
    const state = searchParams.get("state");
    const error = searchParams.get("error");

    if (error) {
      navigate("/dashboard?google=error");
      return;
    }

    if (code && state) {
      fetch(`/api/search-console/callback?code=${code}&state=${state}`, {
        credentials: "include",
        redirect: "manual",
      })
        .then((res) => {
          if (res.ok || res.status === 200) {
            navigate("/dashboard?google=connected");
          } else {
            navigate("/dashboard?google=error");
          }
        })
        .catch(() => navigate("/dashboard?google=error"));
    } else {
      navigate("/dashboard");
    }
  }, [searchParams, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center gap-3">
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
      <span className="text-muted-foreground">Connecting Google Analytics...</span>
    </div>
  );
}
