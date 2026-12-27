import { Download, FileSpreadsheet, PackagePlus, Plus, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { itemFromProduct } from "../data";
import {
  applyBusinessInfo,
  downloadBusinessWorkbookTemplate,
  mergePackingRows,
  parseBusinessWorkbook,
  productsFromBusinessItems,
} from "../business-io";
import { blankCustomer, useStore } from "../store";
import type { DocumentItem, NewBusinessOrderInput } from "../types";
import { Button, Field, Input, Select, Textarea } from "./ui";

export type BusinessDraft = NewBusinessOrderInput;

interface BusinessFormProps {
  draft: BusinessDraft;
  onChange: (draft: BusinessDraft) => void;
}

export function BusinessImportPanel({ draft, onChange }: BusinessFormProps) {
  const { data, importProducts } = useStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [updateLibrary, setUpdateLibrary] = useState(false);

  const read = async (file?: File) => {
    if (!file) return;
    setLoading(true);
    setError("");
    try {
      const result = await parseBusinessWorkbook(file, data.products);
      if (result.errors.length) {
        setError(result.errors.join("；"));
        return;
      }
      const items = [...draft.items];
      result.items.forEach((incoming) => {
        const index = items.findIndex((item) => item.sku.toLowerCase() === incoming.sku.toLowerCase());
        if (index >= 0) items[index] = { ...incoming, id: items[index].id, productId: items[index].productId ?? incoming.productId };
        else items.push(incoming);
      });
      const packing = mergePackingRows(items, result.packing);
      if (packing.unmatched.length) {
        setError(`装箱明细中的 ${packing.unmatched.join("、")} 不在本票商品明细中，请先在商品明细补充对应 SKU。`);
        return;
      }
      let next = applyBusinessInfo({ ...draft, items: packing.items }, result.info);
      if (result.info["客户名称"] && !draft.customerId) next = { ...next, customerId: undefined };
      onChange(next);
      if (updateLibrary && result.items.length) {
        const products = productsFromBusinessItems(result.items, data.products, draft.currency);
        const summary = importProducts(products, "overwrite");
        toast.success(`商品库已另行更新：新增 ${summary.added}，更新 ${summary.updated}`, {
          description: "未把本票数量或成交价写入商品默认值。",
        });
      }
      toast.success(`已导入 ${result.items.length} 项商品、${result.packing.length} 项装箱资料`, {
        description: "内容只进入当前业务票；保存或生成草稿后仍在本机留存。",
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "工作簿读取失败，请重试。");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="business-form-section" aria-labelledby="business-import-title">
      <div className="business-section-heading">
        <div>
          <h2 id="business-import-title">从客户工作簿导入</h2>
          <p>支持只导商品，装箱明细可稍后按 SKU 补入；本票成交价和数量默认不进入商品库。</p>
        </div>
        <Button size="sm" variant="ghost" onClick={() => void downloadBusinessWorkbookTemplate()}>
          <Download size={15} />
          下载标准工作簿
        </Button>
      </div>
      <div className="business-import-bar">
        <FileSpreadsheet size={21} />
        <div>
          <strong>业务信息 · 商品明细 · 装箱明细</strong>
          <span>Excel .xlsx／.xls，首行为字段名</span>
        </div>
        <Button onClick={() => inputRef.current?.click()} disabled={loading}>
          <Upload size={15} />
          {loading ? "正在校验…" : "选择工作簿"}
        </Button>
      </div>
      <label className="business-library-choice">
        <input type="checkbox" checked={updateLibrary} onChange={(event) => setUpdateLibrary(event.target.checked)} />
        <span>
          <strong>同时更新商品库基础资料</strong>
          <small>仅同步 SKU、名称、规格、单位、HS 和单件重量；不带入本票数量、箱数或成交价。</small>
        </span>
      </label>
      {error && <p className="business-import-error" role="alert">{error}</p>}
      <input
        ref={inputRef}
        type="file"
        hidden
        accept=".xlsx,.xls"
        onChange={(event) => {
          void read(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </section>
  );
}

export function BusinessCustomerSection({ draft, onChange }: BusinessFormProps) {
  const { data } = useStore();
  const customer = draft.customerSnapshot;
  const updateCustomer = (key: keyof NonNullable<typeof customer>, value: string) => {
    const base = customer ?? blankCustomer();
    onChange({ ...draft, customerSnapshot: { ...base, [key]: value, updatedAt: new Date().toISOString() } });
  };
  return (
    <section className="business-form-section" id="business-customer-section">
      <div className="business-section-heading">
        <div>
          <h2>客户与业务信息</h2>
          <p>选择已有客户，或直接录入仅用于本票的客户资料。</p>
        </div>
      </div>
      <div className="form-grid two">
        <Field label="从客户库选择">
          <Select
            value={draft.customerId ?? ""}
            onChange={(event) => {
              const selected = data.customers.find((item) => item.id === event.target.value);
              onChange({
                ...draft,
                customerId: selected?.id,
                customerSnapshot: selected ? structuredClone(selected) : (customer ?? blankCustomer()),
                language: selected?.defaultLanguage ?? draft.language,
              });
            }}
            aria-label="选择本票客户"
          >
            <option value="">直接录入 / 暂不选择</option>
            {data.customers.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.country}</option>)}
          </Select>
        </Field>
        <Field label="业务名称">
          <Input value={draft.title} onChange={(event) => onChange({ ...draft, title: event.target.value })} placeholder="例如：Nordic 11 月保温杯订单" />
        </Field>
        <Field label="客户名称">
          <Input id="business-customer-name" value={customer?.name ?? ""} onChange={(event) => updateCustomer("name", event.target.value)} />
        </Field>
        <Field label="联系人">
          <Input value={customer?.contact ?? ""} onChange={(event) => updateCustomer("contact", event.target.value)} />
        </Field>
        <Field label="国家 / 地区">
          <Input value={customer?.country ?? ""} onChange={(event) => updateCustomer("country", event.target.value)} />
        </Field>
        <Field label="客户邮箱">
          <Input type="email" value={customer?.email ?? ""} onChange={(event) => updateCustomer("email", event.target.value)} />
        </Field>
      </div>
      <div className="form-grid two">
        <Field label="账单地址">
          <Textarea rows={2} value={customer?.billingAddress ?? ""} onChange={(event) => updateCustomer("billingAddress", event.target.value)} />
        </Field>
        <Field label="收货地址">
          <Textarea rows={2} value={customer?.shippingAddress ?? ""} onChange={(event) => updateCustomer("shippingAddress", event.target.value)} />
        </Field>
      </div>
    </section>
  );
}

export function BusinessItemsSection({ draft, onChange }: BusinessFormProps) {
  const { data } = useStore();
  const [productId, setProductId] = useState("");
  const updateItem = (id: string, key: keyof DocumentItem, value: string | number) => {
    onChange({
      ...draft,
      items: draft.items.map((item) => item.id === id ? {
        ...item,
        [key]: typeof item[key] === "number" ? Math.max(0, Number(value)) : value,
      } : item),
    });
  };
  const addProduct = () => {
    const product = data.products.find((item) => item.id === productId);
    if (!product) return;
    onChange({ ...draft, items: [...draft.items, itemFromProduct(product, 100)] });
    setProductId("");
  };
  const addTemporary = () => {
    const item: DocumentItem = {
      id: `item-${crypto.randomUUID()}`,
      sku: "NEW-SKU",
      name: "",
      nameZh: "",
      description: "",
      quantity: 1,
      unit: "pcs",
      unitPrice: 0,
      packageCount: 0,
      netWeight: 0,
      grossWeight: 0,
      measurements: 0,
      hsCode: "",
      originCountry: "China",
    };
    onChange({ ...draft, items: [...draft.items, item] });
  };
  return (
    <section className="business-form-section" id="business-items-section">
      <div className="business-section-heading">
        <div>
          <h2>本票商品与装箱明细</h2>
          <p>这里的数量、成交价和包装数据仅属于本票；数量变化后请重新核对箱数与重量。</p>
        </div>
        <span className="business-section-count">{draft.items.length} 项</span>
      </div>
      <div className="add-product-row">
        <Select id="business-product-picker" value={productId} onChange={(event) => setProductId(event.target.value)} aria-label="添加商品库产品">
          <option value="">从商品库添加…</option>
          {data.products.map((product) => <option key={product.id} value={product.id}>{product.sku} · {product.name}</option>)}
        </Select>
        <Button onClick={addProduct} disabled={!productId}><Plus size={15} />添加</Button>
        <Button variant="ghost" onClick={addTemporary}><PackagePlus size={15} />临时 SKU</Button>
      </div>
      <div className="business-items-head" aria-hidden="true">
        <span>商品</span><span>数量</span><span>成交单价</span><span>箱数</span><span>净重 kg</span><span>毛重 kg</span><span>体积 m³</span><span />
      </div>
      <div className="business-items-list">
        {draft.items.map((item, index) => (
          <article className="business-item-row" key={item.id}>
            <div className="business-item-name">
              <Input value={item.sku} onChange={(event) => updateItem(item.id, "sku", event.target.value)} aria-label={`第 ${index + 1} 项 SKU`} />
              <Input value={item.name} onChange={(event) => updateItem(item.id, "name", event.target.value)} aria-label={`第 ${index + 1} 项英文名称`} placeholder="英文商品名称" />
            </div>
            {([
              ["quantity", "数量", "1"],
              ["unitPrice", "成交单价", "0.01"],
              ["packageCount", "箱数", "1"],
              ["netWeight", "净重", "0.01"],
              ["grossWeight", "毛重", "0.01"],
              ["measurements", "体积", "0.001"],
            ] as const).map(([key, label, step]) => (
              <label className="business-item-field" key={key}>
                <span>{label}</span>
                <Input
                  type="number"
                  min="0"
                  step={step}
                  value={item[key]}
                  onChange={(event) => updateItem(item.id, key, event.target.value)}
                  aria-label={`${item.sku || `第 ${index + 1} 项`} ${label}`}
                  title={label}
                />
              </label>
            ))}
            <Button variant="ghost" size="sm" aria-label={`删除 ${item.sku || `第 ${index + 1} 项`}`} onClick={() => onChange({ ...draft, items: draft.items.filter((candidate) => candidate.id !== item.id) })}>
              <Trash2 size={15} />
            </Button>
          </article>
        ))}
      </div>
      {!draft.items.length && <div className="inline-empty"><PackagePlus size={22} /><p>从商品库添加，或先导入客户发来的商品明细。</p></div>}
    </section>
  );
}

export function BusinessShippingSection({ draft, onChange }: BusinessFormProps) {
  const updateShipping = (key: keyof BusinessDraft["shipping"], value: string) => onChange({ ...draft, shipping: { ...draft.shipping, [key]: value } });
  return (
    <section className="business-form-section" id="business-shipping-section">
      <div className="business-section-heading">
        <div>
          <h2>交易与装运信息</h2>
          <p>这些共同字段会同步到本票关联文件；SI 缺船名或航次时不会进入已就绪 ZIP。</p>
        </div>
      </div>
      <div className="form-grid three">
        <Field label="签发日期"><Input id="business-issue-date" type="date" value={draft.issueDate} onChange={(event) => onChange({ ...draft, issueDate: event.target.value })} /></Field>
        <Field label="币种">
          <Select value={draft.currency} onChange={(event) => onChange({ ...draft, currency: event.target.value })}>
            {["USD", "EUR", "CNY", "GBP"].map((currency) => <option key={currency}>{currency}</option>)}
          </Select>
        </Field>
        <Field label="贸易术语"><Input value={draft.incoterm} onChange={(event) => onChange({ ...draft, incoterm: event.target.value })} placeholder="FOB Shanghai, Incoterms® 2020" /></Field>
        <Field label="订舱号"><Input value={draft.shipping.bookingNumber} onChange={(event) => updateShipping("bookingNumber", event.target.value)} /></Field>
        <Field label="船名"><Input id="business-vessel-name" value={draft.shipping.vesselName} onChange={(event) => updateShipping("vesselName", event.target.value)} /></Field>
        <Field label="航次"><Input id="business-voyage-number" value={draft.shipping.voyageNumber} onChange={(event) => updateShipping("voyageNumber", event.target.value)} /></Field>
        <Field label="装货港"><Input id="business-port-loading" value={draft.shipping.portOfLoading} onChange={(event) => updateShipping("portOfLoading", event.target.value)} /></Field>
        <Field label="卸货港"><Input id="business-port-discharge" value={draft.shipping.portOfDischarge} onChange={(event) => updateShipping("portOfDischarge", event.target.value)} /></Field>
        <Field label="目的地" hint="用于商业发票、装箱单等文件；留空时沿用卸货港。">
          <Input id="business-place-delivery" value={draft.shipping.placeOfDelivery} onChange={(event) => updateShipping("placeOfDelivery", event.target.value)} placeholder="例如：Valencia, Spain" />
        </Field>
        <Field label="运费条款"><Input value={draft.shipping.freightTerms} onChange={(event) => updateShipping("freightTerms", event.target.value)} /></Field>
      </div>
      <div className="form-grid two">
        <Field label="付款说明"><Textarea rows={3} value={draft.paymentTerms} onChange={(event) => onChange({ ...draft, paymentTerms: event.target.value })} /></Field>
        <Field label="唛头"><Textarea rows={3} value={draft.shippingMarks} onChange={(event) => onChange({ ...draft, shippingMarks: event.target.value })} /></Field>
        <Field label="合同条款"><Textarea rows={3} value={draft.contractTerms} onChange={(event) => onChange({ ...draft, contractTerms: event.target.value })} /></Field>
        <Field label="备注"><Textarea rows={3} value={draft.notes} onChange={(event) => onChange({ ...draft, notes: event.target.value })} /></Field>
      </div>
    </section>
  );
}
