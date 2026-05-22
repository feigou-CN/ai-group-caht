"use client";

import { useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChatView } from "@/components/chat/ChatView";
import { SessionList } from "@/components/sidebar/SessionList";
import { PlayerPanel } from "@/components/sidebar/PlayerPanel";
import { ResourceDrawer } from "@/components/sidebar/ResourceDrawer";
import { ThoughtDrawer } from "@/components/drawers/ThoughtDrawer";
import { ForceConfirmModal } from "@/components/modals/ForceConfirmModal";
import { SessionSettings } from "@/components/modals/SessionSettings";
import { InviteModal } from "@/components/modals/InviteModal";
import { GroupHeader } from "./GroupHeader";
import { useStore } from "@/lib/store";
import { wsClient } from "@/lib/ws";
import * as api from "@/lib/api";
import { CampStatus } from "@/components/sidebar/CampStatus";
import { BookOpen, Pause, Play, Sidebar, UserPlus } from "lucide-react";

export default function SessionPage() {
  const params = useParams();
  const sessionId = params.id as string;

  const currentSession = useStore((s) => s.currentSession);
  const speeches = useStore((s) => s.speeches);
  const connectionStatus = useStore((s) => s.connectionStatus);
  const typingPlayers = useStore((s) => s.typingPlayers);
  const loadSession = useStore((s) => s.loadSession);
  const sendSpeech = useStore((s) => s.sendSpeech);
  const sendCommand = useStore((s) => s.sendCommand);
  const requestThought = useStore((s) => s.requestThought);
  const toggleSessionList = useStore((s) => s.toggleSessionList);
  const toggleResourceDrawer = useStore((s) => s.toggleResourceDrawer);
  const kickMember = useStore((s) => s.kickMember);
  const muteMember = useStore((s) => s.muteMember);
  const unmuteMember = useStore((s) => s.unmuteMember);
  const openInviteModal = useStore((s) => s.openInviteModal);
  const discussionPaused = useStore((s) => s.discussionPaused);
  const pauseDiscussion = useStore((s) => s.pauseDiscussion);

  // 加载会话
  useEffect(() => {
    if (sessionId) {
      loadSession(sessionId);
    }
    return () => {
      wsClient.disconnect();
    };
  }, [sessionId, loadSession]);

  const handleSend = useCallback((content: string) => { sendSpeech(content); }, [sendSpeech]);
  const handleCommand = useCallback((command: string) => { sendCommand(command); }, [sendCommand]);
  const handlePlayerClick = useCallback(
    (playerId: string, playerName: string) => { requestThought(playerId, playerName); },
    [requestThought]
  );

  const handleStartDiscussion = async () => {
    try {
      await api.startDiscussion(sessionId);
    } catch (e) {
      console.error("启动讨论失败:", e);
    }
  };

  if (!currentSession) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center">
          <p className="text-lg text-muted-foreground">加载中...</p>
        </motion.div>
      </div>
    );
  }

  const statusBadge = () => {
    switch (currentSession.status) {
      case "ended":
        return <Badge variant="secondary">✅ 已结束</Badge>;
      case "discussing":
        return <Badge variant="default">💬 群聊中</Badge>;
      default:
        return <Badge variant="outline">⏳ 待开始</Badge>;
    }
  };

  const showStartButton =
    currentSession.status === "waiting_problem" ||
    (currentSession.players.length > 0 && currentSession.rounds.length === 0);

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <SessionList />

      <div className="flex-1 flex flex-col min-h-0 min-w-0">
        {/* 顶部栏 */}
        <header className="border-b border-border px-4 py-2 flex items-center gap-3 shrink-0">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={toggleSessionList} title="切换群聊列表">
            <Sidebar className="h-4 w-4" />
          </Button>

          <div className="flex-1 min-w-0">
            <GroupHeader
              groupName={currentSession.group_name || ""}
              groupTopic={currentSession.group_topic || ""}
            />
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              {statusBadge()}
              <span>{currentSession.players.length} 位群员</span>
              <span className="flex items-center gap-1">
                <span className={`h-1.5 w-1.5 rounded-full ${
                  connectionStatus === "connected" ? "bg-green-500" :
                  connectionStatus === "connecting" ? "bg-yellow-500" : "bg-red-500"
                }`} />
                {connectionStatus === "connected" ? "已连接" :
                 connectionStatus === "connecting" ? "连接中" : "未连接"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {showStartButton && currentSession.status !== "ended" ? (
              <Button size="sm" onClick={handleStartDiscussion} className="gap-1">
                <Play className="h-3.5 w-3.5" />
                开始群聊
              </Button>
            ) : currentSession.status === "discussing" && discussionPaused ? (
              <Button size="sm" onClick={pauseDiscussion} className="gap-1">
                <Play className="h-3.5 w-3.5" />
                继续群聊
              </Button>
            ) : currentSession.status === "discussing" && !discussionPaused ? (
              <Button size="sm" onClick={pauseDiscussion} variant="outline" className="gap-1">
                <Pause className="h-3.5 w-3.5" />
                暂停群聊
              </Button>
            ) : null}
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={openInviteModal} title="拉人进群">
              <UserPlus className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={toggleResourceDrawer} title="资源库">
              <BookOpen className="h-4 w-4" />
            </Button>
          </div>
        </header>

        {/* 主体 */}
        <div className="flex-1 flex overflow-hidden">
          <div className="flex-1 flex flex-col min-h-0 min-w-0">
            <ChatView
              speeches={speeches}
              onSend={handleSend}
              onCommand={handleCommand}
              onPlayerClick={handlePlayerClick}
            />
          </div>

          {/* 右侧群员列表 */}
          <div className="w-56 border-l border-border bg-muted/10 hidden md:flex flex-col shrink-0">
            <div className="p-2 border-b border-border flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">🎭 群员</span>
              <Button variant="ghost" size="icon" className="h-5 w-5" onClick={openInviteModal} title="拉人">
                <UserPlus className="h-3 w-3" />
              </Button>
            </div>
            <CampStatus
              camps={currentSession.camps ?? []}
              players={currentSession.players}
              isVictoryPhase={currentSession.is_victory_phase ?? false}
              winningCampId={currentSession.winning_camp_id ?? null}
            />
            <PlayerPanel
              players={currentSession.players}
              camps={currentSession.camps ?? []}
              typingPlayers={typingPlayers}
              onPlayerClick={handlePlayerClick}
              onKick={kickMember}
              onMute={muteMember}
              onUnmute={unmuteMember}
            />
          </div>

          <ResourceDrawer />
        </div>
      </div>

      {/* 弹窗 */}
      <ThoughtDrawer />
      <ForceConfirmModal />
      <SessionSettings />
      <InviteModal />
    </div>
  );
}
