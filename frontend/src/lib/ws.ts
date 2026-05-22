/** WebSocket 客户端 */

import type { ServerMessage } from "./types";

const WS_BASE =
  process.env.NEXT_PUBLIC_WS_URL ||
  (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/^http/, "ws");

type MessageHandler = (msg: ServerMessage) => void;
type StatusHandler = (status: "connected" | "disconnected" | "connecting") => void;

export class WSClient {
  private ws: WebSocket | null = null;
  private sessionId: string = "";
  private handlers: Map<string, Set<MessageHandler>> = new Map();
  private statusHandlers: Set<StatusHandler> = new Set();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private _status: "connected" | "disconnected" | "connecting" = "disconnected";
  private maxReconnectAttempts = 5;
  private reconnectAttempts = 0;

  get status() {
    return this._status;
  }

  private setStatus(s: "connected" | "disconnected" | "connecting") {
    this._status = s;
    this.statusHandlers.forEach((h) => h(s));
  }

  connect(sessionId: string) {
    if (this.ws && this.sessionId === sessionId && this._status === "connected") return;

    this.disconnect();
    this.sessionId = sessionId;
    this.reconnectAttempts = 0;
    this._doConnect();
  }

  private _doConnect() {
    if (!this.sessionId) return;
    this.setStatus("connecting");

    const url = `${WS_BASE}/ws/${this.sessionId}`;
    this.ws = new WebSocket(url);

    this.ws.onopen = () => {
      this.setStatus("connected");
      this.reconnectAttempts = 0;
    };

    this.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as ServerMessage;
        const type = data.type;
        const handlers = this.handlers.get(type);
        if (handlers) {
          handlers.forEach((h) => h(data));
        }
        // 同时也触发通配符处理
        const allHandlers = this.handlers.get("*");
        if (allHandlers) {
          allHandlers.forEach((h) => h(data));
        }
      } catch (e) {
        console.error("WebSocket 消息解析失败:", e);
      }
    };

    this.ws.onclose = () => {
      this.setStatus("disconnected");
      this.ws = null;
      this._tryReconnect();
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };
  }

  private _tryReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) return;
    this.reconnectAttempts++;
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts - 1), 10000);
    this.reconnectTimer = setTimeout(() => this._doConnect(), delay);
  }

  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    this.setStatus("disconnected");
  }

  send(data: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    } else {
      console.warn("WebSocket 未连接，无法发送消息");
    }
  }

  on(type: string, handler: MessageHandler): () => void {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, new Set());
    }
    this.handlers.get(type)!.add(handler);
    return () => {
      this.handlers.get(type)?.delete(handler);
    };
  }

  onStatus(handler: StatusHandler): () => void {
    this.statusHandlers.add(handler);
    return () => {
      this.statusHandlers.delete(handler);
    };
  }

  /** 用户发言 */
  sendSpeech(content: string) {
    this.send({ type: "user_speech", content });
  }

  /** 发送命令 */
  sendCommand(command: string) {
    this.send({ type: "command", command });
  }

  /** 强制命令 */
  forceCommand(originalCommand: string) {
    this.send({ type: "force_command", original_command: originalCommand });
  }

  /** 请求选手内心思考 */
  requestPrivateThought(playerId: string, round?: number) {
    this.send({ type: "request_private_thought", player_id: playerId, round });
  }

  /** 开始讨论 */
  startDiscussion() {
    this.send({ type: "start_discussion" });
  }

  /** 确认继续讨论 */
  continueDiscussion() {
    this.send({ type: "continue_discussion" });
  }
}

/** 单例 */
export const wsClient = new WSClient();
