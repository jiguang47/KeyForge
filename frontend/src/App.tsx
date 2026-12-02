import React, { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { WorkspaceProvider, useWorkspace } from "@/context/WorkspaceContext";
import { TopNav } from "@/components/TopNav";
import { CopilotDrawer } from "@/components/CopilotDrawer";
import { StorefrontPage } from "@/pages/StorefrontPage";
import { OrderActionPage, OrdersListPage } from "@/pages/OrdersHubPage";
import { StaffWorkbenchPage } from "@/pages/StaffWorkbenchPage";
import { AiOpsStudioPage } from "@/pages/AiOpsStudioPage";

function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname, search]);
  return null;
}

function WorkspaceShell() {
  const { portal, toasts } = useWorkspace();

  return (
    <div className="min-h-screen w-full overflow-x-clip flex flex-col bg-[#f6f5f4] text-[#111110]">
      <ScrollToTop />
      <TopNav />

      {portal === "staff" ? (
        <main className="flex-1">
          <StaffWorkbenchPage />
        </main>
      ) : portal === "admin" ? (
        <main className="flex-1">
          <AiOpsStudioPage />
        </main>
      ) : (
        <div className="flex-1 flex items-start max-w-[1440px] w-full mx-auto">
          <main className="flex-1 min-w-0">
            <Routes>
              <Route path="/" element={<StorefrontPage />} />
              <Route path="/me" element={<OrdersListPage />} />
              <Route path="/me/orders/:orderId" element={<OrderActionPage mode="detail" />} />
              <Route
                path="/me/orders/:orderId/cancel"
                element={<OrderActionPage mode="cancel" />}
              />
              <Route
                path="/me/orders/:orderId/address"
                element={<OrderActionPage mode="address" />}
              />
              <Route
                path="/me/orders/:orderId/after-sale"
                element={<OrderActionPage mode="after-sale" />}
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <CopilotDrawer />
        </div>
      )}

      {/* 简洁克制的品牌页脚 */}
      <footer className="border-t border-[#e6e6e6] bg-[#f6f5f4] py-6 px-4 sm:px-6 text-[12px] text-[#615d59]">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>KeyForge 键造局官方商城 — 精密铝制键盘套件与桌搭外设</div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>深圳仓顺丰全额保价</span>
            <span>未组装未上锡 7 天无理由退货</span>
            <span>全系支持 QMK / VIA</span>
          </div>
        </div>
      </footer>

      {/* 轻量通知 Toast */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-5 left-5 z-50 flex flex-col gap-2 max-w-[360px]"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className="bg-[#ffffff] rounded-[12px] px-4 py-3 kf-shadow-elevated kf-reveal"
            >
              <div className="text-[13px] font-semibold text-[#111110]">{t.title}</div>
              {t.detail && <div className="mt-0.5 text-[12px] text-[#615d59]">{t.detail}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface ErrorBoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("界面渲染异常:", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[#f6f5f4] text-[#111110] flex items-center justify-center p-6">
          <div className="max-w-[460px] w-full bg-[#ffffff] border border-[#e6e6e6] rounded-[12px] p-6 space-y-4">
            <div className="space-y-1">
              <h1 className="kf-heading-3 text-[#111110] m-0">当前视图渲染遇到异常</h1>
              <p className="text-[13px] text-[#615d59] m-0 leading-relaxed">
                {this.state.error.message || "页面状态暂时不一致，可点击下方按钮恢复。"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-full bg-[#0075de] hover:bg-[#0064bf] text-[#ffffff] px-4 py-2 text-[13px] font-medium cursor-pointer"
              >
                刷新当前页面
              </button>
              <button
                type="button"
                onClick={() => {
                  window.location.href = "/";
                }}
                className="rounded-[8px] bg-[#ffffff] hover:bg-[#f6f5f4] border border-[#e6e6e6] text-[#111110] px-3.5 py-2 text-[13px] font-medium cursor-pointer"
              >
                返回官方商城
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <WorkspaceProvider>
          <WorkspaceShell />
        </WorkspaceProvider>
      </BrowserRouter>
    </AppErrorBoundary>
  );
}
