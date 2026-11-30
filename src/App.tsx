import { useState } from "react";
import { BriefcaseBusiness, Building2, ChevronRight, CircleHelp, FilePlus2, Files, HardDrive, LayoutDashboard, LayoutTemplate, Menu, Package, PanelLeftClose, PanelLeftOpen, UsersRound, X } from "lucide-react";
import { Toaster } from "sonner";
import Dashboard from "./pages/Dashboard";
import Documents from "./pages/Documents";
import NewDocument from "./pages/NewDocument";
import NewBusiness from "./pages/NewBusiness";
import Businesses from "./pages/Businesses";
import BusinessDetail from "./pages/BusinessDetail";
import Editor from "./pages/Editor";
import TemplatesPage from "./pages/Templates";
import { CompanyDrawer, CustomersPage, ProductsPage } from "./pages/Libraries";
import type { AppView, BusinessOrder, DocumentType, TradeDocument } from "./types";
import { Button, IconButton, Modal } from "./components/ui";
import { useStore } from "./store";

const navigation = [
  { id: "dashboard" as const, label: "工作台", icon: LayoutDashboard },
  { id: "businesses" as const, label: "业务票", icon: BriefcaseBusiness },
  { id: "documents" as const, label: "单证管理", icon: Files },
  { id: "products" as const, label: "产品库", icon: Package },
  { id: "customers" as const, label: "客户管理", icon: UsersRound },
  { id: "templates" as const, label: "单证模板", icon: LayoutTemplate },
];

const viewNames: Record<AppView, string> = {
  dashboard: "工作台",
  businesses: "业务票",
  "business-new": "新建一票业务",
  "business-detail": "业务票详情",
  documents: "单证管理",
  products: "产品库",
  customers: "客户管理",
  templates: "单证模板",
  new: "新建单证",
  editor: "单证编辑器",
};

export default function App() {
  const [view, setView] = useState<AppView>("dashboard");
  const [documentId, setDocumentId] = useState("");
  const [businessId, setBusinessId] = useState("");
  const [newType, setNewType] = useState<DocumentType>("quotation");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [companyOpen, setCompanyOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const { data, storageError } = useStore();

  const navigate = (next: AppView) => {
    setView(next);
    setMobileNav(false);
  };
  const startNew = (type: DocumentType = "quotation") => {
    setNewType(type);
    navigate("new");
  };
  const openDocument = (doc: TradeDocument) => {
    setDocumentId(doc.id);
    navigate("editor");
  };
  const openBusiness = (order: BusinessOrder) => {
    setBusinessId(order.id);
    navigate("business-detail");
  };
  const currentDocument = data.documents.find((doc) => doc.id === documentId);
  const returnFromEditor = () => {
    const order = data.businessOrders.find((item) => item.id === currentDocument?.orderId);
    if (order) openBusiness(order);
    else navigate("documents");
  };

  if (view === "editor")
    return (
      <>
        <Editor key={documentId} docId={documentId} onBack={returnFromEditor} />
        {companyOpen && <CompanyDrawer open={companyOpen} onOpenChange={setCompanyOpen} />}
        <Toaster position="top-center" richColors closeButton />
      </>
    );

  return (
    <div className={`app-shell ${collapsed ? "sidebar-collapsed" : ""}`}>
      {mobileNav && <button className="mobile-nav-backdrop" aria-label="关闭导航" onClick={() => setMobileNav(false)} />}
      <aside className={`app-sidebar ${mobileNav ? "mobile-open" : ""}`}>
        <div className="brand">
          <span className="brand-mark">
            <Files size={22} />
          </span>
          <div>
            <strong>外贸单证系统</strong>
            <small>Trade Documents</small>
          </div>
          <IconButton label="关闭导航" className="mobile-nav-close" onClick={() => setMobileNav(false)}>
            <X size={19} />
          </IconButton>
        </div>
        <div className="sidebar-new">
          <Button variant="primary" onClick={() => navigate("business-new")}>
            <BriefcaseBusiness size={17} />
            <span>新建一票业务</span>
          </Button>
          <Button variant="ghost" onClick={() => startNew()}>
            <FilePlus2 size={17} />
            <span>新建单份单证</span>
          </Button>
        </div>
        <nav className="main-nav" aria-label="主导航">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.id} className={view === item.id ? "active" : ""} onClick={() => navigate(item.id)} title={collapsed ? item.label : undefined}>
                <Icon size={19} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <button onClick={() => setCompanyOpen(true)} title={collapsed ? "公司资料" : undefined}>
            <Building2 size={19} />
            <span>公司资料</span>
          </button>
          <button className="collapse-button" onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            <span>{collapsed ? "" : "折叠导航"}</span>
          </button>
        </div>
      </aside>
      <div className="app-main">
        <header className="app-topbar">
          <div className="topbar-left">
            <IconButton label="打开导航" className="mobile-menu" onClick={() => setMobileNav(true)}>
              <Menu size={20} />
            </IconButton>
            <div className="breadcrumb">
              <span>外贸单证系统</span>
              <ChevronRight size={14} />
              <strong>{viewNames[view]}</strong>
            </div>
          </div>
          <div className="topbar-actions">
            <span className={`local-storage-badge ${storageError ? "error" : ""}`}>
              <HardDrive size={14} />
              {storageError ? "本地保存失败" : "本地保存"}
            </span>
            <IconButton label="使用帮助" onClick={() => setHelpOpen(true)}>
              <CircleHelp size={19} />
            </IconButton>
          </div>
        </header>
        <main className="app-content">
          {view === "dashboard" && <Dashboard onNew={startNew} onOpen={openDocument} onNavigate={navigate} />}
          {view === "businesses" && <Businesses onNew={() => navigate("business-new")} onOpen={openBusiness} />}
          {view === "business-new" && <NewBusiness onCancel={() => navigate("businesses")} onCreated={openBusiness} />}
          {view === "business-detail" && <BusinessDetail orderId={businessId} onBack={() => navigate("businesses")} onOpenDocument={openDocument} />}
          {view === "documents" && <Documents onNew={() => startNew()} onOpen={openDocument} />}
          {view === "products" && <ProductsPage />}
          {view === "customers" && <CustomersPage />}
          {view === "templates" && <TemplatesPage onNew={startNew} />}
          {view === "new" && <NewDocument key={newType} initialType={newType} onCancel={() => navigate("dashboard")} onCreated={openDocument} />}
        </main>
      </div>
      {companyOpen && <CompanyDrawer open={companyOpen} onOpenChange={setCompanyOpen} />}
      <Modal open={helpOpen} onOpenChange={setHelpOpen} title="整票制单流程" description="一票业务共享资料，逐份核对文件，再下载已就绪 PDF。">
        <ol className="help-steps">
          <li>
            <span>1</span>
            <div>
              <strong>新建一票业务</strong>
              <p>录入或导入本票客户、商品、交易和装运资料；默认生成商业发票与装箱单，也可按票加选其他文件。</p>
            </div>
          </li>
          <li>
            <span>2</span>
            <div>
              <strong>按清单补齐并复核</strong>
              <p>每份文件单独显示缺失项。改单会列出受影响文件，已发送旧版保留，数量变化后需复核箱数和重量。</p>
            </div>
          </li>
          <li>
            <span>3</span>
            <div>
              <strong>预览、排序并下载</strong>
              <p>在 A4 预览中调整板块顺序，只改本单或另存为客户模板；ZIP 只包含已就绪文件，缺资料的 SI 不阻塞其他文件。</p>
            </div>
          </li>
        </ol>
        <div className="form-note">
          <HardDrive size={16} />
          <p>所有资料仅保存在当前浏览器，不会同步到其他设备。清除浏览器数据前，请导出产品和模板，并下载需要保留的 PDF；历史单证暂无整包备份。</p>
        </div>
        <div className="dialog-actions">
          <Button variant="primary" onClick={() => setHelpOpen(false)}>
            开始使用
          </Button>
        </div>
      </Modal>
      <Toaster position="top-center" richColors closeButton />
    </div>
  );
}
