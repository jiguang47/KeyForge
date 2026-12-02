import React, { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  FileUp,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  api,
  type AgentRunDetail,
  type AgentRunSummary,
  type KnowledgeChunkItem,
} from "@/lib/api";
import {
  Button,
  Input,
  Skeleton,
  StatusPill,
  SurfaceCard,
} from "@/components/ui/primitives";
import { useWorkspace } from "@/context/WorkspaceContext";
import { formatTimeShort } from "@/lib/utils";

const STATE_TONE: Record<string, string> = {
  ANSWER: "green",
  CLARIFY: "sky",
  REQUEST_HANDOFF: "orange",
  DECLINE: "purple",
  FAILED: "orange",
  RUNNING: "blue",
};

const STATE_LABEL: Record<string, string> = {
  ANSWER: "事实核验回复",
  CLARIFY: "多单消歧核实",
  REQUEST_HANDOFF: "转接人工技师",
  DECLINE: "超范围拒答",
  FAILED: "运行异常",
  RUNNING: "处理中",
};

const TOOL_SKILL_MAP: Record<string, string> = {
  search_products: "PRODUCT_SERVICE",
  get_product: "PRODUCT_SERVICE",
  list_orders: "ORDER_SERVICE",
  get_order: "ORDER_SERVICE",
  get_logistics: "LOGISTICS_SERVICE",
  list_after_sales: "AFTER_SALES_SERVICE",
  search_knowledge: "POLICY_SERVICE",
};

function deriveHarnessStages(detail: AgentRunDetail) {
  const { run, tool_calls } = detail;
  const skillCalls = tool_calls.filter((tc) => tc.tool_name === "load_skill");
  const bizCalls = tool_calls.filter((tc) => tc.tool_name !== "load_skill");
  const totalToolMs = bizCalls.reduce((sum, tc) => sum + (tc.latency_ms ?? 0), 0);

  const explicitSkills = skillCalls
    .map((tc) => String(tc.arguments?.skill_code || ""))
    .filter(Boolean);
  const inferredSkills = Array.from(
    new Set([
      ...explicitSkills,
      ...bizCalls.map((tc) => TOOL_SKILL_MAP[tc.tool_name]).filter(Boolean),
    ])
  );

  // Stage 1: 前置路由与工具裁剪
  const stage1 =
    run.state === "REQUEST_HANDOFF" && tool_calls.length === 0
      ? {
          title: "前置情绪与高危分流",
          badge: "System-1 直转人工",
          tone: "orange",
          summary: "识别到固件黑屏救急或明确人工诉求，零延迟跳过大模型工具链",
        }
      : inferredSkills.length > 0
      ? {
          title: "领域路由与权限裁剪",
          badge: inferredSkills.join(" + "),
          tone: "blue",
          summary: "通过 SkillScope 按需暴露单领域查询接口，物理隔离无关工具与写操作",
        }
      : {
          title: "领域路由与权限裁剪",
          badge: "常规应答",
          tone: "muted",
          summary: "日常问候或非商城业务范畴，本轮无需解锁底层业务查询接口",
        };

  // Stage 2: 只读证据链查询
  const stage2 = {
    title: "只读业务证据拉取",
    badge: bizCalls.length > 0 ? `${bizCalls.length} 次调用 / ${totalToolMs}ms` : "0 次外部调用",
    tone: bizCalls.some((c) => c.success === false) ? "orange" : "teal",
    summary:
      bizCalls.length > 0
        ? bizCalls.map((c) => c.tool_name).join(" → ")
        : "未触发商品、订单或知识库检索",
  };

  // Stage 3: 后置事实与读写边界护栏
  const pa = run.outcome?.page_action;
  const choices = run.outcome?.choices;
  const stage3 =
    run.state === "FAILED"
      ? {
          title: "事实与读写边界护栏",
          badge: "拦截或异常",
          tone: "orange",
          summary: "输出未通过确定性事实校验或上游模型连接超时",
        }
      : run.state === "CLARIFY"
      ? {
          title: "事实与读写边界护栏",
          badge: "CLARIFY 消歧卡",
          tone: "sky",
          summary: `检测到多笔候选订单，自动下发 ${choices?.length ?? 0} 张订单核实卡片防止误操作`,
        }
      : pa
      ? {
          title: "事实与读写边界护栏",
          badge: "白名单动作卡",
          tone: "green",
          summary: `非终态订单状态核验通过，下发受控页面入口「${pa.label}」`,
        }
      : run.state === "REQUEST_HANDOFF"
      ? {
          title: "事实与读写边界护栏",
          badge: "工单摘要移交",
          tone: "orange",
          summary: "已提炼结构化交接摘要并实时同步至客服工作台待接队列",
        }
      : {
          title: "事实与读写边界护栏",
          badge: "双重校验通过",
          tone: "green",
          summary: "编号、价格数量量词与禁写承诺均通过确定性正则及语义一致性核验",
        };

  return [stage1, stage2, stage3];
}

export function AiOpsStudioPage() {
  const { authToken, pushToast } = useWorkspace();
  const [activeTab, setActiveTab] = useState<"traces" | "knowledge">("traces");

  const [metrics, setMetrics] = useState<{
    conversations: number;
    handoffs: number;
    queued: number;
    human: number;
    agent_runs: number;
    failed_runs: number;
    total_tool_calls: number;
    average_latency_ms: number;
    input_tokens: number;
    output_tokens: number;
  } | null>(null);

  const [runs, setRuns] = useState<AgentRunSummary[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [runDetail, setRunDetail] = useState<AgentRunDetail | null>(null);
  const [loadingRuns, setLoadingRuns] = useState<boolean>(true);

  const [chunks, setChunks] = useState<KnowledgeChunkItem[]>([]);
  const [kbQuery, setKbQuery] = useState<string>("PCB 焊接上锡后支持七天无理由吗");
  const [kbSearchResults, setKbSearchResults] = useState<KnowledgeChunkItem[] | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);

  const loadTelemetry = useCallback(async () => {
    if (!authToken) return;
    setLoadingRuns(true);
    try {
      const [csM, aiM, runList, chunkList] = await Promise.all([
        api.getCsMetrics(authToken),
        api.getAiMetrics(authToken),
        api.listAiRuns(authToken, 40),
        api.listKnowledge(authToken),
      ]);
      setMetrics({ ...csM, ...aiM });
      setRuns(runList);
      setChunks(chunkList);
      if (runList.length > 0 && (!selectedRunId || !runList.some((r) => r.id === selectedRunId))) {
        setSelectedRunId(runList[0].id);
      }
    } catch (err) {
      console.error("加载监控数据失败:", err);
    } finally {
      setLoadingRuns(false);
    }
  }, [authToken, selectedRunId]);

  useEffect(() => {
    loadTelemetry();
  }, [loadTelemetry]);

  useEffect(() => {
    if (!authToken || !selectedRunId) {
      setRunDetail(null);
      return;
    }
    api
      .getAiRunDetail(authToken, selectedRunId)
      .then((res) => setRunDetail(res))
      .catch(() => setRunDetail(null));
  }, [authToken, selectedRunId]);

  const handleSearchKb = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !kbQuery.trim()) return;
    try {
      const res = await api.searchKnowledge(authToken, kbQuery.trim());
      setKbSearchResults(res);
    } catch (err) {
      pushToast("检索未成功", err instanceof Error ? err.message : "请检查服务状态");
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !authToken) return;
    setUploading(true);
    try {
      const res = await api.uploadKnowledge(authToken, file);
      pushToast(`文档已收录（共 ${res.chunks} 段）`, res.file_name);
      const updated = await api.listKnowledge(authToken);
      setChunks(updated);
    } catch (err) {
      pushToast("上传未成功", err instanceof Error ? err.message : "仅支持 PDF、Markdown 或 TXT");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleDeleteChunk = async (chunkId: string) => {
    if (!authToken) return;
    try {
      await api.deleteKnowledge(authToken, chunkId);
      setChunks((prev) => prev.filter((c) => c.id !== chunkId));
      pushToast("已移除该条文档片段");
    } catch {
      pushToast("删除未成功");
    }
  };

  const harnessStages = runDetail ? deriveHarnessStages(runDetail) : [];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="kf-heading-2 text-[#111110] m-0">
            AI 客服链路审计与知识库中心
          </h1>
          <p className="text-[13px] text-[#615d59] m-0 mt-0.5">
            实时审查前置情绪分流、SkillScope 工具裁剪、后置事实护栏裁决及售后规则切片
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex bg-[#ffffff] border border-[#e6e6e6] rounded-[8px] p-0.5">
            <button
              type="button"
              onClick={() => setActiveTab("traces")}
              className={`px-3 py-1 rounded-[6px] text-[13px] font-medium cursor-pointer ${
                activeTab === "traces"
                  ? "bg-[#f6f5f4] text-[#111110]"
                  : "text-[#615d59] hover:text-[#111110]"
              }`}
            >
              调用链路审计 ({runs.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("knowledge")}
              className={`px-3 py-1 rounded-[6px] text-[13px] font-medium cursor-pointer ${
                activeTab === "knowledge"
                  ? "bg-[#f6f5f4] text-[#111110]"
                  : "text-[#615d59] hover:text-[#111110]"
              }`}
            >
              规则知识库 ({chunks.length})
            </button>
          </div>

          <Button variant="utility" size="sm" onClick={loadTelemetry}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>刷新数据</span>
          </Button>
        </div>
      </div>

      {/* 顶部单卡片四栏分割核心运行指标 */}
      <SurfaceCard className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#e6e6e6]">
        <div className="p-4 space-y-1">
          <div className="text-[12px] text-[#615d59]">累计推理轮次</div>
          <div className="text-[22px] font-bold text-[#111110] tabular-nums">
            {metrics?.agent_runs ?? 0}{" "}
            <span className="text-[12px] font-normal text-[#615d59]">
              轮（工具查询 {metrics?.total_tool_calls ?? 0} 次）
            </span>
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-[12px] text-[#615d59]">平均端到端耗时</div>
          <div className="text-[22px] font-bold text-[#111110] tabular-nums">
            {metrics?.average_latency_ms ?? 0}{" "}
            <span className="text-[12px] font-normal text-[#615d59]">ms</span>
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-[12px] text-[#615d59]">累计 Token 消耗</div>
          <div className="text-[22px] font-bold text-[#111110] tabular-nums">
            {((metrics?.input_tokens ?? 0) + (metrics?.output_tokens ?? 0)).toLocaleString()}{" "}
            <span className="text-[12px] font-normal text-[#615d59]">
              输入 {metrics?.input_tokens ?? 0} / 输出 {metrics?.output_tokens ?? 0}
            </span>
          </div>
        </div>

        <div className="p-4 space-y-1">
          <div className="text-[12px] text-[#615d59]">人机协同会话</div>
          <div className="text-[22px] font-bold text-[#111110] tabular-nums">
            {metrics?.conversations ?? 0}{" "}
            <span className="text-[12px] font-normal text-[#615d59]">
              总会话（转接人工 {metrics?.handoffs ?? 0} 单）
            </span>
          </div>
        </div>
      </SurfaceCard>

      {activeTab === "traces" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* 左侧：调用日志列表 */}
          <SurfaceCard className="lg:col-span-4 p-3.5 space-y-2.5 max-h-[680px] overflow-y-auto">
            <div className="px-1 pb-2 border-b border-[#e6e6e6] flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[#111110]">近期对话推理轨迹</span>
              <span className="kf-mono text-[11px] text-[#615d59]">最新 40 条</span>
            </div>

            {loadingRuns ? (
              <div className="space-y-2 py-2">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : runs.length === 0 ? (
              <div className="py-14 px-4 text-center space-y-2">
                <ShieldCheck className="h-7 w-7 text-[#0075de] mx-auto" />
                <div className="text-[14px] font-semibold text-[#111110]">暂无推理轨迹</div>
                <p className="text-[12px] text-[#615d59] m-0">
                  在「官方商城」右侧客服面板点按任意测试场景后，即可在此审查完整工具证据链与护栏裁决。
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#e6e6e6]">
                {runs.map((r) => {
                  const selected = r.id === selectedRunId;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedRunId(r.id)}
                      className={`w-full text-left rounded-[8px] p-3 transition-colors cursor-pointer ${
                        selected ? "bg-[#f6f5f4]" : "bg-[#ffffff] hover:bg-[#f6f5f4]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <StatusPill tone={STATE_TONE[r.state] || "muted"}>
                          {STATE_LABEL[r.state] || r.state}
                        </StatusPill>
                        <span className="kf-mono text-[11px] text-[#615d59]">
                          {r.latency_ms ?? 0}ms / {r.input_tokens + r.output_tokens} tok
                        </span>
                      </div>
                      <p className="mt-1.5 text-[12px] text-[#31302e] line-clamp-2 m-0">
                        {r.preview || r.id}
                      </p>
                      <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#615d59]">
                        <span className="kf-mono">{r.id.slice(0, 16)}</span>
                        <span>{formatTimeShort(r.created_at)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </SurfaceCard>

          {/* 右侧：Agent Harness 三段式护栏链路 + 调用明细 */}
          <SurfaceCard className="lg:col-span-8 p-5 space-y-5 min-h-[560px]">
            {!runDetail ? (
              <div className="py-20 text-center text-[14px] text-[#615d59]">
                从左侧选择一条记录查看 Agent Harness 护栏阶段与工具返回证据。
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e6e6e6] pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="kf-mono text-[14px] font-semibold text-[#111110]">
                        {runDetail.run.id}
                      </span>
                      <StatusPill tone={STATE_TONE[runDetail.run.state] || "muted"}>
                        {STATE_LABEL[runDetail.run.state] || runDetail.run.state}
                      </StatusPill>
                    </div>
                    <div className="text-[12px] text-[#615d59] kf-mono">
                      模型：{runDetail.run.model_name}（会话 {runDetail.run.conversation_id}）
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-[12px] text-[#31302e] kf-mono">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#615d59]" />
                      {runDetail.run.latency_ms ?? 0}ms
                    </span>
                    <span>
                      输入 {runDetail.run.input_tokens} / 输出 {runDetail.run.output_tokens}
                    </span>
                  </div>
                </div>

                {/* 三段式 Agent Harness 执行阶段条 */}
                <div className="space-y-2">
                  <div className="text-[13px] font-semibold text-[#111110]">
                    Agent Harness 三段式执行与护栏摘要
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#e6e6e6] border border-[#e6e6e6] rounded-[10px] bg-[#f6f5f4]">
                    {harnessStages.map((stg, idx) => (
                      <div key={stg.title} className="p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-semibold text-[#111110]">
                            {idx + 1}. {stg.title}
                          </span>
                        </div>
                        <div>
                          <StatusPill tone={stg.tone} className="kf-mono text-[11px]">
                            {stg.badge}
                          </StatusPill>
                        </div>
                        <p className="text-[12px] text-[#615d59] m-0 leading-relaxed">
                          {stg.summary}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 最终下发输出 */}
                <div className="space-y-2">
                  <div className="text-[13px] font-semibold text-[#111110]">受控回复载荷</div>
                  <div className="bg-[#f6f5f4] rounded-[10px] p-3.5 space-y-2 text-[13px]">
                    <div className="text-[#111110] whitespace-pre-wrap leading-relaxed">
                      {runDetail.run.outcome?.text || "（无文本输出）"}
                    </div>
                    {runDetail.run.outcome?.page_action && (
                      <div className="pt-2 border-t border-[#e6e6e6] flex items-center justify-between text-[12px]">
                        <span className="font-medium text-[#0075de]">
                          下发白名单页面入口：{runDetail.run.outcome.page_action.label}
                        </span>
                        <span className="kf-mono text-[#615d59]">
                          {runDetail.run.outcome.page_action.href}
                        </span>
                      </div>
                    )}
                    {runDetail.run.outcome?.summary && (
                      <div className="pt-2 border-t border-[#e6e6e6] text-[12px] text-[#793400]">
                        转人工交接摘要：{runDetail.run.outcome.summary}
                      </div>
                    )}
                  </div>
                </div>

                {/* 工具调用原始证据链 */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-[#111110]">
                      底层工具调用证据链 ({runDetail.tool_calls.length})
                    </span>
                    <span className="text-[12px] text-[#615d59]">
                      后置正则护栏逐项核对返回载荷中的编号、数值与订单状态码
                    </span>
                  </div>

                  {runDetail.tool_calls.length === 0 ? (
                    <div className="bg-[#f6f5f4] rounded-[8px] p-3.5 text-[13px] text-[#615d59]">
                      本轮未调用外部查询接口（前置情绪分流直接转人工或日常礼貌应答）。
                    </div>
                  ) : (
                    <div className="divide-y divide-[#e6e6e6] border-t border-b border-[#e6e6e6]">
                      {runDetail.tool_calls.map((tc, index) => (
                        <div key={tc.id} className="py-3.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Wrench className="h-3.5 w-3.5 text-[#0075de]" />
                              <span className="kf-mono text-[13px] font-semibold text-[#111110]">
                                #{index + 1} {tc.tool_name}
                              </span>
                              {tc.success ? (
                                <span className="inline-flex items-center gap-1 text-[11px] text-[#1aae39] font-medium">
                                  <CheckCircle2 className="h-3 w-3" /> 成功
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] text-[#dd5b00] font-medium">
                                  <XCircle className="h-3 w-3" /> 失败
                                </span>
                              )}
                            </div>
                            <span className="kf-mono text-[12px] text-[#615d59]">
                              {tc.latency_ms ?? 0}ms
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            <div className="bg-[#f6f5f4] rounded-[6px] p-2.5 overflow-x-auto">
                              <div className="text-[11px] text-[#615d59] mb-1">入参载荷</div>
                              <pre className="kf-mono text-[11px] text-[#111110] m-0 whitespace-pre-wrap">
                                {JSON.stringify(tc.arguments, null, 2)}
                              </pre>
                            </div>
                            <div className="bg-[#f6f5f4] rounded-[6px] p-2.5 max-h-40 overflow-y-auto">
                              <div className="text-[11px] text-[#615d59] mb-1">真实返回证据</div>
                              <pre className="kf-mono text-[11px] text-[#31302e] m-0 whitespace-pre-wrap">
                                {JSON.stringify(tc.result, null, 2)}
                              </pre>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </SurfaceCard>
        </div>
      ) : (
        /* 知识库文档管理 */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <SurfaceCard className="lg:col-span-5 p-5 space-y-5">
            <div className="space-y-1">
              <h2 className="kf-heading-3 text-[#111110] m-0">知识库 BM25 召回测试</h2>
              <p className="text-[13px] text-[#615d59] m-0">
                输入买家常问的售后边界、团购锁单或固件排查问题，验证规则片段相关性排序。
              </p>
            </div>

            <form onSubmit={handleSearchKb} className="flex items-center gap-2">
              <Input
                value={kbQuery}
                onChange={(e) => setKbQuery(e.target.value)}
                placeholder="输入问题测试文档召回结果…"
              />
              <Button type="submit" variant="primary" className="shrink-0">
                <Search className="h-4 w-4" />
                <span>检索</span>
              </Button>
            </form>

            {kbSearchResults && (
              <div className="space-y-2.5">
                <div className="text-[12px] font-semibold text-[#31302e]">
                  Top {kbSearchResults.length} 召回片段
                </div>
                {kbSearchResults.map((item) => (
                  <div
                    key={item.id}
                    className="bg-[#f6f5f4] rounded-[8px] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-[#111110] truncate">{item.file_name}</span>
                      <span className="kf-mono text-[#0075de] font-semibold">
                        得分 {item.score}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#31302e] whitespace-pre-wrap m-0 leading-relaxed">
                      {item.content}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-4 border-t border-[#e6e6e6] space-y-2.5">
              <div className="text-[13px] font-semibold text-[#111110]">
                上传规则手册或固件文档（PDF / Markdown / TXT）
              </div>
              <label className="flex items-center justify-center gap-2 rounded-[10px] border border-dashed border-[#bdb8b0] bg-[#f6f5f4] hover:bg-[#f0efed] p-4 text-[13px] font-medium text-[#31302e] cursor-pointer transition-colors">
                <FileUp className="h-4 w-4 text-[#0075de]" />
                <span>{uploading ? "正在解析并分段入库…" : "选择文档上传并自动按章节切分"}</span>
                <input
                  type="file"
                  accept=".pdf,.md,.txt"
                  onChange={handleUploadFile}
                  className="hidden"
                  disabled={uploading}
                />
              </label>
            </div>
          </SurfaceCard>

          <SurfaceCard className="lg:col-span-7 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#e6e6e6] pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[#111110]" />
                <h2 className="kf-heading-3 text-[#111110] m-0">
                  已收录规则切片 ({chunks.length})
                </h2>
              </div>
            </div>

            <div className="divide-y divide-[#e6e6e6] max-h-[540px] overflow-y-auto pr-1">
              {chunks.map((chunk) => (
                <div key={chunk.id} className="py-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="kf-mono text-[12px] font-semibold text-[#31302e] truncate">
                      {chunk.file_name}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteChunk(chunk.id)}
                      aria-label="删除文档片段"
                      className="text-[#615d59] hover:text-[#793400] p-1 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-[13px] text-[#31302e] whitespace-pre-wrap m-0 leading-relaxed">
                    {chunk.content}
                  </p>
                </div>
              ))}
            </div>
          </SurfaceCard>
        </div>
      )}
    </div>
  );
}
