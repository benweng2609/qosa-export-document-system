import type { CSSProperties, ReactNode } from "react";
import { documentTotal, formatDate, formatMoney, formatNumber, getTheme } from "../data";
import { documentTitle, paperText } from "../i18n";
import { paginateItems, showsProductOptionalFields } from "../document-utils";
import type { DocumentItem, TradeDocument } from "../types";
import { getLayout, paletteFor, type Palette } from "../layouts";

const SANS = "'Liberation Sans','Noto Sans SC',sans-serif";
const MONO = "'Liberation Mono','Courier New',monospace";

interface Ctx {
  doc: TradeDocument;
  pal: Palette;
  t: ReturnType<typeof paperText>;
  companyName: string;
  total: string;
  showProductOptional: boolean;
}

function baseCtx(doc: TradeDocument): Ctx {
  const theme = getTheme(doc.themeId);
  return {
    doc,
    pal: paletteFor(theme.color),
    t: paperText(doc.language),
    companyName: doc.language === "zh-CN" ? doc.companySnapshot.nameZh : doc.companySnapshot.nameEn,
    total: formatMoney(documentTotal(doc), doc.currency, doc.language),
    showProductOptional: showsProductOptionalFields(doc.type),
  };
}

function ItemCells({ ctx, item, index }: { ctx: Ctx; item: DocumentItem; index: number }) {
  const { doc, t } = ctx;
  return (
    <>
      <strong style={{ display: "block", fontSize: 11.5 }}>{index + 1}. {doc.language === "zh-CN" ? item.nameZh || item.name : item.name}</strong>
      <span style={{ display: "block", fontSize: 9, color: "#6b7280", marginTop: 2 }}>
        {item.sku} · {item.description}
      </span>
      {ctx.showProductOptional && item.certifications?.trim() && <span style={{ display: "block", fontSize: 9, color: "#6b7280" }}>{t.certifications}: {item.certifications}</span>}
      {ctx.showProductOptional && item.containerLoading?.trim() && <span style={{ display: "block", fontSize: 9, color: "#6b7280" }}>{t.containerLoading}: {item.containerLoading}</span>}
    </>
  );
}

function SignaturePlaceholder({ ctx, align = "left" }: { ctx: Ctx; align?: "left" | "right" | "center" }) {
  const { doc, t } = ctx;
  return (
    <div style={{ textAlign: align, marginTop: 34 }}>
      <div style={{ width: 150, height: 40, border: "1px dashed #9aa0a6", color: "#9aa0a6", fontSize: 7.5, letterSpacing: 1.4, display: "flex", alignItems: "center", justifyContent: "center", marginLeft: align === "right" ? "auto" : align === "center" ? "auto" : 0, marginRight: align === "center" ? "auto" : 0, position: "relative" }}>
        {t.signature}
        {doc.showStamp && doc.companySnapshot.stamp && <img src={doc.companySnapshot.stamp} alt="电子印章" style={{ position: "absolute", left: 110, top: -30, width: 82, height: 82, objectFit: "contain" }} />}
      </div>
      <div style={{ fontSize: 10, color: "#4b5563", marginTop: 6 }}>{ctx.companyName}</div>
    </div>
  );
}

function TermsList({ rows, title, accent, keyWidth = 190 }: { rows: [string, string][]; title?: string; accent: string; keyWidth?: number }) {
  if (!rows.length) return null;
  return (
    <div style={{ marginTop: 18 }}>
      {title && <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: 1.2, color: accent, borderBottom: `1px solid ${accent}`, paddingBottom: 5, marginBottom: 6 }}>{title}</div>}
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: "flex", gap: 12, padding: "3px 0", fontSize: 10.5 }}>
          <span style={{ fontWeight: 700, minWidth: keyWidth }}>{k}</span><span>{v}</span>
        </div>
      ))}
    </div>
  );
}

function tradeRows(ctx: Ctx): [string, string][] {
  const { doc, t } = ctx;
  const rows: [string, string][] = [];
  if (doc.incoterm) rows.push([t.trade, doc.incoterm]);
  if (doc.origin || doc.destination) rows.push([`${t.origin} / ${t.destination}`, `${doc.origin || "—"} / ${doc.destination || "—"}`]);
  if (doc.type === "quotation") {
    if (doc.moq?.trim()) rows.push([t.moq, doc.moq]);
    if (doc.leadTime?.trim()) rows.push([t.leadTime, doc.leadTime]);
    if (doc.validUntil) rows.push([t.validUntil, formatDate(doc.validUntil, doc.language)]);
  }
  if (doc.paymentTerms) rows.push([t.payment, doc.paymentTerms]);
  return rows;
}

function bankRows(ctx: Ctx): [string, string][] {
  const c = ctx.doc.companySnapshot;
  if (ctx.doc.type !== "proforma" && ctx.doc.type !== "commercial") return [];
  if (!c.bankName && !c.bankAccount) return [];
  return [[ctx.t.bank, `${c.bankName} · A/C ${c.bankAccount} · SWIFT ${c.swift}`]];
}

/* ---------------- 展示型版式（报价 / PI / CI） ---------------- */

function DisplayPage({ ctx, items, itemOffset, last }: { ctx: Ctx; items: DocumentItem[]; itemOffset: number; last: boolean }) {
  const { doc, pal, t } = ctx;
  const layout = getLayout(doc.layoutId).id;
  const isMono = layout === "atelier-mono";
  const font = isMono ? MONO : SANS;
  const rows = items.map((item, i) => ({ item, i }));

  const table = (headBg: string | undefined, headColor: string, rowStyle: (i: number) => CSSProperties, headBorder?: string) => (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, marginTop: 16 }}>
      <thead>
        <tr>
          {["#", t.description, t.quantity, t.unitPrice, t.amount].map((h, idx) => (
            <th key={h + idx} style={{ textAlign: idx >= 2 ? "right" : "left", padding: "8px 8px", background: headBg, color: headColor, fontSize: 10, fontWeight: 800, letterSpacing: 0.6, borderBottom: headBorder }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ item, i }) => (
          <tr key={item.id}>
            <td style={{ padding: "10px 8px", width: 30, ...rowStyle(i) }}>{itemOffset + i + 1}</td>
            <td style={{ padding: "10px 8px", ...rowStyle(i) }}><ItemCells ctx={ctx} item={item} index={itemOffset + i} /></td>
            <td style={{ padding: "10px 8px", textAlign: "right", ...rowStyle(i) }}>{formatNumber(item.quantity, doc.language)} {item.unit}</td>
            <td style={{ padding: "10px 8px", textAlign: "right", ...rowStyle(i) }}>{formatMoney(item.unitPrice, doc.currency, doc.language)}</td>
            <td style={{ padding: "10px 8px", textAlign: "right", ...rowStyle(i) }}>{formatMoney(item.quantity * item.unitPrice, doc.currency, doc.language)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  const totalRow = (color: string, extra: CSSProperties = {}) => last && (
    <div style={{ display: "flex", justifyContent: "flex-end", gap: 40, marginTop: 12, fontWeight: 800, fontSize: 13, color, ...extra }}>
      <span>{t.total}</span><span>{ctx.total}</span>
    </div>
  );

  const tail = (accent: string, keyWidth?: number) => last && (
    <>
      {totalRow(accent)}
      <TermsList rows={tradeRows(ctx)} title={t.terms} accent={accent} keyWidth={keyWidth} />
      <TermsList rows={bankRows(ctx)} title={t.bank} accent={accent} keyWidth={keyWidth} />
      {doc.notes && <TermsList rows={[[t.notes, doc.notes]]} accent={accent} keyWidth={keyWidth} />}
      <SignaturePlaceholder ctx={ctx} align={layout === "blue-breeze" ? "right" : layout === "sage-studio" ? "center" : "left"} />
    </>
  );

  if (layout === "mono-ledger") {
    return (
      <div style={{ padding: "52px 48px", fontFamily: font, background: "#fff", minHeight: 1123, boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, marginBottom: 24 }}>
          <span>{doc.number} | {formatDate(doc.issueDate, doc.language)}</span>
          <span style={{ textAlign: "right", color: "#374151" }}>{ctx.companyName}<br />{doc.companySnapshot.address}</span>
        </div>
        <h1 style={{ fontSize: 46, fontWeight: 800, textAlign: "center", color: pal.main, margin: "6px 0 26px", letterSpacing: 1 }}>{documentTitle(doc.type, doc.language)}</h1>
        <div style={{ fontSize: 11, lineHeight: 1.7, marginBottom: 8 }}>
          <b>{t.billTo}</b><br /><b>{doc.customerSnapshot?.name ?? "—"}</b><br />{doc.customerSnapshot?.billingAddress}
        </div>
        {table(undefined, pal.darktext, () => ({ borderBottom: "1px solid #222" }), `2.5px solid ${pal.main}`)}
        {tail(pal.darktext)}
      </div>
    );
  }

  if (layout === "atelier-mono") {
    return (
      <div style={{ padding: "56px 52px", fontFamily: font, background: "#F1EDE0", minHeight: 1123, boxSizing: "border-box", letterSpacing: 0.6 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 22 }}>
          <h1 style={{ fontSize: 30, fontWeight: 400, letterSpacing: 4, color: pal.darktext, margin: 0 }}>{documentTitle(doc.type, doc.language)}</h1>
          <div style={{ fontSize: 10, textAlign: "right", lineHeight: 1.9, fontWeight: 700 }}>{ctx.companyName}<br />{doc.companySnapshot.email}</div>
        </div>
        <div style={{ fontSize: 10.5, marginBottom: 14 }}>NO. {doc.number} · {formatDate(doc.issueDate, doc.language).toUpperCase()}</div>
        <div style={{ fontSize: 11, lineHeight: 2, marginBottom: 12 }}>FOR: {doc.customerSnapshot?.contact?.toUpperCase() ?? "—"}<br />{doc.customerSnapshot?.name}, {doc.customerSnapshot?.billingAddress}</div>
        {table(undefined, pal.darktext, () => ({ borderBottom: "1px dotted #8a867a" }), `1.5px solid ${pal.main}`)}
        {tail(pal.darktext, 210)}
      </div>
    );
  }

  if (layout === "blue-breeze") {
    return (
      <div style={{ padding: "50px 44px", fontFamily: font, background: `linear-gradient(160deg, ${pal.light} 0%, #fff 22%, #fff 85%, ${pal.light} 100%)`, minHeight: 1123, boxSizing: "border-box" }}>
        <h1 style={{ fontSize: 40, fontWeight: 800, textAlign: "center", color: pal.main, letterSpacing: 2, margin: "10px 0 24px" }}>{documentTitle(doc.type, doc.language)}</h1>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, lineHeight: 1.8, marginBottom: 14 }}>
          <span><b>{doc.number}</b><br />{formatDate(doc.issueDate, doc.language)}</span>
          <span style={{ textAlign: "right" }}><b>{t.billTo} {doc.customerSnapshot?.name ?? "—"}</b><br />{doc.customerSnapshot?.billingAddress}</span>
        </div>
        {table(undefined, pal.darktext, () => ({ background: pal.light }), `2px solid ${pal.main}`)}
        {tail(pal.main)}
      </div>
    );
  }

  if (layout === "sage-studio") {
    return (
      <div style={{ padding: "52px 48px", fontFamily: font, background: `linear-gradient(155deg, ${pal.soft} 0%, #ECECE7 20%, #ECECE7 88%, ${pal.soft} 100%)`, minHeight: 1123, boxSizing: "border-box" }}>
        <h1 style={{ fontFamily: "'Great Vibes', cursive", fontSize: 48, fontWeight: 400, textAlign: "center", color: "#22221f", margin: "4px 0 24px" }}>{documentTitle(doc.type, doc.language)}</h1>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10.5, letterSpacing: 1, textTransform: "uppercase", marginBottom: 16 }}>
          <span>{doc.number}<br />{formatDate(doc.issueDate, doc.language)}</span>
          <span style={{ textAlign: "right" }}>{t.billTo} {doc.customerSnapshot?.name ?? "—"}<br />{doc.customerSnapshot?.billingAddress}</span>
        </div>
        <div style={{ background: "#fff", border: "1px solid #b9b9b0", padding: "4px 12px 12px" }}>
          {table(undefined, pal.darktext, (i) => ({ borderTop: i ? "1px solid #e3e3dc" : undefined }), "1px solid #b9b9b0")}
          {last && totalRow(pal.darktext, { borderTop: "1px solid #b9b9b0", paddingTop: 10 })}
        </div>
        {last && (
          <>
            <TermsList rows={tradeRows(ctx)} title={t.terms} accent={pal.main} />
            <TermsList rows={bankRows(ctx)} title={t.bank} accent={pal.main} />
            <SignaturePlaceholder ctx={ctx} align="center" />
          </>
        )}
      </div>
    );
  }

  // bold-noir
  return (
    <div style={{ fontFamily: font, background: "#fff", minHeight: 1123, boxSizing: "border-box" }}>
      <div style={{ background: pal.dark, color: "#fff", padding: "40px 48px 30px", marginBottom: 20 }}>
        <div style={{ textAlign: "center", fontSize: 10, letterSpacing: 4, color: "#ffffffb3", marginBottom: 18 }}>{ctx.companyName}</div>
        <h1 style={{ fontSize: 52, fontWeight: 800, margin: 0, textTransform: "lowercase" }}>{documentTitle(doc.type, doc.language)}</h1>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 22, fontSize: 11 }}>
          <span>{formatDate(doc.issueDate, doc.language)} · {doc.number}</span>
          <span style={{ textAlign: "right" }}>{doc.customerSnapshot?.name ?? "—"}</span>
        </div>
      </div>
      <div style={{ padding: "0 48px" }}>
        {table(undefined, "#111", () => ({ borderBottom: "1px solid #e2e2e2" }), "2px solid #111")}
        {last && (
          <>
            {totalRow("#111", { borderTop: "2px solid #111", paddingTop: 10 })}
            <TermsList rows={tradeRows(ctx)} title={t.terms} accent="#111" />
            <TermsList rows={bankRows(ctx)} title={t.bank} accent="#111" />
            <SignaturePlaceholder ctx={ctx} />
            <div style={{ fontFamily: "'Great Vibes', cursive", fontSize: 34, marginTop: 24 }}>Thank You</div>
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------- 正式版式（装箱单 / 销售合同，全部版式通用） ---------------- */

function FormalPage({ ctx, items, itemOffset, first, last }: { ctx: Ctx; items: DocumentItem[]; itemOffset: number; first: boolean; last: boolean }) {
  const { doc, pal, t } = ctx;
  const isContract = doc.type === "contract";
  const isMono = getLayout(doc.layoutId).id === "atelier-mono";
  const font = isMono ? MONO : SANS;
  const bg = isMono ? "#F1EDE0" : "#fff";
  const accent = getLayout(doc.layoutId).id === "blue-breeze" ? pal.main : pal.darktext;
  const packing = !isContract;
  const thStyle: CSSProperties = { textAlign: "left", padding: "7px 6px", fontSize: 9.5, fontWeight: 800, borderBottom: `1.5px solid ${accent}`, color: accent };

  return (
    <div style={{ padding: "56px 52px", fontFamily: font, background: bg, minHeight: 1123, boxSizing: "border-box", borderTop: getLayout(doc.layoutId).id === "bold-noir" ? `6px solid ${pal.dark}` : undefined }}>
      {first && (
        <>
          <h1 style={{ fontSize: 24, fontWeight: 700, letterSpacing: 3, textAlign: "center", color: accent, margin: "0 0 8px" }}>{documentTitle(doc.type, doc.language)}</h1>
          <div style={{ textAlign: "center", fontSize: 10.5, color: "#666", marginBottom: 24 }}>No. {doc.number} · {t.date}: {formatDate(doc.issueDate, doc.language)}</div>
          <div style={{ display: "flex", gap: 16, marginBottom: 20 }}>
            {[
              [isContract ? "THE SELLER" : "SHIPPER", ctx.companyName, doc.companySnapshot.address, `${doc.companySnapshot.phone ?? ""} · ${doc.companySnapshot.email ?? ""}`],
              [isContract ? "THE BUYER" : "CONSIGNEE", doc.customerSnapshot?.name ?? "—", doc.customerSnapshot?.billingAddress ?? "", doc.customerSnapshot?.email ?? ""],
            ].map(([label, name, addr, contact]) => (
              <div key={label as string} style={{ flex: 1, border: "1px solid #c8c8c8", padding: 12, fontSize: 10.5, lineHeight: 1.7, background: isMono ? "transparent" : "#fff" }}>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 1.4, color: accent, marginBottom: 6 }}>{label}</div>
                <b>{name}</b><br />{addr}<br />{contact}
              </div>
            ))}
          </div>
        </>
      )}

      {first && packing && (
        <>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1.2, color: accent, borderBottom: "1px solid #999", paddingBottom: 4, margin: "14px 0 8px" }}>1. {t.trade}</div>
          <div style={{ fontSize: 10.5, lineHeight: 1.9 }}>
            {doc.incoterm && <div>{t.trade}: {doc.incoterm}</div>}
            <div>{t.origin}: {doc.origin || "—"} · {t.destination}: {doc.destination || "—"}</div>
            <div>{t.packages}: {formatNumber(doc.items.reduce((s, i) => s + i.packageCount, 0), doc.language, 0)}</div>
          </div>
        </>
      )}

      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1.2, color: accent, borderBottom: "1px solid #999", paddingBottom: 4, margin: "14px 0 4px" }}>
        {isContract ? (first ? "1. " : "") + t.item + " / " + t.description : (first ? "2. " : "") + "MARKS, PACKAGES & WEIGHTS"}
      </div>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 10.5 }}>
        <thead>
          <tr>
            {packing ? (
              <><th style={thStyle}>{t.marks}</th><th style={thStyle}>{t.description}</th><th style={{ ...thStyle, textAlign: "right" }}>{t.quantity}</th><th style={{ ...thStyle, textAlign: "right" }}>{t.packages}</th><th style={{ ...thStyle, textAlign: "right" }}>{t.netWeight}</th><th style={{ ...thStyle, textAlign: "right" }}>{t.grossWeight}</th><th style={{ ...thStyle, textAlign: "right" }}>{t.measurement}</th></>
            ) : (
              <><th style={thStyle}>#</th><th style={thStyle}>{t.description}</th><th style={{ ...thStyle, textAlign: "right" }}>{t.quantity}</th><th style={{ ...thStyle, textAlign: "right" }}>{t.unitPrice}</th><th style={{ ...thStyle, textAlign: "right" }}>{t.amount}</th></>
            )}
          </tr>
        </thead>
        <tbody>
          {items.map((item, i) => packing ? (
            <tr key={item.id}>
              <td style={{ padding: "8px 6px", fontSize: 9, lineHeight: 1.6 }}>{doc.shippingMarks || "—"}</td>
              <td style={{ padding: "8px 6px" }}><ItemCells ctx={ctx} item={item} index={itemOffset + i} /></td>
              <td style={{ padding: "8px 6px", textAlign: "right" }}>{formatNumber(item.quantity, doc.language)}</td>
              <td style={{ padding: "8px 6px", textAlign: "right" }}>{formatNumber(item.packageCount, doc.language, 0)}</td>
              <td style={{ padding: "8px 6px", textAlign: "right" }}>{formatNumber(item.netWeight, doc.language)}</td>
              <td style={{ padding: "8px 6px", textAlign: "right" }}>{formatNumber(item.grossWeight, doc.language)}</td>
              <td style={{ padding: "8px 6px", textAlign: "right" }}>{formatNumber(item.measurements, doc.language, 3)}</td>
            </tr>
          ) : (
            <tr key={item.id}>
              <td style={{ padding: "8px 6px" }}>{itemOffset + i + 1}</td>
              <td style={{ padding: "8px 6px" }}><ItemCells ctx={ctx} item={item} index={itemOffset + i} /></td>
              <td style={{ padding: "8px 6px", textAlign: "right" }}>{formatNumber(item.quantity, doc.language)} {item.unit}</td>
              <td style={{ padding: "8px 6px", textAlign: "right" }}>{formatMoney(item.unitPrice, doc.currency, doc.language)}</td>
              <td style={{ padding: "8px 6px", textAlign: "right" }}>{formatMoney(item.quantity * item.unitPrice, doc.currency, doc.language)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {last && (
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 30, fontWeight: 800, fontSize: 12, marginTop: 10, color: accent }}>
          <span>{t.total}</span>
          <span>{isContract ? ctx.total : `${formatNumber(doc.items.reduce((s, i) => s + i.packageCount, 0), doc.language, 0)} ${t.packages} · ${formatNumber(doc.items.reduce((s, i) => s + i.grossWeight, 0), doc.language)} KG · ${formatNumber(doc.items.reduce((s, i) => s + i.measurements, 0), doc.language, 3)} CBM`}</span>
        </div>
      )}

      {last && isContract && (
        <>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1.2, color: accent, borderBottom: "1px solid #999", paddingBottom: 4, margin: "16px 0 8px" }}>2. {t.terms}</div>
          <div style={{ fontSize: 10.5, lineHeight: 1.75 }}>{(doc.contractTerms || "—").split("\n").filter(Boolean).map((line, i) => <div key={i} style={{ marginBottom: 4 }}>{line}</div>)}</div>
        </>
      )}

      {last && (
        <>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1.2, color: accent, borderBottom: "1px solid #999", paddingBottom: 4, margin: "16px 0 10px" }}>{isContract ? "3. " : ""}{t.signature}</div>
          <div style={{ display: "flex", gap: 24 }}>
            <div style={{ flex: 1 }}>
              <SignaturePlaceholder ctx={ctx} />
              <div style={{ fontSize: 10.5, marginTop: 10 }}>Date: ____________________</div>
            </div>
            {isContract && (
              <div style={{ flex: 1, fontSize: 10.5, lineHeight: 2 }}>
                <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 1.4, color: accent }}>THE BUYER</div>
                <div style={{ borderBottom: "1px solid #333", height: 40, marginBottom: 8 }} />
                Name / Title: ____________________<br />{doc.customerSnapshot?.name ?? ""}<br />Date: ____________________
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------- 入口 ---------------- */

export function LayoutPaperPages({ doc, zoom = 1 }: { doc: TradeDocument; zoom?: number }) {
  const ctx = baseCtx(doc);
  const formal = doc.type === "contract" || doc.type === "packing";
  const pages = paginateItems(doc);
  const nodes: ReactNode[] = pages.map((items, pageIndex) => {
    const itemOffset = pages.slice(0, pageIndex).reduce((sum, page) => sum + page.length, 0);
    const body = formal
      ? <FormalPage ctx={ctx} items={items} itemOffset={itemOffset} first={pageIndex === 0} last={pageIndex === pages.length - 1} />
      : <DisplayPage ctx={ctx} items={items} itemOffset={itemOffset} last={pageIndex === pages.length - 1} />;
    return (
      <div className="paper-transform" key={pageIndex} style={{ width: 794 * zoom, minHeight: 1123 * zoom }}>
        <article className="a4-paper layout-paper" style={{ transform: `scale(${zoom})`, padding: 0 }} aria-label={`${doc.number} 第 ${pageIndex + 1} 页预览`}>
          {body}
          <div style={{ position: "absolute", bottom: 12, right: 18, fontSize: 9, color: "#9ca3af", fontFamily: SANS }}>{doc.number} · {pageIndex + 1} / {pages.length}</div>
        </article>
      </div>
    );
  });
  return <div className="paper-pages">{nodes}</div>;
}
