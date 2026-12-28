import { Document, Font, Page, StyleSheet, Text as PdfText, View, pdf } from "@react-pdf/renderer";
import type { PropsWithChildren } from "react";
import type { TextProps } from "@react-pdf/renderer";
import { documentTotal, formatDate, formatMoney, formatNumber, getTheme } from "../data";
import { documentTitle, paperText } from "../i18n";
import { paginateItems, showsProductOptionalFields } from "../document-utils";
import type { DocumentItem, TradeDocument } from "../types";
import { getLayout, paletteFor, type Palette } from "../layouts";
import greatVibes from "./GreatVibes.ttf?url";

Font.register({ family: "GreatVibes", fonts: [{ src: greatVibes }] });

const cjkPattern = /[\u3000-\u303f\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/;
const cjkSegments = /([\u3000-\u303f\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]+)/g;

function Text({ children, ...props }: PropsWithChildren<TextProps>) {
  if (typeof children !== "string") return <PdfText {...props}>{children}</PdfText>;
  return (
    <PdfText {...props}>
      {children.split(cjkSegments).map((part, index) =>
        cjkPattern.test(part) ? <PdfText key={index} style={{ fontFamily: "DocCJK" }}>{part}</PdfText> : part,
      )}
    </PdfText>
  );
}

interface Ctx {
  doc: TradeDocument;
  pal: Palette;
  t: ReturnType<typeof paperText>;
  companyName: string;
  total: string;
  showProductOptional: boolean;
  mono: boolean;
  font: string;
}

function baseCtx(doc: TradeDocument): Ctx {
  const theme = getTheme(doc.themeId);
  const mono = getLayout(doc.layoutId).id === "atelier-mono";
  return {
    doc,
    pal: paletteFor(theme.color),
    t: paperText(doc.language),
    companyName: doc.language === "zh-CN" ? doc.companySnapshot.nameZh : doc.companySnapshot.nameEn,
    total: formatMoney(documentTotal(doc), doc.currency, doc.language),
    showProductOptional: showsProductOptionalFields(doc.type),
    mono,
    font: mono ? "Courier" : doc.language === "ar" ? "DocArabic" : "DocCJK",
  };
}

export function scriptFontFor(text: string): string {
  return /[\u3000-\u303f\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(text) ? "DocCJK" : "GreatVibes";
}

const ss = StyleSheet.create({
  row: { flexDirection: "row" },
  cellDesc: { flexGrow: 1, paddingRight: 6 },
  itemName: { fontSize: 8.5, fontWeight: 700 },
  itemSub: { fontSize: 6.5, color: "#6b7280", marginTop: 2 },
  num: { textAlign: "right" },
});

function ItemText({ ctx, item, index }: { ctx: Ctx; item: DocumentItem; index: number }) {
  const { doc, t } = ctx;
  return (
    <View>
      <Text style={ss.itemName}>{index + 1}. {doc.language === "zh-CN" ? item.nameZh || item.name : item.name}</Text>
      <Text style={ss.itemSub}>{item.sku} · {item.description}</Text>
      {ctx.showProductOptional && item.certifications?.trim() ? <Text style={ss.itemSub}>{t.certifications}: {item.certifications}</Text> : null}
      {ctx.showProductOptional && item.containerLoading?.trim() ? <Text style={ss.itemSub}>{t.containerLoading}: {item.containerLoading}</Text> : null}
    </View>
  );
}

function Signature({ ctx }: { ctx: Ctx }) {
  return (
    <View style={{ marginTop: 26 }} wrap={false}>
      <View style={{ width: 130, height: 34, borderWidth: 1, borderStyle: "dashed", borderColor: "#9aa0a6", alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontSize: 6.5, color: "#9aa0a6", letterSpacing: 1.2 }}>{ctx.t.signature}</Text>
      </View>
      <Text style={{ fontSize: 7.5, color: "#4b5563", marginTop: 5 }}>{ctx.companyName}</Text>
    </View>
  );
}

function TermsBlock({ rows, title, accent }: { rows: [string, string][]; title?: string; accent: string }) {
  if (!rows.length) return null;
  return (
    <View style={{ marginTop: 14 }} wrap={false}>
      {title ? <Text style={{ fontSize: 8, fontWeight: 700, color: accent, borderBottomWidth: 1, borderBottomColor: accent, paddingBottom: 4, marginBottom: 5 }}>{title}</Text> : null}
      {rows.map(([k, v]) => (
        <View key={k} style={[ss.row, { paddingVertical: 2.5 }]}>
          <Text style={{ fontSize: 8, fontWeight: 700, width: 170 }}>{k}</Text>
          <Text style={{ fontSize: 8, flexGrow: 1 }}>{v}</Text>
        </View>
      ))}
    </View>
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

function PriceTable({ ctx, items, itemOffset, headBg, headColor, headBorder, rowBorder, rowBg }: {
  ctx: Ctx; items: DocumentItem[]; itemOffset: number; headBg?: string; headColor: string; headBorder: string; rowBorder: string; rowBg?: string;
}) {
  const { doc, t } = ctx;
  const head = (label: string, width: number, align: "left" | "right" = "left") => (
    <View key={label + width} style={width === 0 ? { flexGrow: 1, backgroundColor: headBg, borderBottomWidth: 1.5, borderBottomColor: headBorder, padding: 6 } : { width, backgroundColor: headBg, borderBottomWidth: 1.5, borderBottomColor: headBorder, padding: 6 }}>
      <Text style={{ fontSize: 7.5, fontWeight: 700, color: headColor, textAlign: align }}>{label}</Text>
    </View>
  );
  return (
    <View style={{ marginTop: 14 }}>
      <View style={ss.row} fixed>
        {head("#", 26)}{head(t.description, 0)}{head(t.quantity, 80, "right")}{head(t.unitPrice, 70, "right")}{head(t.amount, 80, "right")}
      </View>
      {items.map((item, i) => (
        <View key={item.id} style={[ss.row, { borderBottomWidth: 0.7, borderBottomColor: rowBorder, backgroundColor: rowBg }]} wrap={false}>
          <View style={{ width: 26, padding: 6 }}><Text style={{ fontSize: 8 }}>{itemOffset + i + 1}</Text></View>
          <View style={[ss.cellDesc, { padding: 6 }]}><ItemText ctx={ctx} item={item} index={itemOffset + i} /></View>
          <View style={{ width: 80, padding: 6 }}><Text style={[ss.num, { fontSize: 8 }]}>{formatNumber(item.quantity, doc.language)} {item.unit}</Text></View>
          <View style={{ width: 70, padding: 6 }}><Text style={[ss.num, { fontSize: 8 }]}>{formatMoney(item.unitPrice, doc.currency, doc.language)}</Text></View>
          <View style={{ width: 80, padding: 6 }}><Text style={[ss.num, { fontSize: 8 }]}>{formatMoney(item.quantity * item.unitPrice, doc.currency, doc.language)}</Text></View>
        </View>
      ))}
    </View>
  );
}

function TotalLine({ ctx, color }: { ctx: Ctx; color: string }) {
  return (
    <View style={[ss.row, { justifyContent: "flex-end", gap: 30, marginTop: 10 }]} wrap={false}>
      <Text style={{ fontSize: 10, fontWeight: 700, color }}>{ctx.t.total}</Text>
      <Text style={{ fontSize: 10, fontWeight: 700, color }}>{ctx.total}</Text>
    </View>
  );
}

/* ---------------- 展示型版式 ---------------- */

function DisplayPage({ ctx, items, itemOffset, last }: { ctx: Ctx; items: DocumentItem[]; itemOffset: number; last: boolean }) {
  const { doc, pal, t } = ctx;
  const layout = getLayout(doc.layoutId).id;
  const title = documentTitle(doc.type, doc.language);
  const customer = doc.customerSnapshot;
  const base = { fontFamily: ctx.font, fontSize: 8, lineHeight: 1.45, color: "#172033" };

  const tail = (accent: string) => last ? (
    <>
      <TotalLine ctx={ctx} color={accent} />
      <TermsBlock rows={tradeRows(ctx)} title={t.terms} accent={accent} />
      <TermsBlock rows={bankRows(ctx)} title={t.bank} accent={accent} />
      <Signature ctx={ctx} />
    </>
  ) : null;

  if (layout === "mono-ledger") {
    return (
      <Page size="A4" style={{ ...base, padding: 46, backgroundColor: "#fff" }}>
        <View style={[ss.row, { justifyContent: "space-between", marginBottom: 20 }]}>
          <Text style={{ fontSize: 7.5 }}>{doc.number} | {formatDate(doc.issueDate, doc.language)}</Text>
          <Text style={{ fontSize: 7.5, textAlign: "right", color: "#374151" }}>{ctx.companyName}{"\n"}{doc.companySnapshot.address}</Text>
        </View>
        <Text style={{ fontSize: 34, fontWeight: 700, textAlign: "center", color: pal.main, marginBottom: 22 }}>{title}</Text>
        <Text style={{ fontSize: 8.5, lineHeight: 1.7 }}>{t.billTo}{"\n"}<Text style={{ fontWeight: 700 }}>{customer?.name ?? "—"}</Text>{"\n"}{customer?.billingAddress ?? ""}</Text>
        <PriceTable ctx={ctx} items={items} itemOffset={itemOffset} headColor={pal.darktext} headBorder={pal.main} rowBorder="#222222" />
        {tail(pal.darktext)}
        <PageNo doc={doc} />
      </Page>
    );
  }

  if (layout === "atelier-mono") {
    return (
      <Page size="A4" style={{ ...base, padding: 48, backgroundColor: "#F1EDE0" }}>
        <View style={[ss.row, { justifyContent: "space-between", marginBottom: 16 }]}>
          <Text style={{ fontSize: 22, color: pal.darktext }}>{title}</Text>
          <Text style={{ fontSize: 7.5, textAlign: "right", lineHeight: 1.9 }}>{ctx.companyName}{"\n"}{doc.companySnapshot.email}</Text>
        </View>
        <Text style={{ fontSize: 8, marginBottom: 10 }}>NO. {doc.number} · {formatDate(doc.issueDate, doc.language).toUpperCase()}</Text>
        <Text style={{ fontSize: 8.5, lineHeight: 2, marginBottom: 8 }}>FOR: {customer?.contact?.toUpperCase() ?? "—"}{"\n"}{customer?.name ?? ""}, {customer?.billingAddress ?? ""}</Text>
        <PriceTable ctx={ctx} items={items} itemOffset={itemOffset} headColor={pal.darktext} headBorder={pal.main} rowBorder="#8a867a" />
        {tail(pal.darktext)}
        <PageNo doc={doc} />
      </Page>
    );
  }

  if (layout === "blue-breeze") {
    return (
      <Page size="A4" style={{ ...base, padding: 44, backgroundColor: "#fff" }}>
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 120, backgroundColor: pal.light }} />
        <Text style={{ fontSize: 30, fontWeight: 700, textAlign: "center", color: pal.main, marginTop: 10, marginBottom: 20 }}>{title}</Text>
        <View style={[ss.row, { justifyContent: "space-between", marginBottom: 10 }]}>
          <Text style={{ fontSize: 8.5, lineHeight: 1.8 }}>{doc.number}{"\n"}{formatDate(doc.issueDate, doc.language)}</Text>
          <Text style={{ fontSize: 8.5, textAlign: "right", lineHeight: 1.8 }}>{t.billTo} {customer?.name ?? "—"}{"\n"}{customer?.billingAddress ?? ""}</Text>
        </View>
        <PriceTable ctx={ctx} items={items} itemOffset={itemOffset} headColor={pal.darktext} headBorder={pal.main} rowBorder={pal.light} rowBg={pal.light} />
        {tail(pal.main)}
        <PageNo doc={doc} />
      </Page>
    );
  }

  if (layout === "sage-studio") {
    return (
      <Page size="A4" style={{ ...base, padding: 46, backgroundColor: "#ECECE7" }}>
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 90, backgroundColor: pal.soft }} />
        <Text style={{ fontFamily: scriptFontFor(title), fontSize: 38, textAlign: "center", color: "#22221f", marginTop: 6, marginBottom: 20 }}>{title}</Text>
        <View style={[ss.row, { justifyContent: "space-between", marginBottom: 12 }]}>
          <Text style={{ fontSize: 8, lineHeight: 1.8 }}>{doc.number}{"\n"}{formatDate(doc.issueDate, doc.language)}</Text>
          <Text style={{ fontSize: 8, textAlign: "right", lineHeight: 1.8 }}>{t.billTo} {customer?.name ?? "—"}{"\n"}{customer?.billingAddress ?? ""}</Text>
        </View>
        <View style={{ backgroundColor: "#fff", borderWidth: 1, borderColor: "#b9b9b0", padding: 8 }}>
          <PriceTable ctx={ctx} items={items} itemOffset={itemOffset} headColor={pal.darktext} headBorder="#b9b9b0" rowBorder="#e3e3dc" />
          {last ? <TotalLine ctx={ctx} color={pal.darktext} /> : null}
        </View>
        {last ? (
          <>
            <TermsBlock rows={tradeRows(ctx)} title={t.terms} accent={pal.main} />
            <TermsBlock rows={bankRows(ctx)} title={t.bank} accent={pal.main} />
            <Signature ctx={ctx} />
          </>
        ) : null}
        <PageNo doc={doc} />
      </Page>
    );
  }

  // bold-noir
  return (
    <Page size="A4" style={{ ...base, backgroundColor: "#fff", paddingBottom: 40 }}>
      <View style={{ backgroundColor: pal.dark, padding: 38, paddingBottom: 26, marginBottom: 16 }}>
        <Text style={{ textAlign: "center", fontSize: 7.5, color: "#ffffffb3", marginBottom: 14 }}>{ctx.companyName}</Text>
        <Text style={{ fontSize: 40, fontWeight: 700, color: "#fff" }}>{title.toLowerCase()}</Text>
        <View style={[ss.row, { justifyContent: "space-between", marginTop: 18 }]}>
          <Text style={{ fontSize: 8.5, color: "#fff" }}>{formatDate(doc.issueDate, doc.language)} · {doc.number}</Text>
          <Text style={{ fontSize: 8.5, color: "#fff", textAlign: "right" }}>{customer?.name ?? "—"}</Text>
        </View>
      </View>
      <View style={{ paddingHorizontal: 38 }}>
        <PriceTable ctx={ctx} items={items} itemOffset={itemOffset} headColor="#111111" headBorder="#111111" rowBorder="#e2e2e2" />
        {last ? (
          <>
            <TotalLine ctx={ctx} color="#111111" />
            <TermsBlock rows={tradeRows(ctx)} title={t.terms} accent="#111111" />
            <TermsBlock rows={bankRows(ctx)} title={t.bank} accent="#111111" />
            <Signature ctx={ctx} />
            <Text style={{ fontFamily: "GreatVibes", fontSize: 28, marginTop: 20 }}>Thank You</Text>
          </>
        ) : null}
      </View>
      <PageNo doc={doc} />
    </Page>
  );
}

/* ---------------- 正式版式 ---------------- */

function FormalPage({ ctx, items, itemOffset, first, last }: { ctx: Ctx; items: DocumentItem[]; itemOffset: number; first: boolean; last: boolean }) {
  const { doc, pal, t } = ctx;
  const isContract = doc.type === "contract";
  const packing = !isContract;
  const accent = getLayout(doc.layoutId).id === "blue-breeze" ? pal.main : pal.darktext;
  const base = { fontFamily: ctx.font, fontSize: 8, lineHeight: 1.5, color: "#172033" };
  const sec = (label: string) => (
    <Text style={{ fontSize: 8.5, fontWeight: 700, color: accent, borderBottomWidth: 1, borderBottomColor: "#999999", paddingBottom: 4, marginTop: 14, marginBottom: 6 }}>{label}</Text>
  );
  const th = (label: string, width: number, align: "left" | "right" = "left") => (
    <View key={label + width} style={width === 0 ? { flexGrow: 1, padding: 5, borderBottomWidth: 1.2, borderBottomColor: accent } : { width, padding: 5, borderBottomWidth: 1.2, borderBottomColor: accent }}>
      <Text style={{ fontSize: 7, fontWeight: 700, color: accent, textAlign: align }}>{label}</Text>
    </View>
  );
  const td = (content: string, width: number, align: "left" | "right" = "left", fontSize = 7.5) => (
    <View key={width + content.slice(0, 8)} style={{ width, padding: 5 }}>
      <Text style={{ fontSize, textAlign: align }}>{content}</Text>
    </View>
  );

  return (
    <Page size="A4" style={{ ...base, padding: 48, backgroundColor: ctx.mono ? "#F1EDE0" : "#fff", borderTopWidth: getLayout(doc.layoutId).id === "bold-noir" ? 6 : 0, borderTopColor: pal.dark }}>
      {first ? (
        <>
          <Text style={{ fontSize: 18, fontWeight: 700, textAlign: "center", color: accent }}>{documentTitle(doc.type, doc.language)}</Text>
          <Text style={{ textAlign: "center", fontSize: 8, color: "#666666", marginTop: 6, marginBottom: 18 }}>No. {doc.number} · {t.date}: {formatDate(doc.issueDate, doc.language)}</Text>
          <View style={[ss.row, { gap: 12, marginBottom: 8 }]}>
            {[
              [isContract ? "THE SELLER" : "SHIPPER", ctx.companyName, doc.companySnapshot.address ?? "", `${doc.companySnapshot.phone ?? ""} · ${doc.companySnapshot.email ?? ""}`],
              [isContract ? "THE BUYER" : "CONSIGNEE", doc.customerSnapshot?.name ?? "—", doc.customerSnapshot?.billingAddress ?? "", doc.customerSnapshot?.email ?? ""],
            ].map(([label, name, addr, contact]) => (
              <View key={label} style={{ flex: 1, borderWidth: 1, borderColor: "#c8c8c8", padding: 10 }}>
                <Text style={{ fontSize: 7.5, fontWeight: 700, color: accent, marginBottom: 5 }}>{label}</Text>
                <Text style={{ fontSize: 8, fontWeight: 700, lineHeight: 1.7 }}>{name}</Text>
                <Text style={{ fontSize: 8, lineHeight: 1.7 }}>{addr}</Text>
                <Text style={{ fontSize: 8, lineHeight: 1.7 }}>{contact}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}

      {first && packing ? (
        <>
          {sec("1. " + t.trade)}
          <Text style={{ fontSize: 8, lineHeight: 1.9 }}>
            {doc.incoterm ? `${t.trade}: ${doc.incoterm}\n` : ""}
            {`${t.origin}: ${doc.origin || "—"} · ${t.destination}: ${doc.destination || "—"}\n`}
            {`${t.packages}: ${formatNumber(doc.items.reduce((s, i) => s + i.packageCount, 0), doc.language, 0)}`}
          </Text>
        </>
      ) : null}

      {sec(isContract ? `${first ? "1. " : ""}${t.item} / ${t.description}` : `${first ? "2. " : ""}MARKS, PACKAGES & WEIGHTS`)}
      <View style={ss.row} fixed>
        {packing ? (
          <>{th(t.marks, 74)}{th(t.description, 0)}{th(t.quantity, 48, "right")}{th(t.packages, 42, "right")}{th(t.netWeight, 52, "right")}{th(t.grossWeight, 52, "right")}{th(t.measurement, 52, "right")}</>
        ) : (
          <>{th("#", 24)}{th(t.description, 0)}{th(t.quantity, 76, "right")}{th(t.unitPrice, 68, "right")}{th(t.amount, 76, "right")}</>
        )}
      </View>
      {items.map((item, i) => packing ? (
        <View key={item.id} style={[ss.row, { borderBottomWidth: 0.5, borderBottomColor: "#dddddd" }]} wrap={false}>
          {td(doc.shippingMarks || "—", 74, "left", 6.5)}
          <View style={[ss.cellDesc, { padding: 5 }]}><ItemText ctx={ctx} item={item} index={itemOffset + i} /></View>
          {td(formatNumber(item.quantity, doc.language), 48, "right")}
          {td(formatNumber(item.packageCount, doc.language, 0), 42, "right")}
          {td(formatNumber(item.netWeight, doc.language), 52, "right")}
          {td(formatNumber(item.grossWeight, doc.language), 52, "right")}
          {td(formatNumber(item.measurements, doc.language, 3), 52, "right")}
        </View>
      ) : (
        <View key={item.id} style={[ss.row, { borderBottomWidth: 0.5, borderBottomColor: "#dddddd" }]} wrap={false}>
          {td(String(itemOffset + i + 1), 24)}
          <View style={[ss.cellDesc, { padding: 5 }]}><ItemText ctx={ctx} item={item} index={itemOffset + i} /></View>
          {td(`${formatNumber(item.quantity, doc.language)} ${item.unit}`, 76, "right")}
          {td(formatMoney(item.unitPrice, doc.currency, doc.language), 68, "right")}
          {td(formatMoney(item.quantity * item.unitPrice, doc.currency, doc.language), 76, "right")}
        </View>
      ))}
      {last ? (
        <View style={[ss.row, { justifyContent: "flex-end", gap: 24, marginTop: 8 }]} wrap={false}>
          <Text style={{ fontSize: 9, fontWeight: 700, color: accent }}>{t.total}</Text>
          <Text style={{ fontSize: 9, fontWeight: 700, color: accent }}>
            {isContract ? ctx.total : `${formatNumber(doc.items.reduce((s, i) => s + i.packageCount, 0), doc.language, 0)} ${t.packages} · ${formatNumber(doc.items.reduce((s, i) => s + i.grossWeight, 0), doc.language)} KG · ${formatNumber(doc.items.reduce((s, i) => s + i.measurements, 0), doc.language, 3)} CBM`}
          </Text>
        </View>
      ) : null}

      {last && isContract ? (
        <>
          {sec("2. " + t.terms)}
          {(doc.contractTerms || "—").split("\n").filter(Boolean).map((line, i) => (
            <Text key={i} style={{ fontSize: 8, lineHeight: 1.75, marginBottom: 3 }}>{line}</Text>
          ))}
        </>
      ) : null}

      {last ? (
        <View wrap={false}>
          {sec(isContract ? "3. " + t.signature : t.signature)}
          <View style={[ss.row, { gap: 20 }]}>
            <View style={{ flex: 1 }}>
              <Signature ctx={ctx} />
              <Text style={{ fontSize: 8, marginTop: 8 }}>Date: ____________________</Text>
            </View>
            {isContract ? (
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 7.5, fontWeight: 700, color: accent }}>THE BUYER</Text>
                <View style={{ borderBottomWidth: 1, borderBottomColor: "#333333", height: 34, marginBottom: 6, marginTop: 8 }} />
                <Text style={{ fontSize: 8, lineHeight: 2 }}>Name / Title: ____________________{"\n"}{doc.customerSnapshot?.name ?? ""}{"\n"}Date: ____________________</Text>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
      <PageNo doc={doc} />
    </Page>
  );
}

function PageNo({ doc }: { doc: TradeDocument }) {
  return (
    <Text
      style={{ position: "absolute", bottom: 16, right: 24, fontSize: 6.5, color: "#9ca3af", fontFamily: "DocCJK" }}
      fixed
      render={({ pageNumber, totalPages }) => `${doc.number} · ${pageNumber} / ${totalPages}`}
    />
  );
}

export function LayoutPdfDocument({ doc }: { doc: TradeDocument }) {
  const ctx = baseCtx(doc);
  const formal = doc.type === "contract" || doc.type === "packing";
  const pages = paginateItems(doc);
  return (
    <Document title={`${doc.number}-${doc.type}`} author={ctx.companyName}>
      {pages.map((items, pageIndex) => {
        const itemOffset = pages.slice(0, pageIndex).reduce((sum, page) => sum + page.length, 0);
        return formal
          ? <FormalPage key={pageIndex} ctx={ctx} items={items} itemOffset={itemOffset} first={pageIndex === 0} last={pageIndex === pages.length - 1} />
          : <DisplayPage key={pageIndex} ctx={ctx} items={items} itemOffset={itemOffset} last={pageIndex === pages.length - 1} />;
      })}
    </Document>
  );
}

export async function createLayoutPdfBlob(doc: TradeDocument) {
  return pdf(<LayoutPdfDocument doc={doc} />).toBlob();
}
