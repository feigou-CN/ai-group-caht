"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";

interface GroupHeaderProps {
  groupName: string;
  groupTopic: string;
}

export function GroupHeader({ groupName, groupTopic }: GroupHeaderProps) {
  const renameGroup = useStore((s) => s.renameGroup);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(groupName);

  const handleSave = () => {
    const trimmed = name.trim();
    if (trimmed && trimmed !== groupName) {
      renameGroup(trimmed);
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        className="text-sm font-semibold bg-transparent border-b border-primary outline-none w-full"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={handleSave}
        onKeyDown={(e) => {
          if (e.key === "Enter") handleSave();
          if (e.key === "Escape") { setName(groupName); setEditing(false); }
        }}
        autoFocus
      />
    );
  }

  return (
    <div>
      <h1
        className="text-sm font-semibold truncate cursor-pointer hover:text-primary transition-colors"
        onClick={() => { setName(groupName); setEditing(true); }}
        title="点击修改群名"
      >
        {groupName || "未命名群聊"}
      </h1>
      {groupTopic && (
        <p className="text-xs text-muted-foreground/70">📋 {groupTopic}</p>
      )}
    </div>
  );
}
