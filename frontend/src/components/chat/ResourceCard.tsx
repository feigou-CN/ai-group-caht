"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { Resource } from "@/lib/types";

interface ResourceCardProps {
  resource: Resource;
  highlighted?: boolean;
  onClick?: () => void;
}

export function ResourceCard({ resource, highlighted, onClick }: ResourceCardProps) {
  return (
    <Card
      className={`
        cursor-pointer transition-all duration-200
        ${highlighted ? "ring-2 ring-blue-500 shadow-lg bg-blue-50/50 dark:bg-blue-950/30" : "hover:shadow-md"}
      `}
      onClick={onClick}
    >
      <CardContent className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 mb-1">
              <Badge variant="outline" className="text-[10px] px-1 py-0">
                {resource.type === "evidence" ? "📄 证据" :
                 resource.type === "player_prompt" ? "🎭 角色" :
                 resource.type === "player_summary" ? "📝 总结" :
                 resource.type === "host_summary" ? "🎙️ 主持" : "📦 资源"}
              </Badge>
              {resource.round_number > 0 && (
                <span className="text-[10px] text-muted-foreground">第{resource.round_number}轮</span>
              )}
            </div>
            <p className="text-sm font-medium truncate">{resource.title}</p>
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{resource.content}</p>
          </div>
        </div>
        {resource.source_url && (
          <a
            href={resource.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-blue-500 hover:underline mt-1 block truncate"
            onClick={(e) => e.stopPropagation()}
          >
            🔗 {resource.source_url}
          </a>
        )}
      </CardContent>
    </Card>
  );
}
