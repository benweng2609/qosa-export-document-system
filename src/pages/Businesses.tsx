import { ArrowRight, FilePlus2, Files, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { getBusinessVersionLabel, getDocumentReadiness } from "../business";
import { Badge, Button, EmptyState, Input } from "../components/ui";
import { useStore } from "../store";
import type { BusinessOrder } from "../types";

export default function Businesses({ onNew, onOpen }: { onNew: () => void; onOpen: (order: BusinessOrder) => void }) {
  const { data } = useStore();
  const [query, setQuery] = useState("");
  const orders = useMemo(() => data.businessOrders
    .filter((order) => `${order.number}${order.title}${order.customerSnapshot?.name ?? ""}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [data.businessOrders, query]);
  return (
    <div className="page businesses-page">
      <div className="page-heading">
        <div><h1>业务票</h1><p>一票货共享一套当前资料，关联单证的就绪状态、改单影响和已发送版本集中管理。</p></div>
        <Button onClick={onNew}><FilePlus2 size={17} />新建一票业务</Button>
      </div>
      <div className="table-toolbar">
        <div className="search-box"><Search size={16} /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索业务编号、名称或客户" aria-label="搜索业务票" /></div>
      </div>
      {orders.length ? (
        <div className="data-table-wrap">
          <table className="data-table business-table">
            <thead><tr><th>业务票</th><th>客户</th><th>文件</th><th>已就绪</th><th>当前版本</th><th>最近更新</th><th><span className="sr-only">操作</span></th></tr></thead>
            <tbody>{orders.map((order) => {
              const docs = data.documents.filter((doc) => doc.orderId === order.id);
              const ready = docs.filter((doc) => getDocumentReadiness(doc).ready).length;
              return (
                <tr key={order.id}>
                  <td><button className="table-primary-link" onClick={() => onOpen(order)}>{order.number}</button><small>{order.title || "未命名业务"}</small></td>
                  <td>{order.customerSnapshot?.name || "待补充"}</td>
                  <td><Badge tone="blue">{docs.length} 份</Badge></td>
                  <td><strong className={ready === docs.length && docs.length ? "ready-text" : "pending-text"}>{ready} / {docs.length}</strong></td>
                  <td>{getBusinessVersionLabel(order.revision)}</td>
                  <td>{new Date(order.updatedAt).toLocaleDateString("zh-CN")}</td>
                  <td className="align-right"><Button size="sm" variant="ghost" onClick={() => onOpen(order)}>打开<ArrowRight size={14} /></Button></td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      ) : (
        <EmptyState icon={<Files size={28} />} title={query ? "没有匹配的业务票" : "从第一票业务开始"} description={query ? "清除搜索后再试。" : "录入一次客户、商品和装运信息，生成这一票需要的整套单证。"} action={query ? <Button onClick={() => setQuery("")}>清除搜索</Button> : <Button variant="primary" onClick={onNew}>新建一票业务</Button>} />
      )}
    </div>
  );
}
