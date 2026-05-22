"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { useStore } from "@/lib/store";
import type { LLMConfig } from "@/lib/types";
import { X, ChevronDown } from "lucide-react";

export function SessionSettings() {
  const router = useRouter();
  const showSessionSettings = useStore((s) => s.showSessionSettings);
  const closeSessionSettings = useStore((s) => s.closeSessionSettings);
  const createSession = useStore((s) => s.createSession);
  const editingConfig = useStore((s) => s.editingConfig);
  const apiSettings = useStore((s) => s.apiSettings);
  const [loading, setLoading] = useState(false);

  const [problem, setProblem] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [hostConfig, setHostConfig] = useState<LLMConfig>({
    api_key: "",
    base_url: "",
    model_name: "",
  });
  const [playerConfig, setPlayerConfig] = useState<LLMConfig>({
    api_key: "",
    base_url: "",
    model_name: "",
  });

  // Keep values in refs so the effect only depends on showSessionSettings
  const apiRef = useRef(apiSettings);
  apiRef.current = apiSettings;
  const problemRef = useRef(editingConfig.problem);
  problemRef.current = editingConfig.problem;

  // Reset form when modal opens
  useEffect(() => {
    if (showSessionSettings) {
      setProblem(problemRef.current || "");
      setAdvancedOpen(false);
      setHostConfig({
        api_key: apiRef.current.apiKey,
        base_url: apiRef.current.baseUrl,
        model_name: apiRef.current.model,
      });
      setPlayerConfig({
        api_key: apiRef.current.apiKey,
        base_url: apiRef.current.baseUrl,
        model_name: apiRef.current.model,
      });
    }
  }, [showSessionSettings]);

  const handleCreate = async () => {
    // problem 现在是可选的
    const hc = advancedOpen
      ? hostConfig
      : {
          api_key: apiSettings.apiKey,
          base_url: apiSettings.baseUrl,
          model_name: apiSettings.model,
        };
    const pc = advancedOpen
      ? playerConfig
      : {
          api_key: apiSettings.apiKey,
          base_url: apiSettings.baseUrl,
          model_name: apiSettings.model,
        };

    if (!hc.api_key.trim() && !pc.api_key.trim()) {
      alert("请至少填写 API Key");
      return;
    }

    setLoading(true);
    try {
      const sessionId = await createSession({
        problem: problem.trim(),
        host_config: {
          ...hc,
          api_key: hc.api_key || pc.api_key,
        },
        player_config: {
          ...pc,
          api_key: pc.api_key || hc.api_key,
        },
      });
      if (sessionId) {
        closeSessionSettings();
        router.push(`/sessions/${sessionId}`);
      } else {
        alert("创建会话失败，请检查配置");
      }
    } catch (e) {
      alert("创建会话失败: " + (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {showSessionSettings && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 z-50"
            onClick={closeSessionSettings}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <Card className="w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-lg">💬 新建群聊</CardTitle>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={closeSessionSettings}>
                  <X className="h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* 问题 */}
                <div className="space-y-1.5">
                  <Label>讨论话题（可选）</Label>
                  <Input
                    value={problem}
                    onChange={(e) => setProblem(e.target.value)}
                    placeholder="例如：人工智能对教育的影响（留空则自由聊天）"
                  />
                  <p className="text-xs text-muted-foreground">
                    将使用全局 API 设置（
                    <button
                      type="button"
                      className="underline cursor-pointer hover:text-foreground"
                      onClick={() => {
                        closeSessionSettings();
                        // Give the modal time to close before opening ApiSettings
                        setTimeout(() => useStore.getState().openApiSettings(), 200);
                      }}
                    >
                      点击修改
                    </button>
                    ）
                  </p>
                </div>

                {/* 可折叠高级选项 */}
                <div className="border-t pt-4">
                  <button
                    type="button"
                    onClick={() => setAdvancedOpen(!advancedOpen)}
                    className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors cursor-pointer w-full text-left"
                  >
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${advancedOpen ? "" : "-rotate-90"}`}
                    />
                    为选手单独配置 API（可选）
                  </button>
                  {advancedOpen && (
                    <div className="mt-3">
                      <Tabs defaultValue="host" className="w-full">
                        <TabsList className="grid grid-cols-2">
                          <TabsTrigger value="host">🛡️ 管理员配置</TabsTrigger>
                          <TabsTrigger value="player">🎭 群员配置</TabsTrigger>
                        </TabsList>

                        <TabsContent value="host" className="space-y-3 mt-3">
                          <LLMConfigFields
                            config={hostConfig}
                            onChange={(hc) => setHostConfig(hc)}
                          />
                        </TabsContent>

                        <TabsContent value="player" className="space-y-3 mt-3">
                          <LLMConfigFields
                            config={playerConfig}
                            onChange={(pc) => setPlayerConfig(pc)}
                          />
                          <p className="text-xs text-muted-foreground">
                            如不单独配置，群员将使用管理员的设置
                          </p>
                        </TabsContent>
                      </Tabs>
                    </div>
                  )}
                </div>
              </CardContent>
              <CardFooter className="flex justify-end gap-2">
                <Button variant="outline" onClick={closeSessionSettings}>
                  取消
                </Button>
                <Button onClick={handleCreate} disabled={loading}>
                  {loading ? "创建中..." : "创建群聊"}
                </Button>
              </CardFooter>
            </Card>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ─── LLM 配置表单字段 ───────────────────────────────────────────────

interface LLMConfigFieldsProps {
  config: LLMConfig;
  onChange: (config: LLMConfig) => void;
}

function LLMConfigFields({ config, onChange }: LLMConfigFieldsProps) {
  return (
    <div className="space-y-2">
      <div className="space-y-1">
        <Label className="text-xs">API Key</Label>
        <Input
          type="password"
          value={config.api_key}
          onChange={(e) => onChange({ ...config, api_key: e.target.value })}
          placeholder="sk-..."
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-xs">API 地址</Label>
          <Input
            value={config.base_url}
            onChange={(e) => onChange({ ...config, base_url: e.target.value })}
            placeholder="https://api.openai.com/v1"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">模型名称</Label>
          <Input
            value={config.model_name}
            onChange={(e) => onChange({ ...config, model_name: e.target.value })}
            placeholder="gpt-4o"
          />
        </div>
      </div>
    </div>
  );
}
