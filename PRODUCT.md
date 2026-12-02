# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: React 19 + TypeScript + Vite + Tailwind CSS + shadcn/ui frontend paired with FastAPI microservices (`customer-service` :8003, `commerce-service` :8001, `ai-service` :8002), PostgreSQL, and Redis.

## Users

1. **客制化外设玩家 / 买家（Buyer）**：选购 CNC 铝合金套件、热插拔机械轴体、PBT 热升华键帽及航插线材的玩家，关注触发压力克数、配列兼容性、团购（GB）截团锁单规则、顺丰保价物流与固件排障。
2. **客制化装机与售后技师（Staff）**：在工单工作台承接情绪焦急或遇到复杂硬件故障（如 VIA 固件刷砖、轴座连击、运输磕碰定损）的转人工会话，结合买家历史订单快速闭环处理。
3. **AI 运营与架构管理员（Admin）**：监控智能体运行指标、审查每一轮 Agent Trace 的工具裁剪与护栏拦截轨迹，并维护平台售后政策与固件手册 PDF 知识库。

## Product Purpose

KeyForge 键造局是一套集「精品客制化机械键盘旗舰商城 + 受控只读 AI 装备顾问 + 人机协同工单台 + Agent 护栏可观测中心」于一体的全栈电商智能客服系统。核心目标是消除高客单价、强规则硬件电商场景下的大模型参数幻觉与越权承诺资损。

## Positioning

不同于直接裸调大模型回复的通用聊天框，KeyForge 采用生产级 Agent Harness 架构：前置通过 System-1（Jev）完成愤怒情绪评分秒转人工与意图预路由；执行期通过 `SkillScope` 中间件动态裁剪暴露单领域工具集；输出期通过正则事实核验、订单终态校验与后置语义一致性护栏三重拦截，写操作一律收敛为经状态核验的白名单 `page_action` 页面跳转卡片。

## Operating Context

买家在浏览套件参数或核对订单时随时唤起右侧 AI 装备顾问，常出现连续短句发送与中途插话（由 120ms 防抖聚合窗口与 `snapshot_message_id` 快照机制消解）；技师在多工单并发队列中根据 AI 生成的交接摘要一键抢单响应；管理员在面试演示或日常巡检时实时对照查看前台对话与底层 Tool Call 轨迹。

## Capabilities and Constraints

- AI 客服严格保持只读查询权限，严禁口头承诺已完成取消订单、修改收货地址或办理退款。
- 所有商品克数、配列、价格、库存、订单状态、顺丰单号必须 100% 源自 `:8001` 商城服务真实返回数据。
- 团购锁单或已签收/已取消/已退款终态订单不得生成取消或改址跳转卡片。
- 严格遵循根目录 Notion 预设 `DESIGN.md` 的暖白纸感画布（`#f6f5f4`）、纯白面板（`#ffffff`）、`1px` 细边框（`#e6e6e6`）与唯一主操作蓝（`#0075de`）视觉体系。

## Brand Commitments

- 品牌名称：**KeyForge 键造局**（英文标识 `KeyForge`）。
- 语气调性：专业、克制、诚实、懂键圈术语（线性轴、段落轴、Gasket 结构、五脚热插拔、PBT 热升华、VIA 改键），不卑不亢，绝不编造参数。

## Product Principles

1. **事实零幻觉**：没有工具返回证据支撑的编号、金额、克数与状态一律拦截重试。
2. **读写强隔离**：AI 负责精准查证与路径导航（`page_action` / `CLARIFY`），高风险状态变更交由买家在受控表单页二次确认或转交人工技师。
3. **全链路透明可观测**：每一次意图路由、工具调用耗时、Token 消耗与护栏裁决均持久化留痕，直观可查。
