import { useState, useEffect, useCallback, useRef } from "react";
import { taskApi, type ActivityLogEntry } from "@/lib/api";

interface TaskStreamState {
  status: string | null;
  currentStep: string | null;
  result: Record<string, any> | null;
  errorMessage: string | null;
  activityLog: ActivityLogEntry[];
  isConnected: boolean;
}

export function useTaskStream(taskId: number | null) {
  const [state, setState] = useState<TaskStreamState>({
    status: null,
    currentStep: null,
    result: null,
    errorMessage: null,
    activityLog: [],
    isConnected: false,
  });

  const eventSourceRef = useRef<EventSource | null>(null);

  const disconnect = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
      setState((s) => ({ ...s, isConnected: false }));
    }
  }, []);

  useEffect(() => {
    if (!taskId) {
      disconnect();
      return;
    }

    // Fetch current state first (handles reconnect after navigation)
    taskApi.get(taskId).then((task) => {
      setState({
        status: task.status,
        currentStep: task.current_step,
        result: task.result,
        errorMessage: task.error_message,
        activityLog: task.activity_log || [],
        isConnected: false,
      });

      // Don't open SSE if already done
      if (task.status === "completed" || task.status === "failed") return;

      // Open SSE connection
      const es = new EventSource(taskApi.streamUrl(taskId), { withCredentials: true });
      eventSourceRef.current = es;

      es.onopen = () => {
        setState((s) => ({ ...s, isConnected: true }));
      };

      es.addEventListener("status", (e) => {
        const data = JSON.parse(e.data);
        setState((s) => ({
          ...s,
          status: data.status,
          currentStep: data.current_step,
          result: data.result || s.result,
          errorMessage: data.error_message || s.errorMessage,
        }));
      });

      es.addEventListener("log", (e) => {
        const entry = JSON.parse(e.data) as ActivityLogEntry;
        setState((s) => ({
          ...s,
          activityLog: [...s.activityLog, entry],
        }));
      });

      es.addEventListener("complete", (e) => {
        const data = JSON.parse(e.data);
        setState((s) => ({
          ...s,
          status: data.status,
          result: data.result || s.result,
          errorMessage: data.error_message || s.errorMessage,
          isConnected: false,
        }));
        es.close();
        eventSourceRef.current = null;
      });

      es.onerror = () => {
        taskApi.get(taskId).then((task) => {
          if (task.status === "completed" || task.status === "failed") {
            setState({
              status: task.status,
              currentStep: task.current_step,
              result: task.result,
              errorMessage: task.error_message,
              activityLog: task.activity_log || [],
              isConnected: false,
            });
            es.close();
            eventSourceRef.current = null;
          }
        }).catch(() => {});
      };
    }).catch(() => {});

    return () => disconnect();
  }, [taskId, disconnect]);

  const reset = useCallback(() => {
    disconnect();
    setState({
      status: null,
      currentStep: null,
      result: null,
      errorMessage: null,
      activityLog: [],
      isConnected: false,
    });
  }, [disconnect]);

  return { ...state, reset };
}
