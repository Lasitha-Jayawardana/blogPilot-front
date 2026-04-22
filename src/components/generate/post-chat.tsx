import { useState, useRef, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { postsApi, type ActivityLogEntry } from "@/lib/api";
import { useTaskStream } from "@/hooks/use-task-stream";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ActivityLog } from "@/components/activity-log";
import {
  Send,
  Loader2,
  User,
  Bot,
  GitCommitHorizontal,
  X,
} from "lucide-react";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  taskId?: number;
  activityLog?: ActivityLogEntry[];
}

interface Props {
  generationTaskId: number;
  postTitle: string;
  onClose: () => void;
}

export function PostChat({ generationTaskId, postTitle, onClose }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null);

  const stream = useTaskStream(activeTaskId);

  // When task completes, finalize the assistant message
  useEffect(() => {
    if (!activeTaskId) return;
    if (stream.status === "completed" && stream.result?.reply) {
      const reply = stream.result.reply;
      const log = stream.activityLog;
      setMessages((prev) => {
        const updated = [...prev];
        const lastIdx = updated.length - 1;
        if (lastIdx >= 0 && updated[lastIdx].role === "assistant") {
          updated[lastIdx] = { ...updated[lastIdx], content: reply, activityLog: log };
        }
        return updated;
      });
      setActiveTaskId(null);
    } else if (stream.status === "failed") {
      const err = stream.errorMessage || "Something went wrong";
      setMessages((prev) => {
        const updated = [...prev];
        const lastIdx = updated.length - 1;
        if (lastIdx >= 0 && updated[lastIdx].role === "assistant") {
          updated[lastIdx] = { ...updated[lastIdx], content: `Error: ${err}` };
        }
        return updated;
      });
      setActiveTaskId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stream.status]);

  // Auto-scroll the messages container — but only when user hasn't scrolled up.
  // Uses scrollTop instead of scrollIntoView to avoid bubbling to ancestor
  // scroll containers (which would jump the entire dashboard page).
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const userScrolledUpRef = useRef(false);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    userScrolledUpRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight > 150;
  };

  const scrollToBottom = () => {
    const el = scrollContainerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  };

  // Scroll to bottom when messages change (new user msg or reply arrives)
  useEffect(() => {
    if (!userScrolledUpRef.current) {
      scrollToBottom();
    }
  }, [messages]);

  // Always scroll when the user sends a new message
  const prevMessageCountRef = useRef(0);
  useEffect(() => {
    if (messages.length > prevMessageCountRef.current) {
      const newest = messages[messages.length - 2];
      if (newest?.role === "user") {
        userScrolledUpRef.current = false;
        scrollToBottom();
      }
    }
    prevMessageCountRef.current = messages.length;
  }, [messages]);

  const sendMessage = useMutation({
    mutationFn: (message: string) => {
      // Send last 2 completed pairs (user+assistant with content) for context
      const completed = messages.filter((m) => m.content);
      const recentHistory = completed.slice(-4).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      return postsApi.chat.send(message, generationTaskId, recentHistory.length > 0 ? recentHistory : undefined);
    },
    onSuccess: (data) => {
      setActiveTaskId(data.task_id);
    },
    onError: (error) => {
      setMessages((prev) => {
        const updated = [...prev];
        const lastIdx = updated.length - 1;
        if (lastIdx >= 0 && updated[lastIdx].role === "assistant") {
          updated[lastIdx] = {
            ...updated[lastIdx],
            content: `Error: ${error.message}`,
          };
        }
        return updated;
      });
    },
  });

  const handleSend = () => {
    const msg = input.trim();
    if (!msg || sendMessage.isPending || activeTaskId) return;

    setInput("");
    setMessages((prev) => [
      ...prev,
      { role: "user", content: msg },
      { role: "assistant", content: "" }, // placeholder
    ]);
    sendMessage.mutate(msg);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const isLoading = !!activeTaskId;

  return (
    <div className="flex flex-col h-full border rounded-lg bg-background">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-medium truncate">Chat: {postTitle}</h3>
          <p className="text-xs text-muted-foreground">
            Ask questions or request changes to this post
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose} className="h-7 w-7 p-0">
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Messages */}
      <div ref={scrollContainerRef} onScroll={handleScroll} className="flex-1 overflow-y-auto px-4 py-3 space-y-4 min-h-0">
        {messages.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            <Bot className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">
              Ask anything about this post or request changes.
            </p>
            <p className="text-xs mt-1">
              The agent can read and edit the post directly on the PR branch.
            </p>
          </div>
        )}

        {messages.map((msg, i) => (
          <div key={i} className="flex gap-2">
            <div className="shrink-0 mt-0.5">
              {msg.role === "user" ? (
                <div className="h-6 w-6 rounded-full bg-primary/10 flex items-center justify-center">
                  <User className="h-3.5 w-3.5 text-primary" />
                </div>
              ) : (
                <div className="h-6 w-6 rounded-full bg-violet-500/10 flex items-center justify-center">
                  <Bot className="h-3.5 w-3.5 text-violet-600" />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              {msg.role === "user" ? (
                <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
              ) : msg.content ? (
                <div className="text-sm whitespace-pre-wrap prose prose-sm dark:prose-invert max-w-none">
                  {msg.content}
                </div>
              ) : isLoading && i === messages.length - 1 ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>{stream.currentStep === "chatting" ? "Thinking..." : "Preparing..."}</span>
                  </div>
                  {stream.activityLog.length > 0 && (
                    <ActivityLog
                      entries={stream.activityLog}
                      compact
                      defaultOpen
                    />
                  )}
                </div>
              ) : null}

              {/* Show commit indicator if the agent made changes */}
              {msg.activityLog?.some((l) =>
                l.message.toLowerCase().includes("committed")
              ) && (
                <Badge
                  variant="outline"
                  className="text-[10px] gap-1 mt-1"
                >
                  <GitCommitHorizontal className="h-3 w-3" />
                  Changes committed to branch
                </Badge>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Input */}
      <div className="border-t px-4 py-3">
        <div className="flex gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about the post or request changes..."
            className="resize-none min-h-[40px] max-h-[120px] text-sm"
            rows={1}
            disabled={isLoading}
          />
          <Button
            size="sm"
            onClick={handleSend}
            disabled={!input.trim() || isLoading}
            className="h-10 w-10 p-0 shrink-0"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
