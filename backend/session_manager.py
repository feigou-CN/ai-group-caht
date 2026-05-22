"""会话管理：持久化、导入导出、资源管理"""

import json
import os
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from models import (
    AddResourceRequest,
    CreateSessionRequest,
    Resource,
    Session,
    SessionSummary,
)


SESSION_DIR = os.path.join(os.path.dirname(__file__), "sessions")
os.makedirs(SESSION_DIR, exist_ok=True)


# ─── 辅助 ───────────────────────────────────────────────────────────

def _session_path(session_id: str) -> str:
    return os.path.join(SESSION_DIR, f"{session_id}.json")


def _load_session(session_id: str) -> Session:
    path = _session_path(session_id)
    if not os.path.exists(path):
        raise FileNotFoundError(f"会话 {session_id} 不存在")
    with open(path, "r", encoding="utf-8") as f:
        return Session(**json.load(f))


def save_session(session: Session):
    path = _session_path(session.id)
    session.updated_at = datetime.now(timezone.utc).isoformat()
    with open(path, "w", encoding="utf-8") as f:
        json.dump(session.model_dump(mode="json"), f, ensure_ascii=False, indent=2)


# ─── 会话 CRUD ──────────────────────────────────────────────────────

def list_sessions() -> List[SessionSummary]:
    """获取所有会话摘要"""
    summaries = []
    if not os.path.exists(SESSION_DIR):
        return summaries
    for filename in sorted(os.listdir(SESSION_DIR), reverse=True):
        if filename.endswith(".json"):
            try:
                path = os.path.join(SESSION_DIR, filename)
                with open(path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                summaries.append(SessionSummary(
                    id=data.get("id", ""),
                    problem=data.get("problem", ""),
                    group_name=data.get("group_name", ""),
                    status=data.get("status", "waiting_problem"),
                    current_round_number=data.get("current_round_number", 0),
                    player_count=len(data.get("players", [])),
                    created_at=data.get("created_at", ""),
                    updated_at=data.get("updated_at", ""),
                ))
            except Exception:
                continue
    return summaries


def create_session(req: CreateSessionRequest) -> Session:
    """创建新会话"""
    session = Session(
        problem=req.problem,
        host_config=req.host_config,
        player_config=req.player_config,
    )
    save_session(session)
    return session


def get_session(session_id: str) -> Session:
    return _load_session(session_id)


def delete_session(session_id: str):
    path = _session_path(session_id)
    if os.path.exists(path):
        os.remove(path)


def update_problem(session_id: str, problem: str) -> Session:
    session = _load_session(session_id)
    session.problem = problem
    save_session(session)
    return session


def export_session(session_id: str) -> dict:
    """导出会话为 JSON 字典"""
    session = _load_session(session_id)
    return session.model_dump(mode="json")


def import_session(data: dict) -> Session:
    """导入会话 JSON，生成新 ID"""
    session = Session(**data)
    session.id = uuid.uuid4().hex
    session.created_at = datetime.now(timezone.utc).isoformat()
    session.updated_at = session.created_at
    save_session(session)
    return session


# ─── 资源管理 ──────────────────────────────────────────────────────

def get_resources(session_id: str) -> List[Resource]:
    session = _load_session(session_id)
    return session.resources


def add_resource(session_id: str, req: AddResourceRequest) -> Resource:
    session = _load_session(session_id)
    resource = Resource(
        type=req.type,
        title=req.title,
        content=req.content,
        source_url=req.source_url,
        round_number=session.current_round_number,
    )
    session.resources.append(resource)
    save_session(session)
    return resource


def delete_resource(session_id: str, resource_id: str):
    session = _load_session(session_id)
    session.resources = [r for r in session.resources if r.id != resource_id]
    save_session(session)


def get_resource_by_title(session: Session, title: str) -> Optional[Resource]:
    """通过标题查找资源（用于解析 [引用：xxx]）"""
    for r in session.resources:
        if title in r.title or r.title in title:
            return r
    return None
