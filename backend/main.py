"""FastAPI 应用入口：REST API + WebSocket"""

import asyncio
import json
import traceback
from contextlib import asynccontextmanager
from typing import List, Optional

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

import session_manager as sm
from discussion_engine import DiscussionEngine
from nickname_manager import refresh_cache_if_stale
from models import (
    AddResourceRequest,
    CreateSessionRequest,
    LLMConfig,
    Session,
    SessionSummary,
    UpdateProblemRequest,
)


# ─── WebSocket 连接管理 ─────────────────────────────────────────────

class ConnectionManager:
    """管理 WebSocket 连接和会话引擎"""

    def __init__(self):
        self.connections: dict[str, set[WebSocket]] = {}
        self.engines: dict[str, DiscussionEngine] = {}
        self.input_queues: dict[str, asyncio.Queue] = {}
        self.engine_tasks: dict[str, asyncio.Task] = {}

    async def connect(self, session_id: str, ws: WebSocket):
        await ws.accept()
        if session_id not in self.connections:
            self.connections[session_id] = set()
        self.connections[session_id].add(ws)

        try:
            session = sm.get_session(session_id)
        except FileNotFoundError:
            await ws.send_json({"type": "error", "message": f"会话 {session_id} 不存在"})
            await ws.close()
            return

        if session_id not in self.engines:
            self.input_queues[session_id] = asyncio.Queue()
            engine = DiscussionEngine(
                session=session,
                broadcast=lambda data: self._broadcast_to_session(session_id, data),
                user_input_queue=self.input_queues[session_id],
            )
            self.engines[session_id] = engine

        session = sm.get_session(session_id)
        self._send_session_loaded(ws, session)

    def _send_session_loaded(self, ws: WebSocket, session: Session):
        """发送 session_loaded 消息（同步方式，在 connect 中调用）"""
        # 构建前端友好的数据
        session_data = session.model_dump(mode="json")
        # 为每个 player 添加 nickname 字段
        for pd, p in zip(session_data.get("players", []), session.players):
            pd["nickname"] = p.display_name()
        asyncio.create_task(ws.send_json({
            "type": "session_loaded",
            "session": session_data,
        }))

    async def disconnect(self, session_id: str, ws: WebSocket):
        if session_id in self.connections:
            self.connections[session_id].discard(ws)
            if not self.connections[session_id]:
                await self._stop_engine(session_id)

    async def _broadcast_to_session(self, session_id: str, data: dict):
        if session_id not in self.connections:
            return
        disconnected = set()
        for ws in self.connections[session_id]:
            try:
                await ws.send_json(data)
            except Exception:
                disconnected.add(ws)
        for ws in disconnected:
            self.connections[session_id].discard(ws)

    async def _stop_engine(self, session_id: str):
        if session_id in self.engine_tasks:
            self.engine_tasks[session_id].cancel()
            del self.engine_tasks[session_id]
        if session_id in self.engines:
            del self.engines[session_id]
        if session_id in self.input_queues:
            del self.input_queues[session_id]

    async def start_discussion(self, session_id: str):
        if session_id not in self.engines:
            raise HTTPException(status_code=400, detail="会话未连接 WebSocket")
        if session_id in self.engine_tasks and not self.engine_tasks[session_id].done():
            return

        engine = self.engines[session_id]
        self.engine_tasks[session_id] = asyncio.create_task(engine.run_full_discussion())

    def get_engine(self, session_id: str) -> Optional[DiscussionEngine]:
        return self.engines.get(session_id)

    def get_input_queue(self, session_id: str) -> Optional[asyncio.Queue]:
        return self.input_queues.get(session_id)


manager = ConnectionManager()


# ─── FastAPI 应用 ───────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    # 启动时刷新网名缓存
    await refresh_cache_if_stale()
    yield
    # 关闭时停止所有引擎
    for sid in list(manager.engine_tasks.keys()):
        await manager._stop_engine(sid)


app = FastAPI(title="AI 圆桌群聊", version="2.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── REST API ───────────────────────────────────────────────────────

@app.get("/")
async def root():
    return {"message": "AI 圆桌群聊 API", "version": "2.0.0"}


# ── 会话管理 ──────────────────────────────────────────────────────

@app.get("/sessions", response_model=List[SessionSummary])
async def list_sessions():
    return sm.list_sessions()


@app.post("/sessions", response_model=dict)
async def create_session(req: CreateSessionRequest):
    session = sm.create_session(req)

    try:
        session = sm.get_session(session.id)
        engine = DiscussionEngine(
            session=session,
            broadcast=lambda data: manager._broadcast_to_session(session.id, data),
            user_input_queue=asyncio.Queue(),
        )
        # 生成初始群员
        if req.problem:
            session.group_topic = req.problem
        await engine.generate_initial_members()
        # 设置默认群名
        names = [p.display_name() for p in session.players[:4]]
        session.group_name = "、".join(names) + ("…" if len(session.players) > 4 else "") + "的群聊"
        session.status = "discussing"
        sm.save_session(session)
    except Exception as e:
        traceback.print_exc()
        sm.delete_session(session.id)
        raise HTTPException(status_code=500, detail=f"群员生成失败: {str(e)}")

    return {"session_id": session.id}


@app.get("/sessions/{session_id}", response_model=dict)
async def get_session(session_id: str):
    try:
        session = sm.get_session(session_id)
        data = session.model_dump(mode="json")
        for pd, p in zip(data.get("players", []), session.players):
            pd["nickname"] = p.display_name()
        return data
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="会话不存在")


@app.delete("/sessions/{session_id}")
async def delete_session(session_id: str):
    await manager._stop_engine(session_id)
    sm.delete_session(session_id)
    return {"message": "已删除"}


@app.put("/sessions/{session_id}/problem")
async def update_problem(session_id: str, req: UpdateProblemRequest):
    try:
        session = sm.update_problem(session_id, req.problem)
        return session.model_dump(mode="json")
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="会话不存在")


@app.put("/sessions/{session_id}/group-name")
async def update_group_name(session_id: str, data: dict):
    try:
        session = sm.get_session(session_id)
        session.group_name = data.get("group_name", "")
        sm.save_session(session)
        await manager._broadcast_to_session(session_id, {
            "type": "group_renamed",
            "group_name": session.group_name,
        })
        return {"group_name": session.group_name}
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="会话不存在")


@app.get("/sessions/{session_id}/export")
async def export_session(session_id: str):
    try:
        return sm.export_session(session_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="会话不存在")


@app.post("/sessions/import")
async def import_session(data: dict):
    try:
        session = sm.import_session(data)
        return {"session_id": session.id}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"导入失败: {str(e)}")


# ── 资源管理 ──────────────────────────────────────────────────────

@app.get("/sessions/{session_id}/resources")
async def get_resources(session_id: str):
    try:
        session = sm.get_session(session_id)
        return [r.model_dump(mode="json") for r in session.resources]
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="会话不存在")


@app.post("/sessions/{session_id}/resources")
async def add_resource_endpoint(session_id: str, req: AddResourceRequest):
    try:
        resource = sm.add_resource(session_id, req)
        await manager._broadcast_to_session(session_id, {
            "type": "new_resource",
            "resource": resource.model_dump(mode="json"),
        })
        return resource.model_dump(mode="json")
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="会话不存在")


@app.delete("/sessions/{session_id}/resources/{resource_id}")
async def delete_resource_endpoint(session_id: str, resource_id: str):
    sm.delete_resource(session_id, resource_id)
    return {"message": "已删除"}


# ── 群员相关 ──────────────────────────────────────────────────────

@app.get("/sessions/{session_id}/players/{player_id}/thoughts")
async def get_player_thoughts(session_id: str, player_id: str, round: Optional[int] = None):
    try:
        session = sm.get_session(session_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="会话不存在")

    player = next((p for p in session.players if p.id == player_id), None)
    if not player:
        player = next((p for p in session.players if p.display_name() == player_id), None)
    if not player:
        raise HTTPException(status_code=404, detail="群员不存在")

    if round is not None:
        if round < 0 or round >= len(player.private_thoughts):
            raise HTTPException(status_code=404, detail="该轮次无思考记录")
        return {"player_id": player_id, "round": round, "thought": player.private_thoughts[round]}

    return {
        "player_id": player_id,
        "rounds": list(enumerate(player.private_thoughts)),
    }


@app.get("/sessions/{session_id}/players/{player_id}/export")
async def export_player_record(session_id: str, player_id: str):
    try:
        session = sm.get_session(session_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="会话不存在")

    player = next((p for p in session.players if p.id == player_id), None)
    if not player:
        player = next((p for p in session.players if p.display_name() == player_id), None)
    if not player:
        raise HTTPException(status_code=404, detail="群员不存在")

    player_speeches = []
    for r in session.rounds:
        for s in r.speeches:
            if s.player_id == player.name and s.type == "public_speech":
                player_speeches.append({
                    "round": s.round_number,
                    "content": s.content,
                    "timestamp": s.timestamp,
                })

    player_summaries = [
        {"round": res.round_number, "title": res.title, "content": res.content, "timestamp": res.timestamp}
        for res in session.resources
        if res.type == "player_summary" and player.name in res.title
    ]

    camp_info = None
    if player.camp_id:
        camp = next((c for c in session.camps if c.id == player.camp_id), None)
        if camp:
            camp_info = {
                "name": camp.name,
                "leader": camp.leader_name,
                "members": [p.display_name() for p in session.players if p.id in camp.member_ids],
                "viewpoint": camp.viewpoint,
            }

    return {
        "player_name": player.display_name(),
        "role_description": player.role_description,
        "status": player.status.value,
        "camp": camp_info,
        "private_thoughts": [{"round": i, "content": t} for i, t in enumerate(player.private_thoughts)],
        "public_speeches": player_speeches,
        "personal_summary": player.personal_summary,
        "round_summaries": player_summaries,
        "problem": session.problem,
        "session_id": session.id,
    }


# ── 讨论控制 ──────────────────────────────────────────────────────

@app.post("/sessions/{session_id}/start")
async def start_discussion(session_id: str):
    try:
        session = sm.get_session(session_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="会话不存在")

    await manager.start_discussion(session_id)
    return {"message": "讨论已开始"}


# ─── WebSocket ──────────────────────────────────────────────────────

@app.websocket("/ws/{session_id}")
async def websocket_endpoint(ws: WebSocket, session_id: str):
    await manager.connect(session_id, ws)

    try:
        while True:
            raw = await ws.receive_text()
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                await ws.send_json({"type": "error", "message": "消息格式错误，需要 JSON"})
                continue

            msg_type = data.get("type", "")

            if msg_type == "start_discussion":
                await manager.start_discussion(session_id)

            elif msg_type in ("user_speech", "command", "force_command"):
                queue = manager.get_input_queue(session_id)
                if queue:
                    await queue.put(data)
                else:
                    await ws.send_json({"type": "error", "message": "会话引擎未就绪"})

            elif msg_type == "continue_discussion":
                engine = manager.get_engine(session_id)
                if engine:
                    engine.notify_continue()

            elif msg_type == "pause_discussion":
                engine = manager.get_engine(session_id)
                if engine:
                    if engine.is_paused:
                        engine.resume()
                    else:
                        engine.pause()

            elif msg_type == "invite":
                personality = data.get("personality", "")
                count = data.get("count", 1)
                engine = manager.get_engine(session_id)
                if engine:
                    for _ in range(count):
                        member = await engine.generate_single_member(personality)
                    await engine._broadcast({
                        "type": "member_joined",
                        "message": f"🎉 {member.display_name()} 加入了群聊",
                    })
                    await engine._session_update()
                else:
                    await ws.send_json({"type": "error", "message": "会话引擎未就绪"})

            elif msg_type == "kick_member":
                member_id = data.get("member_id", "")
                engine = manager.get_engine(session_id)
                if engine:
                    session = sm.get_session(session_id)
                    player = next((p for p in session.players if p.id == member_id), None)
                    if player:
                        name = player.display_name()
                        session.players = [p for p in session.players if p.id != member_id]
                        sm.save_session(session)
                        await engine._broadcast({
                            "type": "member_left",
                            "message": f"👋 {name} 已被移出群聊",
                        })
                        await engine._session_update()

            elif msg_type == "mute_member":
                member_id = data.get("member_id", "")
                session = sm.get_session(session_id)
                player = next((p for p in session.players if p.id == member_id), None)
                if player:
                    player.status = "muted"
                    sm.save_session(session)
                    engine = manager.get_engine(session_id)
                    if engine:
                        await engine._broadcast({
                            "type": "system_message",
                            "content": f"🔇 {player.display_name()} 已被禁言",
                        })
                        await engine._session_update()

            elif msg_type == "unmute_member":
                member_id = data.get("member_id", "")
                session = sm.get_session(session_id)
                player = next((p for p in session.players if p.id == member_id), None)
                if player:
                    player.status = "active"
                    sm.save_session(session)
                    engine = manager.get_engine(session_id)
                    if engine:
                        await engine._broadcast({
                            "type": "system_message",
                            "content": f"🔊 {player.display_name()} 已被解除禁言",
                        })
                        await engine._session_update()

            elif msg_type == "request_private_thought":
                player_id = data.get("player_id", "")
                round_num = data.get("round")
                try:
                    session = sm.get_session(session_id)
                    player = next((p for p in session.players if p.id == player_id), None)
                    if not player:
                        player = next((p for p in session.players if p.display_name() == player_id), None)
                    if not player:
                        await ws.send_json({"type": "error", "message": "群员不存在"})
                        continue

                    await ws.send_json({
                        "type": "thinking_request_response",
                        "player_id": player.id,
                        "player_name": player.display_name(),
                        "round": round_num if round_num is not None else len(player.private_thoughts) - 1,
                        "thoughts": player.private_thoughts if round_num is None else (
                            [player.private_thoughts[round_num]] if 0 <= round_num < len(player.private_thoughts) else []
                        ),
                    })
                except Exception as e:
                    await ws.send_json({"type": "error", "message": str(e)})

            elif msg_type == "rename_group":
                group_name = data.get("group_name", "")
                session = sm.get_session(session_id)
                session.group_name = group_name
                sm.save_session(session)
                await manager._broadcast_to_session(session_id, {
                    "type": "group_renamed",
                    "group_name": group_name,
                })

            else:
                await ws.send_json({"type": "error", "message": f"未知消息类型: {msg_type}"})

    except WebSocketDisconnect:
        pass
    except Exception as e:
        traceback.print_exc()
    finally:
        await manager.disconnect(session_id, ws)


# ─── 启动 ───────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
