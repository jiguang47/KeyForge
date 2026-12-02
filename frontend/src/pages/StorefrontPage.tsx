import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  MessageSquarePlus,
  PackageCheck,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { api, type ProductItem } from "@/lib/api";
import {
  Button,
  Input,
  Skeleton,
  StatusPill,
  SurfaceCard,
} from "@/components/ui/primitives";
import {
  InteractiveSwitchBench,
  ProductSchematic,
} from "@/components/KeyboardVisuals";
import { useWorkspace } from "@/context/WorkspaceContext";
import { formatCurrency } from "@/lib/utils";

const CATEGORIES = ["全部", "客制化套件", "机械轴体", "客制化键帽", "桌面线材与配件"];

const SPEC_LABELS: Record<string, string> = {
  sku: "出厂型号",
  layout: "配列规格",
  case_craft: "外壳工艺",
  mount: "内胆结构",
  pcb: "PCB 规格",
  plate: "定位板",
  battery: "电池容量",
  weight: "套件净重",
  firmware: "改键固件",
  switch_type: "轴体类型",
  actuation_force: "压力克数",
  travel: "键程参数",
  spring: "弹簧规格",
  housing: "轴壳材质",
  factory_lubed: "厂润工艺",
  pack_count: "包装规格",
  profile: "键帽高度",
  material: "主体材质",
  legend: "字符工艺",
  key_count: "键位数量",
  packaging: "收纳包装",
  connector: "接口类型",
  length: "尺寸长度",
  shielding: "屏蔽结构",
  warranty: "质保周期",
  compatibility: "适配范围",
  kit_contents: "包装清单",
  wire_craft: "钢丝工艺",
};

const SERVICE_NOTES = [
  {
    title: "现货发运与团购排产说明",
    summary:
      "标有「现货直发」的器材于付款后 24 小时内由深圳宝安仓顺丰保价寄出；「团购预售」器材在截团锁单后排入 CNC 加工批次，生产期间不支持退改定金。",
    question: "团购预售（GB）套件截团锁单后还能取消订单退定金吗？",
  },
  {
    title: "七天无理由退货边界",
    summary:
      "现货商品签收 7 日内，保持套件未组装、定位板无插拔痕、PCB 未焊接上锡且罐装轴体封条完好，支持七天无理由退货；建议收货后先用镊子短接测试 PCB。",
    question: "套件收到后如果已经焊接上锡或撕了定位板保护膜，还能办理七天无理由退货吗？",
  },
  {
    title: "阳极氧化与电泳外观验收标准",
    summary:
      "外壳正面、四侧及底壳配重按室内自然光无划痕、无沙眼标准出厂；底壳腔体内侧不可见区域的细微导电挂点属正常物理现象。",
    question: "铝合金外壳阳极氧化的质检标准是什么？腔体内部挂点算质量瑕疵吗？",
  },
  {
    title: "VIA 网页改键与 365 天硬件质保",
    summary:
      "全系热插拔套件支持有线连接浏览器直接改键；PCB 主板、2.4G 接收器与锂电池自签收起享 365 天非人为故障免费保修。",
    question: "键盘连上电脑后怎么使用 VIA 改键？遇到单颗按键不触发该怎么排查？",
  },
];

function getPillTone(item: ProductItem): string {
  if (item.stock <= 0 || item.status === "sold_out") return "muted";
  if (item.sale_mode === "group_buy") return "orange";
  if (item.stock <= 8) return "sky";
  return "green";
}

function getStockCaption(item: ProductItem): string {
  if (item.stock <= 0 || item.status === "sold_out") {
    return "首批已售罄，排产补货中";
  }
  if (item.sale_mode === "group_buy") {
    return `本期剩余 ${item.stock} 个名额`;
  }
  return `现货库存 ${item.stock} 件`;
}

export function StorefrontPage() {
  const navigate = useNavigate();
  const catalogRef = useRef<HTMLDivElement | null>(null);
  const { buyerPersona, askCopilot, pushToast } = useWorkspace();

  const [allProducts, setAllProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadFailed, setLoadFailed] = useState<boolean>(false);
  const [category, setCategory] = useState<string>("全部");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeProduct, setActiveProduct] = useState<ProductItem | null>(null);
  const [orderQty, setOrderQty] = useState<number>(1);
  const [submittingOrder, setSubmittingOrder] = useState<boolean>(false);

  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const res = await api.listCatalog("全部", "");
      setAllProducts(res.items || []);
    } catch (err) {
      console.error("加载商品目录失败:", err);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  useEffect(() => {
    if (!activeProduct) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveProduct(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeProduct]);

  useEffect(() => {
    const onReset = () => fetchCatalog();
    window.addEventListener("kf-data-reset", onReset);
    return () => window.removeEventListener("kf-data-reset", onReset);
  }, [fetchCatalog]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { 全部: allProducts.length };
    for (const cat of CATEGORIES.slice(1)) {
      counts[cat] = allProducts.filter((p) => p.category === cat).length;
    }
    return counts;
  }, [allProducts]);

  const filteredProducts = useMemo(() => {
    const kw = searchQuery.trim().toLowerCase();
    return allProducts.filter((item) => {
      if (category !== "全部" && item.category !== category) return false;
      if (!kw) return true;
      const hay = `${item.id} ${item.name} ${item.category} ${item.tagline} ${item.description} ${JSON.stringify(
        item.specs || {}
      )}`.toLowerCase();
      return hay.includes(kw);
    });
  }, [allProducts, category, searchQuery]);

  const handleQuickOrder = async (product: ProductItem) => {
    if (!buyerPersona || product.stock < 1) return;
    setSubmittingOrder(true);
    try {
      const res = await api.createOrder(buyerPersona.access_token, {
        items: [{ product_id: product.id, quantity: orderQty }],
        receiver_name: buyerPersona.id === "user_zhou" ? "周野" : "林深",
        receiver_phone: buyerPersona.id === "user_zhou" ? "13911082291" : "13800138624",
        shipping_address:
          buyerPersona.id === "user_zhou"
            ? "上海市徐汇区漕河泾开发区虹梅路 1801 号 A 座 902"
            : "广东省深圳市南山区粤海街道科苑南路 3099 号中国储能大厦 18F",
        note: "顺丰保价发出",
      });
      pushToast(
        `已生成订单 ${res.data.id}`,
        `实付 ${formatCurrency(res.data.total_amount)}，可在「我的订单」查看发货进度`
      );
      setActiveProduct(null);
      fetchCatalog();
    } catch (err) {
      pushToast("下单未能完成", err instanceof Error ? err.message : "请稍后重试");
    } finally {
      setSubmittingOrder(false);
    }
  };

  // 在「全部」与「客制化套件」无搜索词时置顶通栏旗舰卡，其余列表均保持偶数双列对齐无孤卡
  const showSpotlight =
    (category === "全部" || category === "客制化套件") &&
    !searchQuery.trim() &&
    filteredProducts.some((p) => p.id === "PRODUCT_001");

  const spotlightItem = showSpotlight
    ? filteredProducts.find((p) => p.id === "PRODUCT_001") || null
    : null;
  const gridItems = spotlightItem
    ? filteredProducts.filter((p) => p.id !== spotlightItem.id)
    : filteredProducts;

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-11 space-y-12">
      {/* 首屏：纯粹硬件品牌叙事 + 右侧结构检视台 */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-7 items-center">
        <div className="xl:col-span-6 space-y-5">
          <h1 className="kf-display-1 text-[#111110] m-0">
            6063 铝整料精铣，到手即用的客制化键盘与桌搭器材。
          </h1>
          <p className="text-[15.5px] text-[#31302e] leading-[1.7] m-0 max-w-[48ch]">
            涵盖 60% 对称极客配列至 98% 独立数字区套件。全系外壳经 14 道 CNC 铣削与 220 目细砂阳极氧化，出厂预装凯华五脚热插拔轴座与五层 Poron 声学棉，连上浏览器即可通过 VIA 免驱改键。
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              variant="primary"
              size="lg"
              onClick={() => catalogRef.current?.scrollIntoView({ behavior: "smooth" })}
            >
              浏览在售器材
            </Button>
            <Button variant="secondary" size="lg" onClick={() => navigate("/me")}>
              查看我的订单
            </Button>
          </div>

          <div className="pt-4 grid grid-cols-3 gap-3 border-t border-[#e6e6e6]">
            <div>
              <div className="text-[13px] font-semibold text-[#111110]">24h 顺丰保价</div>
              <div className="text-[12px] text-[#615d59] mt-0.5">深圳宝安仓直发</div>
            </div>
            <div className="border-l border-[#e6e6e6] pl-3">
              <div className="text-[13px] font-semibold text-[#111110]">7 天无理由</div>
              <div className="text-[12px] text-[#615d59] mt-0.5">未组装且未上锡</div>
            </div>
            <div className="border-l border-[#e6e6e6] pl-3">
              <div className="text-[13px] font-semibold text-[#111110]">QMK / VIA</div>
              <div className="text-[12px] text-[#615d59] mt-0.5">全系网页免驱改键</div>
            </div>
          </div>
        </div>

        <div className="xl:col-span-6">
          <InteractiveSwitchBench onAskCopilot={askCopilot} />
        </div>
      </section>

      {/* 在售器材主目录 */}
      <section ref={catalogRef} className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#e6e6e6] pb-4">
          <div className="space-y-1">
            <h2 className="kf-heading-2 text-[#111110] m-0">在售套件与桌搭目录</h2>
            <p className="text-[14px] text-[#615d59] m-0">
              共 {allProducts.length} 款常驻与当期团购器材，点击任意商品可核对完整工程参数或直接下单。
            </p>
          </div>

          <div className="relative w-full md:w-[284px]">
            <Search className="h-4 w-4 text-[#615d59] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索 98%、静音轴、9009、胡桃木…"
              className="pl-9"
              aria-label="搜索在售器材"
            />
          </div>
        </div>

        {/* 分类切换栏（带实时器材数量，小屏自动换行完整露出） */}
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            const count = categoryCounts[cat] ?? 0;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-[#111110] text-[#ffffff]"
                    : "bg-[#ffffff] text-[#31302e] border border-[#e6e6e6] hover:bg-[#f0efed]"
                }`}
              >
                <span>{cat}</span>
                <span
                  className={`text-[11px] tabular-nums ${
                    active ? "text-[#a39e98]" : "text-[#615d59]"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[1, 2, 3, 4].map((n) => (
              <SurfaceCard key={n} className="p-5 space-y-4">
                <Skeleton className="h-44 w-full" />
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-9 w-1/3" />
              </SurfaceCard>
            ))}
          </div>
        ) : loadFailed && allProducts.length === 0 ? (
          <SurfaceCard className="p-10 text-center space-y-3 bg-[#ffffff]">
            <div className="text-[16px] font-semibold text-[#111110]">
              商城目录服务暂未就绪
            </div>
            <p className="text-[14px] text-[#615d59] m-0">
              请确认本地商城服务（:8001）已启动，随后点击下方按钮重新加载在售器材。
            </p>
            <div className="pt-1 flex items-center justify-center gap-2">
              <Button variant="primary" onClick={fetchCatalog}>
                重新加载目录
              </Button>
            </div>
          </SurfaceCard>
        ) : filteredProducts.length === 0 ? (
          <SurfaceCard className="p-10 text-center space-y-3 bg-[#ffffff]">
            <div className="text-[16px] font-semibold text-[#111110]">
              未找到与「{searchQuery}」匹配的器材
            </div>
            <p className="text-[14px] text-[#615d59] m-0">
              可清空筛选词查看全部 {allProducts.length} 款商品，或在右侧向在线客服描述您的配列与手感偏好。
            </p>
            <div className="pt-1 flex items-center justify-center gap-2">
              <Button
                variant="utility"
                onClick={() => {
                  setCategory("全部");
                  setSearchQuery("");
                }}
              >
                重置筛选条件
              </Button>
            </div>
          </SurfaceCard>
        ) : (
          <div className="space-y-5">
            {/* 主力现货旗舰通栏卡 */}
            {spotlightItem && (
              <SurfaceCard
                onClick={() => {
                  setOrderQty(1);
                  setActiveProduct(spotlightItem);
                }}
                className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center hover:border-[#bdb8b0] transition-colors cursor-pointer"
              >
                <div className="lg:col-span-6">
                  <ProductSchematic
                    productId={spotlightItem.id}
                    badgeTone={spotlightItem.badge_tone}
                    tall
                  />
                </div>

                <div className="lg:col-span-6 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <StatusPill tone={getPillTone(spotlightItem)}>
                          {spotlightItem.sale_mode_label}
                        </StatusPill>
                        <span className="text-[12px] text-[#615d59]">常驻主力 75% 套件</span>
                      </div>
                      <span className="kf-mono text-[12px] text-[#615d59]">
                        {spotlightItem.specs?.sku || "KF75-PRO-SLV"}
                      </span>
                    </div>

                    <h3 className="kf-heading-2 text-[#111110] m-0">{spotlightItem.name}</h3>
                    <p className="text-[14px] text-[#615d59] m-0 leading-relaxed">
                      {spotlightItem.description}
                    </p>
                  </div>

                  {/* 单层细线参数表，窄屏单列完整显示不截断，宽屏双列 */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5 pt-3 border-t border-[#e6e6e6] text-[12.5px]">
                    {Object.entries(spotlightItem.specs || {})
                      .filter(([k]) => k !== "sku")
                      .slice(0, 4)
                      .map(([k, v]) => (
                        <div key={k} className="min-w-0">
                          <div className="text-[#615d59] text-[11.5px]">
                            {SPEC_LABELS[k] || k}
                          </div>
                          <div className="text-[#111110] font-medium leading-snug mt-0.5">{v}</div>
                        </div>
                      ))}
                  </div>

                  <div className="pt-3 border-t border-[#e6e6e6] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[22px] font-bold text-[#111110] tabular-nums leading-none">
                        {formatCurrency(spotlightItem.price)}
                      </div>
                      <div className="mt-1 text-[12px] text-[#615d59] tabular-nums">
                        {getStockCaption(spotlightItem)}，顺丰全额保价
                      </div>
                    </div>

                    <Button
                      variant="primary"
                      size="md"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOrderQty(1);
                        setActiveProduct(spotlightItem);
                      }}
                    >
                      <span>查看规格与选购</span>
                    </Button>
                  </div>
                </div>
              </SurfaceCard>
            )}

            {/* 双列器材网格（无孤卡，无嵌套子卡片，无重复客服按钮堆砌） */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {gridItems.map((item) => {
                const isSoldOut = item.stock <= 0 || item.status === "sold_out";
                const specEntries = Object.entries(item.specs || {})
                  .filter(([k]) => k !== "sku")
                  .slice(0, 2);

                return (
                  <SurfaceCard
                    key={item.id}
                    onClick={() => {
                      setOrderQty(1);
                      setActiveProduct(item);
                    }}
                    className="p-5 flex flex-col justify-between gap-4 hover:border-[#bdb8b0] transition-colors cursor-pointer"
                  >
                    <div className="space-y-3.5">
                      <ProductSchematic productId={item.id} badgeTone={item.badge_tone} />

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <StatusPill tone={getPillTone(item)}>
                            {item.sale_mode_label}
                          </StatusPill>
                          <span className="text-[12px] text-[#615d59]">{item.category}</span>
                        </div>
                        <span className="kf-mono text-[11.5px] text-[#615d59]">
                          {item.specs?.sku || item.id}
                        </span>
                      </div>

                      <div>
                        <h3 className="kf-heading-3 text-[#111110] m-0">{item.name}</h3>
                        <p className="mt-1 text-[13px] text-[#615d59] m-0 leading-relaxed line-clamp-2">
                          {item.tagline}
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-[#efedea] space-y-1.5">
                        {specEntries.map(([k, v]) => (
                          <div
                            key={k}
                            className="flex items-baseline justify-between gap-4 text-[12px]"
                          >
                            <span className="text-[#615d59] shrink-0">
                              {SPEC_LABELS[k] || k}
                            </span>
                            <span className="text-[#31302e] font-medium text-right truncate">
                              {v}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#e6e6e6] flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[20px] font-bold text-[#111110] tabular-nums leading-none">
                          {formatCurrency(item.price)}
                        </div>
                        <div className="mt-1 text-[12px] text-[#615d59] tabular-nums">
                          {getStockCaption(item)}
                        </div>
                      </div>

                      <Button
                        variant={isSoldOut ? "utility" : "secondary"}
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOrderQty(1);
                          setActiveProduct(item);
                        }}
                      >
                        <span>{isSoldOut ? "查看参数" : "查看详情"}</span>
                      </Button>
                    </div>
                  </SurfaceCard>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 底部：购买与售后服务细则 */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="kf-heading-2 text-[#111110] m-0">发货、退换与质保细则</h2>
          <p className="text-[14px] text-[#615d59] m-0">
            客制化器材涉及金属表面处理与电路测试，下单前建议核对以下服务约定。
          </p>
        </div>

        <SurfaceCard className="divide-y divide-[#e6e6e6]">
          {SERVICE_NOTES.map((note) => (
            <div
              key={note.title}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 max-w-[66ch]">
                <div className="text-[14px] font-semibold text-[#111110]">{note.title}</div>
                <p className="text-[13px] text-[#615d59] m-0 leading-relaxed">{note.summary}</p>
              </div>
              <button
                type="button"
                onClick={() => askCopilot(note.question)}
                className="shrink-0 inline-flex items-center gap-1 text-[13px] font-medium text-[#0075de] hover:text-[#005bab] transition-colors cursor-pointer self-start sm:self-center"
              >
                <span>核对此细则</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </SurfaceCard>
      </section>

      {/* 商品完整技术参数与购买弹窗 */}
      {activeProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-modal-title"
          className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-4"
          onClick={() => setActiveProduct(null)}
        >
          <div
            className="w-full max-w-[620px] max-h-[90vh] overflow-y-auto bg-[#ffffff] rounded-[16px] p-6 space-y-5 kf-shadow-elevated kf-reveal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <StatusPill tone={getPillTone(activeProduct)}>
                    {activeProduct.sale_mode_label}
                  </StatusPill>
                  <span className="text-[12px] text-[#615d59]">{activeProduct.category}</span>
                  <span className="kf-mono text-[12px] text-[#615d59]">
                    {activeProduct.specs?.sku || activeProduct.id}
                  </span>
                </div>
                <h3 id="product-modal-title" className="kf-heading-2 text-[#111110] m-0 pt-1">
                  {activeProduct.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveProduct(null)}
                aria-label="关闭商品详情窗口"
                className="h-8 w-8 rounded-[6px] inline-flex items-center justify-center text-[#615d59] hover:bg-[#f6f5f4] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ProductSchematic
              productId={activeProduct.id}
              badgeTone={activeProduct.badge_tone}
              compact
            />

            <p className="text-[14px] text-[#31302e] leading-relaxed m-0">
              {activeProduct.description}
            </p>

            <div className="bg-[#f6f5f4] rounded-[10px] p-4 space-y-2.5">
              <div className="flex items-center justify-between pb-1.5 border-b border-[#e6e6e6]">
                <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#111110]">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>工程规格清单</span>
                </span>
                <span className="kf-mono text-[11px] text-[#615d59]">
                  目录编号 {activeProduct.id}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 pt-1">
                {Object.entries(activeProduct.specs || {})
                  .filter(([k]) => k !== "sku")
                  .map(([k, v]) => (
                    <div key={k} className="text-[13px]">
                      <div className="text-[#615d59] text-[12px]">{SPEC_LABELS[k] || k}</div>
                      <div className="text-[#111110] font-medium">{v}</div>
                    </div>
                  ))}
              </div>
            </div>

            <div className="pt-3 border-t border-[#e6e6e6] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div>
                  <div className="text-[22px] font-bold text-[#111110] tabular-nums">
                    {formatCurrency(
                      activeProduct.price * (activeProduct.stock > 0 ? orderQty : 1)
                    )}
                  </div>
                  <div className="text-[12px] text-[#615d59] tabular-nums">
                    {activeProduct.stock > 0
                      ? `单价 ${formatCurrency(activeProduct.price)}，余量 ${activeProduct.stock} 件`
                      : "当前批次已售罄，暂不支持直接下单"}
                  </div>
                </div>

                {activeProduct.stock > 0 && (
                  <div className="inline-flex items-center border border-[#e6e6e6] rounded-[8px] bg-[#f6f5f4]">
                    <button
                      type="button"
                      aria-label="减少购买数量"
                      onClick={() => setOrderQty((q) => Math.max(1, q - 1))}
                      className="px-2.5 py-1 text-[14px] font-semibold text-[#111110] cursor-pointer"
                    >
                      −
                    </button>
                    <span className="px-2.5 text-[14px] font-medium tabular-nums">
                      {orderQty}
                    </span>
                    <button
                      type="button"
                      aria-label="增加购买数量"
                      onClick={() => setOrderQty((q) => Math.min(activeProduct.stock, q + 1))}
                      className="px-2.5 py-1 text-[14px] font-semibold text-[#111110] cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="utility"
                  onClick={() => {
                    const p = activeProduct;
                    setActiveProduct(null);
                    if (p.stock <= 0) {
                      askCopilot(
                        `${p.name}（${p.id}）现在还有库存吗？如果暂时缺货，有哪些现货铝壳套件可以替代？`
                      );
                    } else {
                      askCopilot(
                        `帮我核实一下 ${p.name}（${p.id}）的详细规格、实时库存以及退换货注意事项。`
                      );
                    }
                  }}
                >
                  <MessageSquarePlus className="h-3.5 w-3.5 text-[#0075de]" />
                  <span>{activeProduct.stock <= 0 ? "咨询替代现货" : "向客服核实"}</span>
                </Button>
                <Button
                  variant="primary"
                  disabled={submittingOrder || activeProduct.stock < 1}
                  onClick={() => handleQuickOrder(activeProduct)}
                >
                  <PackageCheck className="h-4 w-4" />
                  <span>
                    {activeProduct.stock < 1
                      ? "暂时售罄"
                      : submittingOrder
                      ? "提交中…"
                      : "立即下单"}
                  </span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
