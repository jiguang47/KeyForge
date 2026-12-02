import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Headphones,
  RefreshCw,
  Send,
  User,
} from "lucide-react";
import {
  API_ENDPOINTS,
  api,
  type AfterSaleInfo,
  type ChatMessageItem,
  type HandoffTicket,
  type OrderRecord,
} from "@/lib/api";
import {
  Button,
  Input,
  StatusPill,
  SurfaceCard,
} from "@/components/ui/primitives";
import { useWorkspace } from "@/context/WorkspaceContext";
import { formatCurrency, formatTimeShort } from "@/lib/utils";

const TECH_QUICK_REPLIES = [
  {
    label: "进入刷机模式指引",
    text: "您好，请先拔掉键盘数据线，按住左上角 ESC（或空格 + B）不松手再重新插线，看看电脑是否识别出固件盘符？",
  },
  {
    label: "外观问题补发登记",
    text: "已经核对您的顺丰保价订单记录，麻烦拍一张自然光下的配件局部照片发我，确认后今天直接给您安排顺丰补发。",
  },
  {
    label: "单键失灵排查步骤",
    text: "遇到单键不触发可以先用拔轴器取下该键位轴体，检查底部两根金属针脚是否弯折；若针脚完好，我为您登记寄回换新 PCB。",
  },
];

export function StaffWorkbenchPage() {
  const { staffPersona, pushToast, refreshHandoffBadge } = useWorkspace();
  const authToken = staffPersona?.access_token;
  const [tickets, setTickets] = useState<HandoffTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [customerOverview, setCustomerOverview] = useState<{
    user: { id: string; name: string; badge: string };
    orders: OrderRecord[];
    after_sales: AfterSaleInfo[];
  } | null>(null);
  const [replyText, setReplyText] = useState<string>("");
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [busyAction, setBusyAction] = useState<boolean>(false);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const selectedTicket = tickets.find((t) => t.id === selectedId) || null;
  const selectedTicketRef = useRef<HandoffTicket | null>(null);
  selectedTicketRef.current = selectedTicket;

  const loadTickets = useCallback(async () => {
    if (!authToken) return;
    try {
      const list = await api.getHandoffs(authToken);
      setTickets(list);
      setSelectedId((prev) =>
        prev && list.some((t) => t.id === prev) ? prev : list[0]?.id ?? null
      );
    } catch (err) {
      console.error("加载工单列表失败:", err);
    }
  }, [authToken]);

  const loadTicketDetail = useCallback(
    async (ticket: HandoffTicket) => {
      if (!authToken) return;
      try {
        const [msgRes, overviewRes] = await Promise.all([
          api.getHandoffMessages(authToken, ticket.id),
          api.getCustomerOverview(authToken, ticket.user_id),
        ]);
        setMessages(msgRes.messages || []);
        setCustomerOverview(overviewRes);
      } catch (err) {
        console.error("加载工单会话消息失败:", err);
      }
    },
    [authToken]
  );

  const loadTicketsRef = useRef(loadTickets);
  loadTicketsRef.current = loadTickets;
  const loadTicketDetailRef = useRef(loadTicketDetail);
  loadTicketDetailRef.current = loadTicketDetail;

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    const onReset = () => {
      setSelectedId(null);
      loadTickets();
    };
    window.addEventListener("kf-data-reset", onReset);
    return () => window.removeEventListener("kf-data-reset", onReset);
  }, [loadTickets]);

  useEffect(() => {
    const current = selectedTicketRef.current;
    if (current) {
      loadTicketDetail(current);
    } else {
      setMessages([]);
      setCustomerOverview(null);
    }
  }, [selectedId, tickets.length, loadTicketDetail]);

  useEffect(() => {
    if (!authToken) return;
    let ws: WebSocket | null = null;
    let connectTimer: number | null = null;
    let reconnectTimer: number | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      ws = new WebSocket(API_ENDPOINTS.customerWs);
      ws.onopen = () => {
        ws?.send(JSON.stringify({ token: authToken }));
      };
      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (data.event_type === "connected") {
            setWsConnected(true);
            return;
          }
          loadTicketsRef.current();
          if (selectedTicketRef.current) {
            loadTicketDetailRef.current(selectedTicketRef.current);
          }
        } catch {
          // ignore
        }
      };
      ws.onclose = () => {
        setWsConnected(false);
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
  }, [authToken]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleAccept = async () => {
    if (!authToken || !selectedTicket) return;
    setBusyAction(true);
    try {
      await api.acceptHandoff(authToken, selectedTicket.id);
      pushToast("已接入会话", "买家端聊天窗口已同步显示人工技师在线");
      await loadTickets();
      await loadTicketDetail(selectedTicket);
      refreshHandoffBadge();
    } catch (err) {
      pushToast("接入未成功", err instanceof Error ? err.message : "请刷新后重试");
    } finally {
      setBusyAction(false);
    }
  };

  const handleSendReply = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || !authToken || !selectedTicket) return;
    setBusyAction(true);
    try {
      await api.replyHandoff(authToken, selectedTicket.id, trimmed);
      setReplyText("");
      await loadTicketDetail(selectedTicket);
    } catch (err) {
      pushToast("发送未成功", err instanceof Error ? err.message : "请稍后重试");
    } finally {
      setBusyAction(false);
    }
  };

  const handleResolve = async () => {
    if (!authToken || !selectedTicket) return;
    setBusyAction(true);
    try {
      await api.resolveHandoff(authToken, selectedTicket.id);
      pushToast("人工服务已完结", "会话已切回常规在线客服");
      setSelectedId(null);
      await loadTickets();
      refreshHandoffBadge();
    } catch (err) {
      pushToast("操作未成功", err instanceof Error ? err.message : "请重试");
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="kf-heading-2 text-[#111110] m-0">客服与技术支持工作台</h1>
          <p className="text-[13px] text-[#615d59] m-0 mt-0.5">
            值班坐席：{staffPersona?.name || "陈工"}，承接转人工会话、VIA 固件排障与开箱外观核验
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusPill tone={wsConnected ? "green" : "orange"}>
            {wsConnected ? "工作台在线" : "正在重连"}
          </StatusPill>
          <Button variant="utility" size="sm" onClick={loadTickets}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>刷新列表</span>
          </Button>
        </div>
      </div>

      {/* 三栏客服接待布局 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* 左栏：会话列表 */}
        <SurfaceCard className="lg:col-span-3 p-3.5 space-y-3 min-h-[540px]">
          <div className="flex items-center justify-between px-1 pb-2 border-b border-[#e6e6e6]">
            <span className="text-[13px] font-semibold text-[#111110]">
              待接待与服务中 ({tickets.length})
            </span>
          </div>

          {tickets.length === 0 ? (
            <div className="py-16 px-4 text-center space-y-2">
              <Headphones className="h-7 w-7 text-[#615d59] mx-auto" />
              <div className="text-[14px] font-semibold text-[#111110]">暂无待接待会话</div>
              <p className="text-[12px] text-[#615d59] m-0 leading-relaxed">
                当买家申请转人工或遇到硬件加急问题时，会话将实时出现在此列表中。
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#e6e6e6]">
              {tickets.map((t) => {
                const active = t.id === selectedId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    className={`w-full text-left rounded-[8px] p-3 transition-colors cursor-pointer ${
                      active ? "bg-[#f6f5f4]" : "bg-[#ffffff] hover:bg-[#f6f5f4]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="kf-mono text-[12px] font-semibold text-[#111110]">
                        {t.user_id}
                      </span>
                      <StatusPill tone={t.status === "WAITING" ? "orange" : "green"}>
                        {t.status === "WAITING" ? "待接入" : "接待中"}
                      </StatusPill>
                    </div>
                    <p className="mt-1.5 text-[13px] text-[#31302e] line-clamp-2 m-0 leading-snug">
                      {t.summary}
                    </p>
                    <div className="mt-2 flex items-center gap-1 text-[11px] text-[#615d59]">
                      <Clock className="h-3 w-3" />
                      <span>{formatTimeShort(t.created_at)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </SurfaceCard>

        {/* 中栏：对话窗口 */}
        <SurfaceCard className="lg:col-span-6 flex flex-col h-[580px]">
          {!selectedTicket ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
              <div className="text-[15px] font-semibold text-[#111110]">
                从左侧选择一条会话开始接待
              </div>
              <p className="text-[13px] text-[#615d59] max-w-[38ch] m-0">
                选中后可查看诉求摘要、历史聊天记录与右侧关联订单信息。
              </p>
            </div>
          ) : (
            <>
              <div className="p-4 border-b border-[#e6e6e6] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="kf-mono text-[13px] font-semibold text-[#111110]">
                      {selectedTicket.id.slice(0, 18)}
                    </span>
                    <StatusPill
                      tone={selectedTicket.status === "WAITING" ? "orange" : "green"}
                    >
                      {selectedTicket.status === "WAITING"
                        ? "等待接入"
                        : `接待人：${selectedTicket.staff_id || "陈工"}`}
                    </StatusPill>
                  </div>

                  <div className="flex items-center gap-2">
                    {selectedTicket.status === "WAITING" ? (
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={busyAction}
                        onClick={handleAccept}
                      >
                        接入会话
                      </Button>
                    ) : (
                      <Button
                        variant="utility"
                        size="sm"
                        disabled={busyAction}
                        onClick={handleResolve}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#1aae39]" />
                        <span>结束人工服务</span>
                      </Button>
                    )}
                  </div>
                </div>

                <div className="bg-[#f6f5f4] rounded-[8px] px-3 py-2 text-[12px] text-[#31302e]">
                  <span className="font-semibold text-[#111110]">诉求摘要：</span>
                  {selectedTicket.summary}
                </div>
              </div>

              <div
                ref={chatScrollRef}
                className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#ffffff]"
              >
                {messages.map((m, i) => {
                  const isStaff = m.role === "HUMAN";
                  const isUser = m.role === "USER";
                  const text =
                    m.content?.text ||
                    (m.content?.object_id ? `[选择订单 ${m.content.object_id}]` : "");
                  return (
                    <div
                      key={m.message_id || i}
                      className={`flex flex-col ${isStaff ? "items-end" : "items-start"}`}
                    >
                      <span className="mb-1 text-[11px] text-[#615d59]">
                        {isStaff
                          ? "我（装机技师）"
                          : isUser
                          ? `客户 ${selectedTicket.user_id}`
                          : "在线客服记录"}{" "}
                        {formatTimeShort(m.created_at)}
                      </span>
                      <div
                        className={`max-w-[85%] rounded-[10px] px-3.5 py-2 text-[13px] leading-relaxed whitespace-pre-wrap ${
                          isStaff
                            ? "bg-[#0075de] text-[#ffffff]"
                            : isUser
                            ? "bg-[#f6f5f4] text-[#111110]"
                            : "bg-[#faf9f8] text-[#615d59]"
                        }`}
                      >
                        {text}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-3.5 bg-[#f6f5f4] border-t border-[#e6e6e6] space-y-2">
                {selectedTicket.status === "WAITING" ? (
                  <div className="text-[13px] text-[#615d59] text-center py-1">
                    点击右上角「接入会话」后即可发送人工回复。
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                      {TECH_QUICK_REPLIES.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => handleSendReply(preset.text)}
                          className="shrink-0 rounded-full bg-[#ffffff] hover:bg-[#f0efed] border border-[#e6e6e6] px-2.5 py-1 text-[12px] font-medium text-[#31302e] cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSendReply(replyText);
                      }}
                      className="flex items-center gap-2"
                    >
                      <Input
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="输入回复内容，按回车发送…"
                      />
                      <Button
                        type="submit"
                        variant="primary"
                        disabled={!replyText.trim() || busyAction}
                      >
                        <Send className="h-4 w-4" />
                      </Button>
                    </form>
                  </>
                )}
              </div>
            </>
          )}
        </SurfaceCard>

        {/* 右栏：客户订单与服务记录 */}
        <SurfaceCard className="lg:col-span-3 p-4 space-y-4 min-h-[540px]">
          <div className="flex items-center gap-2 pb-2 border-b border-[#e6e6e6]">
            <User className="h-4 w-4 text-[#111110]" />
            <span className="text-[13px] font-semibold text-[#111110]">客户订单与服务记录</span>
          </div>

          {!customerOverview ? (
            <div className="py-12 text-center text-[13px] text-[#615d59]">
              选择左侧会话后，将在此显示该买家的历史订单与售后记录。
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-[#f6f5f4] rounded-[8px] p-3 space-y-1">
                <div className="text-[14px] font-semibold text-[#111110]">
                  {customerOverview.user.name}
                </div>
                <div className="text-[12px] text-[#615d59]">{customerOverview.user.badge}</div>
              </div>

              <div className="space-y-2">
                <div className="text-[12px] font-semibold text-[#31302e]">
                  历史订单 ({customerOverview.orders.length})
                </div>
                <div className="divide-y divide-[#e6e6e6]">
                  {customerOverview.orders.map((ord) => (
                    <div key={ord.id} className="py-2.5 space-y-1 text-[12px]">
                      <div className="flex items-center justify-between">
                        <span className="kf-mono font-semibold text-[#111110]">{ord.id}</span>
                        <span className="font-medium text-[#31302e]">{ord.status_label}</span>
                      </div>
                      <div className="text-[#615d59] line-clamp-2">
                        {ord.items.map((i) => i.product_name).join(" + ")}
                      </div>
                      <div className="font-semibold text-[#111110] tabular-nums">
                        {formatCurrency(ord.total_amount)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {customerOverview.after_sales.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[#e6e6e6]">
                  <div className="text-[12px] font-semibold text-[#31302e]">
                    售后记录 ({customerOverview.after_sales.length})
                  </div>
                  {customerOverview.after_sales.map((asItem) => (
                    <div
                      key={asItem.id}
                      className="bg-[#f6f5f4] rounded-[8px] p-2.5 space-y-1 text-[12px]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="kf-mono font-semibold">{asItem.id}</span>
                        <span className="text-[#2a9d99] font-medium">{asItem.status_label}</span>
                      </div>
                      <div className="text-[#615d59] line-clamp-2">{asItem.reason}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </SurfaceCard>
      </div>
    </div>
  );
}
