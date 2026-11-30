import { ArrowLeft, Check, FileStack, PackageCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { BusinessCustomerSection, BusinessImportPanel, BusinessItemsSection, BusinessShippingSection, type BusinessDraft } from "../components/BusinessForm";
import { Badge, Button } from "../components/ui";
import { DOCUMENT_TYPES, EMPTY_DOCUMENT } from "../data";
import { emptyShipmentDetails } from "../business";
import { blankCustomer, useStore } from "../store";
import type { BusinessOrder, DocumentType } from "../types";

function initialDraft(data: ReturnType<typeof useStore>["data"]): BusinessDraft {
  const year = new Date().getFullYear();
  return {
    number: `BUS-${year}-${String(data.businessOrders.length + 1).padStart(4, "0")}`,
    title: "",
    issueDate: new Date().toISOString().slice(0, 10),
    customerSnapshot: blankCustomer(),
    companySnapshot: structuredClone(data.company),
    items: [],
    currency: "USD",
    language: "en",
    themeId: "ocean",
    paymentTerms: EMPTY_DOCUMENT.paymentTerms,
    incoterm: EMPTY_DOCUMENT.incoterm,
    contractTerms: EMPTY_DOCUMENT.contractTerms,
    notes: EMPTY_DOCUMENT.notes,
    shippingMarks: "",
    shipping: emptyShipmentDetails(),
    selectedTypes: ["commercial", "packing"],
  };
}

export default function NewBusiness({ onCancel, onCreated }: { onCancel: () => void; onCreated: (order: BusinessOrder) => void }) {
  const { data, createBusinessOrder, saveCustomer } = useStore();
  const [draft, setDraft] = useState<BusinessDraft>(() => initialDraft(data));
  const [saveToCustomers, setSaveToCustomers] = useState(false);
  const toggleType = (type: DocumentType) => {
    setDraft((previous) => ({
      ...previous,
      selectedTypes: previous.selectedTypes.includes(type)
        ? previous.selectedTypes.filter((item) => item !== type)
        : [...previous.selectedTypes, type],
    }));
  };
  const submit = () => {
    if (!draft.selectedTypes.length) {
      toast.error("请至少选择一种要生成的单证。客户和商品可以稍后补齐。");
      return;
    }
    if (saveToCustomers && draft.customerSnapshot?.name) {
      saveCustomer({ ...draft.customerSnapshot, updatedAt: new Date().toISOString() });
    }
    const result = createBusinessOrder(draft);
    toast.success(`已生成 ${result.documents.length} 份草稿`, {
      description: "请在文件清单核对就绪状态；缺少资料不会阻塞其他文件下载。",
    });
    onCreated(result.order);
  };

  return (
    <div className="page business-new-page">
      <button className="back-link" onClick={onCancel}><ArrowLeft size={16} />返回业务票</button>
      <div className="page-heading">
        <div>
          <h1>新建一票业务</h1>
          <p>客户、商品、交易和装运资料只录入一次，再生成这一票所需的全套单证草稿。</p>
        </div>
        <Badge tone="blue">{draft.number}</Badge>
      </div>
      <div className="business-form-layout">
        <div className="business-form-main">
          <BusinessImportPanel draft={draft} onChange={setDraft} />
          <BusinessCustomerSection draft={draft} onChange={setDraft} />
          <BusinessItemsSection draft={draft} onChange={setDraft} />
          <BusinessShippingSection draft={draft} onChange={setDraft} />
        </div>
        <aside className="business-document-picker">
          <div className="business-picker-heading">
            <FileStack size={20} />
            <div>
              <h2>本票需要的文件</h2>
              <p>默认商业发票＋装箱单，可按票加选。</p>
            </div>
          </div>
          <div className="business-type-list">
            {DOCUMENT_TYPES.map((item) => {
              const selected = draft.selectedTypes.includes(item.id);
              return (
                <button key={item.id} className={selected ? "selected" : ""} onClick={() => toggleType(item.id)} aria-pressed={selected}>
                  <span className="business-type-check">{selected && <Check size={14} />}</span>
                  <span><strong>{item.name}</strong><small>{item.en}</small></span>
                  <Badge tone={selected ? "blue" : "neutral"}>{item.short}</Badge>
                </button>
              );
            })}
          </div>
          <label className="business-library-choice save-customer-choice">
            <input type="checkbox" checked={saveToCustomers} onChange={(event) => setSaveToCustomers(event.target.checked)} />
            <span><strong>将当前客户保存到客户库</strong><small>不勾选时，客户资料仍保存在本票。</small></span>
          </label>
          <div className="business-create-summary">
            <PackageCheck size={18} />
            <p>将创建 <strong>{draft.selectedTypes.length}</strong> 份草稿。生成后会逐份列出缺失资料，不会把草稿标记为已发送。</p>
          </div>
          <Button variant="primary" size="lg" onClick={submit} disabled={!draft.selectedTypes.length}>
            生成所选草稿
          </Button>
        </aside>
      </div>
    </div>
  );
}
