"use client";

import { motion } from "framer-motion";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

function hashColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return `hsl(${Math.abs(hash) % 360}, 60%, 55%)`;
}

function getInitials(name: string): string {
  return name.slice(0, 2).toUpperCase();
}

interface ThinkingIndicatorProps {
  thinkingPlayers: string[];
  onPlayerClick?: (playerId: string, playerName: string) => void;
}

export function ThinkingIndicator({ thinkingPlayers, onPlayerClick }: ThinkingIndicatorProps) {
  if (thinkingPlayers.length === 0) return null;

  return (
    <div className="flex flex-col gap-2 my-3 px-2">
      <div className="text-xs text-muted-foreground font-medium">🤔 思考中...</div>
      <div className="flex flex-wrap gap-2">
        {thinkingPlayers.map((name) => (
          <motion.div
            key={name}
            className="flex items-center gap-1.5 bg-muted/50 rounded-full px-2 py-1 cursor-pointer hover:bg-muted transition-colors"
            onClick={() => onPlayerClick?.(name, name)}
            animate={{ opacity: [0.7, 1, 0.7] }}
            transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
          >
            <motion.div
              animate={{ scale: [1, 1.15, 1] }}
              transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
            >
              <Avatar className="h-5 w-5" style={{ backgroundColor: hashColor(name) }}>
                <AvatarFallback className="text-white text-[8px] font-bold">
                  {getInitials(name)}
                </AvatarFallback>
              </Avatar>
            </motion.div>
            <span className="text-xs text-muted-foreground">{name}</span>
            <span className="flex gap-0.5">
              <motion.span
                className="w-1 h-1 bg-muted-foreground/40 rounded-full"
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{ repeat: Infinity, duration: 1, delay: 0 }}
              />
              <motion.span
                className="w-1 h-1 bg-muted-foreground/40 rounded-full"
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{ repeat: Infinity, duration: 1, delay: 0.2 }}
              />
              <motion.span
                className="w-1 h-1 bg-muted-foreground/40 rounded-full"
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{ repeat: Infinity, duration: 1, delay: 0.4 }}
              />
            </span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
