// 版式注册表与配色派生（设计稿 V1.2–V1.5）
export interface LayoutDef {
  id: string;
  name: string;
  en: string;
  defaultTheme: string;
  themes: string[];
}

export const BASE_THEME_IDS = ["ocean", "teal", "slate", "forest", "indigo", "wine", "amber", "violet", "terracotta"];
export const ALL_THEME_IDS = [...BASE_THEME_IDS, "mono"];

export const LAYOUTS: LayoutDef[] = [
  { id: "classic", name: "经典原版", en: "Classic", defaultTheme: "ocean", themes: ALL_THEME_IDS },
  { id: "mono-ledger", name: "黑白简约", en: "Mono Ledger", defaultTheme: "slate", themes: ALL_THEME_IDS },
  { id: "atelier-mono", name: "象牙白打字机", en: "Atelier Mono", defaultTheme: "slate", themes: ["ocean", "slate", "forest", "mono"] },
  { id: "blue-breeze", name: "白蓝清新", en: "Blue Breeze", defaultTheme: "ocean", themes: ALL_THEME_IDS },
  { id: "sage-studio", name: "灰绿现代", en: "Sage Studio", defaultTheme: "slate", themes: ["amber", "ocean", "slate", "mono"] },
  { id: "bold-noir", name: "黑白撞色", en: "Bold Noir", defaultTheme: "slate", themes: ALL_THEME_IDS },
];

export function getLayout(id?: string): LayoutDef {
  return LAYOUTS.find((layout) => layout.id === id) ?? LAYOUTS[0];
}

/** 装箱单与销售合同在全部版式下使用正式单证版式 */
export function isFormalPaperType(type: string): boolean {
  return type === "contract" || type === "packing";
}

export function shouldUseLayoutEngine(doc: { type: string; layoutId?: string }): boolean {
  return isFormalPaperType(doc.type) || (doc.layoutId ?? "classic") !== "classic";
}

export interface Palette {
  main: string;
  light: string;
  light2: string;
  soft: string;
  dark: string;
  darktext: string;
}

function hx(h: string): [number, number, number] {
  const v = h.replace("#", "");
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}

function toHex(rgb: [number, number, number]): string {
  return "#" + rgb.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, "0")).join("").toUpperCase();
}

function mix(a: string, b: string, t: number): string {
  const ra = hx(a), rb = hx(b);
  return toHex([ra[0] * (1 - t) + rb[0] * t, ra[1] * (1 - t) + rb[1] * t, ra[2] * (1 - t) + rb[2] * t]);
}

/** 按 7.1 节派生浅色/深色/柔色变体；纯黑白使用中性灰阶 */
export function paletteFor(color: string): Palette {
  if (color === "#171717") {
    return { main: "#171717", light: "#F1F1F1", light2: "#D4D4D4", soft: "#CFCFCB", dark: "#171717", darktext: "#171717" };
  }
  return {
    main: color,
    light: mix(color, "#FFFFFF", 0.9),
    light2: mix(color, "#FFFFFF", 0.78),
    soft: mix(mix(color, "#FFFFFF", 0.48), "#B9BDB2", 0.3),
    dark: mix(color, "#000000", 0.58),
    darktext: mix(color, "#000000", 0.35),
  };
}
