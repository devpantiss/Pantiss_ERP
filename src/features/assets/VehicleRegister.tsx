import { Car, FileText, MapPin, Pencil, Search } from "lucide-react";
import { useState } from "react";
import type { Asset, VehicleDetails } from "./model";
import { emptyVehicle, vehicleSource } from "./vehicles";

const columns: { key: keyof VehicleDetails; label: string; placeholder?: string }[] = [
  { key: "sourceSerial", label: "Source serial no." },
  { key: "registration", label: "Vehicle / equipment number", placeholder: "Registration or equipment identifier" },
  { key: "ownerEngine", label: "Owner, name & engine no." },
  { key: "roadTax", label: "Road tax", placeholder: "Expiry date, Life Time or N/A" },
  { key: "fitness", label: "Fitness", placeholder: "Expiry date or N/A" },
  { key: "insurance", label: "Insurance", placeholder: "Expiry date or source entry" },
  { key: "ownership", label: "Ownership", placeholder: "Changed / Not changed / 1st owner" },
  { key: "puc", label: "PUC", placeholder: "Expiry date or N/A" },
  { key: "rto", label: "RTO" },
];

export function VehicleFields({ vehicle = emptyVehicle }: { vehicle?: VehicleDetails }) {
  return <fieldset className="vehicle-fields"><legend>Vehicle register details</legend><p>Keep source entries as written until verified against the vehicle documents.</p><div className="asset-form-grid">{columns.map(({ key, label, placeholder }) => <label key={key}>{label}<input name={`vehicle.${key}`} required={key === "registration"} maxLength={1000} defaultValue={vehicle[key]} placeholder={placeholder} /></label>)}</div><label>Verification / source notes<textarea name="vehicle.sourceNote" maxLength={1000} rows={3} defaultValue={vehicle.sourceNote} /></label></fieldset>;
}

export function VehicleRegister({ vehicles, onManage, writable }: { vehicles: Asset[]; onManage: (asset: Asset) => void; writable: boolean }) {
  const [search, setSearch] = useState("");
  const [location, setLocation] = useState("");
  const [owner, setOwner] = useState("");
  const locations = [...new Set(vehicles.map(vehicle => vehicle.location))].sort();
  const ownerName = (asset: Asset) => (asset.vehicle?.ownerEngine.split(",")[0] || "Not listed").trim().toLowerCase();
  const owners = [...new Set(vehicles.map(ownerName))].sort();
  const query = search.trim().toLowerCase();
  const filtered = vehicles.filter(asset => (!location || asset.location === location) && (!owner || ownerName(asset) === owner) && [asset.name, asset.location, ...Object.values(asset.vehicle ?? {})].join(" ").toLowerCase().includes(query));
  const withNotes = vehicles.filter(asset => asset.vehicle?.sourceNote).length;
  return <>
    <section className="vehicle-source"><span className="asset-item-icon"><FileText size={23} /></span><div><p className="asset-eyebrow">Vehicle & equipment register</p><h3>{vehicleSource.title}</h3><p>{vehicleSource.address}</p><details><summary>Source and transcription notes</summary><small>{vehicleSource.note}</small><a href="/vehicle-register-source.jpeg" target="_blank" rel="noreferrer" className="asset-inline-link">View source register <FileText size={14} /></a></details></div></section>
    <div className="vehicle-metrics"><article><Car size={18} /><strong>{vehicles.length}</strong><span>Vehicles & equipment</span></article><article><MapPin size={18} /><strong>{locations.length}</strong><span>Location entries</span></article><article><FileText size={18} /><strong>{withNotes}</strong><span>Entries with source notes</span></article></div>
    <section className="asset-panel vehicle-register"><div className="asset-panel-heading"><div><h3>Vehicle register</h3><p>{filtered.length} of {vehicles.length} entries · Original source order</p></div><span className="asset-demo">From supplied register</span></div><div className="asset-filters"><label className="asset-search"><Search size={17} /><span className="sr-only">Search vehicle register</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Vehicle number, owner, engine or location…" /></label><label><span className="sr-only">Filter vehicles by location</span><select value={location} onChange={event => setLocation(event.target.value)}><option value="">All locations</option>{locations.map(item => <option key={item}>{item}</option>)}</select></label><label><span className="sr-only">Filter vehicles by owner</span><select value={owner} onChange={event => setOwner(event.target.value)}><option value="">All owners</option>{owners.map(item => <option value={item} key={item}>{item === "coral" ? "Coral" : item === "pantiss" ? "Pantiss" : item}</option>)}</select></label></div>
      <div className="asset-table-scroll" tabIndex={0} role="region" aria-label="Vehicle register table, scroll horizontally for all columns"><table><caption className="sr-only">Vehicle register transcribed from the supplied photograph</caption><thead><tr><th scope="col">Sl. no.</th><th scope="col">Vehicle / equipment</th><th scope="col">Owner, name & engine no.</th><th scope="col">Road tax</th><th scope="col">Fitness</th><th scope="col">Insurance</th><th scope="col">Ownership</th><th scope="col">PUC</th><th scope="col">RTO</th><th scope="col">Location</th><th scope="col">Source notes</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead><tbody>{filtered.map(asset => { const vehicle = asset.vehicle ?? emptyVehicle; return <tr key={asset.id}><td>{vehicle.sourceSerial || "—"}</td><th scope="row"><strong>{asset.name}</strong><small>{vehicle.registration || "Not listed"}</small></th>{(["ownerEngine", "roadTax", "fitness", "insurance", "ownership", "puc", "rto"] as const).map(key => <td key={key}><SourceEntry value={vehicle[key]} /></td>)}<td>{asset.location}</td><td className="vehicle-source-note">{vehicle.sourceNote ? <span>{vehicle.sourceNote}</span> : "—"}</td><td><button className="asset-edit" disabled={!writable} onClick={() => onManage(asset)} aria-label={`Edit vehicle ${vehicle.registration || asset.name}`}><Pencil size={14} />Edit</button></td></tr>; })}</tbody></table>{!filtered.length && <div className="asset-empty"><Car size={28} /><h3>No matching vehicles</h3><p>Try another vehicle number, owner or location.</p></div>}</div>
    </section><p className="asset-footnote">Source dates are displayed as written. No live RTO or insurance verification is connected. Updates are saved in this browser.</p>
  </>;
}

function SourceEntry({ value }: { value: string }) {
  if (!value) return <span className="vehicle-not-listed">Not listed</span>;
  if (value.toLowerCase() === "n/a") return <span className="asset-status">N/A</span>;
  if (value.toLowerCase() === "life time") return <span className="asset-status asset-status--available">Life Time</span>;
  return <span>{value}</span>;
}
