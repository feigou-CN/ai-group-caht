"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Player, Camp } from "@/lib/types";

// Emoji avatar mapping (same as SpeechBubble)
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

interface PlayerPanelProps {
  players: Player[];
  camps: Camp[];
  typingPlayers: Record<string, boolean>;
  onPlayerClick: (playerId: string, playerName: string) => void;
  onKick: (memberId: string) => void;
  onMute: (memberId: string) => void;
  onUnmute: (memberId: string) => void;
}

export function PlayerPanel({
  players,
  camps,
  typingPlayers,
  onPlayerClick,
  onKick,
  onMute,
  onUnmute,
}: PlayerPanelProps) {
  if (players.length === 0) {
    return (
      <div className="p-3 border-t border-border">
        <p className="text-xs text-muted-foreground text-center">暂无群员</p>
      </div>
    );
  }

  const uncamped = players.filter((p) => !p.camp_id);

  return (
    <div className="border-t border-border p-2 space-y-2 overflow-y-auto flex-1">
      <AnimatePresence>
        {camps.map((camp) => {
          const members = players.filter((p) => p.camp_id === camp.id);

          return (
            <motion.div
              key={camp.id}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.3 }}
            >
              <div className="rounded-lg border" style={{ borderColor: camp.color }}>
                <div
                  className="flex items-center gap-1.5 px-2 py-1 rounded-t-lg"
                  style={{ backgroundColor: camp.color + "18" }}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: camp.color }}
                  />
                  <span className="text-xs font-medium truncate flex-1">{camp.name}</span>
                  <Badge variant="secondary" className="text-[9px] h-4 px-1">
                    {members.length}人
                  </Badge>
                </div>
                <div className="space-y-0.5 p-1">
                  {members.map((player) => (
                    <PlayerItem
                      key={player.id}
                      player={player}
                      isTyping={typingPlayers[player.id] ?? false}
                      campColor={camp.color}
                      isLeader={player.nickname === camp.leader_name || player.name === camp.leader_name}
                      onClick={() => onPlayerClick(player.id, player.nickname || player.name)}
                      onKick={() => onKick(player.id)}
                      onMute={() => onMute(player.id)}
                      onUnmute={() => onUnmute(player.id)}
                    />
                  ))}
                </div>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>

      {uncamped.length > 0 && (
        <div>
          <h4 className="text-[10px] font-medium text-muted-foreground mb-1 px-1">⚪ 无阵营</h4>
          <div className="space-y-0.5">
            {uncamped.map((player) => (
              <PlayerItem
                key={player.id}
                player={player}
                isTyping={typingPlayers[player.id] ?? false}
                onClick={() => onPlayerClick(player.id, player.nickname || player.name)}
                onKick={() => onKick(player.id)}
                onMute={() => onMute(player.id)}
                onUnmute={() => onUnmute(player.id)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── 单个群员 ───────────────────────────────────────────────────────

function PlayerItem({
  player,
  isTyping,
  campColor,
  isLeader,
  onClick,
  onKick,
  onMute,
  onUnmute,
}: {
  player: Player;
  isTyping: boolean;
  campColor?: string;
  isLeader?: boolean;
  onClick: () => void;
  onKick: () => void;
  onMute: () => void;
  onUnmute: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const isMuted = player.status === "muted";
  const displayName = player.nickname || player.name;

  return (
    <motion.div
      layout
      animate={{ opacity: isMuted ? 0.4 : 1 }}
      transition={{ duration: 0.2 }}
      className="relative"
    >
      <div
        className="flex items-center gap-2 px-2 py-1 rounded-lg cursor-pointer hover:bg-muted/50 transition-colors group"
        onClick={onClick}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenuOpen(!menuOpen);
        }}
      >
        <div className="relative">
          {campColor ? (
            <div className="rounded-full p-[2px]" style={{ backgroundColor: campColor }}>
              <motion.div
                animate={isTyping ? { scale: [1, 1.12, 1] } : {}}
                transition={isTyping ? { repeat: Infinity, duration: 1.5 } : {}}
              >
                <Avatar className="h-6 w-6 bg-muted">
                  <AvatarFallback className="text-[14px]">
                    {getPlayerEmoji(displayName)}
                  </AvatarFallback>
                </Avatar>
              </motion.div>
            </div>
          ) : (
            <motion.div
              animate={isTyping ? { scale: [1, 1.12, 1] } : {}}
              transition={isTyping ? { repeat: Infinity, duration: 1.5 } : {}}
            >
              <Avatar className="h-7 w-7 bg-muted">
                <AvatarFallback className="text-[14px]">
                  {getPlayerEmoji(displayName)}
                </AvatarFallback>
              </Avatar>
            </motion.div>
          )}
          {isTyping && (
            <motion.span
              className="absolute -top-0.5 -right-0.5 h-2 w-2 bg-purple-500 rounded-full"
              animate={{ opacity: [1, 0.4, 1] }}
              transition={{ repeat: Infinity, duration: 1.5 }}
            />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className={cn("text-xs font-medium truncate", isMuted && "line-through")}>
            {isLeader && "👑 "}
            {displayName}
          </p>
          <p className="text-[10px] text-muted-foreground truncate">
            {isMuted ? "已禁言" : isTyping ? "输入中..." : "活跃"}
          </p>
        </div>
        {isMuted && (
          <Badge variant="secondary" className="text-[9px] px-1 py-0 h-4">🔇</Badge>
        )}
      </div>

      {/* 右键菜单 */}
      <AnimatePresence>
        {menuOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="absolute right-0 top-full mt-1 z-50 bg-popover border border-border rounded-md shadow-md py-1 min-w-[100px]"
            >
              <button
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted transition-colors"
                onClick={() => { onClick(); setMenuOpen(false); }}
              >
                🧠 查看思考
              </button>
              {isMuted ? (
                <button
                  className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted transition-colors"
                  onClick={() => { onUnmute(); setMenuOpen(false); }}
                >
                  🔊 解除禁言
                </button>
              ) : (
                <button
                  className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted transition-colors"
                  onClick={() => { onMute(); setMenuOpen(false); }}
                >
                  🔇 禁言
                </button>
              )}
              <button
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-destructive/10 text-destructive transition-colors"
                onClick={() => { onKick(); setMenuOpen(false); }}
              >
                👋 踢出群聊
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
