import { ArrowLeft, Check, CheckCircle2, Download, FileClock, FilePlus2, FileText, LoaderCircle, PackageCheck, Save, Send, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { getBusinessVersionLabel, getDocumentReadiness } from "../business";
import { downloadReadyBusinessDocuments } from "../business-export";
import { BusinessCustomerSection, BusinessImportPanel, BusinessItemsSection, BusinessShippingSection, type BusinessDraft } from "../components/BusinessForm";
import { Badge, Button, ConfirmDialog, EmptyState, Select } from "../components/ui";
import { getDocumentType } from "../data";
import { useStore } from "../store";
import type { BusinessOrder, DocumentType, TradeDocument } from "../types";

function comparable(order: BusinessOrder) {
  const value: Partial<BusinessOrder> = { ...order };
  delete value.revision;
  delete value.lastChangeFields;
  delete value.lastAffectedDocumentIds;
  delete value.createdAt;
  delete value.updatedAt;
  return JSON.stringify(value);
}

const sharedMissingTargets: Record<string, string> = {
  客户: "business-customer-name",
  收货人: "business-customer-name",
  商品明细: "business-product-picker",
  货物明细: "business-product-picker",
  商品数量: "business-product-picker",
  成交单价: "business-product-picker",
  箱数: "business-product-picker",
  毛重: "business-product-picker",
  签发日期: "business-issue-date",
  起运地: "business-port-loading",
  装货港: "business-port-loading",
  卸货港: "business-port-discharge",
  目的地: "business-place-delivery",
  船名: "business-vessel-name",
  航次: "business-voyage-number",
};

function focusField(targetId: string) {
  const target = document.getElementById(targetId);
  if (!target) return;
  const container = target.closest("section, article");
  target.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
  target.focus({ preventScroll: true });
  container?.classList.add("shared-field-highlight");
  window.setTimeout(() => container?.classList.remove("shared-field-highlight"), 1600);
}

export default function BusinessDetail({ orderId, onBack, onOpenDocument }: { orderId: string; onBack: () => void; onOpenDocument: (doc: TradeDocument) => void }) {
  const { data, updateBusinessOrder, addBusinessDocuments, markDocumentSent, markDocumentReviewed } = useStore();
  const source = data.businessOrders.find((order) => order.id === orderId);
  const [draft, setDraft] = useState<BusinessOrder | null>(source ? structuredClone(source) : null);
  const [addingType, setAddingType] = useState<DocumentType>("si");
  const [zipping, setZipping] = useState(false);
  const [sendDoc, setSendDoc] = useState<TradeDocument | null>(null);
  const [versionDownloading, setVersionDownloading] = useState("");

  if (!source || !draft) {
    return <EmptyState title="找不到这票业务" description="它可能已从当前浏览器删除。" action={<Button variant="primary" onClick={onBack}>返回业务票</Button>} />;
  }
  const documents = data.documents.filter((doc) => doc.orderId === source.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const readiness = documents.map((doc) => ({ doc, ...getDocumentReadiness(doc) }));
  const readyCount = readiness.filter((item) => item.ready).length;
  const dirty = comparable(draft) !== comparable(source);
  const availableTypes = (["si", "contract", "proforma", "quotation", "ams", "isf", "vgm"] as DocumentType[])
    .filter((type) => !documents.some((doc) => doc.type === type));
  const selectedAddingType = availableTypes.includes(addingType) ? addingType : availableTypes[0] ?? "";
  const affected = documents.filter((doc) => source.lastAffectedDocumentIds?.includes(doc.id));
  const updateDraft = (next: BusinessDraft) => setDraft((previous) => previous ? { ...previous, ...next } : previous);

  const save = () => {
    const result = updateBusinessOrder(draft);
    if (!result.fields.length) {
      toast("共同资料没有变化，无需重复同步。");
      return;
    }
    setDraft((previous) => previous ? {
      ...previous,
      revision: previous.revision + 1,
      lastChangeFields: result.fields,
      lastAffectedDocumentIds: result.affectedDocumentIds,
      updatedAt: new Date().toISOString(),
    } : previous);
    const affectedDocuments = documents.filter((doc) => result.affectedDocumentIds.includes(doc.id));
    const names = affectedDocuments.map((doc) => getDocumentType(doc.type).name);
    const reviewNames = affectedDocuments
      .filter((doc) => Boolean(doc.versions?.length) || doc.status === "completed")
      .map((doc) => getDocumentType(doc.type).name);
    toast.success(`已同步 ${names.length} 份关联文件`, {
      description: result.reviewRequired && reviewNames.length
        ? `${reviewNames.join("、")}需重新核对箱数、净重、毛重与体积；已发送旧版已保留。`
        : `变更内容：${result.fields.join("、")}。`,
    });
  };

  const downloadZip = async () => {
    setZipping(true);
    try {
      const count = await downloadReadyBusinessDocuments(source, documents);
      toast.success(`已生成 ${count} 份已就绪 PDF 的 ZIP`, {
        description: readiness.filter((item) => !item.ready).length ? "未就绪文件未打入压缩包，可继续补资料。" : "本票当前文件全部已打包。",
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "ZIP 生成失败，请重试。");
    } finally {
      setZipping(false);
    }
  };

  const downloadVersion = async (doc: TradeDocument, versionId: string) => {
    setVersionDownloading(versionId);
    try {
      const { downloadDocumentPdf } = await import("../pdf/TradePdf");
      await downloadDocumentPdf(doc);
      toast.success(`已生成 ${doc.number} V${doc.version ?? 1} 旧版 PDF`);
    } catch {
      toast.error("旧版 PDF 生成失败，版本数据仍保留。");
    } finally {
      setVersionDownloading("");
    }
  };

  return (
    <div className={`page business-detail-page ${dirty ? "has-unsaved-changes" : ""}`}>
      <button className="back-link" onClick={onBack}><ArrowLeft size={16} />返回业务票</button>
      <div className="page-heading business-detail-heading">
        <div>
          <div className="business-number-line"><h1>{source.number}</h1><Badge tone="blue">{getBusinessVersionLabel(draft.revision)}</Badge></div>
          <p>{draft.title || "未命名业务"} · {draft.customerSnapshot?.name || "客户待补充"}</p>
        </div>
        <div className="page-heading-actions">
          <Button variant={dirty ? "secondary" : "primary"} onClick={() => void downloadZip()} disabled={zipping || !readyCount || dirty} title={dirty ? "请先保存并同步改单" : !readyCount ? "暂无已就绪文件" : undefined}>
            {zipping ? <LoaderCircle size={16} className="spin" /> : <Download size={16} />}
            {zipping ? "正在生成 ZIP" : `下载已就绪文件（ZIP）${readyCount ? ` · ${readyCount}` : ""}`}
          </Button>
        </div>
      </div>
      {dirty && <div className="notice notice-warning"><Save size={18} /><div><strong>共同资料有未同步修改</strong><p>先保存并同步改单，再下载 ZIP，避免把旧内容交给客户。</p></div></div>}
      {affected.length > 0 && (
        <div className="notice notice-warning business-impact-notice">
          <ShieldAlert size={19} />
          <div>
            <strong>最近改单影响 {affected.length} 份文件</strong>
            <p>{source.lastChangeFields?.join("、")}：{affected.map((doc) => `${getDocumentType(doc.type).name} V${doc.version ?? 1}`).join("、")}。</p>
            {source.lastChangeFields?.includes("商品与装箱明细") && <p>请重新核对箱数、净重、毛重与体积。已发送旧版不会被覆盖。</p>}
          </div>
        </div>
      )}

      <section className="business-documents-section">
        <div className="section-heading">
          <div><h2>本票文件与就绪状态</h2><p>{readyCount} 份可下载，{documents.length - readyCount} 份待补资料或待复核。</p></div>
          <div className="business-add-document">
            <Select value={selectedAddingType} onChange={(event) => setAddingType(event.target.value as DocumentType)} aria-label="选择要追加的单证">
              {availableTypes.length ? availableTypes.map((type) => <option key={type} value={type}>{getDocumentType(type).name}</option>) : <option value="">九类均已添加</option>}
            </Select>
            <Button onClick={() => {
              if (!selectedAddingType) return;
              const additions = addBusinessDocuments(source.id, [selectedAddingType]);
              if (additions.length) {
                const addedTypes = additions.map((doc) => doc.type);
                setDraft((previous) => previous ? { ...previous, selectedTypes: [...new Set([...previous.selectedTypes, ...addedTypes])] } : previous);
                toast.success(`已生成${getDocumentType(additions[0].type).name}草稿`);
              }
            }} disabled={!selectedAddingType}><FilePlus2 size={15} />生成所选草稿</Button>
          </div>
        </div>
        <div className="business-document-list">
          {readiness.map(({ doc, ready, missing }) => (
            <article className="business-document-row" key={doc.id}>
              <div className="business-document-main">
                <FileText size={20} />
                <div>
                  <div className="business-document-title"><strong>{getDocumentType(doc.type).name}</strong><Badge tone={ready ? "green" : "amber"}>{ready ? "可下载" : "待处理"}</Badge><Badge>V{doc.version ?? 1}</Badge></div>
                  <span>{doc.number}</span>
                  {!ready && (
                    <div className="business-missing-list" aria-label="待补资料">
                      <span>还缺：</span>
                      {missing.map((item) => {
                        const sharedTarget = sharedMissingTargets[item];
                        const review = item === "改单复核";
                        const scope = sharedTarget ? "整票" : review ? "复核" : "单份";
                        return (
                          <span className="missing-field-item" key={item}>
                            <button
                              type="button"
                              className="missing-field-link"
                              aria-label={`${item}，${scope === "整票" ? "定位到本票共享资料" : review ? "定位到复核操作" : "进入单份编辑器补充"}`}
                              title={scope === "整票" ? "定位到本票共享资料" : review ? "定位到复核操作" : "进入单份编辑器补充"}
                              onClick={() => sharedTarget ? focusField(sharedTarget) : review ? focusField(`review-${doc.id}`) : onOpenDocument(doc)}
                            >
                              {item}
                            </button>
                            <small>{scope}</small>
                          </span>
                        );
                      })}
                    </div>
                  )}
                  {doc.reviewNotes?.length ? <p className="review-copy">{doc.reviewNotes[0]}</p> : null}
                </div>
              </div>
              <div className="business-document-actions">
                {doc.reviewRequired && <Button id={`review-${doc.id}`} size="sm" onClick={() => { markDocumentReviewed(doc.id); toast.success(`${getDocumentType(doc.type).name}已确认复核`); }}><Check size={15} />确认已复核</Button>}
                <Button size="sm" variant="ghost" onClick={() => onOpenDocument(doc)}>编辑当前版</Button>
                <Button size="sm" onClick={() => setSendDoc(doc)} disabled={!ready} title={!ready ? "补齐资料并复核后才能标记" : "仅记录本地发送状态"}><Send size={14} />标记为已发送</Button>
              </div>
              {Boolean(doc.versions?.length) && (
                <details className="document-version-history">
                  <summary><FileClock size={15} />已发送版本 {doc.versions?.length} 个</summary>
                  <div>
                    {doc.versions?.map((version) => (
                      <div className="document-version-row" key={version.id}>
                        <span><strong>V{version.version}</strong> · {new Date(version.sentAt).toLocaleString("zh-CN")}</span>
                        <small>{version.note}；冻结快照，不受后续改单影响。</small>
                        <Button size="sm" variant="ghost" disabled={versionDownloading === version.id} onClick={() => void downloadVersion(version.snapshot, version.id)}>
                          {versionDownloading === version.id ? <LoaderCircle size={14} className="spin" /> : <Download size={14} />}下载 V{version.version}
                        </Button>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </article>
          ))}
        </div>
      </section>

      <div className="business-shared-heading"><PackageCheck size={20} /><div><h2>本票共享资料</h2><p>在这里修改并保存，才会同步到关联文件；进入单份编辑器调整版式不会影响其他文件。</p></div></div>
      <div className="business-form-main business-detail-form">
        <BusinessImportPanel draft={draft} onChange={updateDraft} />
        <BusinessCustomerSection draft={draft} onChange={updateDraft} />
        <BusinessItemsSection draft={draft} onChange={updateDraft} />
        <BusinessShippingSection draft={draft} onChange={updateDraft} />
      </div>
      {dirty && (
        <div className="business-detail-savebar" role="status">
          <span><CheckCircle2 size={16} />改单只更新当前草稿，已发送版本始终保留。</span>
          <Button variant="primary" onClick={save}><Save size={16} />保存并同步改单</Button>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(sendDoc)}
        onOpenChange={(open) => !open && setSendDoc(null)}
        title={`将 ${sendDoc?.number ?? "当前文件"} 标记为已发送？`}
        description={`这只是本机的发送记录，不会真的发邮件或提交给任何机构。当前 V${sendDoc?.version ?? 1} 内容会冻结留存，后续改单生成新版本。`}
        confirmLabel="确认并冻结当前版本"
        onConfirm={() => {
          if (sendDoc) {
            markDocumentSent(sendDoc.id);
            toast.success(`${sendDoc.number} 已记录为已发送`, { description: "未执行实际发送；旧版可在文件下方随时下载。" });
          }
          setSendDoc(null);
        }}
      />
    </div>
  );
}
