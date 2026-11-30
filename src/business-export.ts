import { getDocumentReadiness } from "./business";
import type { BusinessOrder, TradeDocument } from "./types";

export async function downloadReadyBusinessDocuments(order: BusinessOrder, documents: TradeDocument[]) {
  const ready = documents.filter((doc) => getDocumentReadiness(doc).ready);
  if (!ready.length) throw new Error("当前没有通过校验的文件，请先补齐资料并完成改单复核。");
  const [{ default: JSZip }, { createDocumentPdfBlob, documentPdfFileName }] = await Promise.all([
    import("jszip"),
    import("./pdf/TradePdf"),
  ]);
  const zip = new JSZip();
  for (const doc of ready) {
    zip.file(documentPdfFileName(doc), await createDocumentPdfBlob(doc));
  }
  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${order.number}_已就绪单证_${new Date().toISOString().slice(0, 10)}.zip`.replace(/[\\/:*?"<>|]/g, "-");
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return ready.length;
}
