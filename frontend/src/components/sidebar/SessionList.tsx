"use client";

import { useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { Plus, Download, Upload, Trash2, MessageSquare } from "lucide-react";

export function SessionList() {
  const router = useRouter();
  const params = useParams();
  const sessions = useStore((s) => s.sessions);
  const fetchSessions = useStore((s) => s.fetchSessions);
  const deleteSession = useStore((s) => s.deleteSession);
  const exportSession = useStore((s) => s.exportSession);
  const importSession = useStore((s) => s.importSession);
  const openSessionSettings = useStore((s) => s.openSessionSettings);
  const showSessionList = useStore((s) => s.showSessionList);

  const currentId = params?.id as string | undefined;

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  if (!showSessionList) return null;

  return (
    <motion.div
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 280, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="border-r border-border bg-muted/20 flex flex-col h-full shrink-0 overflow-hidden"
      style={{ width: 280 }}
    >
      {/* 头部 */}
      <div className="p-3 border-b border-border">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-semibold text-sm">💬 群聊列表</h2>
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={importSession} title="导入会话">
              <Upload className="h-3.5 w-3.5" />
            </Button>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={openSessionSettings} title="新建会话">
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* 列表 */}
      <ScrollArea className="flex-1">
        {sessions.length === 0 ? (
          <div className="p-4 text-center text-sm text-muted-foreground">
            <p>暂无会话</p>
            <Button variant="link" size="sm" onClick={openSessionSettings} className="mt-1">
              创建第一个会话
            </Button>
          </div>
        ) : (
          <div className="p-1.5 space-y-0.5">
            {sessions.map((session) => (
              <div
                key={session.id}
                className={cn(
                  "group flex items-center gap-2 rounded-lg px-3 py-2 cursor-pointer transition-colors",
                  currentId === session.id
                    ? "bg-primary/10 text-primary"
                    : "hover:bg-muted"
                )}
                onClick={() => router.push(`/sessions/${session.id}`)}
              >
                <MessageSquare className="h-4 w-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm truncate">{session.group_name || session.problem || "未命名群聊"}</p>
                  <p className="text-xs text-muted-foreground">
                    {session.status === "ended" ? "✅ 已结束" :
                     session.status === "discussing" ? "💬 群聊中" : "⏳ 待开始"}
                    · {session.player_count} 位群员
                  </p>
                </div>
                <div className="hidden group-hover:flex items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={(e) => { e.stopPropagation(); exportSession(session.id); }}
                    title="导出"
                  >
                    <Download className="h-3 w-3" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-destructive hover:text-destructive"
                    onClick={(e) => { e.stopPropagation(); deleteSession(session.id); }}
                    title="删除"
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </ScrollArea>
    </motion.div>
  );
}
