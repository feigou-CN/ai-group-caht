/** TypeScript 类型定义 */

// ─── 枚举 ───────────────────────────────────────────────────────────

export type PlayerStatus = "active" | "muted";

export type SpeechType =
  | "private_thought"
  | "public_speech"
  | "command"
  | "host_summary"
  | "host_decision"
  | "evidence_reference"
  | "system";

export type ResourceType = "player_prompt" | "player_summary" | "host_summary" | "evidence" | "chat_log";

export type SessionStatus = "waiting_problem" | "thinking" | "discussing" | "ended";

// ─── 核心数据模型 ───────────────────────────────────────────────────

export interface LLMConfig {
  api_key: string;
  base_url: string;
  model_name: string;
}

export interface Camp {
  id: string;
  name: string;
  leader_name: string;
  member_ids: string[];
  viewpoint: string;
  color: string;
  member_count: number;
}

export interface Player {
  id: string;
  name: string;
  nickname: string;
  role_description: string;
  status: PlayerStatus;
  private_thoughts: string[];
  personal_summary: string;
  camp_id: string | null;
}

export interface Resource {
  id: string;
  type: ResourceType;
  title: string;
  content: string;
  source_url: string;
  round_number: number;
  timestamp: string;
}

export interface Speech {
  player_id: string;
  type: SpeechType;
  content: string;
  round_number: number;
  timestamp: string;
  reference_resource_ids: string[];
}

export interface DiscussionRound {
  round_number: number;
  speeches: Speech[];
}

export interface Session {
  id: string;
  problem: string;
  group_name: string;
  group_topic: string;
  players: Player[];
  rounds: DiscussionRound[];
  resources: Resource[];
  camps: Camp[];
  is_victory_phase: boolean;
  winning_camp_id: string | null;
  user_commands_log: string[];
  current_round_number: number;
  status: SessionStatus;
  host_compressed_summary: string;
  host_config: LLMConfig;
  player_config: LLMConfig;
  created_at: string;
  updated_at: string;
  response_queue: string[];
  admin_working_doc: string;
}

export interface SessionSummary {
  id: string;
  problem: string;
  group_name: string;
  status: SessionStatus;
  current_round_number: number;
  player_count: number;
  created_at: string;
  updated_at: string;
}

// ─── WebSocket 消息 ────────────────────────────────────────────────

// 客户端 → 服务端
export type ClientMessage =
  | { type: "start_discussion" }
  | { type: "user_speech"; content: string }
  | { type: "command"; command: string }
  | { type: "force_command"; original_command: string }
  | { type: "request_private_thought"; player_id: string; round?: number };

// 服务端 → 客户端
export interface ServerMessage {
  type: string;
  [key: string]: unknown;
}

export interface ThinkingUpdate extends ServerMessage {
  type: "thinking_update";
  player_name: string;
  status: string;
}

export interface ThinkingComplete extends ServerMessage {
  type: "thinking_complete";
  player_name: string;
}

export interface NewSpeech extends ServerMessage {
  type: "new_speech";
  speech: Speech;
}

export interface HostSummary extends ServerMessage {
  type: "host_summary";
  summary: string;
  decision: Record<string, unknown>;
}

export interface SessionUpdate extends ServerMessage {
  type: "session_update";
  players: Array<{
    id: string;
    name: string;
    status: PlayerStatus;
    has_thoughts: boolean;
    camp_id: string | null;
  }>;
  camps: Camp[];
  current_round: number;
  status: SessionStatus;
  is_victory_phase: boolean;
  winning_camp_id: string | null;
}

export interface CampUpdate extends ServerMessage {
  type: "camp_update";
  camps: Camp[];
}

export interface CampVictory extends ServerMessage {
  type: "camp_victory";
  camp: Camp;
  message: string;
}

export interface ResourceUpdate extends ServerMessage {
  type: "new_resource";
  resource: Resource;
}

export interface CommandRejected extends ServerMessage {
  type: "command_rejected";
  command: string;
  reason: string;
}

export interface SessionLoaded extends ServerMessage {
  type: "session_loaded";
  session: Session;
}

export interface DiscussionEnded extends ServerMessage {
  type: "discussion_ended";
  final_answer: string;
}

// ─── API 请求模型 ───────────────────────────────────────────────────

export interface CreateSessionRequest {
  problem: string;
  host_config: LLMConfig;
  player_config: LLMConfig;
}

// ─── UI 状态 ───────────────────────────────────────────────────────

export interface ForceModalState {
  show: boolean;
  command: string;
  reason: string;
}

export interface ThoughtDrawerState {
  open: boolean;
  playerId: string;
  playerName: string;
}

// ─── 全局 API 设置 ─────────────────────────────────────────────────

export interface ApiSettings {
  provider: string;
  apiKey: string;
  baseUrl: string;
  model: string;
}
