"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useStore } from "@/lib/store";

export function ForceConfirmModal() {
  const forceModal = useStore((s) => s.forceModal);
  const forceCommand = useStore((s) => s.forceCommand);
  const dismissForceModal = useStore((s) => s.dismissForceModal);

  return (
    <AnimatePresence>
      {forceModal.show && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 z-50"
            onClick={dismissForceModal}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <Card className="w-full max-w-md shadow-xl">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  ⚠️ 命令被驳回
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <p className="text-sm font-medium text-muted-foreground mb-1">你的命令</p>
                  <code className="block bg-muted rounded-md px-3 py-2 text-sm font-mono">
                    {forceModal.command}
                  </code>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground mb-1">主持人驳回理由</p>
                  <div className="bg-destructive/5 border border-destructive/20 rounded-md px-3 py-2 text-sm">
                    {forceModal.reason}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  你可以强制执行此命令，这将覆盖主持人的相关决策。
                </p>
              </CardContent>
              <CardFooter className="flex justify-end gap-2">
                <Button variant="outline" onClick={dismissForceModal}>
                  取消
                </Button>
                <Button variant="destructive" onClick={forceCommand}>
                  强制执行
                </Button>
              </CardFooter>
            </Card>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
