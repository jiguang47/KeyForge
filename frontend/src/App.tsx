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

export default function App() {
  return (
    <BrowserRouter>
      <WorkspaceProvider>
        <WorkspaceShell />
      </WorkspaceProvider>
    </BrowserRouter>
  );
}
