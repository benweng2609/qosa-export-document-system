import type { PaperSectionId, TradeDocument } from "./types";

export const DEFAULT_PAPER_SECTION_ORDER: PaperSectionId[] = [
  "items",
  "summary",
  "shipping",
  "payment",
  "terms",
  "marks",
  "bank",
  "notes",
  "signature",
];

export const PAPER_SECTION_LABELS: Record<PaperSectionId, string> = {
  items: "商品明细",
  summary: "合计 / 包装汇总",
  shipping: "贸易与运输信息",
  payment: "付款说明",
  terms: "合同及检验条款",
  marks: "唛头",
  bank: "银行信息",
  notes: "备注",
  signature: "签章区",
};

export function getPaperSectionOrder(source?: { sectionOrder?: PaperSectionId[] }): PaperSectionId[] {
  const saved = Array.isArray(source?.sectionOrder) ? source.sectionOrder : [];
  const valid = saved.filter((id, index): id is PaperSectionId =>
    DEFAULT_PAPER_SECTION_ORDER.includes(id) && saved.indexOf(id) === index,
  );
  return [...valid, ...DEFAULT_PAPER_SECTION_ORDER.filter((id) => !valid.includes(id))];
}

export function isPaperSectionVisible(doc: TradeDocument, id: PaperSectionId) {
  if (id === "items" || id === "summary" || id === "signature") return true;
  if (id === "shipping") return Boolean(doc.incoterm || doc.origin || doc.destination);
  if (id === "payment") return doc.type === "proforma" || doc.type === "contract" || (doc.type === "quotation" && Boolean(doc.paymentTerms));
  if (id === "terms") return doc.type === "contract";
  if (id === "marks") return doc.type === "packing";
  if (id === "bank") return doc.showBankInfo;
  return Boolean(doc.notes);
}

export function getPaperSectionPlacement(doc: TradeDocument) {
  const order = getPaperSectionOrder(doc);
  const itemIndex = order.indexOf("items");
  return {
    order,
    beforeItems: order.slice(0, itemIndex).filter((id) => isPaperSectionVisible(doc, id)),
    afterItems: order.slice(itemIndex + 1).filter((id) => isPaperSectionVisible(doc, id)),
  };
}

export function movePaperSection(order: PaperSectionId[], sourceId: PaperSectionId, targetId: PaperSectionId) {
  if (sourceId === targetId) return order;
  const next = [...order];
  const sourceIndex = next.indexOf(sourceId);
  const targetIndex = next.indexOf(targetId);
  if (sourceIndex < 0 || targetIndex < 0) return order;
  next.splice(sourceIndex, 1);
  next.splice(targetIndex, 0, sourceId);
  return next;
}

export function shiftPaperSection(order: PaperSectionId[], id: PaperSectionId, direction: -1 | 1) {
  const index = order.indexOf(id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= order.length) return order;
  const next = [...order];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
