"""Pydantic 数据模型"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from enum import Enum
from typing import List, Optional

from pydantic import BaseModel, Field


# ─── 枚举 ───────────────────────────────────────────────────────────

# 阵营颜色预设表
CAMP_COLORS = [
    "#ef4444", "#3b82f6", "#22c55e", "#eab308",
    "#a855f7", "#f97316", "#ec4899", "#06b6d4",
]


class PlayerStatus(str, Enum):
    active = "active"
    muted = "muted"


class SpeechType(str, Enum):
    private_thought = "private_thought"
    public_speech = "public_speech"
    command = "command"
    host_summary = "host_summary"
    host_decision = "host_decision"
    evidence_reference = "evidence_reference"
    system = "system"


class ResourceType(str, Enum):
    player_prompt = "player_prompt"
    player_summary = "player_summary"
    host_summary = "host_summary"
    evidence = "evidence"
    chat_log = "chat_log"


class SessionStatus(str, Enum):
    waiting_problem = "waiting_problem"
    thinking = "thinking"
    discussing = "discussing"
    ended = "ended"


# ─── 配置 ───────────────────────────────────────────────────────────

class LLMConfig(BaseModel):
    """大模型连接配置"""
    api_key: str = ""
    base_url: str = "https://api.openai.com/v1"
    model_name: str = "gpt-4o"


# ─── 核心模型 ───────────────────────────────────────────────────────

class Camp(BaseModel):
    """阵营"""
    id: str = Field(default_factory=lambda: uuid.uuid4().hex[:8])
    name: str  # e.g. "张三阵营"
    leader_name: str  # 阵营队长
    member_ids: List[str] = []  # 包含队长
    viewpoint: str = ""  # 阵营主张
    color: str = ""  # 从 CAMP_COLORS 分配

    @property
    def member_count(self) -> int:
        return len(self.member_ids)


class Player(BaseModel):
    """AI 群员"""
    id: str = Field(default_factory=lambda: uuid.uuid4().hex[:8])
    name: str  # 原始名称（保持兼容）
    nickname: str = ""  # 显示的网名
    role_description: str
    status: PlayerStatus = PlayerStatus.active
    private_thoughts: List[str] = []  # 按轮次索引的思考记录
    personal_summary: str = ""
    camp_id: Optional[str] = None  # 所属阵营 ID

    def display_name(self) -> str:
        return self.nickname or self.name


class Resource(BaseModel):
    """资源（选手配置、总结、证据等）"""
    id: str = Field(default_factory=lambda: uuid.uuid4().hex[:8])
    type: ResourceType
    title: str
    content: str
    source_url: str = ""
    round_number: int = 0
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class Speech(BaseModel):
    """单条发言"""
    player_id: str  # 或 "user" / "host"
    type: SpeechType = SpeechType.public_speech
    content: str
    round_number: int = 0
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    reference_resource_ids: List[str] = []


class DiscussionRound(BaseModel):
    """一轮讨论"""
    round_number: int
    speeches: List[Speech] = []


class Session(BaseModel):
    """完整群聊会话"""
    id: str = Field(default_factory=lambda: uuid.uuid4().hex)
    problem: str = ""  # 讨论主题/话题（兼容旧字段名）
    group_name: str = ""  # 群聊名称
    group_topic: str = ""  # 当前讨论话题
    players: List[Player] = []
    rounds: List[DiscussionRound] = []
    resources: List[Resource] = []
    user_commands_log: List[str] = []
    current_round_number: int = 0
    status: SessionStatus = SessionStatus.waiting_problem
    camps: List[Camp] = []
    is_victory_phase: bool = False
    winning_camp_id: Optional[str] = None
    host_compressed_summary: str = ""
    host_config: LLMConfig = LLMConfig()
    player_config: LLMConfig = LLMConfig()
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    updated_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    # 新架构字段
    response_queue: List[str] = []  # 回复队列（群员 UUID）
    admin_working_doc: str = ""  # 管理员工作文档（markdown）

    def get_active_players(self) -> List[Player]:
        return [p for p in self.players if p.status == PlayerStatus.active]

    def get_camp_for_player(self, player_name: str) -> Optional[Camp]:
        player = next((p for p in self.players if p.name == player_name), None)
        if player and player.camp_id:
            return next((c for c in self.camps if c.id == player.camp_id), None)
        return None

    def get_winning_camp(self) -> Optional[Camp]:
        """检查是否有阵营人数超过半数，返回该阵营或 None"""
        total = len(self.players)
        if total == 0:
            return None
        for camp in self.camps:
            if camp.member_count > total / 2:
                return camp
        return None

    def get_camp_members(self, camp_id: str) -> List[Player]:
        return [p for p in self.players if p.camp_id == camp_id]

    def get_uncamped_players(self) -> List[Player]:
        return [p for p in self.players if not p.camp_id]

    def add_speech(self, speech: Speech):
        """添加发言到当前轮次"""
        if not self.rounds or self.rounds[-1].round_number != self.current_round_number:
            self.rounds.append(DiscussionRound(round_number=self.current_round_number))
        self.rounds[-1].speeches.append(speech)

    def get_public_history(self, max_rounds: int = 5) -> str:
        """获取公开讨论历史（最近 N 轮），用于 LLM 上下文"""
        lines = []
        recent_rounds = self.rounds[-max_rounds:] if len(self.rounds) > max_rounds else self.rounds
        for r in recent_rounds:
            lines.append(f"\n=== 第 {r.round_number} 轮 ===")
            for s in r.speeches:
                if s.type in (SpeechType.public_speech, SpeechType.host_summary, SpeechType.system):
                    speaker = s.player_id
                    lines.append(f"[{speaker}]: {s.content}")
        return "\n".join(lines)


# ─── API 请求/响应模型 ─────────────────────────────────────────────

class CreateSessionRequest(BaseModel):
    problem: str
    host_config: LLMConfig
    player_config: LLMConfig


class SessionSummary(BaseModel):
    id: str
    problem: str
    group_name: str = ""
    status: SessionStatus
    current_round_number: int
    player_count: int
    created_at: str
    updated_at: str


class UpdateProblemRequest(BaseModel):
    problem: str


class AddResourceRequest(BaseModel):
    title: str
    content: str
    source_url: str = ""
    type: ResourceType = ResourceType.evidence


class WebSocketMessage(BaseModel):
    """WebSocket 消息结构"""
    type: str
    content: str = ""
    command: str = ""
    player_id: str = ""
    round: Optional[int] = None
    original_command: str = ""
    player_name: str = ""
    reference_resource_ids: List[str] = []
