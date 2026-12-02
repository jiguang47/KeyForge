import React, { useState } from "react";
import { ArrowUpRight } from "lucide-react";

const TONE_ACCENTS: Record<string, { fill: string; dot: string }> = {
  sky: { fill: "#0075de", dot: "#62aef0" },
  orange: { fill: "#dd5b00", dot: "#dd5b00" },
  green: { fill: "#1aae39", dot: "#1aae39" },
  teal: { fill: "#2a9d99", dot: "#2a9d99" },
  purple: { fill: "#6b4fbb", dot: "#d6b6f6" },
  pink: { fill: "#d9489b", dot: "#ff64c8" },
};

const SCHEMATIC_META: Record<string, { code: string; specTag: string; note: string }> = {
  PRODUCT_001: { code: "KF75-PRO", specTag: "75% 配列 / 81 键带旋钮", note: "阳极银  约 2.15kg" },
  PRODUCT_002: { code: "KF65-STD", specTag: "65% 配列 / 67 键无 F 区", note: "电泳冷白  红铜配重" },
  PRODUCT_003: { code: "KF80-FND", specTag: "80% TKL / 87 键标准配列", note: "阳极墨玉绿  黄铜铭牌" },
  PRODUCT_009: { code: "KF98-WS", specTag: "98% 配列 / 含数字小键盘", note: "深空灰  10000mAh" },
  PRODUCT_010: { code: "KF60-PC", specTag: "60% HHKB / 左右对称收角", note: "拜耳 PC 雾透喷砂" },
  PRODUCT_004: { code: "SW-SKY45", specTag: "五脚线性轴 / 45g 触发", note: "2.0mm 触发 / 3.5mm 总程" },
  PRODUCT_005: { code: "SW-MOON55", specTag: "提前大段落轴 / 55g 峰值", note: "1.9mm 触发 / 3.4mm 总程" },
  PRODUCT_011: { code: "SW-MUTE42", specTag: "静音线性轴 / 42g 轻压力", note: "硅胶缓冲  低于 35dB" },
  PRODUCT_012: { code: "SW-OBS62", specTag: "重压力线性轴 / 62g 触底", note: "PA66 全黑尼龙  4.0mm" },
  PRODUCT_006: { code: "KC-MANU", specTag: "原厂高度 / 148 键 PBT", note: "1.6mm 五面热升华" },
  PRODUCT_013: { code: "KC-TERM", specTag: "原厂高度 / 152 键 ABS", note: "1.5mm 二色注塑" },
  PRODUCT_014: { code: "KC-9009", specTag: "原厂高度 / 145 键 PBT", note: "复古灰白配粉绿增补" },
  PRODUCT_015: { code: "KC-BOTA", specTag: "原厂高度 / 142 键 PBT", note: "灰绿冷白五面热升华" },
  PRODUCT_007: { code: "AC-AERO", specTag: "GX16 五芯航插螺旋线", note: "24AWG 镀银铜芯" },
  PRODUCT_008: { code: "AC-STAB", specTag: "PCB 螺丝卫星轴套装", note: "6.25U 与 7U 附润脂" },
  PRODUCT_016: { code: "AC-REST", specTag: "北美黑胡桃木实木手托", note: "326mm / 7° 倾角" },
  PRODUCT_017: { code: "AC-PAD", specTag: "900×400×4mm 橡胶桌垫", note: "防泼水微乱纹布面" },
};

interface KitPalette {
  shell: string;
  shellStroke: string;
  plate: string;
  alpha: string;
  alphaText: string;
  mod: string;
  accent: string;
  weightBar?: string;
  frosted?: boolean;
}

const KIT_PALETTES: Record<string, KitPalette> = {
  PRODUCT_001: {
    shell: "#dfe2e7",
    shellStroke: "#9ea4b0",
    plate: "#c9cdd4",
    alpha: "#fbfaf8",
    alphaText: "#31302e",
    mod: "#e7e5e0",
    accent: "#0075de",
  },
  PRODUCT_002: {
    shell: "#fcfbf9",
    shellStroke: "#cfc9be",
    plate: "#efeae2",
    alpha: "#ffffff",
    alphaText: "#31302e",
    mod: "#f1ede6",
    accent: "#dd5b00",
    weightBar: "#b86b43",
  },
  PRODUCT_003: {
    shell: "#203b34",
    shellStroke: "#132621",
    plate: "#162b26",
    alpha: "#f4f2ec",
    alphaText: "#203b34",
    mod: "#2e5249",
    accent: "#c89d4c",
    weightBar: "#c89d4c",
  },
  PRODUCT_009: {
    shell: "#3c4048",
    shellStroke: "#23262c",
    plate: "#2b2e35",
    alpha: "#f3f2ef",
    alphaText: "#23262c",
    mod: "#626773",
    accent: "#2a9d99",
  },
  PRODUCT_010: {
    shell: "#eef2f7",
    shellStroke: "#b8c2cf",
    plate: "#dce3ec",
    alpha: "#fafbfc",
    alphaText: "#475569",
    mod: "#dfe6f0",
    accent: "#6b4fbb",
    weightBar: "#c9a45c",
    frosted: true,
  },
};

interface SwitchPalette {
  topHousing: string;
  bottomHousing: string;
  housingStroke: string;
  stem: string;
  curveMode: "linear45" | "tactile55" | "silent42" | "heavy62";
  forceLabel: string;
  travelLabel: string;
}

const SWITCH_PALETTES: Record<string, SwitchPalette> = {
  PRODUCT_004: {
    topHousing: "#f8f6f1",
    bottomHousing: "#e7e3da",
    housingStroke: "#31302e",
    stem: "#2a9d99",
    curveMode: "linear45",
    forceLabel: "ACT 45gf",
    travelLabel: "3.5mm P3",
  },
  PRODUCT_005: {
    topHousing: "#f4f1f8",
    bottomHousing: "#e3ddf0",
    housingStroke: "#31302e",
    stem: "#7c52cc",
    curveMode: "tactile55",
    forceLabel: "PEAK 55gf",
    travelLabel: "3.4mm BUMP",
  },
  PRODUCT_011: {
    topHousing: "#eaf4fc",
    bottomHousing: "#d5e8f7",
    housingStroke: "#2b547e",
    stem: "#0075de",
    curveMode: "silent42",
    forceLabel: "42gf <35dB",
    travelLabel: "SILENT RAIL",
  },
  PRODUCT_012: {
    topHousing: "#262624",
    bottomHousing: "#171716",
    housingStroke: "#111110",
    stem: "#dd5b00",
    curveMode: "heavy62",
    forceLabel: "BTM 62gf",
    travelLabel: "4.0mm PA66",
  },
};

interface KeycapPalette {
  alphaFill: string;
  alphaLegend: string;
  modFill: string;
  modLegend: string;
  escFill: string;
  escLegend: string;
  enterFill: string;
  enterLegend: string;
  escText: string;
  alphaText: string;
  enterText: string;
  swatches: [string, string, string];
  subNote: string;
}

const KEYCAP_PALETTES: Record<string, KeycapPalette> = {
  PRODUCT_006: {
    alphaFill: "#faf8f4",
    alphaLegend: "#1f1e1d",
    modFill: "#eae6de",
    modLegend: "#31302e",
    escFill: "#2a9d99",
    escLegend: "#ffffff",
    enterFill: "#dd5b00",
    enterLegend: "#ffffff",
    escText: "ESC",
    alphaText: "A",
    enterText: "RETURN",
    swatches: ["#faf8f4", "#2a9d99", "#dd5b00"],
    subNote: "1.6mm PBT / 7U + Split",
  },
  PRODUCT_013: {
    alphaFill: "#1e2022",
    alphaLegend: "#23c552",
    modFill: "#141618",
    modLegend: "#23c552",
    escFill: "#23c552",
    escLegend: "#111110",
    enterFill: "#141618",
    enterLegend: "#23c552",
    escText: ">_",
    alphaText: "VIM",
    enterText: "EXEC",
    swatches: ["#1e2022", "#141618", "#23c552"],
    subNote: "1.5mm ABS Double-Shot",
  },
  PRODUCT_014: {
    alphaFill: "#f3f0e8",
    alphaLegend: "#2b2927",
    modFill: "#d6d0c4",
    modLegend: "#2b2927",
    escFill: "#7fa08c",
    escLegend: "#ffffff",
    enterFill: "#d88b7c",
    enterLegend: "#ffffff",
    escText: "ESC",
    alphaText: "90",
    enterText: "ENTER",
    swatches: ["#f3f0e8", "#d6d0c4", "#d88b7c"],
    subNote: "Classic 9009 / 145 Keys",
  },
  PRODUCT_015: {
    alphaFill: "#f6f9f7",
    alphaLegend: "#23423b",
    modFill: "#45736a",
    modLegend: "#f6f9f7",
    escFill: "#203b34",
    escLegend: "#cbe3dc",
    enterFill: "#45736a",
    enterLegend: "#ffffff",
    escText: "LEAF",
    alphaText: "Q",
    enterText: "SHIFT",
    swatches: ["#f6f9f7", "#45736a", "#203b34"],
    subNote: "Botanical Dye-Sub / 142K",
  },
};

function renderKeyboardKitSvg(productId: string) {
  const pal = KIT_PALETTES[productId] || KIT_PALETTES.PRODUCT_001;

  // 98% WorkStation 含右侧独立数字区
  if (productId === "PRODUCT_009") {
    return (
      <svg viewBox="0 0 264 106" className="w-full h-full max-h-[146px]" aria-hidden="true">
        <rect
          x="8"
          y="10"
          width="248"
          height="86"
          rx="7"
          fill={pal.shell}
          stroke={pal.shellStroke}
          strokeWidth="1.5"
        />
        <rect x="14" y="16" width="236" height="74" rx="4" fill={pal.plate} />
        {/* 主键区 13 列 x 5 行 */}
        {Array.from({ length: 5 }).map((_, r) =>
          Array.from({ length: 13 }).map((__, c) => {
            if (r === 4 && c >= 3 && c <= 7) {
              if (c === 3) {
                return (
                  <rect
                    key="sp98"
                    x={18 + c * 13.2}
                    y={20 + r * 13.6}
                    width={13.2 * 5 - 2.2}
                    height="11"
                    rx="1.8"
                    fill={pal.alpha}
                  />
                );
              }
              return null;
            }
            const isEsc = r === 0 && c === 0;
            const isMod = r === 0 || c === 0 || c === 12 || r === 4;
            return (
              <rect
                key={`m-${r}-${c}`}
                x={18 + c * 13.2}
                y={20 + r * 13.6}
                width="11"
                height="11"
                rx="1.8"
                fill={isEsc ? pal.accent : isMod ? pal.mod : pal.alpha}
              />
            );
          })
        )}
        {/* 右侧独立 4 列数字小键盘 */}
        {Array.from({ length: 5 }).map((_, r) =>
          Array.from({ length: 4 }).map((__, c) => {
            if (c === 3 && r === 3) {
              return (
                <rect
                  key="num-enter"
                  x={195 + c * 12.6}
                  y={20 + r * 13.6}
                  width="10.6"
                  height="24.6"
                  rx="1.8"
                  fill={pal.accent}
                />
              );
            }
            if (c === 3 && r === 4) return null;
            return (
              <rect
                key={`n-${r}-${c}`}
                x={195 + c * 12.6}
                y={20 + r * 13.6}
                width="10.6"
                height="11"
                rx="1.8"
                fill={r === 0 ? pal.mod : pal.alpha}
              />
            );
          })
        )}
      </svg>
    );
  }

  // 60% HHKB 雾透聚碳酸酯对称缺角配列
  if (productId === "PRODUCT_010") {
    return (
      <svg viewBox="0 0 250 106" className="w-full h-full max-h-[144px]" aria-hidden="true">
        <rect
          x="24"
          y="14"
          width="202"
          height="78"
          rx="8"
          fill={pal.shell}
          stroke={pal.shellStroke}
          strokeWidth="1.5"
        />
        {/* 内部透视黄铜配重虚线轮廓 */}
        <rect
          x="66"
          y="78"
          width="118"
          height="7"
          rx="2"
          fill={pal.weightBar}
          opacity="0.55"
        />
        <rect x="31" y="20" width="188" height="62" rx="4" fill={pal.plate} opacity="0.7" />
        {Array.from({ length: 4 }).map((_, r) =>
          Array.from({ length: 13 }).map((__, c) => {
            // HHKB 底层左右缺角（Blockers）
            if (r === 3 && (c === 0 || c === 1 || c === 11 || c === 12)) {
              return null;
            }
            if (r === 3 && c >= 3 && c <= 8) {
              if (c === 3) {
                return (
                  <rect
                    key="sp60"
                    x={35 + c * 13.9}
                    y={24 + r * 14.2}
                    width={13.9 * 6 - 2.4}
                    height="11.6"
                    rx="2"
                    fill={pal.alpha}
                    stroke="#cbd5e1"
                    strokeWidth="0.8"
                  />
                );
              }
              return null;
            }
            const isEsc = r === 0 && c === 0;
            const isEnter = r === 2 && c === 11;
            if (r === 2 && c === 12) return null;
            const isMod = c === 0 || c === 12 || r === 3;
            return (
              <rect
                key={`hhkb-${r}-${c}`}
                x={35 + c * 13.9}
                y={24 + r * 14.2}
                width={isEnter ? 25.4 : 11.5}
                height="11.6"
                rx="2"
                fill={isEsc || isEnter ? pal.accent : isMod ? pal.mod : pal.alpha}
                stroke={isEsc || isEnter ? pal.accent : "#cbd5e1"}
                strokeWidth="0.8"
              />
            );
          })
        )}
      </svg>
    );
  }

  // 80% TKL 墨玉绿带独立 F 区与九宫格方向区
  if (productId === "PRODUCT_003") {
    return (
      <svg viewBox="0 0 260 106" className="w-full h-full max-h-[144px]" aria-hidden="true">
        <rect
          x="10"
          y="8"
          width="240"
          height="90"
          rx="7"
          fill={pal.shell}
          stroke={pal.shellStroke}
          strokeWidth="1.5"
        />
        {/* 顶部黄铜装饰条 */}
        <rect x="200" y="13" width="38" height="4" rx="1.5" fill={pal.accent} />
        <rect x="16" y="20" width="228" height="72" rx="4" fill={pal.plate} />
        {/* 主键区 13 列 x 5 行 */}
        {Array.from({ length: 5 }).map((_, r) =>
          Array.from({ length: 13 }).map((__, c) => {
            // WKL 大门牙留空
            if (r === 4 && (c === 1 || c === 10)) return null;
            if (r === 4 && c >= 3 && c <= 8) {
              if (c === 3) {
                return (
                  <rect
                    key="sp80"
                    x={20 + c * 13.2}
                    y={23 + r * 13.6}
                    width={13.2 * 6 - 2.2}
                    height="11"
                    rx="1.8"
                    fill={pal.alpha}
                  />
                );
              }
              return null;
            }
            const isEsc = r === 0 && c === 0;
            const isEnter = r === 2 && c === 11;
            if (r === 2 && c === 12) return null;
            const isMod = r === 0 || c === 0 || c === 12 || r === 4;
            return (
              <rect
                key={`tkl-${r}-${c}`}
                x={20 + c * 13.2}
                y={23 + r * 13.6}
                width={isEnter ? 24.2 : 11}
                height="11"
                rx="1.8"
                fill={isEsc || isEnter ? pal.accent : isMod ? pal.mod : pal.alpha}
              />
            );
          })
        )}
        {/* 右侧九宫格 + 倒 T 方向键 */}
        {[0, 1, 2].map((c) =>
          [0, 1].map((r) => (
            <rect
              key={`nav-${r}-${c}`}
              x={198 + c * 13.2}
              y={23 + (r + 1) * 13.6}
              width="11"
              height="11"
              rx="1.8"
              fill={pal.mod}
            />
          ))
        )}
        <rect x={198 + 13.2} y={23 + 3 * 13.6} width="11" height="11" rx="1.8" fill={pal.accent} />
        {[0, 1, 2].map((c) => (
          <rect
            key={`arr-${c}`}
            x={198 + c * 13.2}
            y={23 + 4 * 13.6}
            width="11"
            height="11"
            rx="1.8"
            fill={pal.accent}
          />
        ))}
      </svg>
    );
  }

  // 75% (PRODUCT_001) 与 65% (PRODUCT_002)
  const is65 = productId === "PRODUCT_002";
  const cols = is65 ? 13 : 14;
  const rows = is65 ? 4 : 5;
  const startX = is65 ? 29 : 23;
  const startY = is65 ? 22 : 17;

  return (
    <svg viewBox="0 0 248 106" className="w-full h-full max-h-[146px]" aria-hidden="true">
      <rect
        x="14"
        y={is65 ? "13" : "8"}
        width="220"
        height={is65 ? "80" : "90"}
        rx="8"
        fill={pal.shell}
        stroke={pal.shellStroke}
        strokeWidth="1.5"
      />
      {/* 65% Studio 底部红铜配重露边细节 */}
      {pal.weightBar && (
        <rect x="84" y="88" width="80" height="4" rx="1.5" fill={pal.weightBar} />
      )}
      <rect
        x="20"
        y={is65 ? "18" : "13"}
        width="208"
        height={is65 ? "68" : "80"}
        rx="5"
        fill={pal.plate}
      />
      {Array.from({ length: rows }).map((_, r) =>
        Array.from({ length: cols }).map((__, c) => {
          if (!is65 && r === 0 && c === cols - 1) {
            return (
              <g key="knob">
                <circle
                  cx={startX + c * 14.2 + 5.8}
                  cy={startY + r * 14.5 + 5.8}
                  r="6.2"
                  fill="#111110"
                />
                <circle
                  cx={startX + c * 14.2 + 5.8}
                  cy={startY + r * 14.5 + 5.8}
                  r="2.3"
                  fill="#ffffff"
                />
              </g>
            );
          }
          // 65% 方向键左侧门牙留空
          if (is65 && r === rows - 1 && c === 9) {
            return null;
          }
          if (r === rows - 1 && c >= 4 && c <= 8) {
            if (c === 4) {
              return (
                <rect
                  key="spacebar"
                  x={startX + c * 14.2}
                  y={startY + r * 14.5}
                  width={14.2 * 5 - 2.6}
                  height="11.6"
                  rx="2.2"
                  fill={pal.alpha}
                />
              );
            }
            return null;
          }
          const isEsc = r === 0 && c === 0;
          const isEnter = r === (is65 ? 1 : 2) && c === cols - 2;
          if (r === (is65 ? 1 : 2) && c === cols - 1) return null;
          const isMod = (!is65 && r === 0) || c === 0 || c >= cols - 2 || r === rows - 1;
          const keyW = isEnter ? 25.8 : 11.6;
          const highlighted = isEsc || isEnter;
          return (
            <rect
              key={`${r}-${c}`}
              x={startX + c * 14.2}
              y={startY + r * 14.5}
              width={keyW}
              height="11.6"
              rx="2.2"
              fill={highlighted ? pal.accent : isMod ? pal.mod : pal.alpha}
            />
          );
        })
      )}
    </svg>
  );
}

function renderSwitchSvg(productId: string) {
  const sw = SWITCH_PALETTES[productId] || SWITCH_PALETTES.PRODUCT_004;
  const isSilent = sw.curveMode === "silent42";
  const isDarkHousing = productId === "PRODUCT_012";

  return (
    <svg viewBox="0 0 250 94" className="w-full h-full max-h-[122px]" aria-hidden="true">
      {/* 轴心与上下壳体剖面 */}
      <rect
        x="28"
        y="12"
        width="28"
        height="15"
        rx="2.5"
        fill={sw.stem}
      />
      {isSilent && (
        <>
          <rect x="24" y="15" width="3.5" height="9" rx="1" fill="#62aef0" />
          <rect x="56.5" y="15" width="3.5" height="9" rx="1" fill="#62aef0" />
        </>
      )}
      <line x1="42" y1="15.5" x2="42" y2="23.5" stroke="#ffffff" strokeWidth="2" />
      <line x1="38" y1="19.5" x2="46" y2="19.5" stroke="#ffffff" strokeWidth="2" />

      {/* 上盖梯形轮廓 */}
      <path
        d="M 20 27 L 64 27 L 68 48 L 16 48 Z"
        fill={sw.topHousing}
        stroke={sw.housingStroke}
        strokeWidth="1.4"
      />
      {/* 下盖底座 */}
      <rect
        x="18"
        y="48"
        width="48"
        height="26"
        rx="3"
        fill={sw.bottomHousing}
        stroke={sw.housingStroke}
        strokeWidth="1.4"
      />
      {/* 内部弹簧折线 */}
      <path
        d="M 33 52 L 51 56 L 33 61 L 51 66 L 33 70"
        fill="none"
        stroke={isDarkHousing ? "#d6b265" : "#8c867e"}
        strokeWidth="1.3"
      />
      {/* 五脚支撑与金属端子 */}
      <line x1="31" y1="74" x2="31" y2="83" stroke="#615d59" strokeWidth="1.8" />
      <line x1="42" y1="74" x2="42" y2="85" stroke={sw.housingStroke} strokeWidth="2.6" />
      <line x1="53" y1="74" x2="53" y2="83" stroke="#615d59" strokeWidth="1.8" />

      {/* 右侧：真实压力克数-行程坐标图 */}
      <rect
        x="90"
        y="13"
        width="146"
        height="68"
        rx="5"
        fill="#ffffff"
        stroke="#dcd9d3"
        strokeWidth="1"
      />
      <line x1="90" y1="47" x2="236" y2="47" stroke="#efede9" strokeDasharray="3 3" strokeWidth="1" />
      <line x1="163" y1="13" x2="163" y2="81" stroke="#efede9" strokeDasharray="3 3" strokeWidth="1" />

      {sw.curveMode === "tactile55" && (
        <>
          <path
            d="M 102 69 C 118 28, 136 22, 154 46 C 168 60, 194 42, 224 22"
            fill="none"
            stroke="#111110"
            strokeWidth="2"
          />
          <circle cx="132" cy="29" r="3.8" fill={sw.stem} />
        </>
      )}
      {sw.curveMode === "linear45" && (
        <>
          <path d="M 102 69 L 163 47 L 222 25" fill="none" stroke="#111110" strokeWidth="2" />
          <circle cx="163" cy="47" r="3.8" fill={sw.stem} />
        </>
      )}
      {sw.curveMode === "silent42" && (
        <>
          <path
            d="M 102 70 Q 162 52 222 33"
            fill="none"
            stroke={sw.stem}
            strokeWidth="2"
          />
          {/* 底部静音分贝衰减基线 */}
          <path
            d="M 102 75 L 224 75"
            fill="none"
            stroke="#94b8d8"
            strokeDasharray="2 2"
            strokeWidth="1.4"
          />
          <circle cx="158" cy="53" r="3.8" fill={sw.stem} />
        </>
      )}
      {sw.curveMode === "heavy62" && (
        <>
          <path d="M 102 66 L 163 39 L 224 17" fill="none" stroke="#111110" strokeWidth="2.2" />
          <circle cx="163" cy="39" r="3.8" fill={sw.stem} />
        </>
      )}

      <text x="99" y="25" fontSize="8.5" fill="#31302e" fontFamily="JetBrains Mono, monospace">
        {sw.forceLabel}
      </text>
      <text x="171" y="74" fontSize="8.5" fill="#615d59" fontFamily="JetBrains Mono, monospace">
        {sw.travelLabel}
      </text>
    </svg>
  );
}

function renderKeycapSetSvg(productId: string) {
  const kc = KEYCAP_PALETTES[productId] || KEYCAP_PALETTES.PRODUCT_006;

  return (
    <svg viewBox="0 0 256 98" className="w-full h-full max-h-[128px]" aria-hidden="true">
      {/* 左侧三颗实物球帽顶视与立体裙边：1U 个性键 + 1U 字母键 + 2.25U 回车键 */}
      {/* 1U ESC Novelty */}
      <g>
        <rect
          x="14"
          y="18"
          width="40"
          height="40"
          rx="6"
          fill={kc.escFill}
          stroke="#aba69e"
          strokeWidth="1"
        />
        <rect
          x="19"
          y="21.5"
          width="30"
          height="29"
          rx="4"
          fill={kc.escFill}
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1"
        />
        <text
          x="23"
          y="34"
          fontSize="8.5"
          fontWeight="700"
          fill={kc.escLegend}
          fontFamily="JetBrains Mono, monospace"
        >
          {kc.escText}
        </text>
      </g>

      {/* 1U Alpha */}
      <g>
        <rect
          x="62"
          y="18"
          width="40"
          height="40"
          rx="6"
          fill={kc.alphaFill}
          stroke="#c6c2ba"
          strokeWidth="1"
        />
        <rect
          x="67"
          y="21.5"
          width="30"
          height="29"
          rx="4"
          fill={kc.alphaFill}
          stroke="rgba(0,0,0,0.08)"
          strokeWidth="1"
        />
        <text
          x="72"
          y="36"
          fontSize="11"
          fontWeight="700"
          fill={kc.alphaLegend}
          fontFamily="JetBrains Mono, monospace"
        >
          {kc.alphaText}
        </text>
      </g>

      {/* 2.25U Enter */}
      <g>
        <rect
          x="110"
          y="18"
          width="74"
          height="40"
          rx="6"
          fill={kc.enterFill}
          stroke="#b5b0a8"
          strokeWidth="1"
        />
        <rect
          x="115.5"
          y="21.5"
          width="63"
          height="29"
          rx="4"
          fill={kc.enterFill}
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1"
        />
        <text
          x="122"
          y="39"
          fontSize="9"
          fontWeight="700"
          fill={kc.enterLegend}
          fontFamily="JetBrains Mono, monospace"
        >
          {kc.enterText}
        </text>
      </g>

      {/* 底部 6.25U 长空格条与阶梯 Caps 示意 */}
      <rect
        x="14"
        y="66"
        width="48"
        height="16"
        rx="3.5"
        fill={kc.modFill}
        stroke="#c6c2ba"
        strokeWidth="1"
      />
      <rect
        x="68"
        y="66"
        width="116"
        height="16"
        rx="3.5"
        fill={kc.alphaFill}
        stroke="#c6c2ba"
        strokeWidth="1"
      />

      {/* 右侧：色卡面板与原厂 R1-R4 侧剖弧度 */}
      <rect
        x="194"
        y="18"
        width="48"
        height="64"
        rx="5"
        fill="#ffffff"
        stroke="#dcd9d3"
        strokeWidth="1"
      />
      {kc.swatches.map((hex, i) => (
        <rect
          key={i}
          x={201 + i * 12}
          y="25"
          width="9"
          height="18"
          rx="2"
          fill={hex}
          stroke="#d4d0c8"
          strokeWidth="0.8"
        />
      ))}
      {/* Cherry R1-R4 阶梯侧剖示意线 */}
      <path
        d="M 201 62 L 209 54 L 218 57 L 227 55 L 235 62 Z"
        fill={kc.modFill}
        stroke="#615d59"
        strokeWidth="1"
      />
      <text x="201" y="75" fontSize="7.2" fill="#615d59" fontFamily="JetBrains Mono, monospace">
        R1-R4
      </text>
    </svg>
  );
}

function renderAccessorySvg(productId: string, accentFill: string) {
  // 航插螺旋线
  if (productId === "PRODUCT_007") {
    return (
      <svg viewBox="0 0 250 92" className="w-full h-full max-h-[118px]" aria-hidden="true">
        <rect x="14" y="38" width="28" height="16" rx="3" fill="#ffffff" stroke="#111110" strokeWidth="1.4" />
        <rect x="8" y="42" width="6" height="8" rx="1" fill={accentFill} />
        <line x1="42" y1="46" x2="60" y2="46" stroke="#111110" strokeWidth="2" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
          <rect
            key={idx}
            x={62 + idx * 11.5}
            y="26"
            width="8.5"
            height="40"
            rx="4.25"
            fill="#f8f7f5"
            stroke="#31302e"
            strokeWidth="1.3"
          />
        ))}
        <rect x="158" y="35" width="34" height="22" rx="3" fill="#dfe2e7" stroke="#111110" strokeWidth="1.4" />
        <rect x="171" y="35" width="8" height="22" fill={accentFill} />
        <line x1="192" y1="46" x2="220" y2="46" stroke="#111110" strokeWidth="2" />
        <rect x="220" y="39" width="20" height="14" rx="2.5" fill="#ffffff" stroke="#111110" strokeWidth="1.4" />
      </svg>
    );
  }

  // 镀金螺丝卫星轴套装
  if (productId === "PRODUCT_008") {
    return (
      <svg viewBox="0 0 250 92" className="w-full h-full max-h-[118px]" aria-hidden="true">
        <rect x="28" y="24" width="28" height="44" rx="4" fill="#ffffff" stroke="#111110" strokeWidth="1.4" />
        <rect x="166" y="24" width="28" height="44" rx="4" fill="#ffffff" stroke="#111110" strokeWidth="1.4" />
        <path
          d="M 56 56 L 68 56 L 68 36 L 154 36 L 154 56 L 166 56"
          fill="none"
          stroke="#c89d4c"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <circle cx="42" cy="46" r="7" fill="#f6f5f4" stroke="#31302e" strokeWidth="1.2" />
        <line x1="42" y1="42" x2="42" y2="50" stroke="#dd5b00" strokeWidth="1.8" />
        <line x1="38" y1="46" x2="46" y2="46" stroke="#dd5b00" strokeWidth="1.8" />
        <circle cx="180" cy="46" r="7" fill="#f6f5f4" stroke="#31302e" strokeWidth="1.2" />
        <line x1="180" y1="42" x2="180" y2="50" stroke="#dd5b00" strokeWidth="1.8" />
        <line x1="176" y1="46" x2="184" y2="46" stroke="#dd5b00" strokeWidth="1.8" />
        {/* 附赠 205g0 润脂圆罐 */}
        <rect x="208" y="34" width="28" height="34" rx="4" fill="#ffffff" stroke="#31302e" strokeWidth="1.3" />
        <rect x="206" y="29" width="32" height="7" rx="2" fill="#31302e" />
        <text x="212" y="55" fontSize="7.5" fontWeight="700" fill="#31302e" fontFamily="JetBrains Mono, monospace">
          205g
        </text>
      </svg>
    );
  }

  // 北美黑胡桃木实木手托 + 7度人体工学倾角剖面
  if (productId === "PRODUCT_016") {
    return (
      <svg viewBox="0 0 256 94" className="w-full h-full max-h-[120px]" aria-hidden="true">
        {/* 实木手托俯视立体块 */}
        <rect
          x="14"
          y="22"
          width="162"
          height="46"
          rx="6"
          fill="#5c3b1e"
          stroke="#3b2410"
          strokeWidth="1.4"
        />
        {/* 克制的平行自然木纹几何线 */}
        <path d="M 24 34 Q 92 29 166 35" fill="none" stroke="#754d29" strokeWidth="1.2" />
        <path d="M 22 46 Q 98 52 168 44" fill="none" stroke="#472c14" strokeWidth="1.2" />
        <path d="M 28 57 Q 95 54 162 59" fill="none" stroke="#754d29" strokeWidth="1" />
        <rect x="148" y="56" width="20" height="5" rx="1" fill="#c89d4c" />

        {/* 右侧：18.5mm / 7° 斜面侧剖对齐示意 */}
        <rect
          x="188"
          y="18"
          width="54"
          height="56"
          rx="5"
          fill="#ffffff"
          stroke="#dcd9d3"
          strokeWidth="1"
        />
        <polygon points="195,58 235,58 235,43 195,51" fill="#5c3b1e" />
        <text x="196" y="34" fontSize="8" fontWeight="600" fill="#31302e" fontFamily="JetBrains Mono, monospace">
          7° SLOPE
        </text>
        <text x="196" y="69" fontSize="7.5" fill="#615d59" fontFamily="JetBrains Mono, monospace">
          H 18.5mm
        </text>
      </svg>
    );
  }

  // 900x400x4mm 声学防水桌垫比例俯视图
  return (
    <svg viewBox="0 0 256 96" className="w-full h-full max-h-[122px]" aria-hidden="true">
      {/* 桌垫外层精密锁边与深灰织物面 */}
      <rect
        x="16"
        y="12"
        width="224"
        height="72"
        rx="8"
        fill="#2d3136"
        stroke="#111110"
        strokeWidth="1.5"
      />
      <rect
        x="20"
        y="16"
        width="216"
        height="64"
        rx="5"
        fill="none"
        stroke="#525862"
        strokeDasharray="3 2"
        strokeWidth="1"
      />
      {/* 键盘放置比例虚线框 */}
      <rect
        x="38"
        y="27"
        width="108"
        height="40"
        rx="4"
        fill="#393e45"
        stroke="#7d8590"
        strokeWidth="1"
      />
      <text x="65" y="50" fontSize="8.5" fill="#e6e6e6" fontFamily="JetBrains Mono, monospace">
        75% / 80% ZONE
      </text>
      {/* 右侧鼠标活动轨迹区 */}
      <rect
        x="174"
        y="33"
        width="22"
        height="32"
        rx="11"
        fill="#393e45"
        stroke="#2a9d99"
        strokeWidth="1.3"
      />
      <line x1="185" y1="36" x2="185" y2="45" stroke="#2a9d99" strokeWidth="1.3" />
      <text x="166" y="75" fontSize="7.5" fill="#aeb5bf" fontFamily="JetBrains Mono, monospace">
        900 × 400 × 4mm
      </text>
    </svg>
  );
}

/**
 * 分品类真实材质色温与工程几何制图（套件 / 轴体 / 键帽 / 桌搭配件各具独立造型）
 */
export function ProductSchematic({
  productId,
  badgeTone = "sky",
  compact = false,
  tall = false,
}: {
  productId: string;
  badgeTone?: string;
  compact?: boolean;
  tall?: boolean;
}) {
  const accent = TONE_ACCENTS[badgeTone] || TONE_ACCENTS.sky;
  const meta = SCHEMATIC_META[productId] || {
    code: "KEYFORGE",
    specTag: "客制化单品",
    note: "深圳仓现货",
  };
  const heightClass = compact ? "h-32" : tall ? "h-52 sm:h-60" : "h-44";

  const isSwitch = ["PRODUCT_004", "PRODUCT_005", "PRODUCT_011", "PRODUCT_012"].includes(productId);
  const isKeycap = ["PRODUCT_006", "PRODUCT_013", "PRODUCT_014", "PRODUCT_015"].includes(productId);
  const isAccessory = ["PRODUCT_007", "PRODUCT_008", "PRODUCT_016", "PRODUCT_017"].includes(
    productId
  );

  return (
    <div
      className={`w-full ${heightClass} bg-[#f6f5f4] rounded-[10px] border border-[#e6e6e6] px-3.5 py-2.5 flex flex-col justify-between overflow-hidden`}
    >
      <div className="flex items-center justify-between gap-2 text-[10px] kf-mono text-[#615d59]">
        <span className="inline-flex items-center gap-1.5 truncate">
          <span
            className="h-1.5 w-1.5 rounded-full shrink-0"
            style={{ backgroundColor: accent.fill }}
          />
          {meta.specTag}
        </span>
        <span className="text-[#8a847d] shrink-0 hidden sm:inline">{meta.note}</span>
      </div>

      <div className="flex-1 flex items-center justify-center min-h-0 py-1">
        {isSwitch
          ? renderSwitchSvg(productId)
          : isKeycap
          ? renderKeycapSetSvg(productId)
          : isAccessory
          ? renderAccessorySvg(productId, accent.fill)
          : renderKeyboardKitSvg(productId)}
      </div>
    </div>
  );
}

interface InteractiveKeySpec {
  id: string;
  code: string;
  sub: string;
  metric: string;
  accent?: string;
  factTitle: string;
  factDetail: string;
  promptQuestion: string;
}

const HERO_KEYS: InteractiveKeySpec[] = [
  {
    id: "esc",
    code: "6063",
    sub: "铝材 CNC",
    metric: "220 目细砂阳极",
    accent: "bg-[#dd5b00] text-white border-[#c24f00] kf-keycap-shell-accent",
    factTitle: "整块 6063 铝铣削，出厂自然光逐把验外观",
    factDetail:
      "上下壳在深圳本地完成 CNC 机加工与 220 目细砂阳极氧化，正面与四侧按无划痕、无沙眼标准出厂；底壳内腔挂具接触点留有细微挂点，装机后完全挡在里面。",
    promptQuestion: "铝合金套件的外壳阳极氧化验收标准是什么？内部挂点算质量问题吗？",
  },
  {
    id: "gasket",
    code: "GASKET",
    sub: "板簧消音内胆",
    metric: "五层棉出厂填好",
    factTitle: "PCB 板簧软弹支撑，不用自己拆壳贴消音棉",
    factDetail:
      "夹心棉、IXPE 轴下垫、PET 声学垫和底棉在出厂前已经全部装好，压低了铝壳常见的空腔回音，到手插上轴体和键帽就能打出干净扎实的声音。",
    promptQuestion: "推荐一款现货 75% 配列套件，价格、重量和电池容量分别是多少？",
  },
  {
    id: "switch",
    code: "HOTSWAP",
    sub: "五脚热插拔",
    metric: "42g 至 62g 四款轴",
    accent: "bg-[#2a9d99] text-white border-[#22827f] kf-keycap-shell-accent",
    factTitle: "凯华五脚热插拔轴座，随时徒手换轴体验",
    factDetail:
      "三脚轴和五脚轴都能直接插拔，不用电烙铁。店里常备 42g 办公室静音轴、45g 提前触底线性轴、55g 大段落轴与 62g 重压力黑尼龙轴。",
    promptQuestion: "我在开放办公室用键盘怕吵到同事，店里有现货静音轴或带小键盘的套件推荐吗？",
  },
  {
    id: "via",
    code: "VIA",
    sub: "网页直接改键",
    metric: "免装后台驱动",
    factTitle: "连上浏览器就能改键，不装占内存的驱动软件",
    factDetail:
      "Windows、macOS 与 Linux 通用。插上数据线打开 usevia.app 即可改键值、设旋钮功能或录组合快捷键，改完直接写进键盘芯片，换电脑依然生效。",
    promptQuestion: "键盘收到后怎么用 VIA 网页改键？如果个别按键不触发怎么排查？",
  },
  {
    id: "sf",
    code: "24H",
    sub: "顺丰保价直发",
    metric: "未上锡 7 天可退",
    accent: "bg-[#0075de] text-white border-[#005bab] kf-keycap-shell-accent",
    factTitle: "深圳宝安仓 24 小时内顺丰特快保价发出",
    factDetail:
      "铝壳套件单把重两公斤左右，全部加珍珠棉护角发顺丰保价。签收 7 天内只要未组装、定位板无插拔痕且 PCB 未焊接上锡，均支持无理由退货。",
    promptQuestion: "全店包邮门槛是多少？套件发什么快递，签收时要注意什么？",
  },
];

/**
 * 首屏套件结构拆解切换卡
 */
export function InteractiveSwitchBench({
  onAskCopilot,
}: {
  onAskCopilot: (question: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string>("gasket");
  const activeSpec = HERO_KEYS.find((k) => k.id === selectedId) || HERO_KEYS[1];

  return (
    <div className="bg-[#ffffff] border border-[#e6e6e6] rounded-[14px] p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2 border-b border-[#e6e6e6] pb-3">
        <span className="text-[13px] font-semibold text-[#111110]">
          套件内部用料（以 KF-75 Pro 为例）
        </span>
        <span className="text-[12px] text-[#615d59]">点击切换部件</span>
      </div>

      <div className="bg-[#f6f5f4] border border-[#e6e6e6] rounded-[10px] p-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {HERO_KEYS.map((keyItem) => {
            const isSelected = keyItem.id === selectedId;
            const spanClass =
              keyItem.id === "gasket" ? "col-span-2 sm:col-span-2" : "col-span-1";
            return (
              <button
                key={keyItem.id}
                type="button"
                onClick={() => setSelectedId(keyItem.id)}
                className={`${spanClass} group relative rounded-[8px] border p-2.5 text-left transition-all cursor-pointer select-none ${
                  keyItem.accent
                    ? keyItem.accent
                    : "bg-[#ffffff] text-[#111110] border-[#d6d3cd] hover:border-[#111110] kf-keycap-shell"
                } ${
                  isSelected
                    ? "translate-y-[1.5px] ring-2 ring-[#0075de] ring-offset-1 ring-offset-[#f6f5f4]"
                    : "hover:-translate-y-[1px]"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="kf-mono text-[12px] font-semibold leading-tight">
                    {keyItem.code}
                  </span>
                  {isSelected && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        keyItem.accent ? "bg-white" : "bg-[#0075de]"
                      }`}
                    />
                  )}
                </div>
                <div
                  className={`mt-1 text-[12px] font-medium leading-snug ${
                    keyItem.accent ? "text-white/95" : "text-[#31302e]"
                  }`}
                >
                  {keyItem.sub}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="pt-1 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[14px] font-semibold text-[#111110]">
            {activeSpec.factTitle}
          </span>
          <span className="kf-mono text-[11px] text-[#31302e] bg-[#f6f5f4] border border-[#e6e6e6] rounded-full px-2.5 py-0.5">
            {activeSpec.metric}
          </span>
        </div>
        <p className="text-[13px] text-[#615d59] m-0 leading-relaxed">
          {activeSpec.factDetail}
        </p>
        <div className="pt-1 flex items-center justify-end">
          <button
            type="button"
            onClick={() => onAskCopilot(activeSpec.promptQuestion)}
            className="inline-flex items-center gap-1 text-[13px] font-medium text-[#0075de] hover:text-[#005bab] transition-colors cursor-pointer"
          >
            <span>问问客服</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
