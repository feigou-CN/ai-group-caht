"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SessionSettings } from "@/components/modals/SessionSettings";
import { ApiSettings } from "@/components/modals/ApiSettings";
import { useStore } from "@/lib/store";
import { MessageSquare, Upload, Plus, Settings, ArrowRight } from "lucide-react";

const statusLabel: Record<string, string> = {
  ended: "✅ 已结束",
  discussing: "💬 群聊中",
  waiting_problem: "⏳ 待开始",
};

export default function Home() {
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const sessions = useStore((s) => s.sessions);
  const fetchSessions = useStore((s) => s.fetchSessions);
  const openSessionSettings = useStore((s) => s.openSessionSettings);
  const openApiSettings = useStore((s) => s.openApiSettings);
  const updateEditingConfig = useStore((s) => s.updateEditingConfig);
  const importSession = useStore((s) => s.importSession);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const handleStart = () => {
    updateEditingConfig({ problem: question.trim() });
    openSessionSettings();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleStart();
    }
  };

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <SessionSettings />
      <ApiSettings />

      {/* 主内容 */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* 顶部栏 */}
        <header className="flex items-center justify-between px-6 py-3 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-xl">💬</span>
            <span className="text-sm font-semibold text-muted-foreground">AI 群聊</span>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={importSession} className="gap-1.5">
              <Upload className="h-4 w-4" />
              导入
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={openApiSettings} title="API 设置">
              <Settings className="h-4 w-4" />
            </Button>
            <Button variant="default" size="sm" onClick={openSessionSettings} className="gap-1.5">
              <Plus className="h-4 w-4" />
              新建
            </Button>
          </div>
        </header>

        {/* 中间区域 */}
        <div className="flex-1 flex flex-col items-center justify-center px-4 min-h-0 overflow-y-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-xl space-y-6 pt-8"
          >
            {/* Logo & 标题 */}
            <div className="text-center space-y-2">
              <motion.div
                initial={{ scale: 0.8 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.1 }}
                className="text-5xl mb-3"
              >
                🤖
              </motion.div>
              <h1 className="text-2xl font-bold">AI 群聊</h1>
              <p className="text-sm text-muted-foreground">
                AI 群友自由聊天，可选指定话题
              </p>
            </div>

            {/* 输入框 */}
            <div className="space-y-3">
              <div className="flex gap-2">
                <Input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="可选：输入讨论话题..."
                  className="flex-1 h-12 text-base"
                />
                <Button
                  onClick={handleStart}
                  className="h-12 px-6 gap-2"
                >
                  创建群聊
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* 历史记录 */}
            {sessions.length > 0 && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="pt-6"
              >
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-xs font-medium text-muted-foreground tracking-wide uppercase">
                    历史记录
                  </span>
                  <div className="flex-1 h-px bg-border" />
                </div>

                <div className="space-y-1">
                  {sessions.slice(0, 10).map((session, idx) => (
                    <motion.div
                      key={session.id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.05 * idx }}
                      className="group flex items-center gap-3 rounded-lg px-3 py-2.5 cursor-pointer
                        hover:bg-muted transition-colors border border-transparent hover:border-border"
                      onClick={() => router.push(`/sessions/${session.id}`)}
                    >
                      <MessageSquare className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm truncate">
                          {session.group_name || session.problem || "未命名群聊"}
                        </p>
                        <p className="text-xs text-muted-foreground/60">
                          {statusLabel[session.status] || "⏳ 待开始"}
                          {" · "}{session.player_count} 位群员
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 text-muted-foreground/30 group-hover:text-muted-foreground/60 transition-colors" />
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}
          </motion.div>

          {/* 底部留白 */}
          <div className="h-16" />
        </div>
      </div>
    </div>
  );
}
