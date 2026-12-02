import React, { useCallback, useEffect, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  ArrowLeft,
  MapPin,
  MessageSquarePlus,
  Package,
  ShieldAlert,
  Truck,
  User,
  Wrench,
} from "lucide-react";
import {
  api,
  type AfterSaleInfo,
  type LogisticsInfo,
  type OrderRecord,
} from "@/lib/api";
import {
  Button,
  Input,
  Skeleton,
  StatusPill,
  SurfaceCard,
  Textarea,
} from "@/components/ui/primitives";
import { useWorkspace } from "@/context/WorkspaceContext";
import { formatCurrency, formatTimeShort } from "@/lib/utils";

const ORDER_STATUS_TONE: Record<string, string> = {
  paid: "blue",
  pending_shipment: "orange",
  shipped: "teal",
  completed: "green",
  cancelled: "muted",
  refunded: "purple",
};

/**
 * `/me` 个人订单与售后服务列表页
 */
export function OrdersListPage() {
  const navigate = useNavigate();
  const { buyerPersona, personasLoading, reloadPersonas, askCopilot, pushToast } = useWorkspace();
  const authToken = buyerPersona?.access_token;
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [afterSales, setAfterSales] = useState<AfterSaleInfo[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const loadAll = useCallback(async () => {
    if (!authToken) {
      setOrders([]);
      setAfterSales([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [ordRes, asRes] = await Promise.all([
        api.listOrders(authToken),
        api.listAfterSales(authToken),
      ]);
      setOrders(ordRes.data || []);
      setAfterSales(asRes.data || []);
    } catch (err) {
      console.error("加载订单列表失败:", err);
      pushToast(
        "订单列表加载未成功",
        err instanceof Error ? err.message : "请确认商城服务(:8001)已启动"
      );
    } finally {
      setLoading(false);
    }
  }, [authToken, pushToast]);

  useEffect(() => {
    if (!personasLoading) {
      loadAll();
    }
  }, [personasLoading, loadAll]);

  useEffect(() => {
    const onReset = () => loadAll();
    window.addEventListener("kf-data-reset", onReset);
    return () => window.removeEventListener("kf-data-reset", onReset);
  }, [loadAll]);

  if (!personasLoading && !buyerPersona) {
    return (
      <div className="max-w-[980px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <SurfaceCard className="p-10 text-center space-y-4 max-w-[520px] mx-auto">
          <User className="h-7 w-7 text-[#615d59] mx-auto" />
          <div className="space-y-1">
            <h1 className="kf-heading-2 text-[#111110] m-0">正在连接商城身份服务</h1>
            <p className="text-[14px] text-[#615d59] m-0">
              尚未获取到演示买家身份，请确认本地商城服务（:8001）已启动。
            </p>
          </div>
          <div className="flex items-center justify-center gap-2.5 pt-1">
            <Button variant="primary" onClick={reloadPersonas}>
              重试连接
            </Button>
            <Button variant="utility" onClick={() => navigate("/")}>
              返回商城首页
            </Button>
          </div>
        </SurfaceCard>
      </div>
    );
  }

  const buyerName = buyerPersona?.name || "当前演示买家";

  return (
    <div className="max-w-[980px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#e6e6e6] pb-4">
        <div className="space-y-1">
          <h1 className="kf-heading-1 text-[#111110] m-0">我的订单</h1>
          <p className="text-[14px] text-[#615d59] m-0">
            当前账号：{buyerName}，可查看顺丰运单轨迹、修改待发货地址或提交售后服务单
          </p>
        </div>
        <Button variant="utility" size="sm" onClick={() => navigate("/")}>
          继续选购商品
        </Button>
      </div>

      {/* 订单列表 */}
      <section className="space-y-4">
        <h2 className="kf-heading-3 text-[#111110] m-0">全部订单 ({orders.length})</h2>

        {personasLoading || loading ? (
          <div className="space-y-3">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
        ) : orders.length === 0 ? (
          <SurfaceCard className="p-8 text-center space-y-3">
            <div className="text-[15px] font-semibold text-[#111110]">暂无订单记录</div>
            <p className="text-[13px] text-[#615d59] m-0">
              拍下套件、轴体或配件后，可以在这里查看顺丰保价发运进度。
            </p>
            <Button variant="primary" onClick={() => navigate("/")}>
              去看看在售商品
            </Button>
          </SurfaceCard>
        ) : (
          <div className="space-y-3.5">
            {orders.map((order) => {
              const canEditOrCancel = !["completed", "cancelled", "refunded"].includes(
                order.status
              );
              return (
                <SurfaceCard key={order.id} className="p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e6e6e6] pb-3">
                    <div className="flex items-center gap-2.5">
                      <span className="kf-mono text-[14px] font-semibold text-[#111110]">
                        {order.id}
                      </span>
                      <StatusPill tone={ORDER_STATUS_TONE[order.status] || "muted"}>
                        {order.status_label}
                      </StatusPill>
                      <span className="text-[12px] text-[#615d59]">
                        {formatTimeShort(order.created_at)}
                      </span>
                    </div>
                    <div className="text-[18px] font-bold text-[#111110] tabular-nums">
                      {formatCurrency(order.total_amount)}
                    </div>
                  </div>

                  <div className="space-y-2">
                    {order.items.map((item, idx) => (
                      <div
                        key={`${order.id}_${idx}`}
                        className="flex items-center justify-between gap-4 text-[14px]"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-[#111110]">{item.product_name}</span>
                          <span className="ml-2 text-[12px] text-[#615d59]">
                            {item.spec_label}
                          </span>
                        </div>
                        <div className="shrink-0 text-[13px] text-[#31302e] tabular-nums">
                          {formatCurrency(item.unit_price)} × {item.quantity}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-[#e6e6e6] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 text-[12px] text-[#615d59] truncate max-w-full sm:max-w-[55%]">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        {order.receiver_name}，{order.shipping_address}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          askCopilot(`帮我查一下订单 ${order.id} 的最新状态和物流信息。`)
                        }
                      >
                        <MessageSquarePlus className="h-3.5 w-3.5 text-[#0075de]" />
                        <span>咨询客服</span>
                      </Button>

                      {canEditOrCancel && (
                        <Button
                          variant="utility"
                          size="sm"
                          onClick={() => navigate(`/me/orders/${order.id}/address`)}
                        >
                          修改地址
                        </Button>
                      )}

                      {canEditOrCancel && order.status !== "shipped" && (
                        <Button
                          variant="utility"
                          size="sm"
                          onClick={() => navigate(`/me/orders/${order.id}/cancel`)}
                        >
                          取消订单
                        </Button>
                      )}

                      <Button
                        variant="utility"
                        size="sm"
                        onClick={() => navigate(`/me/orders/${order.id}`)}
                      >
                        查看详情
                      </Button>
                    </div>
                  </div>
                </SurfaceCard>
              );
            })}
          </div>
        )}
      </section>

      {/* 售后服务记录 */}
      <section className="space-y-3">
        <h2 className="kf-heading-3 text-[#111110] m-0">售后服务记录 ({afterSales.length})</h2>
        {afterSales.length === 0 ? (
          <SurfaceCard className="p-5 text-[13px] text-[#615d59]">
            当前账号下暂无售后服务记录。
          </SurfaceCard>
        ) : (
          <div className="space-y-3">
            {afterSales.map((asItem) => (
              <SurfaceCard key={asItem.id} className="p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="kf-mono text-[13px] font-semibold text-[#111110]">
                      {asItem.id}
                    </span>
                    <span className="text-[12px] text-[#615d59]">
                      订单号 <span className="kf-mono">{asItem.order_id}</span>
                    </span>
                    <StatusPill tone={asItem.status === "processing" ? "teal" : "orange"}>
                      {asItem.status_label}
                    </StatusPill>
                  </div>
                  <span className="text-[13px] font-medium text-[#31302e]">
                    {asItem.service_type}
                  </span>
                </div>
                <p className="text-[13px] text-[#31302e] m-0">问题描述：{asItem.reason}</p>
                <div className="bg-[#f6f5f4] rounded-[8px] px-3 py-2 text-[12px] text-[#615d59]">
                  处理进展：{asItem.resolution_note}
                </div>
              </SurfaceCard>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/**
 * `/me/orders/:orderId` 及 `/cancel`、`/address`、`/after-sale` 子页面
 */
export function OrderActionPage({
  mode = "detail",
}: {
  mode?: "detail" | "cancel" | "address" | "after-sale";
}) {
  const { orderId = "" } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { buyerPersona, personasLoading, reloadPersonas, pushToast, askCopilot } = useWorkspace();
  const authToken = buyerPersona?.access_token;

  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [logistics, setLogistics] = useState<LogisticsInfo | null>(null);
  const [afterSales, setAfterSales] = useState<AfterSaleInfo[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [cancelReason, setCancelReason] = useState("选错轴体/配列版本，重新下单");
  const [receiverName, setReceiverName] = useState("");
  const [receiverPhone, setReceiverPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [afterSaleType, setAfterSaleType] = useState("配件补发 / 换新");
  const [afterSaleReason, setAfterSaleReason] = useState("");

  const highlightAfterSales = searchParams.get("section") === "after-sales";

  const loadOrderBundle = useCallback(async () => {
    if (!authToken || !orderId) {
      setOrder(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [ordRes, logRes, asRes] = await Promise.all([
        api.getOrder(authToken, orderId),
        api.getLogistics(authToken, orderId),
        api.listAfterSales(authToken, orderId),
      ]);
      setOrder(ordRes.data);
      setLogistics(logRes.data);
      setAfterSales(asRes.data || []);
      if (ordRes.data) {
        setReceiverName(ordRes.data.receiver_name);
        setReceiverPhone(ordRes.data.receiver_phone);
        setShippingAddress(ordRes.data.shipping_address);
      }
    } catch (err) {
      console.error("加载订单详情失败:", err);
    } finally {
      setLoading(false);
    }
  }, [authToken, orderId]);

  useEffect(() => {
    if (!personasLoading) {
      loadOrderBundle();
    }
  }, [personasLoading, loadOrderBundle, location.pathname]);

  useEffect(() => {
    const onReset = () => loadOrderBundle();
    window.addEventListener("kf-data-reset", onReset);
    return () => window.removeEventListener("kf-data-reset", onReset);
  }, [loadOrderBundle]);

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !order) return;
    setSubmitting(true);
    try {
      await api.cancelOrder(authToken, order.id, cancelReason);
      pushToast(`订单 ${order.id} 已取消`, "对应商品库存已退回");
      navigate(`/me/orders/${order.id}`);
    } catch (err) {
      pushToast("无法取消订单", err instanceof Error ? err.message : "当前订单状态不支持取消");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !order) return;
    setSubmitting(true);
    try {
      await api.updateAddress(authToken, order.id, {
        receiver_name: receiverName,
        receiver_phone: receiverPhone,
        shipping_address: shippingAddress,
      });
      pushToast(`收货信息已更新`, "仓库发货面单将按新地址寄出");
      navigate(`/me/orders/${order.id}`);
    } catch (err) {
      pushToast("修改地址未成功", err instanceof Error ? err.message : "请检查填写内容");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateAfterSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !order || !afterSaleReason.trim()) return;
    setSubmitting(true);
    try {
      const res = await api.createAfterSale(authToken, {
        order_id: order.id,
        service_type: afterSaleType,
        reason: afterSaleReason,
      });
      pushToast(`服务单 ${res.data.id} 已提交`, "售后技师将在 24 小时内跟进处理");
      navigate(`/me/orders/${order.id}?section=after-sales`);
    } catch (err) {
      pushToast("提交未成功", err instanceof Error ? err.message : "请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  if (personasLoading || loading) {
    return (
      <div className="max-w-[880px] mx-auto px-4 sm:px-6 py-8 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (!buyerPersona) {
    return (
      <div className="max-w-[880px] mx-auto px-4 sm:px-6 py-12">
        <SurfaceCard className="p-8 text-center space-y-3">
          <div className="text-[16px] font-semibold text-[#111110]">
            正在连接商城身份服务以查看订单 {orderId}
          </div>
          <Button variant="primary" onClick={reloadPersonas}>
            重试连接
          </Button>
        </SurfaceCard>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-[880px] mx-auto px-4 sm:px-6 py-12">
        <SurfaceCard className="p-8 text-center space-y-3">
          <div className="text-[16px] font-semibold text-[#111110]">
            当前账号下未找到订单 {orderId}
          </div>
          <p className="text-[13px] text-[#615d59] m-0">
            如果您刚刚切换了买家账号，请返回订单列表查看当前账号的订单记录。
          </p>
          <Button variant="utility" onClick={() => navigate("/me")}>
            返回我的订单
          </Button>
        </SurfaceCard>
      </div>
    );
  }

  const isTerminal = ["completed", "cancelled", "refunded"].includes(order.status);

  return (
    <div className="max-w-[880px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/me"
          className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#615d59] hover:text-[#111110]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>返回我的订单</span>
        </Link>
        <Button
          variant="utility"
          size="sm"
          onClick={() => askCopilot(`帮我核实一下订单 ${order.id} 的商品明细与售后服务政策。`)}
        >
          <MessageSquarePlus className="h-3.5 w-3.5 text-[#0075de]" />
          <span>联系客服核实此单</span>
        </Button>
      </div>

      {/* 订单信息卡 */}
      <SurfaceCard className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e6e6e6] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="kf-heading-2 kf-mono text-[#111110] m-0">{order.id}</h1>
              <StatusPill tone={ORDER_STATUS_TONE[order.status] || "muted"}>
                {order.status_label}
              </StatusPill>
            </div>
            <div className="text-[13px] text-[#615d59]">
              下单时间：{formatTimeShort(order.created_at)}
            </div>
          </div>
          <div className="text-[22px] font-bold text-[#111110] tabular-nums">
            {formatCurrency(order.total_amount)}
          </div>
        </div>

        <div className="space-y-2.5">
          {order.items.map((item, i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-3 bg-[#f6f5f4] rounded-[8px] px-3.5 py-2.5"
            >
              <div>
                <div className="text-[14px] font-medium text-[#111110]">{item.product_name}</div>
                <div className="text-[12px] text-[#615d59]">{item.spec_label}</div>
              </div>
              <div className="text-[14px] font-medium text-[#111110] tabular-nums">
                {formatCurrency(item.unit_price)} × {item.quantity}
              </div>
            </div>
          ))}
        </div>

        <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px] text-[#31302e]">
          <div>
            <span className="text-[#615d59]">收货信息：</span>
            <span className="font-medium">
              {order.receiver_name}（{order.receiver_phone}）  {order.shipping_address}
            </span>
          </div>
          {mode === "detail" && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isTerminal && (
                <Button
                  variant="utility"
                  size="sm"
                  onClick={() => navigate(`/me/orders/${order.id}/address`)}
                >
                  修改地址
                </Button>
              )}
              {!isTerminal && order.status !== "shipped" && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => navigate(`/me/orders/${order.id}/cancel`)}
                >
                  取消订单
                </Button>
              )}
              <Button
                variant="utility"
                size="sm"
                onClick={() => navigate(`/me/orders/${order.id}/after-sale`)}
              >
                申请售后
              </Button>
            </div>
          )}
        </div>
      </SurfaceCard>

      {/* 取消订单表单 */}
      {mode === "cancel" && (
        <SurfaceCard className="p-6 space-y-4 border-[#0075de]">
          <div className="flex items-center gap-2 text-[16px] font-bold text-[#111110]">
            <ShieldAlert className="h-4 w-4 text-[#dd5b00]" />
            <span>确认取消订单</span>
          </div>
          {isTerminal || order.status === "shipped" ? (
            <div className="bg-[#f6f5f4] rounded-[8px] p-4 text-[13px] text-[#31302e]">
              该订单当前处于「{order.status_label}」状态，无法直接取消。如需退换，请提交售后服务单或联系在线客服协助。
            </div>
          ) : (
            <form onSubmit={handleConfirmCancel} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[13px] font-medium text-[#31302e]">取消原因</label>
                <Input
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  required
                />
              </div>
              <div className="flex items-center gap-2">
                <Button type="submit" variant="primary" disabled={submitting}>
                  {submitting ? "正在处理…" : "确认取消订单"}
                </Button>
                <Button
                  type="button"
                  variant="utility"
                  onClick={() => navigate(`/me/orders/${order.id}`)}
                >
                  返回订单详情
                </Button>
              </div>
            </form>
          )}
        </SurfaceCard>
      )}

      {/* 修改收货地址表单 */}
      {mode === "address" && (
        <SurfaceCard className="p-6 space-y-4 border-[#0075de]">
          <div className="flex items-center gap-2 text-[16px] font-bold text-[#111110]">
            <MapPin className="h-4 w-4 text-[#0075de]" />
            <span>修改收货地址</span>
          </div>
          {isTerminal ? (
            <div className="bg-[#f6f5f4] rounded-[8px] p-4 text-[13px] text-[#31302e]">
              该订单当前处于「{order.status_label}」终态，无法修改收货地址。如需售后支持，请提交售后服务单或联系在线客服协助。
            </div>
          ) : (
            <form onSubmit={handleSaveAddress} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[13px] font-medium text-[#31302e]">收件人姓名</label>
                  <Input
                    value={receiverName}
                    onChange={(e) => setReceiverName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[13px] font-medium text-[#31302e]">联系电话</label>
                  <Input
                    value={receiverPhone}
                    onChange={(e) => setReceiverPhone(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[13px] font-medium text-[#31302e]">详细地址</label>
                <Input
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  required
                />
              </div>
              <div className="flex items-center gap-2 pt-1">
                <Button type="submit" variant="primary" disabled={submitting}>
                  {submitting ? "保存中…" : "保存收货信息"}
                </Button>
                <Button
                  type="button"
                  variant="utility"
                  onClick={() => navigate(`/me/orders/${order.id}`)}
                >
                  取消
                </Button>
              </div>
            </form>
          )}
        </SurfaceCard>
      )}

      {/* 提交售后申请表单 */}
      {mode === "after-sale" && (
        <SurfaceCard className="p-6 space-y-4 border-[#0075de]">
          <div className="flex items-center gap-2 text-[16px] font-bold text-[#111110]">
            <Wrench className="h-4 w-4 text-[#0075de]" />
            <span>申请售后服务</span>
          </div>
          <form onSubmit={handleCreateAfterSale} className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-[13px] font-medium text-[#31302e]">服务类型</label>
              <select
                value={afterSaleType}
                onChange={(e) => setAfterSaleType(e.target.value)}
                className="w-full h-[38px] rounded-[5px] border border-[#dddddd] bg-[#ffffff] px-3 text-[14px] text-[#111110]"
              >
                <option value="配件补发 / 换新">配件补发 / 换新（铭牌瑕疵、螺丝或轴体问题等）</option>
                <option value="七天无理由退货">七天无理由退货（未组装且 PCB 未焊接上锡）</option>
                <option value="PCB / 子板保修检测">PCB / 无线子板返厂检测维修</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[13px] font-medium text-[#31302e]">问题描述</label>
              <Textarea
                rows={3}
                value={afterSaleReason}
                onChange={(e) => setAfterSaleReason(e.target.value)}
                placeholder="请说明套件外观、按键触发情况或需要补发的配件名称…"
                required
              />
            </div>
            <div className="flex items-center gap-2 pt-1">
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting ? "提交中…" : "提交服务申请"}
              </Button>
              <Button
                type="button"
                variant="utility"
                onClick={() => navigate(`/me/orders/${order.id}`)}
              >
                返回详情
              </Button>
            </div>
          </form>
        </SurfaceCard>
      )}

      {/* 顺丰物流轨迹 */}
      {logistics && (
        <SurfaceCard className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e6e6e6] pb-3">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-[#111110]" />
              <h2 className="kf-heading-3 text-[#111110] m-0">{logistics.carrier}</h2>
              <StatusPill tone={logistics.status === "delivered" ? "green" : "teal"}>
                {logistics.status_label}
              </StatusPill>
            </div>
            <div className="kf-mono text-[13px] text-[#31302e]">
              运单号：{logistics.tracking_no} / 保价 {formatCurrency(logistics.insured_amount)}
            </div>
          </div>

          <div className="space-y-3">
            {logistics.timeline.map((node, idx) => (
              <div key={idx} className="flex items-start gap-3">
                <div className="mt-1.5 flex flex-col items-center">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      idx === 0 ? "bg-[#0075de]" : "bg-[#d0cdc7]"
                    }`}
                  />
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-[13px]">
                    <span className="font-semibold text-[#111110]">{node.title}</span>
                    <span className="kf-mono text-[12px] text-[#615d59]">{node.time}</span>
                  </div>
                  <p className="text-[13px] text-[#615d59] m-0">{node.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </SurfaceCard>
      )}

      {/* 本单售后记录 */}
      <SurfaceCard
        className={`p-6 space-y-3 ${highlightAfterSales ? "border-[#0075de]" : ""}`}
      >
        <div className="flex items-center gap-2">
          <Package className="h-4 w-4 text-[#111110]" />
          <h2 className="kf-heading-3 text-[#111110] m-0">
            售后服务进度 ({afterSales.length})
          </h2>
        </div>
        {afterSales.length === 0 ? (
          <p className="text-[13px] text-[#615d59] m-0">该笔订单暂无售后服务记录。</p>
        ) : (
          <div className="space-y-3">
            {afterSales.map((asItem) => (
              <div
                key={asItem.id}
                className="bg-[#f6f5f4] rounded-[10px] p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="kf-mono text-[13px] font-semibold text-[#111110]">
                    {asItem.id}  {asItem.service_type}
                  </span>
                  <StatusPill tone="teal">{asItem.status_label}</StatusPill>
                </div>
                <div className="text-[13px] text-[#31302e]">问题描述：{asItem.reason}</div>
                <div className="text-[12px] text-[#615d59]">处理进展：{asItem.resolution_note}</div>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
