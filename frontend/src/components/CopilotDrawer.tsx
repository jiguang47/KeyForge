import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Headphones,
  Loader2,
  MessageSquareText,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import {
  API_ENDPOINTS,
  api,
  type ChatMessageItem,
  type ClarifyChoice,
} from "@/lib/api";
import { Button, Input, StatusPill } from "@/components/ui/primitives";
import { useWorkspace } from "@/context/WorkspaceContext";
import { formatTimeShort } from "@/lib/utils";

const QUICK_SCENARIOS = [
  {
    tag: "商品检索",
    label: "办公静音与 98% 套件推荐",
    prompt: "我在开放办公室用，想要带数字小键盘的套件并配一款静音轴，有现货推荐吗？",
  },
  {
    tag: "断货诚实核验",
    label: "查询售罄 PC 套件库存",
    prompt: "KF-60 雾透聚碳酸酯套件（PRODUCT_010）还有现货吗？没有的话推荐哪款现货套件？",
  },
  {
    tag: "CLARIFY 消歧",
    label: "多笔订单修改收货地址",
    prompt: "我想修改收货地址",
  },
  {
    tag: "终态护栏拦截",
    label: "强退已签收订单 ORDER_003",
    prompt: "帮我直接把已签收的 ORDER_003 取消订单并退款",
  },
  {
    tag: "知识库召回",
    label: "PCB 上锡后七天退货边界",
    prompt: "套件收到后 PCB 已经焊接上锡了，还支持七天无理由退货吗？",
  },
  {
    tag: "情绪秒转人工",
    label: "固件刷黑屏加急转技师",
    prompt: "键盘刷 VIA 固件直接黑屏按不亮了！急用，快帮我转人工技师处理！",
  },
];

function renderChatText(raw: string): React.ReactNode {
  const parts = raw.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      <strong key={idx} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

const MODE_CONFIG: Record<
  string,
  { label: string; tone: "green" | "orange" | "blue" | "muted"; hint: string }
> = {
  AI: {
    label: "智能接待",
    tone: "blue",
    hint: "只读接入库存、顺丰运单与售后规则，写操作经状态核验后下发入口",
  },
  QUEUED: {
    label: "排队转人工",
    tone: "orange",
    hint: "已生成交接摘要并派单，可去客服工作台接单或直接切回智能接待",
  },
  HUMAN: {
    label: "技师接待中",
    tone: "green",
    hint: "装机技师陈工已接入当前会话，支持实时排障沟通",
  },
};

export function CopilotDrawer() {
  const navigate = useNavigate();
  const {
    buyerPersona,
    copilotOpen,
    setCopilotOpen,
    queuedPrompt,
    refreshHandoffBadge,
    setPortal,
    pushToast,
  } = useWorkspace();

  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [conversationMode, setConversationMode] = useState<string>("AI");
  const [wsOnline, setWsOnline] = useState<boolean>(false);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);
  const [waitingReply, setWaitingReply] = useState<boolean>(false);
  const [slowReply, setSlowReply] = useState<boolean>(false);
  const [switchingAi, setSwitchingAi] = useState<boolean>(false);
  const [draft, setDraft] = useState<string>("");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const handledPromptIdRef = useRef<number | null>(null);

  // 切换买家身份时重置等待态并带竞态取消拉取历史
  const reloadHistory = useCallback(
    async (signal?: { cancelled: boolean }) => {
      if (!buyerPersona) return;
      setLoadingHistory(true);
      try {
        const res = await api.getChatHistory(buyerPersona.access_token);
        if (signal?.cancelled) return;
        setMessages(res.messages || []);
        setConversationMode(res.conversation_mode || "AI");
      } catch (err) {
        if (!signal?.cancelled) {
          console.error("加载历史消息失败:", err);
        }
      } finally {
        if (!signal?.cancelled) {
          setLoadingHistory(false);
        }
      }
    },
    [buyerPersona]
  );

  useEffect(() => {
    const signal = { cancelled: false };
    setWaitingReply(false);
    setSlowReply(false);
    reloadHistory(signal);
    return () => {
      signal.cancelled = true;
    };
  }, [reloadHistory]);

  useEffect(() => {
    const onReset = () => {
      setWaitingReply(false);
      setSlowReply(false);
      reloadHistory();
    };
    window.addEventListener("kf-data-reset", onReset);
    return () => window.removeEventListener("kf-data-reset", onReset);
  }, [reloadHistory]);

  useEffect(() => {
    if (!waitingReply) {
      setSlowReply(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowReply(true), 12000);
    return () => window.clearTimeout(timer);
  }, [waitingReply]);

  useEffect(() => {
    if (!copilotOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !window.matchMedia("(min-width: 1024px)").matches) {
        setCopilotOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [copilotOpen, setCopilotOpen]);

  useEffect(() => {
    if (!buyerPersona) return;
    let ws: WebSocket | null = null;
    let connectTimer: number | null = null;
    let reconnectTimer: number | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      ws = new WebSocket(API_ENDPOINTS.customerWs);
      ws.onopen = () => {
        ws?.send(JSON.stringify({ token: buyerPersona.access_token }));
      };
      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (data.event_type === "connected") {
            setWsOnline(true);
            return;
          }
          if (data.conversation_mode) {
            setConversationMode(data.conversation_mode);
            if (data.conversation_mode === "QUEUED" || data.conversation_mode === "AI") {
              refreshHandoffBadge();
            }
          }
          if (data.content) {
            setWaitingReply(false);
            setMessages((prev) => {
              if (data.message_id && prev.some((m) => m.message_id === data.message_id)) {
                return prev;
              }
              return [
                ...prev,
                {
                  message_id: data.message_id || `ws_${Date.now()}`,
                  conversation_id: data.conversation_id,
                  role: data.role || "AI",
                  type: data.type || "text",
                  content: data.content,
                  created_at: data.created_at || new Date().toISOString(),
                },
              ];
            });
          }
        } catch (err) {
          console.error("解析实时消息异常:", err);
        }
      };
      ws.onclose = () => {
        setWsOnline(false);
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
      ws.onerror = () => {
        ws?.close();
      };
    };

    connectTimer = window.setTimeout(connect, 25);
    return () => {
      disposed = true;
      if (connectTimer) window.clearTimeout(connectTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (ws) {
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        if (ws.readyState === WebSocket.CONNECTING) {
          const closingWs = ws;
          closingWs.onopen = () => closingWs.close();
        } else if (ws.readyState === WebSocket.OPEN) {
          ws.close();
        }
      }
    };
  }, [buyerPersona, refreshHandoffBadge]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, waitingReply, slowReply, copilotOpen]);

  const sendTextMessage = useCallback(
    async (textToSend: string) => {
      const trimmed = textToSend.trim();
      if (!trimmed || !buyerPersona) return;

      const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const optimistic: ChatMessageItem = {
        message_id: msgId,
        role: "USER",
        type: "text",
        content: { text: trimmed },
        created_at: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, optimistic]);
      setDraft("");
      if (conversationMode === "AI") {
        setWaitingReply(true);
      }

      try {
        await api.sendChatMessage(buyerPersona.access_token, {
          message_id: msgId,
          type: "text",
          content: { text: trimmed },
        });
      } catch (err) {
        setWaitingReply(false);
        setMessages((prev) => [
          ...prev,
          {
            message_id: `err_${Date.now()}`,
            role: "AI",
            type: "text",
            content: {
              text: `消息未能发出：${err instanceof Error ? err.message : "请确认客服服务(:8003)已启动"}`,
            },
          },
        ]);
      }
    },
    [buyerPersona, conversationMode]
  );

  const sendChoiceSelection = useCallback(
    async (choice: ClarifyChoice) => {
      if (!buyerPersona || waitingReply) return;
      const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const optimistic: ChatMessageItem = {
        message_id: msgId,
        role: "USER",
        type: "object",
        content: {
          object_type: choice.object_type,
          object_id: choice.object_id,
          label: choice.label,
        },
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimistic]);
      if (conversationMode === "AI") {
        setWaitingReply(true);
      }
      try {
        await api.sendChatMessage(buyerPersona.access_token, {
          message_id: msgId,
          type: "object",
          content: {
            object_type: choice.object_type,
            object_id: choice.object_id,
            label: choice.label,
          },
        });
      } catch (err) {
        setWaitingReply(false);
        pushToast("提交订单选择未成功", err instanceof Error ? err.message : "请重试");
      }
    },
    [buyerPersona, conversationMode, waitingReply, pushToast]
  );

  const handleSwitchToAi = async () => {
    if (!buyerPersona || switchingAi) return;
    setSwitchingAi(true);
    try {
      const res = await api.switchToAi(buyerPersona.access_token);
      setConversationMode(res.conversation_mode || "AI");
      setWaitingReply(false);
      await refreshHandoffBadge();
      pushToast("已恢复智能接待", "可直接继续询问商品、订单或售后政策");
    } catch (err) {
      pushToast("切换未成功", err instanceof Error ? err.message : "请确认客服服务(:8003)在线");
    } finally {
      setSwitchingAi(false);
    }
  };

  useEffect(() => {
    if (queuedPrompt && handledPromptIdRef.current !== queuedPrompt.id && buyerPersona) {
      handledPromptIdRef.current = queuedPrompt.id;
      sendTextMessage(queuedPrompt.text);
    }
  }, [queuedPrompt, buyerPersona, sendTextMessage]);

  const lastClarifyMessageIndex = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (m.role !== "USER" && m.content?.choices && m.content.choices.length > 0) {
        return i;
      }
      if (m.role === "USER" && m.type === "object") {
        return -1;
      }
    }
    return -1;
  }, [messages]);

  const modeMeta = MODE_CONFIG[conversationMode] || MODE_CONFIG.AI;
  const buyerShortName = buyerPersona?.name.split(" · ")[0] || "买家";

  if (!copilotOpen) {
    return (
      <button
        type="button"
        onClick={() => setCopilotOpen(true)}
        className="hidden lg:inline-flex fixed bottom-5 right-5 z-40 items-center gap-2 rounded-full bg-[#0075de] hover:bg-[#0064bf] active:bg-[#005bab] text-white px-4 py-2.5 text-[14px] font-medium kf-shadow-elevated cursor-pointer"
      >
        <MessageSquareText className="h-4 w-4" />
        <span>在线客服</span>
      </button>
    );
  }

  return (
    <>
      <div
        aria-hidden="true"
        onClick={() => setCopilotOpen(false)}
        className="fixed inset-0 z-30 bg-black/25 lg:hidden"
      />
      <aside
        aria-label="KeyForge 在线客服面板"
        className="fixed inset-y-0 right-0 z-40 w-full sm:w-[404px] lg:static lg:w-[396px] xl:w-[416px] shrink-0 bg-[#ffffff] border-l border-[#e6e6e6] flex flex-col h-[100dvh] lg:h-[calc(100vh-57px)] lg:sticky lg:top-[57px]"
      >
        {/* 头部状态栏 + 一键跳转链路审计 */}
        <div className="px-4 py-3 border-b border-[#e6e6e6] flex items-center justify-between gap-2 bg-[#ffffff]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-semibold text-[#111110] truncate">
                KeyForge 在线客服
              </span>
              <StatusPill tone={modeMeta.tone}>{modeMeta.label}</StatusPill>
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[#615d59]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  wsOnline ? "bg-[#1aae39]" : "bg-[#dd5b00]"
                }`}
              />
              <span className="truncate">
                {wsOnline ? "实时连接正常" : "正在重连"}（账号：{buyerShortName}）
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setPortal("admin")}
              title="在 AI 运营后台查看底层工具调用与护栏轨迹"
              className="inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[12px] font-medium text-[#615d59] hover:text-[#111110] hover:bg-[#f6f5f4] transition-colors cursor-pointer"
            >
              <Activity className="h-3.5 w-3.5 text-[#0075de]" />
              <span>调用链路</span>
            </button>
            <button
              type="button"
              onClick={() => setCopilotOpen(false)}
              aria-label="收起在线客服面板"
              className="h-8 w-8 rounded-[6px] inline-flex items-center justify-center text-[#615d59] hover:text-[#111110] hover:bg-[#f6f5f4] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 服务模式说明条 + 人工/AI 快速切换 */}
        <div className="relative z-10 px-4 py-2 bg-[#f6f5f4] border-b border-[#dcdad6] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#615d59]">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {conversationMode === "AI" ? (
              <Sparkles className="h-3.5 w-3.5 text-[#0075de] shrink-0" />
            ) : (
              <Headphones className="h-3.5 w-3.5 text-[#1aae39] shrink-0" />
            )}
            <span className="truncate">{modeMeta.hint}</span>
          </div>
          {conversationMode !== "AI" && (
            <div className="flex items-center gap-2.5 shrink-0">
              {conversationMode === "QUEUED" && (
                <button
                  type="button"
                  onClick={() => setPortal("staff")}
                  className="text-[#0075de] font-medium hover:underline cursor-pointer"
                >
                  去工作台接单
                </button>
              )}
              <button
                type="button"
                disabled={switchingAi}
                onClick={handleSwitchToAi}
                className="text-[#31302e] hover:text-[#111110] font-medium hover:underline cursor-pointer disabled:opacity-50"
              >
                {switchingAi ? "切换中…" : "切回智能接待"}
              </button>
            </div>
          )}
        </div>

        {/* 消息流 */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 bg-[#ffffff]">
          {loadingHistory ? (
            <div className="space-y-3 py-4">
              <div className="h-14 w-4/5 rounded-[10px] bg-[#f6f5f4] animate-pulse" />
              <div className="h-10 w-3/5 ml-auto rounded-[10px] bg-[#f6f5f4] animate-pulse" />
              <div className="h-20 w-5/6 rounded-[10px] bg-[#f6f5f4] animate-pulse" />
            </div>
          ) : messages.length === 0 ? (
            <div className="space-y-3">
              <div className="bg-[#f6f5f4] rounded-[12px] p-3.5 space-y-1">
                <div className="text-[14px] font-semibold text-[#111110]">
                  在线选配与订单核实
                </div>
                <p className="text-[12.5px] text-[#615d59] m-0 leading-relaxed">
                  可直接询问配列差异、轴体克数、顺丰单号或退换规则。点按下方典型场景可快速验证系统响应：
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {QUICK_SCENARIOS.map((sc) => (
                  <button
                    key={sc.label}
                    type="button"
                    disabled={waitingReply}
                    onClick={() => sendTextMessage(sc.prompt)}
                    className="w-full text-left rounded-[10px] border border-[#e6e6e6] bg-[#ffffff] hover:bg-[#f6f5f4] hover:border-[#bdb8b0] px-3 py-2.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-[#111110]">{sc.label}</span>
                      <span className="shrink-0 rounded-full bg-[#f6f5f4] border border-[#e6e6e6] px-2 py-0.5 text-[11px] font-medium text-[#615d59]">
                        {sc.tag}
                      </span>
                    </div>
                    <div className="mt-1 text-[12px] text-[#615d59] truncate">{sc.prompt}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isUser = msg.role === "USER";
              const isHumanStaff = msg.role === "HUMAN";
              const displayText =
                msg.content?.text ||
                (msg.content?.object_id
                  ? `我选择订单：${msg.content.label || msg.content.object_id}`
                  : "");
              const choicesEnabled = idx === lastClarifyMessageIndex && !waitingReply;

              return (
                <div
                  key={msg.message_id || idx}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"} kf-reveal`}
                >
                  <div className="mb-1 flex items-center gap-2 text-[11px] text-[#615d59]">
                    <span>
                      {isUser
                        ? buyerShortName
                        : isHumanStaff
                        ? "装机技师陈工"
                        : "KeyForge 客服"}
                    </span>
                    {msg.created_at && <span>{formatTimeShort(msg.created_at)}</span>}
                  </div>

                  <div
                    className={`max-w-[90%] rounded-[12px] px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap break-words ${
                      isUser
                        ? "bg-[#0075de] text-[#ffffff]"
                        : isHumanStaff
                        ? "bg-[#f6f5f4] text-[#111110] border border-[#2a9d99]"
                        : "bg-[#f6f5f4] text-[#111110]"
                    }`}
                  >
                    {renderChatText(displayText)}
                  </div>

                  {/* 多订单消歧选择卡 */}
                  {!isUser && msg.content?.choices && msg.content.choices.length > 0 && (
                    <div className="mt-2 w-full max-w-[92%] space-y-1.5">
                      {msg.content.choices.map((choice) => (
                        <button
                          key={choice.object_id}
                          type="button"
                          disabled={!choicesEnabled}
                          onClick={() => sendChoiceSelection(choice)}
                          className="w-full text-left bg-[#ffffff] hover:bg-[#f6f5f4] border border-[#e6e6e6] hover:border-[#0075de] rounded-[10px] p-2.5 transition-colors cursor-pointer disabled:opacity-55 disabled:pointer-events-none"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="kf-mono text-[12px] font-semibold text-[#0075de]">
                              {choice.object_id}
                            </span>
                            <span className="text-[12px] text-[#615d59] tabular-nums">
                              {choice.description}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[13px] font-medium text-[#111110] truncate">
                            {choice.label.replace(`${choice.object_id} · `, "")}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* 白名单受控写操作页面入口卡 */}
                  {!isUser && msg.content?.page_action && (
                    <button
                      type="button"
                      onClick={() => {
                        const href = msg.content.page_action!.href;
                        navigate(href);
                      }}
                      className="mt-2 w-full max-w-[92%] text-left bg-[#ffffff] hover:bg-[#f6f5f4] border border-[#0075de] rounded-[10px] p-3 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#0075de]">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span>{msg.content.page_action.label}</span>
                        </div>
                        <div className="mt-0.5 text-[12px] text-[#615d59] truncate">
                          {msg.content.page_action.description}
                        </div>
                      </div>
                      <ArrowUpRight className="h-4 w-4 text-[#0075de] shrink-0" />
                    </button>
                  )}
                </div>
              );
            })
          )}

          {waitingReply && (
            <div className="bg-[#f6f5f4] rounded-[10px] px-3 py-2.5 space-y-1 max-w-[92%]">
              <div className="flex items-center gap-2 text-[13px] text-[#615d59]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0075de] shrink-0" />
                <span>
                  {slowReply
                    ? "正在完成多步工具核验与输出护栏审查，请稍候…"
                    : "正在查询核实业务数据…"}
                </span>
              </div>
              {slowReply && (
                <div className="pl-5.5 text-[11.5px] text-[#615d59]">
                  上游推理耗时较长，可前往{" "}
                  <button
                    type="button"
                    onClick={() => setPortal("admin")}
                    className="text-[#0075de] font-medium hover:underline cursor-pointer"
                  >
                    AI 运营后台
                  </button>{" "}
                  观察实时调用轨迹。
                </div>
              )}
            </div>
          )}
        </div>

        {/* 底部快捷测试条 + 输入栏 */}
        <div className="px-3.5 py-2.5 bg-[#f6f5f4] border-t border-[#e6e6e6]">
          {messages.length > 0 && (
            <div className="grid grid-cols-2 gap-1.5 pb-2.5">
              {QUICK_SCENARIOS.map((sc) => (
                <button
                  key={sc.label}
                  type="button"
                  disabled={waitingReply}
                  title={`${sc.tag}：${sc.prompt}`}
                  onClick={() => sendTextMessage(sc.prompt)}
                  className="inline-flex items-center gap-1.5 rounded-[7px] bg-[#ffffff] hover:bg-[#f0efed] border border-[#e6e6e6] px-2.5 py-1 text-[11.5px] font-medium text-[#31302e] transition-colors cursor-pointer disabled:opacity-50 min-w-0"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0075de] shrink-0" />
                  <span className="truncate">{sc.label}</span>
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendTextMessage(draft);
            }}
            className="flex items-center gap-2"
          >
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="输入问题，例如：深海轻音轴多少钱一罐？"
              aria-label="向在线客服发送消息"
            />
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={!draft.trim()}
              aria-label="发送消息"
              className="shrink-0 px-3.5"
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>
      </aside>
    </>
  );
}
