"use client";

import { Card } from "@/components/ui/card";

interface Command {
  command: string;
  description: string;
  usage: string;
}

const COMMANDS: Command[] = [
  { command: "/禁言", description: "禁言指定群员", usage: "/禁言 [群员名]" },
  { command: "/解禁", description: "解除群员禁言", usage: "/解禁 [群员名]" },
  { command: "/踢出", description: "踢出群聊", usage: "/踢出 [群员名]" },
  { command: "/拉人", description: "邀请新群员", usage: "/拉人 [性格描述]" },
  { command: "/话题", description: "设置讨论话题", usage: "/话题 [话题内容]" },
  { command: "/群名", description: "修改群名", usage: "/群名 [新群名]" },
  { command: "/移入阵营", description: "移入阵营", usage: "/移入阵营 [群员名] [阵营名]" },
  { command: "/退出阵营", description: "移出阵营", usage: "/退出阵营 [群员名]" },
];

interface CommandHelperProps {
  onSelect: (command: string) => void;
}

export function CommandHelper({ onSelect }: CommandHelperProps) {
  return (
    <Card className="p-2 bg-popover border-border shadow-lg">
      <p className="text-xs text-muted-foreground mb-1.5 px-1">📋 可用命令</p>
      <div className="space-y-0.5">
        {COMMANDS.map((cmd) => (
          <button
            key={cmd.command}
            className="w-full text-left px-2 py-1.5 rounded-md hover:bg-muted transition-colors"
            onClick={() => onSelect(cmd.command)}
          >
            <div className="flex items-center gap-2">
              <code className="text-xs font-mono font-bold text-primary">{cmd.command}</code>
              <span className="text-xs text-muted-foreground">{cmd.description}</span>
            </div>
            <p className="text-[10px] text-muted-foreground/60 ml-1">{cmd.usage}</p>
          </button>
        ))}
      </div>
    </Card>
  );
}
