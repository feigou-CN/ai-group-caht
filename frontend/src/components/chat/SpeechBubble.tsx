"use client";

import { type ReactNode } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { Speech, Resource, Camp, Player } from "@/lib/types";
import { useStore } from "@/lib/store";

// ─── 颜色 & 头像 ────────────────────────────────────────────────────

const AVATAR_EMOJIS = [
  "😀", "😎", "🤩", "🧐", "🤓", "😺", "🦊", "🐼",
  "🐨", "🦁", "🐯", "🐸", "🐵", "🦄", "🐲", "🦅",
  "🌈", "🍕", "🎨", "🚀", "🎸", "🏀", "⚽", "🎭",
];

function hashValue(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash);
}

function getPlayerEmoji(name: string): string {
  return AVATAR_EMOJIS[hashValue(name) % AVATAR_EMOJIS.length];
}

// ─── 引用渲染 ───────────────────────────────────────────────────────

function renderReferences(text: string, resources: Resource[], onRefClick: (id: string) => void): ReactNode[] {
  const parts: ReactNode[] = [];
  const regex = /\[引用：(.+?)\]/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    // 添加引用前的文本
    if (match.index > lastIndex) {
      parts.push(<span key={key++}>{text.slice(lastIndex, match.index)}</span>);
    }
    const title = match[1].trim();
    const resource = resources.find(
      (r) => r.title.includes(title) || title.includes(r.title)
    );
    parts.push(
      <Badge
        key={key++}
        variant="outline"
        className="cursor-pointer mx-0.5 px-1.5 py-0 text-xs border-blue-400 text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950"
        onClick={() => resource && onRefClick(resource.id)}
      >
        📎 {title}
      </Badge>
    );
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    parts.push(<span key={key++}>{text.slice(lastIndex)}</span>);
  }
  return parts;
}

// ─── 申请解析 ───────────────────────────────────────────────────────

function renderApplications(text: string): { clean: string; applications: string[] } {
  const applications: string[] = [];
  const clean = text.replace(/\[申请：.+?\]/g, (m) => {
    const appMatch = /\[申请：(.+?)\]/.exec(m);
    if (appMatch) applications.push(appMatch[1]);
    return "";
  });
  return { clean, applications };
}

// ─── 发言气泡 ───────────────────────────────────────────────────────

interface SpeechBubbleProps {
  speech: Speech;
  isLatest?: boolean;
  onPlayerClick?: (playerId: string, playerName: string) => void;
}

export function SpeechBubble({ speech, isLatest, onPlayerClick }: SpeechBubbleProps) {
  const resources: Resource[] = useStore((s) => s.currentSession?.resources ?? []);
  const camps = useStore((s) => s.currentSession?.camps ?? []);
  const players = useStore((s) => s.currentSession?.players ?? []);
  const setHighlightedResource = useStore((s) => s.setHighlightedResource);
  const openResourceDrawer = useStore((s) => s.toggleResourceDrawer);

  const isUser = speech.player_id === "user";
  const isHost = speech.player_id === "host";
  const isSystem = speech.type === "system";
  // 解析显示名：群员用 nickname，用户用"你"，主持用"管理员"
  const playerName = (() => {
    if (isUser) return "你";
    if (isHost) return "管理员";
    const p = players.find((pl) => pl.name === speech.player_id);
    return p?.nickname || speech.player_id;
  })();

  const handleRefClick = (resourceId: string) => {
    setHighlightedResource(resourceId);
    if (!useStore.getState().showResourceDrawer) {
      openResourceDrawer();
    }
  };

  // 去掉 [回顾思考] 标记（后端已清理，此处为安全兜底）
  const displayContent = speech.content.replace(/\[回顾思考\]/g, "");
  const { clean, applications } = renderApplications(displayContent);
  const rendered = renderReferences(clean, resources, handleRefClick);

  // 系统消息
  if (isSystem) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex justify-center my-2"
      >
        <Badge variant="secondary" className="text-xs px-3 py-1">
          {speech.content}
        </Badge>
      </motion.div>
    );
  }

  // 主持人消息（居中卡片）
  if (isHost) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 25 }}
        className="flex justify-center my-3"
      >
        <div className="max-w-[80%] w-full">
          <div className="flex items-center gap-2 mb-1 justify-center">
            <Badge variant="default" className="text-xs">🛡️ 管理员</Badge>
          </div>
          <div className="bg-muted/50 border border-border rounded-lg px-4 py-3 text-sm">
            {rendered}
            {speech.reference_resource_ids.length > 0 && (
              <div className="mt-2 pt-2 border-t border-border/50 flex flex-wrap gap-1">
                {speech.reference_resource_ids.map((rid) => {
                  const r = resources.find((res) => res.id === rid);
                  return r ? (
                    <Badge key={rid} variant="outline" className="text-xs cursor-pointer" onClick={() => handleRefClick(rid)}>
                      📄 {r.title}
                    </Badge>
                  ) : null;
                })}
              </div>
            )}
          </div>
        </div>
      </motion.div>
    );
  }

  // 用户消息（右对齐）
  if (isUser) {
    return (
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ type: "spring", stiffness: 300, damping: 25 }}
        className="flex justify-end my-2"
      >
        <div className="max-w-[70%]">
          <div className="bg-primary text-primary-foreground rounded-2xl rounded-br-md px-4 py-2 text-sm">
            {rendered}
          </div>
          <div className="text-xs text-muted-foreground text-right mt-0.5 pr-1">
            你 · {new Date(speech.timestamp).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}
          </div>
        </div>
      </motion.div>
    );
  }

  // 选手消息（左对齐）

  // 查找所属阵营（speech.player_id 是选手名，需先找到选手 UUID）
  const campPlayer = players.find((p: Player) => p.name === speech.player_id);
  const playerUuid = campPlayer?.id ?? speech.player_id;
  const playerCamp = campPlayer?.camp_id
    ? camps.find((c: Camp) => c.id === campPlayer.camp_id)
    : undefined;

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ type: "spring", stiffness: 300, damping: 25 }}
      className={cn("flex my-2.5", isLatest && "animate-in")}
    >
      <div className="flex gap-2 max-w-[75%]">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger>
              {playerCamp ? (
                <div
                  className="rounded-full p-[2px] self-end shrink-0"
                  style={{ backgroundColor: playerCamp.color }}
                  onClick={() => onPlayerClick?.(playerUuid, playerName)}
                >
                  <Avatar className="h-9 w-9 cursor-pointer bg-muted">
                    <AvatarFallback className="text-base">
                      {getPlayerEmoji(playerName)}
                    </AvatarFallback>
                  </Avatar>
                </div>
              ) : (
                <Avatar
                  className="h-9 w-9 cursor-pointer shrink-0 self-end ring-2 ring-background bg-muted"
                  onClick={() => onPlayerClick?.(playerUuid, playerName)}
                >
                  <AvatarFallback className="text-base">
                    {getPlayerEmoji(playerName)}
                  </AvatarFallback>
                </Avatar>
              )}
            </TooltipTrigger>
            <TooltipContent side="bottom">
              <p className="text-xs">{playerName}</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <div className="min-w-0">
          <div className="text-xs text-muted-foreground mb-0.5 ml-1 font-medium">
            {playerName}
            <span className="text-[10px] text-muted-foreground/60 ml-2 font-normal">
              {new Date(speech.timestamp).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}
            </span>
          </div>
          <div className="bg-muted/40 border border-border/60 rounded-2xl rounded-tl-md px-3.5 py-2.5 text-sm shadow-xs">
            {rendered}
            {applications.length > 0 && (
              <div className="mt-1.5 pt-1.5 border-t border-border/50 text-xs text-muted-foreground">
                📋 申请：{applications.join("、")}
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
