import { getDocumentType } from "./data";
import {
  createSpecialDocumentData,
  getContainerVgmKg,
  isSpecialDocumentType,
  partyFromCompany,
  partyFromCustomer,
} from "./export-forms";
import { getPaperSectionOrder } from "./paper-sections";
import type {
  BusinessChangeResult,
  BusinessOrder,
  Customer,
  DocumentTemplate,
  DocumentType,
  ShipmentDetails,
  TradeDocument,
} from "./types";

export function emptyShipmentDetails(): ShipmentDetails {
  return {
    bookingNumber: "",
    masterBillNumber: "",
    houseBillNumber: "",
    carrierName: "",
    carrierScac: "",
    vesselName: "",
    voyageNumber: "",
    placeOfReceipt: "",
    portOfLoading: "Shanghai, China",
    portOfDischarge: "",
    placeOfDelivery: "",
    lastForeignPort: "",
    etd: "",
    eta: "",
    freightTerms: "PREPAID",
    serviceContractNumber: "",
  };
}

export function resolveDocumentTemplate(
  templates: DocumentTemplate[],
  type: DocumentType,
  customerId?: string,
) {
  return (
    templates.find((template) => template.type === type && template.customerId && template.customerId === customerId) ??
    templates.find((template) => template.type === type && !template.customerId) ??
    templates.find((template) => template.type === type)
  );
}

function nextNumber(type: DocumentType, documents: TradeDocument[]) {
  const prefix = getDocumentType(type).prefix;
  const year = new Date().getFullYear();
  const count = documents.filter((doc) => doc.type === type).length + 1;
  return `${prefix}-${year}-${String(count).padStart(4, "0")}`;
}

export function buildDocumentFromOrder(
  order: BusinessOrder,
  type: DocumentType,
  templates: DocumentTemplate[],
  existingDocuments: TradeDocument[],
): TradeDocument {
  const template = resolveDocumentTemplate(templates, type, order.customerId ?? order.customerSnapshot?.id);
  const special = createSpecialDocumentData(type, order.companySnapshot, order.customerSnapshot);
  if (special.shipping) special.shipping = { ...order.shipping };
  const timestamp = new Date().toISOString();
  return {
    id: `doc-${crypto.randomUUID()}`,
    orderId: order.id,
    type,
    number: nextNumber(type, existingDocuments),
    title: isSpecialDocumentType(type)
      ? `${order.number} ${getDocumentType(type).name}`
      : `${order.customerSnapshot?.name ?? order.number} ${getDocumentType(type).name}`,
    issueDate: order.issueDate,
    status: "draft",
    language: order.customerSnapshot?.defaultLanguage ?? order.language,
    themeId: template?.themeId ?? order.themeId,
    currency: order.currency,
    companySnapshot: structuredClone(order.companySnapshot),
    customerSnapshot: order.customerSnapshot ? structuredClone(order.customerSnapshot) : null,
    items: structuredClone(order.items),
    validUntil: order.issueDate,
    moq: "",
    leadTime: "",
    paymentTerms: order.paymentTerms || template?.paymentTerms || "",
    incoterm: order.incoterm || template?.incoterm || "",
    origin: order.shipping.portOfLoading || template?.origin || "",
    destination: order.shipping.placeOfDelivery || order.shipping.portOfDischarge || template?.destination || "",
    shippingMarks: order.shippingMarks || template?.shippingMarks || "",
    contractTerms: order.contractTerms || template?.contractTerms || "",
    notes: order.notes || template?.notes || "",
    showPrices: template?.showPrices ?? type !== "packing",
    showImages: template?.showImages ?? false,
    showStamp: template?.showStamp ?? true,
    showBankInfo: template?.showBankInfo ?? false,
    sectionOrder: getPaperSectionOrder(template),
    version: 1,
    versions: [],
    reviewRequired: false,
    reviewNotes: [],
    ...special,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export interface DocumentReadiness {
  ready: boolean;
  missing: string[];
}

export function getBusinessVersionLabel(revision: number): string {
  return revision <= 1 ? "V1 · 初始版本" : `V${revision} · 已改单 ${revision - 1} 次`;
}

export function getDocumentReadiness(doc: TradeDocument): DocumentReadiness {
  const missing: string[] = [];
  if (!doc.number.trim()) missing.push("单证编号");
  if (!doc.issueDate) missing.push("签发日期");

  if (isSpecialDocumentType(doc.type)) {
    if (!doc.shippingParties?.shipper.name) missing.push("托运人");
    if (doc.type !== "vgm" && !doc.shippingParties?.consignee.name) missing.push("收货人");
    if (doc.type !== "vgm" && !doc.items.length) missing.push("货物明细");
    if (["ams", "si"].includes(doc.type)) {
      if (!doc.shipping?.vesselName) missing.push("船名");
      if (!doc.shipping?.voyageNumber) missing.push("航次");
      if (!doc.shipping?.portOfLoading) missing.push("装货港");
      if (!doc.shipping?.portOfDischarge) missing.push("卸货港");
    }
    if (doc.type === "isf") {
      if (!doc.isf?.importerOfRecordNumber) missing.push("进口商登记号");
      if (!doc.isf?.consigneeNumber) missing.push("收货人编号");
      if (!doc.isf?.seller.name || !doc.isf?.buyer.name || !doc.isf?.manufacturer.name) missing.push("ISF 相关方");
    }
    if (doc.type === "vgm") {
      if (!(doc.containers ?? []).length) missing.push("集装箱");
      if ((doc.containers ?? []).some((container) => !container.containerNumber)) missing.push("箱号");
      if ((doc.containers ?? []).some((container) => getContainerVgmKg(container) <= 0)) missing.push("核实总重");
      if (!doc.vgm?.authorizedPerson) missing.push("授权签署人");
    }
  } else {
    if (!doc.customerSnapshot?.name) missing.push("客户");
    if (!doc.items.length) missing.push("商品明细");
    if (doc.items.some((item) => item.quantity <= 0)) missing.push("商品数量");
    if (["quotation", "proforma", "commercial", "contract"].includes(doc.type) && doc.items.some((item) => item.unitPrice <= 0)) {
      missing.push("成交单价");
    }
    if (doc.type === "packing") {
      if (doc.items.some((item) => item.packageCount <= 0)) missing.push("箱数");
      if (doc.items.some((item) => item.grossWeight <= 0)) missing.push("毛重");
    }
    if (["proforma", "commercial", "packing", "contract"].includes(doc.type)) {
      if (!doc.origin) missing.push("起运地");
      if (!doc.destination) missing.push("目的地");
    }
  }
  if (doc.reviewRequired) missing.push("改单复核");
  return { ready: missing.length === 0, missing: [...new Set(missing)] };
}

function changed(previous: unknown, next: unknown) {
  return JSON.stringify(previous) !== JSON.stringify(next);
}

export function detectBusinessChanges(
  previous: BusinessOrder,
  next: BusinessOrder,
  documents: TradeDocument[],
): BusinessChangeResult {
  const fields: string[] = [];
  if (changed(previous.customerSnapshot, next.customerSnapshot)) fields.push("客户资料");
  if (changed(previous.items, next.items)) fields.push("商品与装箱明细");
  if (changed(previous.shipping, next.shipping)) fields.push("交易与装运信息");
  if (changed(previous.issueDate, next.issueDate)) fields.push("签发日期");
  if (changed(
    [previous.currency, previous.paymentTerms, previous.incoterm, previous.contractTerms, previous.notes, previous.shippingMarks],
    [next.currency, next.paymentTerms, next.incoterm, next.contractTerms, next.notes, next.shippingMarks],
  )) fields.push("贸易条款与备注");

  const affectedDocumentIds = documents
    .filter((doc) => doc.orderId === next.id)
    .filter((doc) => {
      if (fields.includes("客户资料") || fields.includes("签发日期")) return true;
      if (fields.includes("商品与装箱明细") && doc.type !== "vgm") return true;
      if (fields.includes("交易与装运信息")) return true;
      if (fields.includes("贸易条款与备注") && !isSpecialDocumentType(doc.type)) return true;
      return false;
    })
    .map((doc) => doc.id);
  return {
    fields,
    affectedDocumentIds,
    reviewRequired: fields.includes("商品与装箱明细"),
  };
}

export function syncDocumentFromOrder(
  doc: TradeDocument,
  order: BusinessOrder,
  change: BusinessChangeResult,
): TradeDocument {
  const hasSentVersion = Boolean(doc.versions?.length);
  const needsReview = change.reviewRequired && (hasSentVersion || doc.status === "completed");
  const special = isSpecialDocumentType(doc.type)
    ? {
        shipping: { ...order.shipping },
        shippingParties: doc.shippingParties
          ? {
              ...doc.shippingParties,
              shipper: partyFromCompany(order.companySnapshot),
              consignee: partyFromCustomer(order.customerSnapshot),
            }
          : undefined,
      }
    : {};
  return {
    ...doc,
    issueDate: order.issueDate,
    customerSnapshot: order.customerSnapshot ? structuredClone(order.customerSnapshot) : null,
    companySnapshot: structuredClone(order.companySnapshot),
    items: doc.type === "vgm" ? doc.items : structuredClone(order.items),
    currency: order.currency,
    paymentTerms: order.paymentTerms,
    incoterm: order.incoterm,
    origin: order.shipping.portOfLoading,
    destination: order.shipping.placeOfDelivery || order.shipping.portOfDischarge,
    shippingMarks: order.shippingMarks,
    contractTerms: order.contractTerms,
    notes: order.notes,
    ...special,
    version: hasSentVersion ? (doc.version ?? 1) + 1 : (doc.version ?? 1),
    status: needsReview ? "draft" : doc.status,
    reviewRequired: needsReview,
    reviewNotes: needsReview
      ? ["客户数量或装箱数据已变化，请重新核对箱数、净重、毛重与体积。", "确认当前版本后再下载或发送；已发送旧版保持不变。"]
      : doc.reviewNotes ?? [],
    updatedAt: new Date().toISOString(),
  };
}

export function customerFromOrder(order: BusinessOrder, customers: Customer[]): Customer | null {
  return customers.find((customer) => customer.id === order.customerId) ?? order.customerSnapshot;
}
