import type { BusinessOrder, DocumentItem, Product, ShipmentDetails } from "./types";

const BUSINESS_SHEET = "业务信息";
const ITEMS_SHEET = "商品明细";
const PACKING_SHEET = "装箱明细";

const businessFields = [
  "业务名称",
  "签发日期",
  "币种",
  "贸易术语",
  "付款说明",
  "装货港",
  "卸货港",
  "目的地",
  "订舱号",
  "船名",
  "航次",
  "唛头",
  "备注",
  "客户名称",
  "客户联系人",
  "客户国家或地区",
  "客户邮箱",
  "客户电话",
  "客户账单地址",
  "客户收货地址",
] as const;

const itemHeaders = ["SKU", "英文名称", "中文名称", "规格描述", "本票数量", "单位", "本票成交单价", "HS编码", "原产国", "认证标准", "集装箱装柜数量"];
const packingHeaders = ["SKU", "箱数", "总净重（kg）", "总毛重（kg）", "总体积（m³）"];

export interface PackingImportRow {
  sku: string;
  packageCount: number;
  netWeight: number;
  grossWeight: number;
  measurements: number;
}

export interface BusinessImportResult {
  fileName: string;
  info: Record<string, string>;
  items: DocumentItem[];
  packing: PackingImportRow[];
  errors: string[];
}

function text(value: unknown) {
  return String(value ?? "").trim();
}

function numberValue(value: unknown, label: string, errors: string[], fallback = 0) {
  const source = text(value).replace(/,/g, "");
  if (!source) return fallback;
  const number = Number(source);
  if (!Number.isFinite(number) || number < 0) {
    errors.push(label);
    return fallback;
  }
  return number;
}

export async function downloadBusinessWorkbookTemplate() {
  const XLSX = await import("xlsx");
  const workbook = XLSX.utils.book_new();
  const infoSheet = XLSX.utils.aoa_to_sheet([
    ["字段", "填写内容"],
    ...businessFields.map((field) => [field, ""]),
  ]);
  infoSheet["!cols"] = [{ wch: 24 }, { wch: 64 }];
  const itemSheet = XLSX.utils.aoa_to_sheet([itemHeaders]);
  itemSheet["!cols"] = itemHeaders.map((header) => ({ wch: ["英文名称", "中文名称", "规格描述", "认证标准", "集装箱装柜数量"].includes(header) ? 34 : 18 }));
  const packingSheet = XLSX.utils.aoa_to_sheet([packingHeaders]);
  packingSheet["!cols"] = packingHeaders.map(() => ({ wch: 20 }));
  XLSX.utils.book_append_sheet(workbook, infoSheet, BUSINESS_SHEET);
  XLSX.utils.book_append_sheet(workbook, itemSheet, ITEMS_SHEET);
  XLSX.utils.book_append_sheet(workbook, packingSheet, PACKING_SHEET);
  XLSX.writeFile(workbook, "一票业务导入标准工作簿.xlsx", { compression: true });
}

export async function parseBusinessWorkbook(file: File, products: Product[]): Promise<BusinessImportResult> {
  if (!/\.(xlsx|xls)$/i.test(file.name)) throw new Error("请选择系统标准 Excel 工作簿（.xlsx／.xls）。");
  if (file.size > 5 * 1024 * 1024) throw new Error("工作簿超过 5 MB，请拆分后导入。");
  const XLSX = await import("xlsx");
  let workbook;
  try {
    workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: false });
  } catch {
    throw new Error("无法解析工作簿，请使用未加密的 Excel 文件。");
  }
  const available = [BUSINESS_SHEET, ITEMS_SHEET, PACKING_SHEET].filter((name) => workbook.SheetNames.includes(name));
  if (!available.length) throw new Error("未找到“业务信息、商品明细、装箱明细”工作表，请下载标准工作簿填写。");
  const errors: string[] = [];
  const result: BusinessImportResult = { fileName: file.name, info: {}, items: [], packing: [], errors };

  if (workbook.Sheets[BUSINESS_SHEET]) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[BUSINESS_SHEET], { header: 1, defval: "", raw: false });
    rows.slice(1).forEach((row) => {
      const key = text(row[0]);
      if (businessFields.includes(key as (typeof businessFields)[number])) result.info[key] = text(row[1]);
    });
  }

  if (workbook.Sheets[ITEMS_SHEET]) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[ITEMS_SHEET], { defval: "", raw: false });
    const seen = new Map<string, number>();
    rows.filter((row) => Object.values(row).some((value) => text(value))).forEach((row, index) => {
      const rowNumber = index + 2;
      const sku = text(row.SKU);
      if (!sku) {
        errors.push(`商品明细第 ${rowNumber} 行：SKU 不能为空`);
        return;
      }
      const skuKey = sku.toLowerCase();
      if (seen.has(skuKey)) {
        errors.push(`商品明细第 ${rowNumber} 行：与第 ${seen.get(skuKey)} 行 SKU 重复`);
        return;
      }
      seen.set(skuKey, rowNumber);
      const product = products.find((item) => item.sku.toLowerCase() === skuKey);
      const name = text(row["英文名称"]) || product?.name || "";
      if (!name) errors.push(`商品明细第 ${rowNumber} 行：新 SKU 需要填写英文名称`);
      const quantity = numberValue(row["本票数量"], `商品明细第 ${rowNumber} 行数量格式无效`, errors, 0);
      if (quantity <= 0) errors.push(`商品明细第 ${rowNumber} 行：本票数量需大于 0`);
      result.items.push({
        id: `item-${crypto.randomUUID()}`,
        productId: product?.id,
        sku,
        name,
        nameZh: text(row["中文名称"]) || product?.nameZh || "",
        description: text(row["规格描述"]) || product?.description || "",
        quantity,
        unit: text(row["单位"]) || product?.unit || "pcs",
        unitPrice: numberValue(row["本票成交单价"], `商品明细第 ${rowNumber} 行单价格式无效`, errors, product?.defaultUnitPrice ?? 0),
        packageCount: 0,
        netWeight: Number((quantity * (product?.netWeight ?? 0)).toFixed(2)),
        grossWeight: Number((quantity * (product?.grossWeight ?? 0)).toFixed(2)),
        measurements: 0,
        hsCode: text(row["HS编码"]) || product?.hsCode || "",
        originCountry: text(row["原产国"]) || product?.originCountry || "China",
        certifications: text(row["认证标准"]) || product?.certifications || "",
        containerLoading: text(row["集装箱装柜数量"]) || product?.containerLoading || "",
        image: product?.image,
      });
    });
  }

  if (workbook.Sheets[PACKING_SHEET]) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[PACKING_SHEET], { defval: "", raw: false });
    const seen = new Set<string>();
    rows.filter((row) => Object.values(row).some((value) => text(value))).forEach((row, index) => {
      const rowNumber = index + 2;
      const sku = text(row.SKU);
      if (!sku) {
        errors.push(`装箱明细第 ${rowNumber} 行：SKU 不能为空`);
        return;
      }
      const skuKey = sku.toLowerCase();
      if (seen.has(skuKey)) {
        errors.push(`装箱明细第 ${rowNumber} 行：SKU 重复`);
        return;
      }
      seen.add(skuKey);
      result.packing.push({
        sku,
        packageCount: numberValue(row["箱数"], `装箱明细第 ${rowNumber} 行箱数格式无效`, errors),
        netWeight: numberValue(row["总净重（kg）"], `装箱明细第 ${rowNumber} 行净重格式无效`, errors),
        grossWeight: numberValue(row["总毛重（kg）"], `装箱明细第 ${rowNumber} 行毛重格式无效`, errors),
        measurements: numberValue(row["总体积（m³）"], `装箱明细第 ${rowNumber} 行体积格式无效`, errors),
      });
    });
  }
  if (!result.items.length && !result.packing.length && !Object.keys(result.info).length) {
    errors.push("三张工作表均没有可导入的内容");
  }
  return result;
}

export function mergePackingRows(items: DocumentItem[], packing: PackingImportRow[]) {
  const unmatched: string[] = [];
  const next = items.map((item) => {
    const row = packing.find((candidate) => candidate.sku.toLowerCase() === item.sku.toLowerCase());
    if (!row) return item;
    return {
      ...item,
      packageCount: row.packageCount,
      netWeight: row.netWeight,
      grossWeight: row.grossWeight,
      measurements: row.measurements,
    };
  });
  packing.forEach((row) => {
    if (!items.some((item) => item.sku.toLowerCase() === row.sku.toLowerCase())) unmatched.push(row.sku);
  });
  return { items: next, unmatched };
}

export function productsFromBusinessItems(items: DocumentItem[], existing: Product[], currency: string): Product[] {
  const timestamp = new Date().toISOString();
  return items.map((item) => {
    const product = existing.find((candidate) => candidate.sku.toLowerCase() === item.sku.toLowerCase());
    return {
      id: product?.id ?? `prod-${crypto.randomUUID()}`,
      sku: item.sku,
      name: item.name,
      nameZh: item.nameZh,
      description: item.description,
      unit: item.unit,
      defaultUnitPrice: product?.defaultUnitPrice ?? 0,
      currency: product?.currency ?? currency,
      hsCode: item.hsCode ?? product?.hsCode ?? "",
      originCountry: item.originCountry ?? product?.originCountry ?? "China",
      netWeight: item.quantity > 0 ? Number((item.netWeight / item.quantity).toFixed(4)) : (product?.netWeight ?? 0),
      grossWeight: item.quantity > 0 ? Number((item.grossWeight / item.quantity).toFixed(4)) : (product?.grossWeight ?? 0),
      packageType: product?.packageType ?? "Carton",
      dimensions: product?.dimensions ?? "",
      certifications: item.certifications ?? product?.certifications ?? "",
      containerLoading: item.containerLoading ?? product?.containerLoading ?? "",
      image: product?.image,
      updatedAt: timestamp,
    };
  });
}

export function applyBusinessInfo<T extends {
  title: string;
  issueDate: string;
  currency: string;
  paymentTerms: string;
  incoterm: string;
  notes: string;
  shippingMarks: string;
  shipping: ShipmentDetails;
  customerSnapshot: BusinessOrder["customerSnapshot"];
}>(draft: T, info: Record<string, string>): T {
  const hasCustomerInfo = ["客户名称", "客户联系人", "客户国家或地区", "客户邮箱", "客户电话", "客户账单地址", "客户收货地址"].some((key) => info[key]);
  const customer = draft.customerSnapshot;
  const nextCustomer = customer || hasCustomerInfo ? {
    id: customer?.id ?? `cus-${crypto.randomUUID()}`,
    name: customer?.name ?? "",
    contact: customer?.contact ?? "",
    country: customer?.country ?? "",
    email: customer?.email ?? "",
    phone: customer?.phone ?? "",
    billingAddress: customer?.billingAddress ?? "",
    shippingAddress: customer?.shippingAddress ?? "",
    registration: customer?.registration ?? "",
    defaultLanguage: customer?.defaultLanguage ?? ("en" as const),
    updatedAt: new Date().toISOString(),
  } : null;
  if (nextCustomer) {
    nextCustomer.name = info["客户名称"] || nextCustomer.name;
    nextCustomer.contact = info["客户联系人"] || nextCustomer.contact;
    nextCustomer.country = info["客户国家或地区"] || nextCustomer.country;
    nextCustomer.email = info["客户邮箱"] || nextCustomer.email;
    nextCustomer.phone = info["客户电话"] || nextCustomer.phone;
    nextCustomer.billingAddress = info["客户账单地址"] || nextCustomer.billingAddress;
    nextCustomer.shippingAddress = info["客户收货地址"] || nextCustomer.shippingAddress;
  }
  return {
    ...draft,
    title: info["业务名称"] || draft.title,
    issueDate: info["签发日期"] || draft.issueDate,
    currency: info["币种"]?.toUpperCase() || draft.currency,
    incoterm: info["贸易术语"] || draft.incoterm,
    paymentTerms: info["付款说明"] || draft.paymentTerms,
    notes: info["备注"] || draft.notes,
    shippingMarks: info["唛头"] || draft.shippingMarks,
    customerSnapshot: nextCustomer,
    shipping: {
      ...draft.shipping,
      portOfLoading: info["装货港"] || draft.shipping.portOfLoading,
      portOfDischarge: info["卸货港"] || draft.shipping.portOfDischarge,
      placeOfDelivery: info["目的地"] || draft.shipping.placeOfDelivery,
      bookingNumber: info["订舱号"] || draft.shipping.bookingNumber,
      vesselName: info["船名"] || draft.shipping.vesselName,
      voyageNumber: info["航次"] || draft.shipping.voyageNumber,
    },
  };
}
