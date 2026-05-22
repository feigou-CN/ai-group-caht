"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import type { Camp, Player } from "@/lib/types";

interface CampStatusProps {
  camps: Camp[];
  players: Player[];
  isVictoryPhase: boolean;
  winningCampId: string | null;
}

export function CampStatus({ camps, players, isVictoryPhase, winningCampId }: CampStatusProps) {
  const total = players.length;
  if (total === 0 || camps.length === 0) return null;

  return (
    <div className="border-t border-border px-3 py-1.5 bg-muted/10 space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-medium text-muted-foreground">🏕️ 阵营态势</span>
        <span className="text-[10px] text-muted-foreground">
          过半需 {Math.floor(total / 2) + 1} 人
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <AnimatePresence>
          {camps.map((camp) => {
            const isWinning = isVictoryPhase && camp.id === winningCampId;
            const hasMajority = camp.member_count > total / 2;

            return (
              <motion.div
                key={camp.id}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className={`
                  flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs
                  transition-colors
                  ${isWinning ? "bg-yellow-100 dark:bg-yellow-900/30 ring-1 ring-yellow-400" : "bg-muted/50"}
                  ${hasMajority && !isVictoryPhase ? "ring-1 ring-green-400" : ""}
                `}
              >
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: camp.color }}
                />
                <span className="truncate max-w-[80px]">{camp.name}</span>
                <Badge
                  variant="secondary"
                  className="text-[9px] h-4 px-1"
                >
                  {camp.member_count}
                </Badge>
                {isWinning && <span className="text-[10px]">🏆</span>}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
