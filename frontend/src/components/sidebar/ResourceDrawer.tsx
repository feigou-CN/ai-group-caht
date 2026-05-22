"use client";

import { useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ResourceCard } from "@/components/chat/ResourceCard";
import type { Resource } from "@/lib/types";
import { useStore } from "@/lib/store";
import * as api from "@/lib/api";
import { X, Trash2 } from "lucide-react";

export function ResourceDrawer() {
  const currentSession = useStore((s) => s.currentSession);
  const showResourceDrawer = useStore((s) => s.showResourceDrawer);
  const toggleResourceDrawer = useStore((s) => s.toggleResourceDrawer);
  const highlightedResourceId = useStore((s) => s.highlightedResourceId);
  const setHighlightedResource = useStore((s) => s.setHighlightedResource);
  const highlightRef = useRef<HTMLDivElement>(null);

  const resources: Resource[] = currentSession?.resources ?? [];

  // 按类型分类
  const evidence = resources.filter((r) => r.type === "evidence");
  const summaries = resources.filter((r) => r.type === "player_summary" || r.type === "host_summary");

  // 高亮滚动
  useEffect(() => {
    if (highlightedResourceId && highlightRef.current) {
      highlightRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [highlightedResourceId]);

  const handleDelete = async (rid: string) => {
    if (!currentSession) return;
    try {
      await api.deleteResource(currentSession.id, rid);
      useStore.getState().loadSession(currentSession.id);
    } catch (e) {
      console.error("删除资源失败:", e);
    }
  };

  return (
    <AnimatePresence>
      {showResourceDrawer && (
        <motion.div
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 320, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="border-l border-border bg-background flex flex-col h-full shrink-0 overflow-hidden"
        >
          {/* 头部 */}
          <div className="flex items-center justify-between p-3 border-b border-border shrink-0">
            <h2 className="font-semibold text-sm">📚 资源库</h2>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={toggleResourceDrawer}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          {/* 内容 */}
          <Tabs defaultValue="evidence" className="flex-1 flex flex-col">
            <TabsList className="mx-3 mt-2 grid grid-cols-3 h-8">
              <TabsTrigger value="evidence" className="text-xs">证据</TabsTrigger>
              <TabsTrigger value="summaries" className="text-xs">总结</TabsTrigger>
              <TabsTrigger value="all" className="text-xs">全部</TabsTrigger>
            </TabsList>

            <ScrollArea className="flex-1 p-3">
              <TabsContent value="evidence" className="mt-0 space-y-2">
                {evidence.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-8">暂无证据资源</p>
                )}
                {evidence.map((r) => (
                  <div key={r.id} ref={r.id === highlightedResourceId ? highlightRef : undefined}>
                    <ResourceCard
                      resource={r}
                      highlighted={r.id === highlightedResourceId}
                      onClick={() => setHighlightedResource(r.id)}
                    />
                  </div>
                ))}
              </TabsContent>

              <TabsContent value="summaries" className="mt-0 space-y-2">
                {summaries.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-8">暂无总结资源</p>
                )}
                {summaries.map((r) => (
                  <div key={r.id} ref={r.id === highlightedResourceId ? highlightRef : undefined}>
                    <ResourceCard
                      resource={r}
                      highlighted={r.id === highlightedResourceId}
                      onClick={() => setHighlightedResource(r.id)}
                    />
                  </div>
                ))}
              </TabsContent>

              <TabsContent value="all" className="mt-0 space-y-2">
                {resources.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-8">暂无资源</p>
                )}
                {resources.map((r) => (
                  <div key={r.id} className="group relative" ref={r.id === highlightedResourceId ? highlightRef : undefined}>
                    <ResourceCard
                      resource={r}
                      highlighted={r.id === highlightedResourceId}
                      onClick={() => setHighlightedResource(r.id)}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={() => handleDelete(r.id)}
                    >
                      <Trash2 className="h-3 w-3 text-destructive" />
                    </Button>
                  </div>
                ))}
              </TabsContent>
            </ScrollArea>
          </Tabs>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
