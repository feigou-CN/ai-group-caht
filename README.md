# AI 群聊

多位 AI 群友自由聊天的平台，支持阵营对抗、话题讨论等场景。

## 快速开始

### 后端

```bash
cd backend
.venv/Scripts/pip install -r requirements.txt
.venv/Scripts/uvicorn main:app --reload --port 8000
```

### 前端

```bash
cd frontend
npm install
npm run dev
```

打开 `http://localhost:3000`，点击「创建群聊」即可开始。话题是可选的，不填则群友自由聊天。

## 技术栈

- **后端**: Python 3.11 + FastAPI + WebSocket + asyncio
- **前端**: Next.js 14 (App Router) + TypeScript + Tailwind CSS + shadcn/ui + Framer Motion + Zustand
- **LLM**: OpenAI 兼容协议（支持任意 base_url）

---

## 核心架构：事件驱动回复队列

本项目采用 **管理员调度 + 群员回复队列** 的事件驱动架构，替代传统的回合制。

```
用户发言（最高优先级）
    ↓
管理员 LLM 分析局势 → 填充回复队列 [张三, 李四, 张三, 王五]
    ↓
逐个弹出队列 → 群员 LLM 回应（发言或跳过）
    ↓
队列空 → 管理员重新评估 → 填充新队列
    ↓
如果管理员判断冷场 → 队列留空 → 暂停等待用户发言
```

### 设计决策

- **用户消息打断**：用户发言后立即清空当前队列，管理员重新评估。用户始终拥有最高讨论优先级。
- **管理员不审核命令**：/禁言、/踢出、/拉人 等命令用户直接执行，不需要管理员审批。
- **群员名字**：启动时从网络爬取真实网名缓存到本地（30天刷新），每个群员的网名在群内不重复。
- **思考记录**：每位群员发言前的内心思考被记录，用户可点击群员头像查看（右侧抽屉）。
- **"正在输入..."**：群员被弹出队列开始思考时，前端显示"正在输入..."动画。
- **冷场机制**：管理员队列为空→广播 `idle` 消息→前端显示冷场提示→用户发言唤醒。
- **管理员工作文档**：管理员 LLM 维护一个 Markdown 工作文档，记录讨论进展、群员状态和关键决策。
- **阵营系统**：群员可通过 `[申请：加入XXX阵营]` 加入阵营，超过半数自动进入胜出阶段。

---

## 核心机制

### 机制一：回复队列调度

管理员 LLM 根据当前讨论局势决定回复顺序。队列可以重复、可以不全包含、可以动态调整。

示例：
- A 和 B 在争论 → 队列 `[A, B, A, B, A, B]`
- C 来劝架 → 队列 `[A, B, A, C, B, A]`
- 讨论结束冷场 → 队列 `[]`

### 机制二：群员角色生成

创建群聊时，系统自动生成 3-8 位性格各异的 AI 群友。每个群友有：
- 随机网名（从网络爬取的真实网名池中抽取）
- 详细的角色描述（system prompt），包含性格、说话风格、知识领域和观点倾向
- 独立配置的 LLM（管理员和群员可以使用不同的 LLM）

用户也可通过「拉人」功能自定义新群员的性格。

### 机制三：动态阵营与胜出

- 群员在发言中通过 `[申请：加入XXX阵营]` 加入阵营
- 第一个加入某队长的成员自动创建阵营
- 阵营人数超过总人数一半 → 自动进入胜出阶段
- 胜出后非阵营群员被禁言，阵营内部继续讨论

### 机制四：管理员工作文档

管理员 LLM 维护一个 Markdown 格式的工作文档，记录：
- 讨论进展
- 每个群员的立场演化
- 关键决策和转折点

文档随讨论推进持续更新，作为管理员判断队列策略的依据。

### 机制五：冷场自动暂停

当管理员判断讨论自然结束时，回复队列为空，系统进入冷场状态：
- 前端显示"讨论暂时告一段落"
- 用户发送消息即可唤醒并重新开始

---

## API 概览

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/sessions` | 群聊列表 |
| POST | `/sessions` | 创建群聊 |
| GET | `/sessions/{id}` | 获取群聊 |
| DELETE | `/sessions/{id}` | 删除群聊 |
| PUT | `/sessions/{id}/group-name` | 修改群名 |
| GET | `/sessions/{id}/export` | 导出群聊 |
| POST | `/sessions/import` | 导入群聊 |
| GET | `/sessions/{id}/resources` | 资源列表 |
| POST | `/sessions/{id}/resources` | 添加资源 |
| DELETE | `/sessions/{id}/resources/{rid}` | 删除资源 |
| GET | `/sessions/{id}/players/{pid}/thoughts` | 群员思考 |
| GET | `/sessions/{id}/players/{pid}/export` | 导出群员 |
| POST | `/sessions/{id}/start` | 开始群聊 |
| WS | `/ws/{session_id}` | WebSocket（核心通信） |

### WebSocket 消息类型

**客户端 → 服务端**：
| type | fields | 说明 |
|---|---|---|
| `start_discussion` | — | 开始群聊 |
| `user_speech` | `content` | 用户发言 |
| `command` | `command` | 用户命令 |
| `kick_member` | `member_id` | 踢出群员 |
| `mute_member` | `member_id` | 禁言群员 |
| `unmute_member` | `member_id` | 解禁群员 |
| `invite` | `personality` | 拉人进群 |
| `rename_group` | `group_name` | 修改群名 |
| `request_private_thought` | `player_id` | 查看群员思考 |
| `continue_discussion` | — | 继续讨论（唤醒暂停） |

**服务端 → 客户端**：
| type | key fields | 说明 |
|---|---|---|
| `session_loaded` | `session` | 连接时发送完整群聊状态 |
| `new_speech` | `speech` | 新增发言 |
| `session_update` | `players`, `camps` | 状态变更 |
| `typing_start` | `player_id`, `player_name` | 群员开始输入 |
| `typing_end` | `player_id` | 群员输入结束 |
| `thinking_request_response` | `player_id`, `thoughts` | 群员思考记录 |
| `camp_update` | `camps` | 阵营变更 |
| `camp_victory` | `camp`, `message` | 阵营胜出 |
| `topic_changed` | `topic` | 话题变更 |
| `group_renamed` | `group_name` | 群名变更 |
| `system_message` | `content` | 系统消息 |
| `idle` | — | 冷场暂停 |
| `discussion_ended` | `final_answer` | 讨论结束 |

## 可用命令

| 命令 | 说明 |
|------|------|
| `/禁言 [群员名]` | 禁言群员 |
| `/解禁 [群员名]` | 解除禁言 |
| `/踢出 [群员名]` | 踢出群聊 |
| `/拉人 [性格描述]` | 邀请新群员 |
| `/话题 [话题]` | 设置讨论话题 |
| `/群名 [名称]` | 修改群名 |
| `/移入阵营 [群员] [阵营]` | 移入阵营 |
| `/退出阵营 [群员]` | 移出阵营 |

## 项目结构

```
llm-roundtable/
├── backend/
│   ├── config.py              # 参数配置
│   ├── models.py              # 数据模型（Player/Camp/Session/Speech 等）
│   ├── llm_client.py          # 异步 LLM 调用（OpenAI 兼容）
│   ├── search_tool.py         # DuckDuckGo 联网搜索
│   ├── nickname_manager.py    # 网名爬取与缓存
│   ├── session_manager.py     # 会话持久化（JSON 文件）
│   ├── discussion_engine.py   # 核心调度引擎（事件驱动回复队列）
│   ├── main.py                # FastAPI 入口 + WebSocket
│   └── sessions/              # 群聊数据目录
├── frontend/
│   └── src/
│       ├── app/
│       │   ├── page.tsx              # 主页（输入框 + 历史记录列表）
│       │   └── sessions/[id]/        # 群聊页
│       │       ├── page.tsx          # 主页面
│       │       └── GroupHeader.tsx   # 可编辑群名
│       ├── components/
│       │   ├── chat/          # 聊天组件（气泡/正在输入指示器）
│       │   ├── sidebar/       # 侧栏组件（群员/阵营/资源/命令提示）
│       │   ├── drawers/       # 抽屉（思考查看器）
│       │   ├── modals/        # 弹窗（设置/确认/拉人）
│       │   └── ui/            # shadcn/ui 基础组件
│       └── lib/               # 类型/API/WebSocket/Store
└── CLAUDE.md                  # Claude Code 开发指南
```
