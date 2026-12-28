import { forwardRef, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { documentTotal, formatDate, formatMoney, formatNumber, getTheme } from "../data";
import { documentTitle, paperText } from "../i18n";
import { paginateItems, showsProductOptionalFields } from "../document-utils";
import type { EditorSection, PaperSectionId, TradeDocument } from "../types";
import { isSpecialDocumentType } from "../export-forms";
import { getPaperSectionPlacement, movePaperSection, PAPER_SECTION_LABELS, shiftPaperSection } from "../paper-sections";
import { SpecialPaperPreview } from "./SpecialPaperPreview";
import { LayoutPaperPages } from "./LayoutPaperPreview";
import { shouldUseLayoutEngine } from "../layouts";

interface PaperPreviewProps {
  doc: TradeDocument;
  zoom?: number;
  onSection?: (section: EditorSection) => void;
  onReorder?: (order: PaperSectionId[]) => void;
  fullScreen?: boolean;
}

export const PaperPreview = forwardRef<HTMLDivElement, PaperPreviewProps>(function PaperPreview({ doc, zoom = 1, onSection, onReorder, fullScreen = false }, ref) {
  const [dragging, setDragging] = useState<PaperSectionId | null>(null);
  const pointerDrag = useRef<{ id: PaperSectionId; pointerId: number; x: number; y: number; active: boolean } | null>(null);
  const suppressClick = useRef(false);
  if (isSpecialDocumentType(doc.type)) {
    return <SpecialPaperPreview ref={ref} doc={doc} zoom={zoom} onSection={onSection} fullScreen={fullScreen} />;
  }
  if (shouldUseLayoutEngine(doc)) {
    return <LayoutPaperPages doc={doc} zoom={zoom} />;
  }
  const theme = getTheme(doc.themeId);
  const t = paperText(doc.language);
  const pages = paginateItems(doc);
  const isRtl = doc.language === "ar";
  const companyName = doc.language === "zh-CN" ? doc.companySnapshot.nameZh : doc.companySnapshot.nameEn;
  const customer = doc.customerSnapshot;
  const priceColumns = doc.type !== "packing" || doc.showPrices;
  const showProductOptional = showsProductOptionalFields(doc.type);
  const { order, beforeItems, afterItems } = getPaperSectionPlacement(doc);
  const clickable = (section: EditorSection) =>
    onSection
      ? {
          role: "button" as const,
          tabIndex: 0,
          onClick: () => onSection(section),
          onKeyDown: (event: React.KeyboardEvent) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onSection(section);
            }
          },
        }
      : {};

  const sortable = (id: PaperSectionId, children: ReactNode) => {
    const index = order.indexOf(id);
    return (
      <div
        key={id}
        className={`paper-sortable-section ${dragging === id ? "is-dragging" : ""}`}
        data-paper-section={id}
        draggable={Boolean(onReorder)}
        onClickCapture={(event) => {
          if (!suppressClick.current) return;
          event.preventDefault();
          event.stopPropagation();
          suppressClick.current = false;
        }}
        onPointerDown={(event) => {
          if (!onReorder || event.button !== 0 || (event.target as HTMLElement).closest("button")) return;
          pointerDrag.current = { id, pointerId: event.pointerId, x: event.clientX, y: event.clientY, active: false };
        }}
        onPointerMove={(event) => {
          const start = pointerDrag.current;
          if (!start || start.id !== id || start.pointerId !== event.pointerId || start.active) return;
          if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 7) return;
          start.active = true;
          setDragging(id);
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerUp={(event) => {
          const start = pointerDrag.current;
          pointerDrag.current = null;
          if (!start || !start.active || !onReorder) return;
          suppressClick.current = true;
          const target = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-paper-section]");
          const targetId = target?.getAttribute("data-paper-section") as PaperSectionId | null;
          if (targetId && targetId !== id && order.includes(targetId)) onReorder(movePaperSection(order, id, targetId));
          setDragging(null);
        }}
        onPointerCancel={() => { pointerDrag.current = null; setDragging(null); }}
        onDragStart={(event) => {
          if (!onReorder) return;
          pointerDrag.current = null;
          setDragging(id);
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", id);
        }}
        onDragEnd={() => setDragging(null)}
        onDragOver={(event) => {
          if (!onReorder) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
        }}
        onDrop={(event) => {
          if (!onReorder) return;
          event.preventDefault();
          const sourceId = event.dataTransfer.getData("text/plain") as PaperSectionId;
          if (!order.includes(sourceId) || sourceId === id) return;
          onReorder(movePaperSection(order, sourceId, id));
          setDragging(null);
        }}
      >
        {onReorder && (
          <div className="paper-section-controls" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
            <span><GripVertical size={13} />{PAPER_SECTION_LABELS[id]}</span>
            <button type="button" aria-label={`上移${PAPER_SECTION_LABELS[id]}`} title="上移板块" disabled={index === 0} onClick={() => onReorder(shiftPaperSection(order, id, -1))}><ArrowUp size={13} /></button>
            <button type="button" aria-label={`下移${PAPER_SECTION_LABELS[id]}`} title="下移板块" disabled={index === order.length - 1} onClick={() => onReorder(shiftPaperSection(order, id, 1))}><ArrowDown size={13} /></button>
          </div>
        )}
        {children}
      </div>
    );
  };

  const renderSection = (id: PaperSectionId): ReactNode => {
    if (id === "summary") {
      return sortable(id, (
        <section className={`paper-total ${!priceColumns ? "packing-total" : ""}`} {...clickable("items")}>
          <span>{t.total}</span>
          <strong>{priceColumns
            ? formatMoney(documentTotal(doc), doc.currency, doc.language)
            : `${formatNumber(doc.items.reduce((sum, item) => sum + item.packageCount, 0), doc.language, 0)} ${t.packages} · ${formatNumber(doc.items.reduce((sum, item) => sum + item.grossWeight, 0), doc.language)} KG`}</strong>
        </section>
      ));
    }
    if (id === "shipping") {
      return sortable(id, (
        <section className="paper-terms paper-section-block" {...clickable("terms")}>
          <div>
            <h3>{t.trade}</h3>
            <p>{doc.incoterm || "—"}</p>
            <p>{t.origin}: {doc.origin || "—"} &nbsp; · &nbsp; {t.destination}: {doc.destination || "—"}</p>
          </div>
        </section>
      ));
    }
    if (id === "payment") {
      return sortable(id, <section className="paper-terms paper-section-block" {...clickable("terms")}><div><h3>{t.payment}</h3><p>{doc.paymentTerms || "—"}</p></div></section>);
    }
    if (id === "terms") {
      return sortable(id, <section className="paper-terms paper-section-block" {...clickable("terms")}><div><h3>{t.terms}</h3><p>{doc.contractTerms || "—"}</p></div></section>);
    }
    if (id === "marks") {
      return sortable(id, <section className="paper-terms paper-section-block" {...clickable("terms")}><div><h3>{t.marks}</h3><p>{doc.shippingMarks || "—"}</p></div></section>);
    }
    if (id === "bank") {
      return sortable(id, (
        <section className="paper-terms paper-section-block" {...clickable("layout")}>
          <div><h3>{t.bank}</h3><p>{doc.companySnapshot.bankName}</p><p>A/C: {doc.companySnapshot.bankAccount} · SWIFT: {doc.companySnapshot.swift}</p></div>
        </section>
      ));
    }
    if (id === "notes") {
      return sortable(id, <section className="paper-terms paper-section-block" {...clickable("terms")}><div><h3>{t.notes}</h3><p>{doc.notes}</p></div></section>);
    }
    if (id === "signature") {
      return sortable(id, (
        <footer className="paper-signature" {...clickable("layout")}>
          <div><span>{t.signature}</span><i /></div>
          {doc.showStamp && doc.companySnapshot.stamp && <img src={doc.companySnapshot.stamp} alt="电子印章" />}
        </footer>
      ));
    }
    return null;
  };

  return (
    <div ref={ref} className={`paper-pages ${fullScreen ? "paper-pages-full" : ""} ${onReorder ? "paper-pages-sortable" : ""}`} style={{ "--paper-scale": zoom } as React.CSSProperties}>
      {pages.map((items, pageIndex) => {
        const itemOffset = pages.slice(0, pageIndex).reduce((sum, page) => sum + page.length, 0);
        return (
          <div className="paper-transform" key={pageIndex} style={{ width: 794 * zoom, minHeight: 1123 * zoom }}>
            <article
              className="a4-paper"
              dir={isRtl ? "rtl" : "ltr"}
              style={{ transform: `scale(${zoom})`, "--doc-color": theme.color, "--doc-pale": theme.pale } as React.CSSProperties}
              aria-label={`${doc.number} 第 ${pageIndex + 1} 页预览`}
            >
              <header className="paper-header" {...clickable("parties")}>
                <div className="paper-company">
                  {doc.companySnapshot.logo ? <img className="paper-logo" src={doc.companySnapshot.logo} alt="公司 LOGO" /> : <div className="paper-logo-placeholder">Q</div>}
                  <div>
                    <h2>{companyName}</h2>
                    {doc.companySnapshot.address && <p>{doc.companySnapshot.address}</p>}
                    {(doc.companySnapshot.phone || doc.companySnapshot.email) && <p>{[doc.companySnapshot.phone, doc.companySnapshot.email].filter(Boolean).join(" · ")}</p>}
                  </div>
                </div>
                <h1>{documentTitle(doc.type, doc.language)}</h1>
              </header>

              <section className="paper-meta" {...clickable("basic")}>
                <div><span>{t.number}</span><strong>{doc.number}</strong></div>
                <div><span>{t.date}</span><strong>{formatDate(doc.issueDate, doc.language)}</strong></div>
                {doc.type === "quotation" && <div><span>{t.validUntil}</span><strong>{formatDate(doc.validUntil, doc.language)}</strong></div>}
              </section>

              <section className="paper-customer" {...clickable("parties")}>
                <span>{t.billTo}</span>
                {customer ? <><strong>{customer.name}</strong><p>{customer.contact} · {customer.email}</p><p>{customer.billingAddress}</p><p>{customer.registration}</p></> : <p className="paper-missing">—</p>}
              </section>

              {pageIndex === 0 && doc.type === "quotation" && (doc.moq?.trim() || doc.leadTime?.trim()) && (
                <section className="paper-quotation-details" {...clickable("terms")}>
                  {doc.moq?.trim() && <div><span>{t.moq}</span><strong>{doc.moq}</strong></div>}
                  {doc.leadTime?.trim() && <div><span>{t.leadTime}</span><strong>{doc.leadTime}</strong></div>}
                </section>
              )}

              {pageIndex === 0 && beforeItems.length > 0 && <div className="paper-section-group paper-section-group-before">{beforeItems.map(renderSection)}</div>}

              {sortable("items", (
                <section className="paper-items" {...clickable("items")}>
                  <table>
                    <thead>
                      <tr>
                        <th>{t.item}</th><th>{t.description}</th><th>{t.quantity}</th>
                        {!priceColumns ? <><th>{t.packages}</th><th>{t.netWeight}</th><th>{t.grossWeight}</th><th>{t.measurement}</th></> : <><th>{t.unitPrice}</th><th>{t.amount}</th></>}
                      </tr>
                    </thead>
                    <tbody>
                      {items.length ? items.map((item, index) => (
                        <tr key={item.id} data-item-sku={item.sku}>
                          <td>{itemOffset + index + 1}</td>
                          <td>
                            <div className="paper-product-cell">
                              {doc.showImages && item.image && <img src={item.image} alt="" />}
                              <div>
                                <strong>{doc.language === "zh-CN" ? item.nameZh || item.name : item.name}</strong>
                                <small>{item.sku} · {item.description}</small>
                                {showProductOptional && item.certifications?.trim() && <small>{t.certifications}: {item.certifications}</small>}
                                {showProductOptional && item.containerLoading?.trim() && <small>{t.containerLoading}: {item.containerLoading}</small>}
                              </div>
                            </div>
                          </td>
                          <td>{formatNumber(item.quantity, doc.language)} {item.unit}</td>
                          {!priceColumns ? <><td>{formatNumber(item.packageCount, doc.language, 0)}</td><td>{formatNumber(item.netWeight, doc.language)}</td><td>{formatNumber(item.grossWeight, doc.language)}</td><td>{formatNumber(item.measurements, doc.language, 3)}</td></> : <><td>{formatMoney(item.unitPrice, doc.currency, doc.language)}</td><td>{formatMoney(item.quantity * item.unitPrice, doc.currency, doc.language)}</td></>}
                        </tr>
                      )) : <tr><td colSpan={!priceColumns ? 7 : 5} className="paper-empty-row">—</td></tr>}
                    </tbody>
                  </table>
                </section>
              ))}

              {pageIndex === pages.length - 1 && afterItems.length > 0 && <div className="paper-tail paper-section-group paper-section-group-after">{afterItems.map(renderSection)}</div>}
              <div className="paper-page-number">{doc.number} · {pageIndex + 1} / {pages.length}</div>
            </article>
          </div>
        );
      })}
    </div>
  );
});
