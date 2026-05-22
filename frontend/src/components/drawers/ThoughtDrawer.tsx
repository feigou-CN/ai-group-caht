"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useStore } from "@/lib/store";
import { Download, X } from "lucide-react";
import { downloadJson, exportPlayerRecord } from "@/lib/api";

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

export function ThoughtDrawer() {
  const thoughtDrawer = useStore((s) => s.thoughtDrawer);
  const closeThoughtDrawer = useStore((s) => s.closeThoughtDrawer);
  const currentSession = useStore((s) => s.currentSession);
  const [selectedRound, setSelectedRound] = useState(0);

  const playerThoughts = useStore((s) => s.playerThoughts);
  const player = currentSession?.players.find((p: { id: string }) => p.id === thoughtDrawer.playerId);
  const thoughts: string[] = playerThoughts[thoughtDrawer.playerId] ?? player?.private_thoughts ?? [];
  const maxRound = Math.max(0, thoughts.length - 1);

  useEffect(() => {
    if (thoughtDrawer.open) {
      setSelectedRound(maxRound);
    }
  }, [thoughtDrawer.open, maxRound]);

  const currentThought = thoughts[selectedRound] || "暂无思考记录";

  return (
    <AnimatePresence>
      {thoughtDrawer.open && (
        <>
          {/* 遮罩 */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 z-40"
            onClick={closeThoughtDrawer}
          />

          {/* 抽屉 */}
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="fixed right-0 top-0 bottom-0 w-96 z-50 bg-card border-l border-border shadow-xl"
          >
            <div className="flex flex-col h-full">
              {/* 头部 */}
              <div className="flex items-center justify-between p-4 border-b border-border">
                <div className="flex items-center gap-2">
                  {player && (
                    <Avatar className="h-8 w-8" style={{ backgroundColor: hashColor(player.name) }}>
                      <AvatarFallback className="text-white text-xs font-bold">
                        {getInitials(player.name)}
                      </AvatarFallback>
                    </Avatar>
                  )}
                  <div>
                    <h2 className="font-semibold text-sm">🧠 内心思考</h2>
                    <p className="text-xs text-muted-foreground">{thoughtDrawer.playerName}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    title="导出选手记录"
                    onClick={async () => {
                      const sid = currentSession?.id;
                      if (!sid) return;
                      try {
                        const data = await exportPlayerRecord(sid, thoughtDrawer.playerId);
                        downloadJson(data, `player-${thoughtDrawer.playerName}-${sid.slice(0, 8)}.json`);
                      } catch (e) {
                        console.error("导出失败:", e);
                      }
                    }}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={closeThoughtDrawer}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {/* 轮次选择 */}
              <div className="px-4 py-2 border-b border-border">
                <Select
                  value={String(selectedRound)}
                  onValueChange={(v) => setSelectedRound(Number(v))}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="选择轮次" />
                  </SelectTrigger>
                  <SelectContent>
                    {thoughts.map((_, idx) => (
                      <SelectItem key={idx} value={String(idx)} className="text-xs">
                        第 {idx + 1} 轮思考
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* 思考内容 */}
              <ScrollArea className="flex-1 p-4">
                <div className="bg-muted/30 rounded-lg p-4 text-sm whitespace-pre-wrap leading-relaxed">
                  {currentThought}
                </div>
              </ScrollArea>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
