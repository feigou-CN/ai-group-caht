"""核心调度引擎：事件驱动回复队列，管理员管理群聊"""

import asyncio
import json
import random
import re
from datetime import datetime, timezone
from typing import Callable, List, Optional

import config
from llm_client import call_llm, call_llm_json, parse_json_from_text
from models import (
    CAMP_COLORS,
    Camp,
    Player,
    PlayerStatus,
    Resource,
    ResourceType,
    Session,
    SessionStatus,
    Speech,
    SpeechType,
)
from nickname_manager import pick_nicknames, refresh_cache_if_stale
from search_tool import search_and_format
from session_manager import get_resource_by_title, save_session


class DiscussionEngine:
    """圆桌讨论调度引擎 — 事件驱动回复队列"""

    def __init__(
        self,
        session: Session,
        broadcast: Callable[[dict], "asyncio.Coroutine"],
        user_input_queue: "asyncio.Queue",
    ):
        self.session = session
        self.broadcast = broadcast
        self.user_input_queue = user_input_queue
        self._running = False
        self._players_need_review: set[str] = set()
        self._user_interrupted: bool = False
        self.pause_event = asyncio.Event()
        self.pause_event.set()
        # 手动暂停
        self._paused = False
        self._resume_event = asyncio.Event()
        self._resume_event.set()

    # ─── 广播辅助 ─────────────────────────────────────────────────

    async def _broadcast(self, data: dict):
        if self.broadcast:
            await self.broadcast(data)

    def notify_continue(self):
        """恢复讨论（冷场或手动暂停时）"""
        if self._paused:
            self.resume()
        self.pause_event.set()

    @property
    def is_paused(self) -> bool:
        return self._paused

    def pause(self):
        """手动暂停讨论"""
        self._paused = True
        self._resume_event.clear()

    def resume(self):
        """手动恢复讨论"""
        self._paused = False
        self._resume_event.set()

    async def _session_update(self):
        """广播会话状态更新"""
        await self._broadcast({
            "type": "session_update",
            "players": [
                {
                    "id": p.id,
                    "name": p.name,
                    "nickname": p.display_name(),
                    "status": p.status.value,
                    "has_thoughts": len(p.private_thoughts) > 0,
                    "camp_id": p.camp_id,
                }
                for p in self.session.players
            ],
            "camps": [c.model_dump(mode="json") for c in self.session.camps],
            "current_round": self.session.current_round_number,
            "status": self.session.status.value,
            "group_name": self.session.group_name,
            "group_topic": self.session.group_topic,
        })

    # ─── 步骤 0a：生成初始群员 ────────────────────────────────────

    async def generate_initial_members(self, count: int = None):
        """为新群聊生成随机个性的群员"""
        if count is None:
            count = random.randint(3, 8)

        existing_nicknames = {p.display_name() for p in self.session.players}
        nicknames = pick_nicknames(count, existing_nicknames)

        system_prompt = (
            "你是一个群聊管理员。请为新群聊生成几位有趣的群友角色。"
            "每位群友应该有独特的性格、说话风格、兴趣爱好和观点倾向，"
            "这样群聊才能活跃、有趣、有化学反应。"
            "请以 JSON 数组返回，每项包含 role_description。"
            "role_description 用中文，详细描述该角色的性格、说话风格、知识领域和观点倾向，将作为该群员的 system prompt。"
        )

        user_content = (
            f"请为以下网名的群友各生成一个角色描述：\n"
            + "\n".join(f"- {n}" for n in nicknames)
            + f"\n\n共 {count} 位，确保角色多样化（有人理性、有人感性、有人幽默、有人较真等），"
            f"让他们能在各种话题下自然地讨论。返回 JSON 数组格式："
            f'[{{"role_description": "详细角色描述"}}]'
        )

        result = await call_llm_json(
            config=self.session.host_config,
            system_prompt=system_prompt,
            messages=[{"role": "user", "content": user_content}],
            temperature=0.9,
        )

        players_data = result if isinstance(result, list) else result.get("players", [])
        if not isinstance(players_data, list):
            players_data = []

        for i, pd in enumerate(players_data):
            nickname = nicknames[i] if i < len(nicknames) else f"群友{i+1}"
            player = Player(
                name=nickname,
                nickname=nickname,
                role_description=pd.get("role_description", f"一位叫{nickname}的群友，性格随和，爱聊天。"),
            )
            self.session.players.append(player)

            self.session.resources.append(Resource(
                type=ResourceType.player_prompt,
                title=f"角色配置：{nickname}",
                content=player.role_description,
            ))

        save_session(self.session)

    # ─── 步骤 0b：由管理员生成单个新群员 ──────────────────────────

    async def generate_single_member(self, personality: str) -> Player:
        """由管理员 LLM 根据性格描述生成一位新群员"""
        existing_nicknames = {p.display_name() for p in self.session.players}
        nickname = pick_nicknames(1, existing_nicknames)[0]

        system_prompt = (
            "你是一个群聊管理员。请根据用户描述的期望性格，为新群友生成一个详细的角色描述。"
            "返回 JSON：{\"role_description\": \"详细角色描述\"}。"
            "role_description 包含该角色的性格、说话风格、知识领域和观点倾向，将作为 system prompt。"
        )
        result = await call_llm_json(
            config=self.session.host_config,
            system_prompt=system_prompt,
            messages=[{"role": "user", "content": f"新群友的性格要求：{personality}\n网名：{nickname}"}],
            temperature=0.9,
        )

        role_desc = result.get("role_description", f"一位叫{nickname}的群友，{personality}。")

        player = Player(
            name=nickname,
            nickname=nickname,
            role_description=role_desc,
        )
        self.session.players.append(player)
        self.session.resources.append(Resource(
            type=ResourceType.player_prompt,
            title=f"角色配置：{nickname}",
            content=role_desc,
        ))
        save_session(self.session)
        return player

    # ─── 核心：管理员填充回复队列 ─────────────────────────────────

    async def _admin_fill_queue(self) -> bool:
        """管理员 LLM 分析局势，填充回复队列。返回 True 表示填充了队列，False 表示冷场暂停。"""
        active_players = self.session.get_active_players()
        if not active_players:
            return False

        history = self._get_recent_history(max_speeches=30)
        member_list = self._build_member_context()

        # 载入或创建管理员工作文档
        doc = self.session.admin_working_doc or self._init_admin_doc()

        system_prompt = (
            "你是一个群聊管理员。你需要：\n"
            "1. 分析当前讨论局势\n"
            "2. 决定接下来让哪些群友发言，排列出回复队列\n"
            "3. 更新你的工作文档（记录关键信息、讨论进展、每个群友的立场演化等）\n\n"
            "输出格式（纯文本，不套 JSON）：\n\n"
            "首先输出「分析：」+ 一段简短分析\n"
            "然后输出「队列：」+ 群友网名，用逗号分隔（如 张三, 李四, 张三）\n"
            "然后输出「文档：」+ 更新后的完整工作文档内容\n\n"
            "关于队列的规则：\n"
            "- 如果有人在争论，你可以让他们来回发言（如 张三, 李四, 张三, 李四）\n"
            "- 如果某人是劝架的，可以放在争论者之间\n"
            "- 队列可以是空（表示冷场，等待用户说话后再继续）\n"
            "- 队列不需要包含所有群友，只放你认为接下来需要发言的人\n"
            "- 用户的消息永远是最高优先级，如果用户刚发了言，队列应该优先回应\n"
        )

        user_content = (
            f"群聊话题：{self.session.group_topic or '自由聊天'}\n"
            f"群友列表：\n{member_list}\n\n"
            f"最近消息：\n{history}\n\n"
            f"当前工作文档：\n{doc}\n\n"
            f"请分析局势并决定回复队列。如果讨论自然结束了或冷场了，队列留空即可。"
        )

        try:
            response = await call_llm(
                config=self.session.host_config,
                system_prompt=system_prompt,
                messages=[{"role": "user", "content": user_content}],
                temperature=0.5,
            )
        except Exception:
            return False

        # 解析响应
        analysis = ""
        queue: list[str] = []
        new_doc = doc

        lines = response.split("\n")
        section = ""
        for line in lines:
            stripped = line.strip()
            if stripped.startswith("分析：") or stripped.startswith("分析:"):
                section = "analysis"
                analysis = stripped.split("：", 1)[-1].split(":", 1)[-1].strip()
            elif stripped.startswith("队列：") or stripped.startswith("队列:"):
                section = "queue"
                q_part = stripped.split("：", 1)[-1].split(":", 1)[-1].strip()
                if q_part:
                    for name in q_part.split(","):
                        name = name.strip()
                        if name:
                            # 用网名查找群员 UUID
                            member = next(
                                (p for p in active_players if p.display_name() == name),
                                None,
                            )
                            if member:
                                queue.append(member.id)
            elif stripped.startswith("文档：") or stripped.startswith("文档:"):
                section = "doc"
                new_doc = stripped.split("：", 1)[-1].split(":", 1)[-1].strip()
            elif section == "doc":
                new_doc += "\n" + line

        self.session.admin_working_doc = new_doc.strip() or doc
        self.session.response_queue = queue
        save_session(self.session)

        # 如果队列为空 → 冷场暂停
        if not queue:
            if self.session.status != SessionStatus.ended:
                await self._broadcast({
                    "type": "system_message",
                    "content": "💤 讨论暂时告一段落。发送消息即可继续。",
                })
            return False

        return True

    # ─── 核心：群员回应 ──────────────────────────────────────────

    async def _member_respond(self, member: Player) -> bool:
        """单个群员回应。返回 True 表示发了言，False 表示跳过。"""
        # 广播正在输入
        await self._broadcast({
            "type": "typing_start",
            "player_id": member.id,
            "player_name": member.display_name(),
        })

        history = self._get_recent_history(max_speeches=20)

        messages = [
            {"role": "user", "content": f"群聊话题：{self.session.group_topic or '自由聊天'}"},
        ]

        if member.personal_summary:
            messages.append({
                "role": "user",
                "content": f"你的历史摘要：{member.personal_summary}",
            })

        if member.id in self._players_need_review:
            recent = member.private_thoughts[-3:] if len(member.private_thoughts) > 3 else member.private_thoughts
            if recent:
                thoughts_text = "\n\n---\n".join(
                    f"历史思考 {max(0, len(member.private_thoughts) - len(recent) + i + 1)}：{t[:800]}"
                    for i, t in enumerate(recent)
                )
                messages.append({
                    "role": "user",
                    "content": f"你请求回顾的历史思考：\n{thoughts_text}",
                })
            self._players_need_review.discard(member.id)

        # 阵营上下文
        camp_ctx = ""
        if member.camp_id:
            camp = next((c for c in self.session.camps if c.id == member.camp_id), None)
            if camp:
                mates = [p.display_name() for p in self.session.players
                         if p.camp_id == camp.id and p.id != member.id]
                camp_ctx = f"\n你属于 {camp.name}（队友：{', '.join(mates) if mates else '暂无'}）"

        if history:
            messages.append({
                "role": "user",
                "content": f"最近讨论：{history}{camp_ctx}",
            })

        messages.append({
            "role": "user",
            "content": (
                f"你是 {member.display_name()}，一个群聊中的群友。以下是你的发言指引：\n"
                f"- 像真人一样自然地聊天，不需要特别正式\n"
                f"- 回应当前讨论，可以表达观点、反驳、提问、开玩笑\n"
                f"- 如果没什么可说的，直接输出 [跳过]\n"
                f"- 如果想加入阵营，在发言末尾写 [申请：加入XXX阵营]\n"
                f"- 如果想引用资源，用 [引用：资源标题]\n"
                f"- 如果想回顾之前的思考，写 [回顾思考]\n"
            ),
        })

        try:
            response = await call_llm(
                config=self.session.player_config,
                system_prompt=member.role_description,
                messages=messages,
                temperature=config.MEMBER_TEMPERATURE,
            )
        except Exception as e:
            await self._broadcast({
                "type": "typing_end",
                "player_id": member.id,
            })
            return False

        # 保存思考记录（留待用户查看）
        member.private_thoughts.append(response)

        # 检查跳过
        stripped = response.strip()
        if stripped == "[跳过]" or stripped.startswith("[跳过]"):
            await self._broadcast({
                "type": "typing_end",
                "player_id": member.id,
            })
            return False

        # 处理阵营申请
        camp_changes = self._process_camp_applications(response, member)
        if camp_changes:
            save_session(self.session)
            await self._broadcast({
                "type": "camp_update",
                "camps": [c.model_dump(mode="json") for c in self.session.camps],
            })
            await self._session_update()

        # 处理回顾思考标记
        if "[回顾思考]" in response:
            self._players_need_review.add(member.id)
            response = response.replace("[回顾思考]", "").strip()

        # 处理搜索请求
        search_match = re.search(r"\[搜索：(.+?)\]", response)
        if search_match:
            keyword = search_match.group(1).strip()
            await self._broadcast({
                "type": "host_search",
                "keyword": keyword,
                "status": "searching",
            })
            try:
                search_results = await search_and_format(keyword, config.SEARCH_MAX_RESULTS)
            except Exception:
                search_results = f"搜索 {keyword} 失败"
            await self._broadcast({
                "type": "host_search",
                "keyword": keyword,
                "status": "done",
                "results": search_results,
            })

        # 解析引用
        ref_ids = self._parse_references(response)

        # 创建发言
        speech = Speech(
            player_id=member.name,
            type=SpeechType.public_speech,
            content=response.strip(),
            round_number=self.session.current_round_number,
            reference_resource_ids=ref_ids,
        )
        self.session.add_speech(speech)
        save_session(self.session)

        await self._broadcast({
            "type": "typing_end",
            "player_id": member.id,
        })
        await self._broadcast({
            "type": "new_speech",
            "speech": speech.model_dump(mode="json"),
        })

        return True

    # ─── 管理员定期压缩总结 ──────────────────────────────────────

    async def _admin_summary(self):
        """管理员在每 N 轮发言后更新工作文档（轻量版）"""
        if not self.session.players:
            return

        history = self._get_recent_history(max_speeches=40)
        if not history.strip():
            return

        doc = self.session.admin_working_doc or self._init_admin_doc()

        system_prompt = (
            "你是群聊管理员。请更新工作文档，记录关键进展。"
            "输出格式：直接输出更新后的完整文档内容。"
        )

        try:
            new_doc = await call_llm(
                config=self.session.host_config,
                system_prompt=system_prompt,
                messages=[{
                    "role": "user",
                    "content": (
                        f"群聊话题：{self.session.group_topic or '自由聊天'}\n"
                        f"最近消息：\n{history}\n\n"
                        f"当前文档：\n{doc}\n\n"
                        f"请更新文档。"
                    ),
                }],
                temperature=0.3,
            )
            self.session.admin_working_doc = new_doc.strip()
            save_session(self.session)
        except Exception:
            pass

    # ─── 主循环 ──────────────────────────────────────────────────

    async def run_full_discussion(self):
        """事件驱动的主循环"""
        self._running = True

        # 如果没有群员，生成初始群员
        if not self.session.players:
            await self.generate_initial_members()
            self.session.status = SessionStatus.discussing
            await self._session_update()

        # 设置默认群名
        if not self.session.group_name:
            names = [p.display_name() for p in self.session.players[:4]]
            self.session.group_name = "、".join(names) + ("…" if len(self.session.players) > 4 else "") + "的群聊"
            save_session(self.session)

        speech_count_since_summary = 0

        while self._running and self.session.status != SessionStatus.ended:
            # 1. 处理用户输入（最高优先级）
            await self._process_commands()

            if self.session.status == SessionStatus.ended:
                break

            # 用户打断了，清空队列让管理员重排
            if self._user_interrupted:
                self.session.response_queue = []
                self._user_interrupted = False
                save_session(self.session)

            # 2. 检查手动暂停
            if self._paused:
                await self._broadcast({"type": "discussion_paused"})
                await self._resume_event.wait()
                self._resume_event.set()
                await self._broadcast({"type": "discussion_resumed"})

            # 3. 队列空了 → 管理员填充
            if not self.session.response_queue:
                await self._process_commands()  # 再检查一次
                filled = await self._admin_fill_queue()

                if not filled:
                    # 冷场暂停，等待用户消息
                    await self._broadcast({"type": "idle"})
                    self.pause_event.clear()
                    await self.pause_event.wait()
                    self.pause_event.set()
                    continue

            # 4. 弹出下一个群员
            member_id = self.session.response_queue.pop(0)
            member = next((p for p in self.session.players if p.id == member_id), None)

            if not member or member.status != PlayerStatus.active:
                save_session(self.session)
                continue

            # 5. 群员回应
            spoke = await self._member_respond(member)
            await self._process_commands()

            if spoke:
                speech_count_since_summary += 1

            # 6. 阵营胜出检查
            if not self.session.is_victory_phase:
                winning_camp = self._check_victory()
                if winning_camp:
                    await self._enter_victory_phase(winning_camp)
                    await self._process_commands()

            # 7. 定期总结（每 ~15 条发言）
            if speech_count_since_summary >= 15:
                await self._admin_summary()
                speech_count_since_summary = 0

            # 8. 短暂间隔
            await asyncio.sleep(1.0)

    # ─── 用户命令处理 ─────────────────────────────────────────────

    async def _process_commands(self):
        """处理用户输入队列中的所有消息"""
        while True:
            try:
                msg = self.user_input_queue.get_nowait()
            except asyncio.QueueEmpty:
                break
            await self._handle_user_message(msg)

    async def _handle_user_message(self, msg: dict):
        """处理用户消息/命令"""
        msg_type = msg.get("type", "")

        if msg_type == "user_speech":
            content = msg.get("content", "")
            speech = Speech(
                player_id="user",
                type=SpeechType.public_speech,
                content=content,
                round_number=self.session.current_round_number,
            )
            self.session.add_speech(speech)
            save_session(self.session)
            self._user_interrupted = True
            if self._paused:
                self.resume()
            self.pause_event.set()

            await self._broadcast({
                "type": "new_speech",
                "speech": speech.model_dump(mode="json"),
            })

            # 自动检测话题变化
            topic_match = re.search(r"我们来聊聊(.+?)[吧吗呢]?", content)
            if topic_match and len(content) < 100:
                new_topic = topic_match.group(1).strip()
                self.session.group_topic = new_topic
                save_session(self.session)
                await self._broadcast({
                    "type": "topic_changed",
                    "topic": new_topic,
                })

        elif msg_type == "command":
            command = msg.get("command", "")
            self.session.user_commands_log.append(command)
            save_session(self.session)
            await self._handle_command(command)

        elif msg_type == "force_command":
            await self._execute_command(msg.get("original_command", ""))

    async def _handle_command(self, command: str):
        """直接执行用户命令（不经过管理员审核）"""
        command = command.strip()
        parsed = self._parse_command(command)
        if not parsed:
            return

        await self._broadcast({
            "type": "command_received",
            "command": command,
            "description": parsed.get("description", ""),
        })

        await self._execute_parsed_command(parsed)
        self.pause_event.set()

    async def _execute_parsed_command(self, parsed: dict):
        cmd_type = parsed["type"]

        if cmd_type == "mute":
            for p in self.session.players:
                if p.id == parsed["target"] or p.display_name() == parsed["target"]:
                    p.status = PlayerStatus.muted
                    await self._broadcast({
                        "type": "system_message",
                        "content": f"🔇 {parsed.get('description', '')}",
                    })
            save_session(self.session)
            await self._session_update()

        elif cmd_type == "unmute":
            for p in self.session.players:
                if p.id == parsed["target"] or p.display_name() == parsed["target"]:
                    p.status = PlayerStatus.active
                    await self._broadcast({
                        "type": "system_message",
                        "content": f"🔊 {parsed.get('description', '')}",
                    })
            save_session(self.session)
            await self._session_update()

        elif cmd_type == "kick":
            target = parsed["target"]
            kicked = None
            for p in self.session.players:
                if p.id == target or p.display_name() == target:
                    kicked = p
                    break
            if kicked:
                self.session.players = [p for p in self.session.players if p.id != kicked.id]
                # 从阵营移除
                if kicked.camp_id:
                    self._leave_camp(kicked)
                await self._broadcast({
                    "type": "system_message",
                    "content": f"👋 {kicked.display_name()} 已被移出群聊",
                })
            save_session(self.session)
            await self._session_update()

        elif cmd_type == "invite":
            await self._handle_invite(parsed.get("personality", ""))

        elif cmd_type == "set_topic":
            self.session.group_topic = parsed.get("topic", "")
            save_session(self.session)
            await self._broadcast({
                "type": "topic_changed",
                "topic": self.session.group_topic,
            })
            await self._broadcast({
                "type": "system_message",
                "content": f"📋 讨论话题已更新：{self.session.group_topic}",
            })

        elif cmd_type == "rename_group":
            self.session.group_name = parsed.get("name", "")
            save_session(self.session)
            await self._broadcast({
                "type": "group_renamed",
                "group_name": self.session.group_name,
            })

    async def _handle_invite(self, personality: str):
        """拉人进群"""
        if not personality.strip():
            return

        player = await self.generate_single_member(personality)
        await self._broadcast({
            "type": "system_message",
            "content": f"🎉 {player.display_name()} 加入了群聊",
        })
        await self._session_update()

        # 立即让新群员打招呼
        self.session.response_queue.insert(0, player.id)
        save_session(self.session)

    async def _execute_command(self, command: str):
        """强制执行命令"""
        parsed = self._parse_command(command)
        if not parsed:
            return
        await self._execute_parsed_command(parsed)
        await self._session_update()

    # ─── 命令解析 ─────────────────────────────────────────────────

    def _parse_command(self, command: str) -> Optional[dict]:
        cmd = command.strip()

        # /禁言 [名字/UUID]
        m = re.match(r"/禁言\s+(.+)", cmd)
        if m:
            target = m.group(1).strip()
            return {"type": "mute", "target": target, "description": f"禁言 {target}"}

        # /解禁 [名字/UUID]
        m = re.match(r"/解禁\s+(.+)", cmd)
        if m:
            target = m.group(1).strip()
            return {"type": "unmute", "target": target, "description": f"解禁 {target}"}

        # /踢出 [名字/UUID]
        m = re.match(r"/踢出\s+(.+)", cmd)
        if m:
            target = m.group(1).strip()
            return {"type": "kick", "target": target, "description": f"踢出 {target}"}

        # /拉人 [性格描述]
        m = re.match(r"/拉人\s+(.+)", cmd)
        if m:
            return {"type": "invite", "personality": m.group(1).strip(),
                    "description": f"拉人：{m.group(1).strip()}"}

        # /话题 [话题内容]
        m = re.match(r"/话题\s+(.+)", cmd)
        if m:
            return {"type": "set_topic", "topic": m.group(1).strip(),
                    "description": f"设置话题：{m.group(1).strip()}"}

        # /群名 [新群名]
        m = re.match(r"/群名\s+(.+)", cmd)
        if m:
            return {"type": "rename_group", "name": m.group(1).strip(),
                    "description": f"修改群名：{m.group(1).strip()}"}

        # /移入阵营 [群员名] [阵营名]
        m = re.match(r"/移入阵营\s+(.+?)\s+(.+)", cmd)
        if m:
            return {"type": "move_to_camp", "player_name": m.group(1).strip(), "camp": m.group(2).strip(),
                    "description": f"将 {m.group(1).strip()} 移入 {m.group(2).strip()}"}

        # /退出阵营 [群员名]
        m = re.match(r"/退出阵营\s+(.+)", cmd)
        if m:
            return {"type": "remove_from_camp", "player_name": m.group(1).strip(),
                    "description": f"将 {m.group(1).strip()} 移出阵营"}

        return None

    # ─── 阵营管理 ─────────────────────────────────────────────────

    def _process_camp_applications(self, text: str, player: Player) -> bool:
        changed = False

        join_match = re.search(r"\[申请：加入(.+?)阵营\]", text)
        if join_match:
            target_name = join_match.group(1).strip()
            changed = self._join_camp(player, target_name)

        leave_match = re.search(r"\[申请：退出阵营\]", text)
        if leave_match and not changed:
            changed = self._leave_camp(player)

        return changed

    def _join_camp(self, player: Player, leader_name: str) -> bool:
        if leader_name == player.display_name():
            return False

        leader = next((p for p in self.session.players if p.display_name() == leader_name), None)
        if not leader:
            return False

        camp = next((c for c in self.session.camps if c.leader_name == leader_name), None)

        if not camp:
            if leader.camp_id:
                self._leave_camp(leader)
            color = CAMP_COLORS[len(self.session.camps) % len(CAMP_COLORS)]
            camp = Camp(
                name=f"{leader_name}阵营",
                leader_name=leader_name,
                member_ids=[leader.id],
                viewpoint="",
                color=color,
            )
            self.session.camps.append(camp)
            leader.camp_id = camp.id

        if player.camp_id and player.camp_id != camp.id:
            self._leave_camp(player)

        if player.id not in camp.member_ids:
            camp.member_ids.append(player.id)
        player.camp_id = camp.id

        save_session(self.session)
        return True

    def _leave_camp(self, player: Player) -> bool:
        if not player.camp_id:
            return False
        camp = next((c for c in self.session.camps if c.id == player.camp_id), None)
        if camp:
            camp.member_ids = [mid for mid in camp.member_ids if mid != player.id]
            if not camp.member_ids:
                self.session.camps = [c for c in self.session.camps if c.id != camp.id]
            elif player.display_name() == camp.leader_name:
                new_leader = next((p for p in self.session.players if p.id == camp.member_ids[0]), None)
                if new_leader:
                    camp.leader_name = new_leader.display_name()
                    camp.name = f"{new_leader.display_name()}阵营"
        player.camp_id = None
        save_session(self.session)
        return True

    def _check_victory(self) -> Optional[Camp]:
        return self.session.get_winning_camp()

    # ─── 阵营胜出 ─────────────────────────────────────────────────

    async def _enter_victory_phase(self, winning_camp: Camp):
        self.session.is_victory_phase = True
        self.session.winning_camp_id = winning_camp.id

        for p in self.session.players:
            if p.id in winning_camp.member_ids:
                p.status = PlayerStatus.active
            else:
                p.status = PlayerStatus.muted

        save_session(self.session)

        await self._broadcast({
            "type": "camp_victory",
            "camp": winning_camp.model_dump(mode="json"),
            "message": (
                f"🏆 {winning_camp.name} 已获得 {winning_camp.member_count} 人支持（超过半数），"
                f"非阵营群员已被禁言。"
            ),
        })
        await self._session_update()

        victory_speech = Speech(
            player_id="host",
            type=SpeechType.system,
            content=(
                f"🏆 {winning_camp.name} 胜出！"
                f"阵营成员：{', '.join(p.display_name() for p in self.session.players if p.id in winning_camp.member_ids)}。"
            ),
            round_number=self.session.current_round_number,
        )
        self.session.add_speech(victory_speech)
        save_session(self.session)
        await self._broadcast({"type": "new_speech", "speech": victory_speech.model_dump(mode="json")})

        # 胜出阵营进入队列
        camp_members = self.session.get_camp_members(winning_camp.id)
        self.session.response_queue = [p.id for p in camp_members]
        save_session(self.session)

    # ─── 引用解析 ─────────────────────────────────────────────────

    def _parse_references(self, text: str) -> List[str]:
        refs = re.findall(r"\[引用：(.+?)\]", text)
        ids = []
        for title in refs:
            resource = get_resource_by_title(self.session, title.strip())
            if resource:
                ids.append(resource.id)
        return ids

    # ─── 辅助方法 ────────────────────────────────────────────────

    def _get_recent_history(self, max_speeches: int = 30) -> str:
        """获取最近 N 条发言的文本"""
        lines: list[str] = []
        count = 0
        for r in reversed(self.session.rounds):
            for s in reversed(r.speeches):
                if s.type in (SpeechType.public_speech, SpeechType.system):
                    speaker_name = s.player_id
                    if s.player_id != "user" and s.player_id != "host":
                        player = next((p for p in self.session.players if p.name == s.player_id), None)
                        if player:
                            speaker_name = player.display_name()
                    lines.insert(0, f"[{speaker_name}]: {s.content}")
                    count += 1
                    if count >= max_speeches:
                        break
            if count >= max_speeches:
                break
        return "\n".join(lines)

    def _build_member_context(self) -> str:
        """构建群员列表上下文供管理员 LLM 使用"""
        lines = []
        for p in self.session.players:
            camp_info = ""
            if p.camp_id:
                camp = next((c for c in self.session.camps if c.id == p.camp_id), None)
                if camp:
                    camp_info = f" [{camp.name}]"
            status_info = " [禁言]" if p.status == PlayerStatus.muted else ""
            lines.append(f"- {p.display_name()}: {p.role_description[:80]}...{camp_info}{status_info}")
        return "\n".join(lines)

    def _init_admin_doc(self) -> str:
        """初始化管理员工作文档"""
        now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M")
        members = ", ".join(p.display_name() for p in self.session.players)
        return (
            f"# 群聊工作文档\n"
            f"创建时间：{now}\n"
            f"群员：{members}\n"
            f"话题：{self.session.group_topic or '自由聊天'}\n\n"
            f"## 讨论进展\n\n"
            f"## 群员状态\n\n"
            f"## 关键决策\n"
        )

    def reorder_queue(self, member_ids: list[str]):
        """重新排列回复队列"""
        self.session.response_queue = member_ids
        save_session(self.session)
