import { useState, type FormEvent } from "react";
import { ArrowRight, Boxes, Car, CircleCheck, LayoutDashboard, Monitor, Package, Plus, Search, Signpost, Wrench } from "lucide-react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { DashboardLayout } from "../components/layout/DashboardLayout";
import { Overlay } from "../components/ui/Overlay";
import { useAuth } from "../hooks/useAuth";
import { assetCategories, assetError, assetStatuses, filterAssets, groupBrandingAssets, migrateAssets, sampleAssets, type Asset, type VehicleDetails } from "../features/assets/model";
import { projects, projectCenters } from "../data/projectLocations";
import { emptyVehicle, mergeVehicleRegister } from "../features/assets/vehicles";
import { VehicleFields, VehicleRegister } from "../features/assets/VehicleRegister";
import "../features/assets/assets.css";

const storageKey = "pantiss:assets:v1";
const navigation = [
  { label: "Overview", to: "/asset-management/overview", icon: LayoutDashboard },
  { label: "Asset register", to: "/asset-management/register", icon: Boxes },
  { label: "Vehicles", to: "/asset-management/vehicles", icon: Car },
  { label: "Electronic items", to: "/asset-management/electronics", icon: Monitor },
  { label: "Branding materials", to: "/asset-management/branding", icon: Signpost },
  { label: "Maintenance", to: "/asset-management/maintenance", icon: Wrench },
];
const categorySections = [
  { section: "vehicles", category: "Vehicles", description: "Fleet, ownership and document records", icon: Car },
  { section: "electronics", category: "Electronic items", description: "Computers, printers and electronic equipment", icon: Monitor },
  { section: "branding", category: "Branding materials", description: "Material stock by project and centre", icon: Signpost },
] as const;
const projectName = (id: string) => projects.find(project => project.id === id)?.name || (id ? "Unknown project" : "Organization / unassigned");
const centerName = (projectId: string, centerId: string) => projectCenters(projectId).find(center => center.id === centerId)?.name || (centerId ? "Unknown centre" : "No centre assigned");
const currency = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
const dateLabel = (date: string) => date ? new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Not scheduled";

function readAssets() {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return { records: mergeVehicleRegister(sampleAssets), error: "", writable: true };
    const parsed = migrateAssets(JSON.parse(raw));
    if (!parsed) throw new Error("Invalid asset records");
    return { records: mergeVehicleRegister(parsed), error: "", writable: true };
  } catch {
    return { records: [] as Asset[], error: "Saved assets could not be loaded. Your stored data has been preserved. Restore browser storage access or repair the saved records, then reload.", writable: false };
  }
}

export default function AssetManagementPage() {
  const { section = "overview" } = useParams();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user || user.moduleId !== "asset-management" || user.role !== "asset-manager") return <Navigate to="/modules/core-operations" replace />;
  const current = navigation.find(item => item.to === `/asset-management/${section}`);
  if (!current) return <Navigate to="/asset-management/overview" replace />;
  return <DashboardLayout title={current.label} workspace="Asset Management" workspaceNote="Demo · Saved in this browser" userName={user.name} roleLabel={user.roleLabel} initials={user.initials} navigation={navigation} onSignOut={() => { logout(); navigate("/modules/core-operations"); }}><AssetWorkspace section={section} /></DashboardLayout>;
}

function AssetWorkspace({ section }: { section: string }) {
  const [store, setStore] = useState(readAssets);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [projectFilter, setProjectFilter] = useState("");
  const [centerFilter, setCenterFilter] = useState("");
  const [draftCategory, setDraftCategory] = useState<Asset["category"]>("Vehicles");
  const [draftProject, setDraftProject] = useState("");
  const [draftCenter, setDraftCenter] = useState("");
  const categoryView = categorySections.find(view => view.section === section);
  const [editing, setEditing] = useState<Asset | "new" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const assets = store.records;
  const maintenance = assets.filter(asset => asset.status === "Maintenance");
  const active = assets.filter(asset => asset.status !== "Retired");
  const filtered = filterAssets(assets, search, status, section === "maintenance", { category: categoryView?.category, projectId: projectFilter, centerId: centerFilter });
  const brandingGroups = groupBrandingAssets(filtered);
  const openEditor = (asset: Asset | "new") => {
    setError("");
    setDraftCategory(asset === "new" ? categoryView?.category ?? "Electronic items" : asset.category);
    setDraftProject(asset === "new" ? projectFilter : asset.projectId);
    setDraftCenter(asset === "new" ? centerFilter : asset.centerId);
    setEditing(asset);
  };

  function saveAsset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!store.writable) return;
    const data = new FormData(event.currentTarget);
    const text = (key: string) => String(data.get(key) ?? "").trim();
    const asset: Asset = {
      id: editing && editing !== "new" ? editing.id : `AST-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      name: text("name"), category: text("category") as Asset["category"], location: text("location"),
      projectId: draftProject, centerId: draftCenter, quantity: Number(text("quantity")),
      ...(draftCategory === "Vehicles" ? { vehicle: Object.fromEntries(Object.keys(emptyVehicle).map(key => [key, text(`vehicle.${key}`)])) as unknown as VehicleDetails } : {}),
      custodian: text("custodian"), value: Number(text("value")), status: text("status") as Asset["status"], serviceDate: text("serviceDate"),
    };
    const assignmentError = asset.projectId && !projects.some(project => project.id === asset.projectId) ? "Choose a valid project." : asset.centerId && !projectCenters(asset.projectId).some(center => center.id === asset.centerId) ? "Choose a centre belonging to the selected project." : null;
    const validation = assetError(asset) || assignmentError;
    if (validation) { setError(validation); return; }
    const records = editing === "new" ? [asset, ...assets] : assets.map(item => item.id === asset.id ? asset : item);
    try {
      localStorage.setItem(storageKey, JSON.stringify(records));
      setStore({ records, error: "", writable: true });
      setEditing(null);
      setNotice(`${asset.name} ${editing === "new" ? "added to the register" : "updated"}.`);
    } catch { setError("Could not save this asset. Check browser storage access and try again. Your changes have not been saved."); }
  }

  return <div className="asset-workspace">
    <div className="asset-page-heading"><div><p className="asset-eyebrow">Core operations / Asset management</p><h2>{categoryView ? categoryView.category : section === "overview" ? "Every asset. Accounted for." : section === "maintenance" ? "Keep your assets working." : "A place for every asset."}</h2><p className="asset-description">{categoryView ? categoryView.section === "branding" ? "Track branding stock, quantities and value for each project and centre." : categoryView.description + "." : section === "overview" ? "Know what you own, where it lives, and who is looking after it." : section === "maintenance" ? "Review equipment under repair and keep service dates up to date." : "Track equipment, custodians and locations across your organization."}</p></div><button className="asset-button asset-button-primary" disabled={!store.writable} onClick={() => openEditor("new")}><Plus size={16} />{section === "vehicles" ? "Add vehicle" : "Add asset"}</button></div>
    {store.error && <p className="asset-alert" role="alert">{store.error}</p>}
    {notice && <p className="asset-notice" role="status"><CircleCheck size={16} />{notice}</p>}
    {section !== "maintenance" && section !== "vehicles" && <nav className="asset-type-links" aria-label="Asset categories">{categorySections.map(({ section: view, category, description, icon: Icon }) => {
      const records = assets.filter(asset => asset.category === category);
      const units = records.reduce((total, asset) => total + asset.quantity, 0);
      return <Link key={view} to={`/asset-management/${view}`} aria-current={section === view ? "page" : undefined}><span className="asset-item-icon"><Icon size={21} /></span><span><strong>{category}</strong><small>{description}</small></span><span className="asset-type-count">{units.toLocaleString("en-IN")}<small> {units === 1 ? "unit" : "units"}</small></span></Link>;
    })}</nav>}
    {section === "overview" && <>
      <section className="asset-summary" aria-label="Asset summary">{[
        { label: "Asset records", value: assets.length, note: "Across all locations", icon: Package },
        { label: "Recorded purchase value", value: currency(active.reduce((total, asset) => total + asset.value, 0)), note: "Vehicle costs not supplied in register", icon: Boxes },
        { label: "Available to assign", value: assets.filter(asset => asset.status === "Available").length, note: "Ready for their next assignment", icon: CircleCheck },
        { label: "Under maintenance", value: maintenance.length, note: "Service attention required", icon: Wrench },
      ].map(({ label, value, note, icon: Icon }) => <article key={label}><div><span>{label}</span><Icon size={17} /></div><strong>{value}</strong><p>{note}</p></article>)}</section>
      <div className="asset-overview-grid">
        <section className="asset-panel"><div className="asset-panel-heading"><div><h3>Your asset mix</h3><p>Active inventory by category</p></div><Boxes size={19} /></div><div className="asset-categories">{assetCategories.map(category => { const count = active.filter(asset => asset.category === category).length; return <div key={category}><div><span>{category}</span><strong>{count}<small> assets</small></strong></div><progress value={count} max={Math.max(active.length, 1)} aria-label={`${category}: ${count} of ${active.length} active assets`} /></div>; })}</div></section>
        <section className="asset-panel asset-attention"><div className="asset-panel-heading"><div><p className="asset-eyebrow">Needs attention</p><h3>Back to working order.</h3></div><Wrench size={20} /></div><p className="asset-attention-copy">{maintenance.length ? `${maintenance.length} assets are currently under maintenance. Review the next service date and coordinate their return.` : "No assets are under maintenance. Your equipment is ready to support your teams."}</p>{maintenance.slice(0, 2).map(asset => <button className="asset-service" key={asset.id} onClick={() => openEditor(asset)}><span><strong>{asset.name}</strong><small>{asset.location}</small></span><span>{dateLabel(asset.serviceDate)}<ArrowRight size={14} /></span></button>)}<Link className="asset-inline-link" to="/asset-management/maintenance">Open maintenance queue <ArrowRight size={14} /></Link></section>
      </div>
    </>}
    {section === "vehicles" ? <VehicleRegister vehicles={assets.filter(asset => asset.category === "Vehicles")} onManage={openEditor} writable={store.writable} /> : <>
    <section className="asset-panel">
      <div className="asset-panel-heading"><div><h3>{categoryView ? `${categoryView.category} register` : section === "maintenance" ? "Maintenance queue" : "Asset register"}</h3><p>{filtered.length} {filtered.length === 1 ? "asset" : "assets"}{section === "maintenance" ? " under maintenance" : " in this view"}</p></div><span className="asset-demo">Sample data</span></div>
      <div className="asset-filters"><label className="asset-search"><Search size={17} /><span className="sr-only">Search assets</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search assets, people or locations…" /></label>{section !== "maintenance" && <label><span className="sr-only">Filter by asset status</span><select value={status} onChange={event => setStatus(event.target.value)}><option value="All">All statuses</option>{assetStatuses.map(value => <option key={value}>{value}</option>)}</select></label>}<label><span className="sr-only">Filter by project</span><select value={projectFilter} onChange={event => { setProjectFilter(event.target.value); setCenterFilter(""); }}><option value="">All projects</option>{projects.map(project => <option value={project.id} key={project.id}>{project.name}</option>)}</select></label><label><span className="sr-only">Filter by centre</span><select disabled={!projectFilter} value={centerFilter} onChange={event => setCenterFilter(event.target.value)}><option value="">All centres</option>{projectCenters(projectFilter).map(center => <option value={center.id} key={center.id}>{center.name}</option>)}</select></label></div>
      {section === "branding" && brandingGroups.length > 0 && <div className="asset-branding-groups" aria-label="Branding materials by project and centre">{brandingGroups.map(group => <article key={`${group.projectId}:${group.centerId}`}><p>{projectName(group.projectId)}</p><h4>{centerName(group.projectId, group.centerId)}</h4><div><strong>{group.quantity.toLocaleString("en-IN")} <small>units</small></strong><span>{group.records} material {group.records === 1 ? "record" : "records"} · {currency(group.value)}</span></div></article>)}</div>}
      <div className="asset-table-scroll"><table><caption className="sr-only">{section === "maintenance" ? "Assets under maintenance" : "Organization asset register"}</caption><thead><tr><th scope="col">Asset</th><th scope="col">Project & centre</th><th scope="col">Location & custodian</th><th scope="col">Quantity</th><th scope="col">Status</th><th scope="col">Total purchase value</th><th scope="col">Next service</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead><tbody>{filtered.map(asset => <tr key={asset.id}><td><div className="asset-name"><span className="asset-item-icon"><Package size={18} /></span><span><strong>{asset.name}</strong><small>{asset.id} · {asset.category}</small></span></div></td><td><strong className="asset-location">{projectName(asset.projectId)}</strong><small className="asset-table-note">{centerName(asset.projectId, asset.centerId)}</small></td><td><strong className="asset-location">{asset.location}</strong><small className="asset-table-note">{asset.custodian || "No custodian assigned"}</small></td><td className="asset-value">{asset.quantity.toLocaleString("en-IN")}</td><td><span className={`asset-status asset-status--${asset.status.toLowerCase().replace(" ", "-")}`}>{asset.status}</span></td><td className="asset-value">{asset.vehicle && asset.value === 0 ? "Not recorded" : currency(asset.value)}</td><td>{dateLabel(asset.serviceDate)}</td><td><button className="asset-edit" disabled={!store.writable} onClick={() => openEditor(asset)} aria-label={`Manage ${asset.name}`}>Manage <ArrowRight size={14} /></button></td></tr>)}</tbody></table>{!filtered.length && <div className="asset-empty"><Package size={28} /><h3>No assets in this view</h3><p>{search || status !== "All" || projectFilter ? "Try a different search, project, centre or status filter." : section === "maintenance" ? "Assets marked for maintenance will appear here." : "Add your first asset to begin tracking it."}</p></div>}</div>
    </section>
    <p className="asset-footnote">Browser workspace · General inventory uses sample data; vehicle records come from the supplied register. Changes are saved in this browser.</p>
    </>}
    <Overlay open={editing !== null} onClose={() => setEditing(null)} title={draftCategory === "Vehicles" ? editing === "new" ? "Add vehicle" : "Edit vehicle" : editing === "new" ? "Add an asset" : "Manage asset"} label="Asset management" description="Keep the asset, its location and its custodian connected." size="lg">
      {editing && <form className="asset-form" onSubmit={saveAsset} key={editing === "new" ? "new" : editing.id}>
        {editing !== "new" && <p className="asset-form-id">Asset reference · {editing.id}</p>}
        <label>Asset name<input name="name" required maxLength={150} defaultValue={editing === "new" ? "" : editing.name} placeholder="e.g. Dell Latitude 5450" /></label>
        <div className="asset-form-grid"><label>Category<select name="category" value={draftCategory} onChange={event => setDraftCategory(event.target.value as Asset["category"])}>{assetCategories.map(value => <option key={value}>{value}</option>)}</select></label><label>Status<select name="status" defaultValue={editing === "new" ? "Available" : editing.status}>{assetStatuses.map(value => <option key={value}>{value}</option>)}</select></label></div>
        <div className="asset-form-grid"><label>Project{draftCategory === "Branding materials" ? " *" : ""}<select name="projectId" required={draftCategory === "Branding materials"} value={draftProject} onChange={event => { setDraftProject(event.target.value); setDraftCenter(""); }}><option value="">Organization / unassigned</option>{projects.map(project => <option value={project.id} key={project.id}>{project.name}</option>)}</select></label><label>Centre{draftCategory === "Branding materials" ? " *" : ""}<select name="centerId" required={draftCategory === "Branding materials"} disabled={!draftProject} value={draftCenter} onChange={event => setDraftCenter(event.target.value)}><option value="">Select a centre</option>{projectCenters(draftProject).map(center => <option value={center.id} key={center.id}>{center.name}</option>)}</select></label></div>
        {draftCategory === "Branding materials" && <p className="asset-form-id">Branding materials require both a project and centre. Record the total quantity and purchase value for this stock entry.</p>}
        {draftCategory === "Vehicles" && <VehicleFields vehicle={editing === "new" ? undefined : editing.vehicle} />}
        <label>Quantity<input name="quantity" type="number" required min="1" max="1000000" step="1" defaultValue={editing === "new" ? 1 : editing.quantity} /></label>
        <label>Location<input name="location" required maxLength={150} defaultValue={editing === "new" ? "" : editing.location} placeholder="Office or centre name" /></label>
        <label>Custodian<input name="custodian" maxLength={150} defaultValue={editing === "new" ? "" : editing.custodian} placeholder="Person or team responsible" /><small>Required for assets that are in use.</small></label>
        <div className="asset-form-grid"><label>Total purchase value (₹)<input name="value" type="number" required={draftCategory !== "Vehicles"} min="0" max="10000000000" step="0.01" defaultValue={editing === "new" || (editing.vehicle && editing.value === 0) ? "" : editing.value} placeholder={draftCategory === "Vehicles" ? "Not supplied in source register" : undefined} /></label><label>Next service date<input name="serviceDate" type="date" defaultValue={editing === "new" ? "" : editing.serviceDate} /></label></div>
        {error && <p className="asset-alert" role="alert">{error}</p>}
        <div className="asset-form-actions"><button type="button" className="asset-button" onClick={() => setEditing(null)}>Cancel</button><button type="submit" className="asset-button asset-button-primary" disabled={!store.writable}>{editing === "new" ? "Add asset" : "Save changes"}<ArrowRight size={15} /></button></div>
      </form>}
    </Overlay>
  </div>;
}
