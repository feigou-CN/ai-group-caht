"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useStore } from "@/lib/store";
import { X } from "lucide-react";

export function InviteModal() {
  const showInviteModal = useStore((s) => s.showInviteModal);
  const closeInviteModal = useStore((s) => s.closeInviteModal);
  const inviteMember = useStore((s) => s.inviteMember);
  const [personality, setPersonality] = useState("");
  const [loading, setLoading] = useState(false);

  const handleInvite = () => {
    if (!personality.trim()) return;
    setLoading(true);
    inviteMember(personality.trim());
    setPersonality("");
    setLoading(false);
    closeInviteModal();
  };

  return (
    <AnimatePresence>
      {showInviteModal && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 z-50"
            onClick={closeInviteModal}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <Card className="w-full max-w-md shadow-xl">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-lg">👋 拉人进群</CardTitle>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={closeInviteModal}>
                  <X className="h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label>群员性格 / 角色描述</Label>
                  <Input
                    value={personality}
                    onChange={(e) => setPersonality(e.target.value)}
                    placeholder="例如：一个爱讲冷笑话的程序员"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleInvite();
                    }}
                  />
                  <p className="text-xs text-muted-foreground">
                    描述你想要的新群友的性格特点、说话风格或角色定位。
                    管理员 LLM 会根据你的描述生成完整的角色提示词。
                  </p>
                </div>
              </CardContent>
              <CardFooter className="flex justify-end gap-2">
                <Button variant="outline" onClick={closeInviteModal}>取消</Button>
                <Button onClick={handleInvite} disabled={loading || !personality.trim()}>
                  {loading ? "生成中..." : "拉入群聊"}
                </Button>
              </CardFooter>
            </Card>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
