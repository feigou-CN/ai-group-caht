/** Zustand 全局状态管理 */

import { create } from "zustand";

let _activeUnsubs: (() => void)[] = [];

import type {
  ApiSettings,
  Camp,
  CreateSessionRequest,
  ForceModalState,
  Session,
  SessionSummary,
  Speech,
  ThoughtDrawerState,
} from "./types";
import * as api from "./api";
import { wsClient } from "./ws";

interface AppState {
  // ─── 数据 ──────────────────────────────────────────────────────
  sessions: SessionSummary[];
  currentSession: Session | null;
  speeches: Speech[];
  connectionStatus: "disconnected" | "connecting" | "connected";
  /** 正在输入中的群员 playerId → true */
  typingPlayers: Record<string, boolean>;
  /** playerId → 完整思考记录（用于抽屉查看） */
  playerThoughts: Record<string, string[]>;
  /** 群聊是否处于冷场状态 */
  isIdle: boolean;
  /** 讨论是否被用户手动暂停 */
  discussionPaused: boolean;

  // ─── API 设置 ────────────────────────────────────────────────
  apiSettings: ApiSettings;
  showApiSettings: boolean;

  // ─── UI 状态 ──────────────────────────────────────────────────
  showSessionList: boolean;
  showResourceDrawer: boolean;
  highlightedResourceId: string | null;
  thoughtDrawer: ThoughtDrawerState;
  selectedThoughtRound: number;
  forceModal: ForceModalState;
  showSessionSettings: boolean;
  editingConfig: CreateSessionRequest;
  showInviteModal: boolean;

  // ─── 操作 ─────────────────────────────────────────────────────
  fetchSessions: () => Promise<void>;
  createSession: (config: CreateSessionRequest) => Promise<string | null>;
  loadSession: (id: string) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  exportSession: (id: string) => Promise<void>;
  importSession: () => Promise<void>;
  connectWs: (sessionId: string) => void;
  disconnectWs: () => void;
  sendSpeech: (content: string) => void;
  sendCommand: (command: string) => void;
  forceCommand: () => void;
  dismissForceModal: () => void;
  requestThought: (playerId: string, playerName: string) => void;
  closeThoughtDrawer: () => void;
  kickMember: (memberId: string) => void;
  muteMember: (memberId: string) => void;
  unmuteMember: (memberId: string) => void;
  inviteMember: (personality: string) => void;
  renameGroup: (name: string) => void;
  pauseDiscussion: () => void;

  // ─── API 设置 ────────────────────────────────────────────────
  setApiSettings: (partial: Partial<ApiSettings>) => void;
  openApiSettings: () => void;
  closeApiSettings: () => void;

  // ─── UI 切换 ─────────────────────────────────────────────────
  toggleSessionList: () => void;
  toggleResourceDrawer: () => void;
  setHighlightedResource: (id: string | null) => void;
  openSessionSettings: () => void;
  closeSessionSettings: () => void;
  openInviteModal: () => void;
  closeInviteModal: () => void;
  updateEditingConfig: (partial: Partial<CreateSessionRequest>) => void;

  // ─── 内部 ─────────────────────────────────────────────────────
  _addSpeech: (speech: Speech) => void;
  _setSessions: (sessions: SessionSummary[]) => void;
}

// ─── localStorage 工具 ───────────────────────────────────────────

const STORAGE_KEY = "ai-roundtable-api-settings";

function loadApiSettings(): ApiSettings {
  if (typeof window === "undefined") return defaultApiSettings;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return defaultApiSettings;
}

function saveApiSettings(settings: ApiSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {}
}

const defaultApiSettings: ApiSettings = {
  provider: "openai",
  apiKey: "",
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o",
};

export const useStore = create<AppState>((set, get) => ({
  // ─── 初始状态 ──────────────────────────────────────────────────
  sessions: [],
  currentSession: null,
  speeches: [],
  connectionStatus: "disconnected",
  typingPlayers: {},
  playerThoughts: {},
  isIdle: false,
  discussionPaused: false,
  apiSettings: loadApiSettings(),
  showApiSettings: false,
  showSessionList: true,
  showResourceDrawer: false,
  highlightedResourceId: null,
  thoughtDrawer: { open: false, playerId: "", playerName: "" },
  selectedThoughtRound: 0,
  forceModal: { show: false, command: "", reason: "" },
  showSessionSettings: false,
  showInviteModal: false,
  editingConfig: {
    problem: "",
    host_config: { api_key: "", base_url: "https://api.openai.com/v1", model_name: "gpt-4o" },
    player_config: { api_key: "", base_url: "https://api.openai.com/v1", model_name: "gpt-4o" },
  },

  // ─── 操作 ─────────────────────────────────────────────────────
  fetchSessions: async () => {
    try {
      const sessions = await api.fetchSessions();
      set({ sessions });
    } catch (e) {
      console.error("获取会话列表失败:", e);
    }
  },

  createSession: async (config) => {
    try {
      const result = await api.createSession(config);
      await get().fetchSessions();
      return result.session_id;
    } catch (e) {
      console.error("创建会话失败:", e);
      return null;
    }
  },

  loadSession: async (id) => {
    try {
      const session = await api.fetchSession(id);
      const speeches: Speech[] = [];
      for (const round of session.rounds) {
        for (const speech of round.speeches) {
          speeches.push(speech);
        }
      }
      set({ currentSession: session, speeches, isIdle: false });
      get().connectWs(id);
    } catch (e) {
      console.error("加载会话失败:", e);
    }
  },

  deleteSession: async (id) => {
    try {
      await api.deleteSession(id);
      const { currentSession } = get();
      if (currentSession?.id === id) {
        set({ currentSession: null, speeches: [] });
        get().disconnectWs();
      }
      await get().fetchSessions();
    } catch (e) {
      console.error("删除会话失败:", e);
    }
  },

  exportSession: async (id) => {
    try {
      const data = await api.exportSession(id);
      api.downloadJson(data, `session-${id}.json`);
    } catch (e) {
      console.error("导出会话失败:", e);
    }
  },

  importSession: async () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        await api.importSession(data);
        await get().fetchSessions();
      } catch (err) {
        console.error("导入会话失败:", err);
      }
    };
    input.click();
  },

  connectWs: (sessionId) => {
    _activeUnsubs.forEach((fn) => fn());
    _activeUnsubs = [];
    const unsubs: (() => void)[] = [];

    unsubs.push(wsClient.on("session_loaded", (msg) => {
      const session = (msg as unknown as { session: Session }).session;
      const speeches: Speech[] = [];
      for (const round of session.rounds) {
        for (const speech of round.speeches) {
          speeches.push(speech);
        }
      }
      const pt: Record<string, string[]> = {};
      for (const p of session.players) {
        pt[p.id] = p.private_thoughts;
      }
      set({ currentSession: session, speeches, playerThoughts: pt });
    }));

    unsubs.push(wsClient.on("new_speech", (msg) => {
      const speech = (msg as unknown as { speech: Speech }).speech;
      get()._addSpeech(speech);
      set({ isIdle: false });
    }));

    unsubs.push(wsClient.on("session_update", (msg) => {
      const data = msg as unknown as {
        players: Array<{
          id: string; name: string; nickname: string; status: string;
          has_thoughts: boolean; camp_id: string | null;
        }>;
        camps: Camp[];
        current_round: number;
        status: string;
        group_name: string;
        group_topic: string;
      };
      const { currentSession } = get();
      if (currentSession && data.players) {
        const updatedPlayers = currentSession.players.map((p) => {
          const updated = data.players.find((u) => u.id === p.id);
          if (updated) {
            return {
              ...p,
              nickname: updated.nickname || p.nickname,
              status: updated.status as "active" | "muted",
              camp_id: updated.camp_id,
            };
          }
          return p;
        });
        set({
          currentSession: {
            ...currentSession,
            players: updatedPlayers,
            camps: data.camps || currentSession.camps || [],
            current_round_number: data.current_round ?? currentSession.current_round_number,
            status: data.status as Session["status"] ?? currentSession.status,
            group_name: data.group_name ?? currentSession.group_name,
            group_topic: data.group_topic ?? currentSession.group_topic,
          } as Session,
        });
      }
    }));

    unsubs.push(wsClient.on("command_rejected", (msg) => {
      const data = msg as unknown as { command: string; reason: string };
      set({
        forceModal: { show: true, command: data.command, reason: data.reason },
      });
    }));

    unsubs.push(wsClient.on("camp_update", (msg) => {
      const data = msg as unknown as { camps: Camp[] };
      const { currentSession } = get();
      if (currentSession) {
        set({ currentSession: { ...currentSession, camps: data.camps } as Session });
      }
    }));

    unsubs.push(wsClient.on("camp_victory", (msg) => {
      const data = msg as unknown as { camp: Camp; message: string };
      const { currentSession } = get();
      if (currentSession) {
        set({
          currentSession: {
            ...currentSession,
            is_victory_phase: true,
            winning_camp_id: data.camp.id,
          } as Session,
        });
      }
    }));

    unsubs.push(wsClient.on("thinking_request_response", (msg) => {
      const data = msg as unknown as { player_id: string; thoughts: string[] };
      set((s) => ({
        playerThoughts: { ...s.playerThoughts, [data.player_id]: data.thoughts },
      }));
    }));

    unsubs.push(wsClient.on("typing_start", (msg) => {
      const data = msg as unknown as { player_id: string; player_name: string };
      set((s) => ({
        typingPlayers: { ...s.typingPlayers, [data.player_id]: true },
      }));
    }));

    unsubs.push(wsClient.on("typing_end", (msg) => {
      const data = msg as unknown as { player_id: string };
      set((s) => {
        const next = { ...s.typingPlayers };
        delete next[data.player_id];
        return { typingPlayers: next };
      });
    }));

    unsubs.push(wsClient.on("idle", () => {
      set({ isIdle: true });
    }));

    unsubs.push(wsClient.on("topic_changed", (msg) => {
      const data = msg as unknown as { topic: string };
      const { currentSession } = get();
      if (currentSession) {
        set({ currentSession: { ...currentSession, group_topic: data.topic } as Session });
      }
    }));

    unsubs.push(wsClient.on("group_renamed", (msg) => {
      const data = msg as unknown as { group_name: string };
      const { currentSession } = get();
      if (currentSession) {
        set({ currentSession: { ...currentSession, group_name: data.group_name } as Session });
      }
    }));

    unsubs.push(wsClient.on("discussion_ended", () => {
      set({ typingPlayers: {} });
    }));

    unsubs.push(wsClient.on("discussion_paused", () => {
      set({ discussionPaused: true });
    }));

    unsubs.push(wsClient.on("discussion_resumed", () => {
      set({ discussionPaused: false });
    }));

    unsubs.push(wsClient.on("system_message", (msg) => {
      const data = msg as unknown as { content: string };
      const speech: Speech = {
        player_id: "host",
        type: "system",
        content: data.content,
        round_number: 0,
        timestamp: new Date().toISOString(),
        reference_resource_ids: [],
      };
      get()._addSpeech(speech);
    }));

    unsubs.push(wsClient.onStatus((status) => {
      set({ connectionStatus: status });
    }));

    _activeUnsubs = unsubs;
    wsClient.connect(sessionId);
  },

  disconnectWs: () => {
    wsClient.disconnect();
    set({ connectionStatus: "disconnected" });
  },

  sendSpeech: (content) => {
    wsClient.sendSpeech(content);
  },

  sendCommand: (command) => {
    wsClient.sendCommand(command);
  },

  forceCommand: () => {
    const { forceModal } = get();
    wsClient.forceCommand(forceModal.command);
    set({ forceModal: { show: false, command: "", reason: "" } });
  },

  dismissForceModal: () => {
    set({ forceModal: { show: false, command: "", reason: "" } });
  },

  requestThought: (playerId, playerName) => {
    wsClient.requestPrivateThought(playerId);
    set({ thoughtDrawer: { open: true, playerId, playerName }, selectedThoughtRound: 0 });
  },

  closeThoughtDrawer: () => {
    set({ thoughtDrawer: { open: false, playerId: "", playerName: "" } });
  },

  kickMember: (memberId) => {
    wsClient.send({ type: "kick_member", member_id: memberId });
  },

  muteMember: (memberId) => {
    wsClient.send({ type: "mute_member", member_id: memberId });
  },

  unmuteMember: (memberId) => {
    wsClient.send({ type: "unmute_member", member_id: memberId });
  },

  inviteMember: (personality) => {
    wsClient.send({ type: "invite", personality, count: 1 });
  },

  renameGroup: (name) => {
    wsClient.send({ type: "rename_group", group_name: name });
  },

  pauseDiscussion: () => {
    const { currentSession, discussionPaused } = get();
    if (currentSession?.status !== "discussing") return;
    if (discussionPaused) {
      wsClient.send({ type: "continue_discussion" });
    } else {
      wsClient.send({ type: "pause_discussion" });
    }
  },

  // ─── API 设置 ────────────────────────────────────────────────
  setApiSettings: (partial) => {
    const updated = { ...get().apiSettings, ...partial };
    saveApiSettings(updated);
    set({ apiSettings: updated });
  },
  openApiSettings: () => set({ showApiSettings: true }),
  closeApiSettings: () => set({ showApiSettings: false }),

  // ─── UI 切换 ─────────────────────────────────────────────────
  toggleSessionList: () => set((s) => ({ showSessionList: !s.showSessionList })),
  toggleResourceDrawer: () => set((s) => ({ showResourceDrawer: !s.showResourceDrawer })),
  setHighlightedResource: (id) => set({ highlightedResourceId: id }),
  openSessionSettings: () => set({ showSessionSettings: true }),
  closeSessionSettings: () => set({ showSessionSettings: false }),
  openInviteModal: () => set({ showInviteModal: true }),
  closeInviteModal: () => set({ showInviteModal: false }),
  updateEditingConfig: (partial) =>
    set((s) => ({ editingConfig: { ...s.editingConfig, ...partial } })),

  // ─── 内部 ─────────────────────────────────────────────────────
  _addSpeech: (speech) => set((s) => ({ speeches: [...s.speeches, speech] })),
  _setSessions: (sessions) => set({ sessions }),
}));
