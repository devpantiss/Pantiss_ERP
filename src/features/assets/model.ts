export const assetCategories = ["Vehicles", "Electronic items", "Branding materials", "Training equipment", "Furniture"] as const;
export const assetStatuses = ["Available", "In use", "Maintenance", "Retired", "Not recorded"] as const;
export type AssetStatus = typeof assetStatuses[number];
export interface VehicleDetails {
  sourceSerial: string;
  registration: string;
  ownerEngine: string;
  roadTax: string;
  fitness: string;
  insurance: string;
  ownership: string;
  puc: string;
  rto: string;
  sourceNote: string;
}
export interface Asset {
  id: string;
  name: string;
  category: typeof assetCategories[number];
  location: string;
  projectId: string;
  centerId: string;
  quantity: number;
  custodian: string;
  value: number;
  status: AssetStatus;
  serviceDate: string;
  vehicle?: VehicleDetails;
}

export const sampleAssets: Asset[] = [
  { id: "AST-001", name: "Dell Latitude 5450", category: "Electronic items", location: "Bhubaneswar · Head office", projectId: "", centerId: "", quantity: 1, custodian: "Ritika Sen", value: 78500, status: "In use", serviceDate: "2027-01-15" },
  { id: "AST-002", name: "Industrial sewing machine", category: "Training equipment", location: "Kalahandi · Skill centre", projectId: "", centerId: "", quantity: 1, custodian: "Centre Admin", value: 42000, status: "In use", serviceDate: "2026-12-10" },
  { id: "AST-003", name: "Epson classroom projector", category: "Electronic items", location: "Rayagada · Skill centre", projectId: "", centerId: "", quantity: 1, custodian: "", value: 56000, status: "Maintenance", serviceDate: "2026-12-03" },
  { id: "AST-004", name: "Training workstation", category: "Furniture", location: "Bhubaneswar · Head office", projectId: "", centerId: "", quantity: 1, custodian: "", value: 18000, status: "Available", serviceDate: "" },
  { id: "AST-005", name: "Field operations vehicle", category: "Vehicles", location: "Koraput · Field office", projectId: "", centerId: "", quantity: 1, custodian: "Operations team", value: 845000, status: "In use", serviceDate: "2026-12-18" },
  { id: "AST-006", name: "HP LaserJet printer", category: "Electronic items", location: "Bhubaneswar · Head office", projectId: "", centerId: "", quantity: 1, custodian: "", value: 24500, status: "Available", serviceDate: "2027-02-01" },
  { id: "AST-007", name: "Electrical training kit", category: "Training equipment", location: "Kalahandi · Skill centre", projectId: "", centerId: "", quantity: 1, custodian: "", value: 32000, status: "Maintenance", serviceDate: "2026-12-07" },
  { id: "AST-008", name: "Office desktop · legacy", category: "Electronic items", location: "Bhubaneswar · Head office", projectId: "", centerId: "", quantity: 1, custodian: "", value: 28000, status: "Retired", serviceDate: "" },
  { id: "BRD-001", name: "Centre entrance signboard", category: "Branding materials", location: "Centre entrance", projectId: "FIN-SKI-01", centerId: "angul", quantity: 2, custodian: "Centre Admin", value: 12000, status: "In use", serviceDate: "" },
  { id: "BRD-002", name: "Mobilization brochures", category: "Branding materials", location: "Centre store", projectId: "FIN-SKI-01", centerId: "angul", quantity: 500, custodian: "", value: 4500, status: "Available", serviceDate: "" },
  { id: "BRD-003", name: "Programme standees", category: "Branding materials", location: "Reception", projectId: "FIN-SKI-01", centerId: "keonjhar", quantity: 4, custodian: "Centre Admin", value: 8000, status: "In use", serviceDate: "" },
  { id: "BRD-004", name: "Community campaign banners", category: "Branding materials", location: "Project office store", projectId: "FIN-LIV-01", centerId: "FIN-LIV-01:office", quantity: 12, custodian: "", value: 9600, status: "Available", serviceDate: "" },
];

export function assetError(asset: Asset): string | null {
  if (![asset.id, asset.name, asset.location].every(value => typeof value === "string" && value.trim().length > 0 && value.length <= 150)) return "Enter an asset name and location (up to 150 characters).";
  if (!assetCategories.includes(asset.category) || !assetStatuses.includes(asset.status)) return "Choose a valid category and status.";
  if (![asset.projectId, asset.centerId].every(value => typeof value === "string" && value.length <= 150)) return "Choose a valid project and centre.";
  if (asset.centerId && !asset.projectId) return "Choose a project before selecting a centre.";
  if (asset.category === "Branding materials" && (!asset.projectId || !asset.centerId)) return "Branding materials must be assigned to a project and centre.";
  if (!Number.isSafeInteger(asset.quantity) || asset.quantity < 1 || asset.quantity > 1000000) return "Quantity must be a whole number between 1 and 1,000,000.";
  if (asset.vehicle !== undefined && (!asset.vehicle || typeof asset.vehicle !== "object" || !["sourceSerial", "registration", "ownerEngine", "roadTax", "fitness", "insurance", "ownership", "puc", "rto", "sourceNote"].every(key => typeof asset.vehicle?.[key as keyof VehicleDetails] === "string" && asset.vehicle[key as keyof VehicleDetails].length <= 1000))) return "Enter valid vehicle register details.";
  if (!Number.isFinite(asset.value) || asset.value < 0 || asset.value > 1e10) return "Enter a purchase value between ₹0 and ₹10 billion.";
  if (typeof asset.custodian !== "string" || asset.custodian.length > 150) return "Enter a valid custodian.";
  if (asset.status === "In use" && !asset.custodian.trim()) return "Assign a custodian before marking an asset as in use.";
  if (typeof asset.serviceDate !== "string" || (asset.serviceDate && (!/^\d{4}-\d{2}-\d{2}$/.test(asset.serviceDate) || !Number.isFinite(Date.parse(asset.serviceDate)) || new Date(asset.serviceDate).toISOString().slice(0, 10) !== asset.serviceDate))) return "Enter a valid service date.";
  return null;
}

export function isAssetList(value: unknown): value is Asset[] {
  return Array.isArray(value) && value.every(item => item !== null && typeof item === "object" && !assetError(item as Asset)) && new Set(value.map(item => item.id)).size === value.length;
}

// shortcut: legacy records retain an unassigned project/centre until a manager assigns them.
export function migrateAssets(value: unknown): Asset[] | null {
  if (!Array.isArray(value)) return null;
  const migrated = value.map(item => {
    if (!item || typeof item !== "object") return item;
    return { ...item, category: item.category === "IT equipment" ? "Electronic items" : item.category,
      projectId: item.projectId === undefined ? "" : item.projectId,
      centerId: item.centerId === undefined ? "" : item.centerId,
      quantity: item.quantity === undefined ? 1 : item.quantity };
  });
  return isAssetList(migrated) ? migrated : null;
}

export interface AssetScope { category?: string; projectId?: string; centerId?: string }

export function filterAssets(assets: Asset[], search: string, status: string, maintenanceOnly = false, scope: AssetScope = {}) {
  const query = search.trim().toLowerCase();
  return assets.filter(asset => (!scope.category || asset.category === scope.category) && (!scope.projectId || asset.projectId === scope.projectId) && (!scope.centerId || asset.centerId === scope.centerId) && (!maintenanceOnly || asset.status === "Maintenance") && (status === "All" || asset.status === status) && [asset.id, asset.name, asset.category, asset.location, asset.custodian, ...Object.values(asset.vehicle ?? {})].join(" ").toLowerCase().includes(query));
}

export function groupBrandingAssets(assets: Asset[]) {
  const groups = new Map<string, { projectId: string; centerId: string; records: number; quantity: number; value: number }>();
  for (const asset of assets.filter(item => item.category === "Branding materials")) {
    const key = JSON.stringify([asset.projectId, asset.centerId]);
    const group = groups.get(key) ?? { projectId: asset.projectId, centerId: asset.centerId, records: 0, quantity: 0, value: 0 };
    groups.set(key, { ...group, records: group.records + 1, quantity: group.quantity + asset.quantity, value: group.value + asset.value });
  }
  return [...groups.values()];
}
