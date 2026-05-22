"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useStore } from "@/lib/store";
import { X, RefreshCw, Check } from "lucide-react";

const PROVIDERS: Record<string, { name: string; base_url: string }> = {
  openai: { name: "OpenAI", base_url: "https://api.openai.com/v1" },
  deepseek: { name: "DeepSeek", base_url: "https://api.deepseek.com/v1" },
  groq: { name: "Groq", base_url: "https://api.groq.com/openai/v1" },
  together: { name: "Together AI", base_url: "https://api.together.xyz/v1" },
  siliconflow: { name: "SiliconFlow", base_url: "https://api.siliconflow.cn/v1" },
  yi: { name: "零一万物（Yi）", base_url: "https://api.01.ai/v1" },
  ollama: { name: "Ollama（本地）", base_url: "http://localhost:11434/v1" },
  custom: { name: "自定义", base_url: "" },
};

const COMMON_MODELS: Record<string, string[]> = {
  openai: ["gpt-4o", "gpt-4o-mini", "o3-mini", "gpt-4-turbo"],
  deepseek: ["deepseek-chat", "deepseek-reasoner"],
  groq: ["llama-3.3-70b-versatile", "mixtral-8x7b-32768", "gemma2-9b-it"],
  together: ["meta-llama/Llama-3.3-70B-Instruct-Turbo", "mistralai/Mixtral-8x22B-Instruct-v0.1"],
  siliconflow: ["deepseek-ai/DeepSeek-V3", "deepseek-ai/DeepSeek-R1", "Qwen/Qwen2.5-72B-Instruct"],
  yi: ["yi-lightning", "yi-large"],
  ollama: [],
  custom: [],
};

export function ApiSettings() {
  const showApiSettings = useStore((s) => s.showApiSettings);
  const closeApiSettings = useStore((s) => s.closeApiSettings);
  const apiSettings = useStore((s) => s.apiSettings);
  const setApiSettings = useStore((s) => s.setApiSettings);

  const [selectedProvider, setSelectedProvider] = useState(apiSettings.provider);
  const [apiKey, setApiKey] = useState(apiSettings.apiKey);
  const [baseUrl, setBaseUrl] = useState(apiSettings.baseUrl);
  const [model, setModel] = useState(apiSettings.model);
  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState("");

  const handleProviderChange = (value: string | null) => {
    if (!value || value === selectedProvider) return;
    setSelectedProvider(value);
    const preset = PROVIDERS[value];
    if (preset && value !== "custom") {
      setBaseUrl(preset.base_url);
    } else if (value === "custom") {
      setBaseUrl("");
    }
    setFetchedModels([]);
    setFetchError("");
  };

  const handleFetchModels = async () => {
    if (!baseUrl.trim() || !apiKey.trim()) return;
    setFetching(true);
    setFetchError("");
    setFetchedModels([]);
    try {
      const url = `${baseUrl.replace(/\/+$/, "")}/models`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      const data = await res.json();
      const list: string[] = (data.data || []).map((m: { id: string }) => m.id);
      if (list.length === 0) throw new Error("未获取到模型列表");
      setFetchedModels(list);
    } catch (e) {
      setFetchError((e as Error).message);
    } finally {
      setFetching(false);
    }
  };

  const handleSave = () => {
    setApiSettings({
      provider: selectedProvider,
      apiKey,
      baseUrl,
      model,
    });
    closeApiSettings();
  };

  const displayModels =
    fetchedModels.length > 0 ? fetchedModels : COMMON_MODELS[selectedProvider] ?? [];

  return (
    <AnimatePresence>
      {showApiSettings && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 z-50"
            onClick={closeApiSettings}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <Card className="w-full max-w-md shadow-xl">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-lg">🔑 API 设置</CardTitle>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={closeApiSettings}>
                  <X className="h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* 提供商 */}
                <div className="space-y-1.5">
                  <Label>LLM 提供商</Label>
                  <Select value={selectedProvider} onValueChange={handleProviderChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="选择提供商" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(PROVIDERS).map(([k, v]) => (
                        <SelectItem key={k} value={k}>
                          {v.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* API Key */}
                <div className="space-y-1.5">
                  <Label>API Key</Label>
                  <Input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="sk-..."
                  />
                </div>

                {/* API 地址 */}
                <div className="space-y-1.5">
                  <Label>API 地址</Label>
                  <Input
                    value={baseUrl}
                    onChange={(e) => {
                      setBaseUrl(e.target.value);
                      setFetchedModels([]);
                    }}
                    placeholder="https://api.openai.com/v1"
                  />
                </div>

                {/* 模型 */}
                <div className="space-y-1.5">
                  <Label>模型</Label>
                  <div className="flex gap-2">
                    <Input
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      placeholder="例如: gpt-4o"
                      className="flex-1"
                    />
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-10 w-10 shrink-0"
                      onClick={handleFetchModels}
                      disabled={fetching || !baseUrl.trim() || !apiKey.trim()}
                      title="获取模型列表"
                    >
                      <RefreshCw className={`h-4 w-4 ${fetching ? "animate-spin" : ""}`} />
                    </Button>
                  </div>
                  {displayModels.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {displayModels.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setModel(m)}
                          className={`text-xs px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
                            model === m
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-input hover:border-muted-foreground/30 hover:bg-muted text-muted-foreground"
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  )}
                  {fetchedModels.length > 0 && !fetchError && (
                    <p className="text-xs text-green-600">
                      已通过 API 获取到 {fetchedModels.length} 个模型
                    </p>
                  )}
                  {fetchError && (
                    <p className="text-xs text-destructive">{fetchError}</p>
                  )}
                </div>
              </CardContent>
              <CardFooter className="flex justify-end gap-2">
                <Button variant="outline" onClick={closeApiSettings}>
                  取消
                </Button>
                <Button onClick={handleSave} disabled={!apiKey.trim()} className="gap-1.5">
                  <Check className="h-4 w-4" />
                  保存
                </Button>
              </CardFooter>
            </Card>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
