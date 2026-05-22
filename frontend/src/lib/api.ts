/** REST API 封装 */

import type { CreateSessionRequest, Resource, Session, SessionSummary } from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`API 错误 ${res.status}: ${err}`);
  }
  return res.json();
}

/** 获取所有会话摘要 */
export async function fetchSessions(): Promise<SessionSummary[]> {
  return request("/sessions");
}

/** 创建新会话 */
export async function createSession(req: CreateSessionRequest): Promise<{ session_id: string }> {
  return request("/sessions", {
    method: "POST",
    body: JSON.stringify(req),
  });
}

/** 获取完整会话 */
export async function fetchSession(sessionId: string): Promise<Session> {
  return request(`/sessions/${sessionId}`);
}

/** 删除会话 */
export async function deleteSession(sessionId: string): Promise<void> {
  await request(`/sessions/${sessionId}`, { method: "DELETE" });
}

/** 更新问题 */
export async function updateProblem(sessionId: string, problem: string): Promise<Session> {
  return request(`/sessions/${sessionId}/problem`, {
    method: "PUT",
    body: JSON.stringify({ problem }),
  });
}

/** 导出会话 */
export async function exportSession(sessionId: string): Promise<Session> {
  return request(`/sessions/${sessionId}/export`);
}

/** 导入会话 */
export async function importSession(data: Session): Promise<{ session_id: string }> {
  return request("/sessions/import", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

/** 获取资源列表 */
export async function fetchResources(sessionId: string): Promise<Resource[]> {
  return request(`/sessions/${sessionId}/resources`);
}

/** 添加资源 */
export async function addResource(
  sessionId: string,
  data: { title: string; content: string; source_url?: string }
): Promise<Resource> {
  return request(`/sessions/${sessionId}/resources`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

/** 删除资源 */
export async function deleteResource(sessionId: string, resourceId: string): Promise<void> {
  await request(`/sessions/${sessionId}/resources/${resourceId}`, { method: "DELETE" });
}

/** 开始讨论 */
export async function startDiscussion(sessionId: string): Promise<void> {
  await request(`/sessions/${sessionId}/start`, { method: "POST" });
}

/** 导出单个选手的完整记录 */
export async function exportPlayerRecord(sessionId: string, playerId: string): Promise<Record<string, unknown>> {
  return request(`/sessions/${sessionId}/players/${playerId}/export`);
}

/** 下载 JSON 文件 */
export function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
