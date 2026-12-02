import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  Headphones,
  Menu,
  MessageSquareText,
  Package,
  RotateCcw,
  ShoppingBag,
  UserCheck,
  X,
} from "lucide-react";
import { useWorkspace, type PortalView } from "@/context/WorkspaceContext";
import { api } from "@/lib/api";

export function TopNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    personas,
    buyerPersona,
    setBuyerPersonaId,
    portal,
    setPortal,
    copilotOpen,
    setCopilotOpen,
    openHandoffCount,
    pushToast,
  } = useWorkspace();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const buyerOptions = personas.filter((p) => p.role === "user");

  const switchPortal = (target: PortalView) => {
    setPortal(target);
    setMobileMenuOpen(false);
    if (target === "storefront" && !location.pathname.startsWith("/me") && location.pathname !== "/") {
      navigate("/");
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      const res = await api.resetDemoData();
      pushToast("订单与库存已重置", res.message);
      window.dispatchEvent(new CustomEvent("kf-data-reset"));
    } catch (err) {
      pushToast("重置未成功", err instanceof Error ? err.message : "请检查商城服务状态");
    } finally {
      setResetting(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 h-[57px] w-full bg-[#ffffff] border-b border-[#e6e6e6]">
      <div className="max-w-[1440px] w-full mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-2">
        {/* 左侧品牌标识 + 商城内页导航 */}
        <div className="flex items-center gap-3 min-w-0 shrink">
          <button
            type="button"
            onClick={() => {
              setPortal("storefront");
              navigate("/");
            }}
            className="flex items-center gap-2 text-left cursor-pointer shrink-0 group"
          >
            <span className="h-7 w-7 rounded-[6px] bg-[#111110] text-[#ffffff] inline-flex items-center justify-center kf-mono text-[12px] font-bold tracking-tight">
              KF
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[16px] font-bold tracking-[-0.02em] text-[#111110]">
                KeyForge
              </span>
              <span className="hidden xl:inline text-[13px] font-medium text-[#615d59]">
                键造局
              </span>
            </div>
          </button>

          {portal === "storefront" && (
            <nav aria-label="商城主导航" className="hidden md:flex items-center gap-0.5 shrink-0 pl-1">
              <Link
                to="/"
                className={`px-2.5 py-1.5 rounded-[6px] text-[13px] font-medium whitespace-nowrap transition-colors ${
                  location.pathname === "/"
                    ? "bg-[#f6f5f4] text-[#111110]"
                    : "text-[#615d59] hover:text-[#111110] hover:bg-[#f6f5f4]"
                }`}
              >
                在售器材
              </Link>
              <Link
                to="/me"
                className={`px-2.5 py-1.5 rounded-[6px] text-[13px] font-medium whitespace-nowrap transition-colors ${
                  location.pathname.startsWith("/me")
                    ? "bg-[#f6f5f4] text-[#111110]"
                    : "text-[#615d59] hover:text-[#111110] hover:bg-[#f6f5f4]"
                }`}
              >
                我的订单
              </Link>
            </nav>
          )}
        </div>

        {/* 中部：业务视图切换器 */}
        <div
          role="tablist"
          aria-label="业务工作台切换"
          className="hidden lg:inline-flex items-center bg-[#f6f5f4] border border-[#e6e6e6] rounded-[8px] p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={portal === "storefront"}
            onClick={() => switchPortal("storefront")}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] text-[13px] font-medium transition-colors cursor-pointer ${
              portal === "storefront"
                ? "bg-[#ffffff] text-[#111110] border border-[#e6e6e6]"
                : "text-[#615d59] hover:text-[#111110]"
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>官方商城</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={portal === "staff"}
            onClick={() => switchPortal("staff")}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] text-[13px] font-medium transition-colors cursor-pointer ${
              portal === "staff"
                ? "bg-[#ffffff] text-[#111110] border border-[#e6e6e6]"
                : "text-[#615d59] hover:text-[#111110]"
            }`}
          >
            <Headphones className="h-3.5 w-3.5" />
            <span>客服工作台</span>
            {openHandoffCount > 0 && (
              <span className="ml-0.5 rounded-full bg-[#dd5b00] text-[#ffffff] px-1.5 py-0 text-[11px] font-semibold tabular-nums">
                {openHandoffCount}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={portal === "admin"}
            onClick={() => switchPortal("admin")}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] text-[13px] font-medium transition-colors cursor-pointer ${
              portal === "admin"
                ? "bg-[#ffffff] text-[#111110] border border-[#e6e6e6]"
                : "text-[#615d59] hover:text-[#111110]"
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>AI 运营后台</span>
          </button>
        </div>

        {/* 右侧：买家账号切换 + 在线客服 */}
        <div className="hidden md:flex items-center gap-1.5 shrink-0">
          {portal === "storefront" && buyerOptions.length > 0 && (
            <div className="inline-flex items-center gap-1.5 bg-[#f6f5f4] border border-[#e6e6e6] rounded-[8px] px-2.5 py-1">
              <UserCheck className="h-3.5 w-3.5 text-[#615d59] shrink-0" />
              <select
                aria-label="切换买家账号"
                value={buyerPersona?.id || ""}
                onChange={(e) => setBuyerPersonaId(e.target.value)}
                className="bg-transparent text-[13px] font-medium text-[#111110] max-w-[132px] focus:outline-none cursor-pointer"
              >
                {buyerOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name.split(" · ")[0]}（{p.id === "user_lin" ? "3 笔订单" : "团购排产"}）
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={handleResetDemo}
            disabled={resetting}
            title="恢复默认商品库存与订单数据"
            aria-label="恢复默认商品库存与订单数据"
            className="inline-flex items-center gap-1 rounded-[8px] bg-[#ffffff] hover:bg-[#f6f5f4] border border-[#e6e6e6] px-2.5 py-1.5 text-[13px] font-medium text-[#31302e] whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className={`h-3.5 w-3.5 ${resetting ? "animate-spin" : ""}`} />
            <span className="hidden 2xl:inline">重置数据</span>
          </button>

          {portal === "storefront" && (
            <button
              type="button"
              onClick={() => setCopilotOpen(!copilotOpen)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                copilotOpen
                  ? "bg-[#f6f5f4] text-[#111110] border border-[#e6e6e6]"
                  : "bg-[#0075de] hover:bg-[#0064bf] text-[#ffffff]"
              }`}
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              <span>{copilotOpen ? "收起客服" : "在线客服"}</span>
            </button>
          )}
        </div>

        {/* 移动端菜单按钮 */}
        <div className="flex items-center gap-2 lg:hidden">
          {portal === "storefront" && (
            <button
              type="button"
              onClick={() => setCopilotOpen(!copilotOpen)}
              className="inline-flex items-center gap-1 rounded-full bg-[#0075de] text-[#ffffff] px-3 py-1.5 text-[13px] font-medium cursor-pointer"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              <span>客服</span>
            </button>
          )}
          <button
            type="button"
            aria-label="打开导航菜单"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="h-9 w-9 rounded-[8px] border border-[#e6e6e6] inline-flex items-center justify-center text-[#111110] bg-[#ffffff] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* 移动端折叠抽屉 */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-[#ffffff] border-b border-[#e6e6e6] px-4 py-3 space-y-3 kf-shadow-soft">
          <div className="grid grid-cols-1 gap-1.5">
            <button
              type="button"
              onClick={() => switchPortal("storefront")}
              className={`flex items-center justify-between px-3 py-2 rounded-[8px] text-[14px] font-medium ${
                portal === "storefront" ? "bg-[#f6f5f4] text-[#111110]" : "text-[#615d59]"
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <ShoppingBag className="h-4 w-4" /> 官方商城
              </span>
            </button>
            <button
              type="button"
              onClick={() => switchPortal("staff")}
              className={`flex items-center justify-between px-3 py-2 rounded-[8px] text-[14px] font-medium ${
                portal === "staff" ? "bg-[#f6f5f4] text-[#111110]" : "text-[#615d59]"
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Headphones className="h-4 w-4" /> 客服工作台
              </span>
              {openHandoffCount > 0 && (
                <span className="rounded-full bg-[#dd5b00] text-white px-2 py-0.5 text-[11px]">
                  {openHandoffCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => switchPortal("admin")}
              className={`flex items-center justify-between px-3 py-2 rounded-[8px] text-[14px] font-medium ${
                portal === "admin" ? "bg-[#f6f5f4] text-[#111110]" : "text-[#615d59]"
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Activity className="h-4 w-4" /> AI 运营后台
              </span>
            </button>
          </div>

          {portal === "storefront" && (
            <div className="pt-2 border-t border-[#e6e6e6] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link
                  to="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-1.5 rounded-[6px] bg-[#f6f5f4] text-[13px] font-medium text-[#111110]"
                >
                  在售器材
                </Link>
                <Link
                  to="/me"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[6px] bg-[#f6f5f4] text-[13px] font-medium text-[#111110]"
                >
                  <Package className="h-3.5 w-3.5" /> 我的订单
                </Link>
              </div>
              {buyerOptions.length > 0 && (
                <select
                  aria-label="移动端切换买家账号"
                  value={buyerPersona?.id || ""}
                  onChange={(e) => {
                    setBuyerPersonaId(e.target.value);
                    setMobileMenuOpen(false);
                  }}
                  className="rounded-[6px] border border-[#e6e6e6] bg-[#f6f5f4] px-2.5 py-1.5 text-[13px] text-[#111110]"
                >
                  {buyerOptions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name.split(" · ")[0]}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
