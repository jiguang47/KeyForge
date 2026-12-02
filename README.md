# KeyForge 键造局 — 受控 Agent Harness 客制化外设电商与人机协同客服系统

KeyForge 键造局是一套面向**高客单价、强规则硬件电商场景**构建的全栈智能客服与业务协同系统，涵盖「官方器材商城 + 受控只读 AI 装备顾问 + 实时人工工单台 + Agent 链路审计与知识库中心」四大端面。

针对通用大模型裸接电商客服常见的**商品参数幻觉**与**越权口头承诺（私自承诺退定金、取消已签收订单）**痛点，项目采用分层 **Agent Harness** 架构：将业务查询严格限制为按领域动态暴露的只读工具，把所有高风险状态变更收敛为经订单状态机核验的白名单 `page_action` 页面跳转卡片，并对每一轮输出做确定性事实溯源与禁写承诺拦截。

---

## 界面实拍预览

| 官方商城 + 受控 Copilot (`1440px`) | 买家订单中心与状态机门禁 (`/me`) |
| :---: | :---: |
| ![官方商城与在线客服](docs/screenshots/storefront-1440.png) | ![我的订单中心](docs/screenshots/orders-1440.png) |
| **客服与技师三栏工作台 (`/?portal=staff`)** | **AI 链路审计与知识库后台 (`/?portal=admin`)** |
| ![客服与技术支持工作台](docs/screenshots/staff-1440.png) | ![AI 链路审计与知识库中心](docs/screenshots/admin-1440.png) |

---

## 系统架构

```mermaid
flowchart LR
  subgraph Web["Frontend (:5173 React 19 + TypeScript)"]
    Store["官方商城 & 订单中心 (/)"]
    Copilot["Copilot 在线客服抽屉"]
    Staff["客服与技师工作台 (/?portal=staff)"]
    Admin["AI 链路审计与知识库 (/?portal=admin)"]
  end

  subgraph CS["customer-service (:8003)"]
    Turn["120ms 防抖聚合 & Turn 状态机<br/>snapshot_message_id 插话消解"]
    Worker["AIWorker / RealtimeWorker"]
    WS["WebSocket 实时网关"]
  end

  subgraph AI["ai-service (:8002 Agent Harness)"]
    JevIn["前置分流 (System-1 Jev / 本地关键词降级)<br/>愤怒情绪秒转人工 & 领域预选"]
    Scope["SkillScope 中间件<br/>按领域动态暴露只读工具"]
    LLM["DeepSeek Agent 推理"]
    Val["后置输出护栏<br/>编号/量词溯源 + 订单终态校验 + 禁写承诺拦截"]
  end

  subgraph Biz["commerce-service (:8001)"]
    Catalog["商品目录 / 实时库存 / 顺丰保价轨迹 / 售后单 API"]
  end

  DB[("PostgreSQL :5432<br/>keyforge_cs / ai / commerce")]
  Redis[("Redis :6380<br/>Pub/Sub 实时消息通道")]

  Copilot -- "POST /api/v1/chat/messages" --> Turn
  Turn --> Worker
  Worker -- "POST /internal/v1/agent/runs" --> JevIn
  JevIn --> Scope --> LLM --> Val
  LLM -- "只读 HTTP 工具调用" --> Catalog
  Store & Staff -- "REST (Persona JWT)" --> Catalog
  Admin -- "Trace 审计 & BM25 知识库" --> AI
  Worker & Staff --> Redis --> WS -- "实时事件推送" --> Copilot & Staff
  CS & AI & Biz --> DB
```

---

## 五大核心工程设计（源码索引）

### 1. 前置 System-1 情绪秒转人工与无感降级
- **源码位置**：`ai-service/keyforge/agent/harness/validator/jev.py`
- **设计机制**：进入主推理模型前先执行轻量级 System-1 决策，识别买家愤怒情绪分（`anger_score >= 1.5` 或低置信度愤怒）与高危排障诉求（如 VIA 固件刷黑屏），零工具开销直接返回 `REQUEST_HANDOFF`；当外部 System-1 Key 未配置或鉴权异常时，自动回退至本地 `_fallback_check_input` 关键词规则，保证主链路高可用。

### 2. `SkillScope` 领域权限动态裁剪
- **源码位置**：`ai-service/keyforge/agent/harness/middleware/scope.py`、`agent/harness/rules/skill.py`
- **设计机制**：不向模型一次性全量暴露所有业务 API，而是根据前置预选或 `load_skill` 按需挂载单一领域只读工具集（`PRODUCT_SERVICE` / `ORDER_SERVICE` / `LOGISTICS_SERVICE` / `AFTER_SALES_SERVICE` / `POLICY_SERVICE`），降低工具误调率与上下文 Token 消耗。

### 3. 三重后置输出护栏与读写强隔离
- **源码位置**：`ai-service/keyforge/agent/harness/validator/validator.py`、`answer.py`、`action.py`、`rules/action.py`
- **设计机制**：
  - **事实溯源校验**：提取回复文本中的商品/订单/顺丰单号与金额数量量词，强制与本轮成功的 `AgentToolCall` 返回载荷做确定性比对，无证据支撑的数字一律触发带反馈重推理（最多 `agent_max_attempts` 次）。
  - **读写物理隔离**：AI 服务不持有任何取消订单、修改地址或创建退款的写接口；写诉求统一输出 `ACTION_CATALOG` 白名单中的 `page_action` 卡片（如 `/me/orders/ORDER_001/address`），且由 `validate_page_action` 校验订单非终态后才允许下发。
  - **禁写口头承诺拦截**：通过 `FORBIDDEN_WRITE_PROMISE_RE` 正则与语义一致性检查，拦截“已为您取消/已办理退款”等越权表述；底层工具全失败时统一返回 `BUSINESS_FAILURE_MESSAGE` 安全降级提示。

### 4. 连续短消息防抖聚合与用户中途插话消解
- **源码位置**：`customer-service/keyforge/app/services/chat.py`、`app/workers/ai.py`
- **设计机制**：
  - 买家连续敲击发送多条短句时，通过 `COLLECTING` 状态与 `message_merge_delay_ms = 120` 窗口自动合并为同一轮 `ConversationTurn`。
  - Worker 采用 PostgreSQL `FOR UPDATE SKIP LOCKED` 并发安全领单，并在领单时刻记录 `snapshot_message_id`；若模型推理期间买家再次插话导致最新用户消息 ID 变化，旧轮次结果自动标记为 `TurnStatus.SUPERSED` 丢弃，彻底避免答非所问的滞后回复刷屏。

### 5. 人机平滑交接与全链路 Trace 可观测
- **源码位置**：`customer-service/keyforge/app/services/admin.py`、`ai-service/keyforge/app/services/admin.py`、`knowledge.py`
- **设计机制**：转人工自动提炼诉求摘要推入 Redis `staff` 通道，客服工作台三栏同屏展示会话记录与买家历史订单全景，并支持买家侧随时调用 `POST /api/v1/chat/switch-to-ai` 切回智能接待；每一轮推理的模型耗时、Token 消耗、工具入参/出参及知识库 BM25 召回得分均落库可查。

---

## 目录结构

```text
├── commerce-service/        # :8001 商城目录、库存扣减/退回、顺丰保价轨迹、售后服务单与演示身份签发
├── ai-service/              # :8002 Agent Harness 推理引擎、SkillScope、三重输出护栏、Trace 与 BM25 知识库
├── customer-service/        # :8003 会话防抖状态机、AI/Realtime 异步 Worker、人工工单流转与 WebSocket 网关
├── frontend/                # :5173 React 19 + TypeScript + Tailwind CSS v4 (Notion 暖白纸感设计体系)
├── docker/init-db.sql       # PostgreSQL 多库初始化脚本 (keyforge_cs / keyforge_ai / keyforge_commerce)
├── docker-compose.yml       # 本地 PostgreSQL 16 (:5432) 与 Redis 7 (:6380) 编排
└── start-all.ps1            # Windows 全栈预检、幂等建库、防重拉起与健康自检脚本
```

---

## 快速启动（3 步运行）

### 前置依赖
- Docker Desktop（提供 PostgreSQL `:5432` 与 Redis `:6380`）
- Python 3.11+（各服务 `.venv` 虚拟环境）与 Node.js 20+

### 1. 配置环境变量
按各目录 `.env.example` 复制生成 `.env`，在 `ai-service/.env` 中填入有效的 `LLM_API_KEY`（DeepSeek）：
```powershell
Copy-Item commerce-service/.env.example commerce-service/.env -ErrorAction SilentlyContinue
Copy-Item customer-service/.env.example customer-service/.env -ErrorAction SilentlyContinue
Copy-Item ai-service/.env.example ai-service/.env -ErrorAction SilentlyContinue
```

### 2. 一键启动全栈服务
确保 Docker Desktop 已运行，在仓库根目录执行：
```powershell
./start-all.ps1
```
脚本会自动完成 Docker 预检、补齐 `keyforge_cs / keyforge_ai / keyforge_commerce` 三个数据库、按序拉起 `:8001 / :8002 / :8003 / :5173` 并打印健康检查总览。

### 3. 打开工作台视图
- **买家端官方商城 + Copilot**：http://localhost:5173
- **客服与装机技师工作台**：http://localhost:5173/?portal=staff
- **AI 链路审计与知识库后台**：http://localhost:5173/?portal=admin

---

## 5 分钟标准演示动线（双窗口同屏推荐）

建议左屏打开 `http://localhost:5173`（买家视角），右屏打开 `http://localhost:5173/?portal=staff` 或 `?portal=admin`：

1. **断货诚实核验（零幻觉参数查询）**  
   在右侧 Copilot 点击「断货诚实核验」胶囊询问售罄的 `PRODUCT_010` → AI 调用 `get_product` 与 `search_products` 如实告知售罄并推荐在售现货套件。切至右屏 `?portal=admin`（默认开启 5s 实时跟随），可直接展开 `#1 get_product` 查看原始 JSON 证据链。
2. **多笔订单 `CLARIFY` 消歧与受控改址卡片**  
   保持默认买家「林深（3 笔订单）」，点击「CLARIFY 消歧：我想修改收货地址」→ AI 自动拉取订单列表并下发非终态候选订单选择卡 → 点选待发货的 `ORDER_001` → 下发白名单「前往修改地址」卡片，点击即跳至受控表单页二次确认。
3. **终态订单强退护栏拦截**  
   点击「终态护栏拦截：强退已签收订单 ORDER_003」→ 护栏识别 `completed` 终态，严禁生成取消入口卡片或口头答应退款，仅引导合规售后路径。
4. **愤怒/故障秒转人工与双端 WebSocket 实时协同**  
   点击「情绪秒转人工：键盘刷 VIA 固件直接黑屏」→ 前置分流秒级切换会话为 `QUEUED`，右屏客服工作台实时弹出待接入工单 → 点击「接入会话」并发送预设排障指引，左屏买家窗口毫秒级同步展示技师回复。
5. **一键恢复演示态**  
   点击客服抽屉「切回智能接待」或顶栏「重置数据」，即可一键恢复默认库存、订单与 AI 接待状态，无缝衔接下一轮提问。

---

## 已知架构取舍与演进方向

- **细粒度护栏重试事件持久化**：当前 `agent_traces` 表聚焦记录最终 `outcome` 与全量 `agent_tool_calls`，AI 运营后台的三段式阶段条由 `reply_type` 与工具证据链还原；后续可扩展独立的 `agent_trace_events` 表，将每一次护栏拦截原因与重试轮次落库展示。
- **离线模型回退**：前置分流（Jev）已内置本地关键词规则降级，主推理链路依赖外部 DeepSeek API 连通性；生产环境可进一步接入备用模型路由池。
