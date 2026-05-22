"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SpeechBubble } from "./SpeechBubble";
import { CommandHelper } from "@/components/sidebar/CommandHelper";
import type { Speech } from "@/lib/types";
import { useStore } from "@/lib/store";

interface ChatViewProps {
  speeches: Speech[];
  onSend: (content: string) => void;
  onCommand: (command: string) => void;
  onPlayerClick?: (playerId: string, playerName: string) => void;
}

export function ChatView({ speeches, onSend, onCommand, onPlayerClick }: ChatViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [input, setInput] = useState("");
  const [showCommands, setShowCommands] = useState(false);
  const currentSession = useStore((s) => s.currentSession);
  const typingPlayers = useStore((s) => s.typingPlayers);
  const isIdle = useStore((s) => s.isIdle);

  // 自动滚动到底部
  useEffect(() => {
    if (scrollRef.current) {
      const el = scrollRef.current.querySelector("[data-radix-scroll-area-viewport]");
      if (el) {
        setTimeout(() => {
          el.scrollTop = el.scrollHeight;
        }, 50);
      }
    }
  }, [speeches, typingPlayers]);

  const handleSubmit = () => {
    const trimmed = input.trim();
    if (!trimmed) return;

    if (trimmed.startsWith("/")) {
      onCommand(trimmed);
    } else {
      onSend(trimmed);
    }
    setInput("");
    setShowCommands(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
    if (e.key === "Escape") {
      setShowCommands(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInput(val);
    setShowCommands(val === "/");
  };

  const handleCommandSelect = (command: string) => {
    setInput(command + " ");
    setShowCommands(false);
  };

  const isEmpty = speeches.length === 0;

  // 构建正在输入的群员列表
  const typingNames = currentSession
    ? currentSession.players
        .filter((p) => typingPlayers[p.id])
        .map((p) => p.nickname || p.name)
    : [];

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {isEmpty && currentSession ? (
        <div className="flex-1 flex items-center justify-center px-4">
          <div className="text-center py-20">
            <p className="text-3xl mb-2">💬</p>
            <p className="text-lg font-medium text-muted-foreground">
              {currentSession.group_name || "AI 群聊"}
            </p>
            <p className="text-sm text-muted-foreground/60 mt-1">
              {currentSession.status === "waiting_problem"
                ? "点击下方「开始群聊」启动"
                : currentSession.players.length > 0
                ? "群聊已就绪，点击开始"
                : "等待开始..."}
            </p>
          </div>
        </div>
      ) : (
        <ScrollArea ref={scrollRef} className="flex-1 min-h-0 px-4 py-2">
          {speeches.map((speech, idx) => (
            <SpeechBubble
              key={`${speech.timestamp}-${idx}`}
              speech={speech}
              isLatest={idx === speeches.length - 1}
              onPlayerClick={onPlayerClick}
            />
          ))}

          {/* 正在输入指示器 */}
          {typingNames.length > 0 && (
            <div className="ml-12 my-1 flex items-center gap-1.5 text-xs text-muted-foreground animate-pulse">
              <span className="flex gap-0.5">
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: "300ms" }} />
              </span>
              <span>
                {typingNames.length === 1
                  ? `${typingNames[0]} 正在输入...`
                  : `${typingNames.length} 人正在输入...`}
              </span>
            </div>
          )}

          {/* 冷场提示 */}
          {isIdle && speeches.length > 0 && (
            <div className="flex justify-center my-4">
              <span className="text-xs text-muted-foreground/60">
                💤 讨论暂时告一段落。发送消息唤醒群聊。
              </span>
            </div>
          )}
        </ScrollArea>
      )}

      {/* 命令提示 */}
      {showCommands && (
        <div className="px-4 pb-1">
          <CommandHelper onSelect={handleCommandSelect} />
        </div>
      )}

      {/* 输入区 */}
      <div className="border-t border-border p-3">
        <div className="flex gap-2">
          <Input
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder="输入消息或使用 / 命令..."
            className="flex-1"
          />
          <Button onClick={handleSubmit} size="default">
            发送
          </Button>
        </div>
      </div>
    </div>
  );
}
