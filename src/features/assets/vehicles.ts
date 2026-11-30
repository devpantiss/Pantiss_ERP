import type { Asset, VehicleDetails } from "./model";

export const vehicleSource = {
  title: "Coral Mines & Shipping Pvt. Ltd. & Pantiss Foundation",
  address: "Plot no. 1215/1500, Bari, Khandagiri, Khordha, Bhubaneswar",
  note: "Transcribed from the supplied vehicle register photograph. Dates and identifiers are source entries, not verified document validity. Blank cells are shown as not listed. Original serial numbers are retained, including duplicate 14.",
};

type SourceRow = [serial: string, name: string, registration: string, ownerEngine: string, roadTax: string, fitness: string, insurance: string, ownership: string, puc: string, rto: string, location: string, note?: string];
const rows: SourceRow[] = [
  ["1", "Volvo Tipper", "OD35D 3685", "Coral, 832909", "EXP-30-Sep-26", "17-Sep-25", "28-08-2027", "CHANGED", "EXP-19-10-25", "", "Keonjhar"],
  ["2", "Electric vehicle", "OD 02CF8410", "", "", "15-05-2038", "29-Jan-27", "", "N/A", "", "BBSR", "Vehicle model, owner/engine, road tax and ownership are not listed."],
  ["3", "Bolero Pick-up", "OD24B-2256", "Coral, GHG1C23297", "Life Time", "EXP-24-04-21", "02-02-2027", "CHANGED", "EXP-24-01-27", "BBSR", "Kalahandi", "Owner/engine identifier requires verification against the original document."],
  ["4", "Tata LPK Tipper", "OR02BB-4037", "Coral, 90L62812293", "EXP.31-03-2025", "Expired-12-12-25", "Expired-02-12-25", "CHANGED", "EXP-08-04-25", "", "Keonjhar", "Engine identifier requires verification against the original document."],
  ["5", "Mini Truck · Tata LPT-309", "OD 05D2-2752", "Coral, 497TC92DWY820893", "EXP-23-03-25", "EXP-05-SEP-25", "EXP,04-06-25", "CHANGED", "EXP-12-0925", "", "Chandama", "Registration, engine identifier and PUC entry (EXP-12-0925) are unclear; verify before updating."],
  ["6", "HF Delux · Bike", "OD 03M 1247", "Coral, HA11ENJGH04113", "Life Time", "N/A", "09-04-2026", "CHANGED", "02-04-2025", "", "TH, Rampur", "Engine identifier is wrapped in the photograph; verify the transcription."],
  ["7", "Hero Bike Glamour", "OR02BL-4154", "Coral, JA06EEAGM10184", "Life Time", "EXP-31-12-2025", "EXP-08-04-2026", "CHANGED", "08-04-2026", "BBSR", "Keonjhar", "Engine identifier is wrapped in the photograph; verify the transcription."],
  ["8", "Mahindra Xylo", "OR02BM7200", "Coral, BVA4L24072", "Life Time", "EXP,16-01-2026", "EXP-25-04-25", "NOT CHANGED", "EXP-18-04-20", "", "Keonjhar", "Location is handwritten as ditto (-do-); interpreted as Keonjhar from the preceding row."],
  ["9", "Mercedes-Benz Car", "OD02AM-7135", "Coral, PB149317866", "31-Jul-32", "24-Jul-32", "27-Dec-26", "CHANGED", "24-May-26", "BBSR", "BBSR"],
  ["10", "Traveler Bus", "OD02AJ-1126", "Pantiss, D560009428", "Life Time", "05-Jan-27", "11-12-2026", "NOT CHANGED", "28-01-2027", "BBSR", "BBSR"],
  ["11", "Volvo EC210 BLC · Excavator", "EC2-10-0001", "CORAL", "Life Time", "N/A", "EXP-10-01-26", "CHANGED", "EXP-04-04-26", "", "Chandama", "Equipment identifier transcribed from the vehicle-number cell; engine number not listed."],
  ["12", "Toyota Fortuner", "OD33AM7922", "Pantiss, 1GDA791109", "Life Time", "10-07-2027", "09-04-2027", "1ST OWNER", "09-04-2027", "BBSR", "BBSR", "Owner/engine identifier requires verification against the original document."],
  ["14", "Mahindra Tourister Bus", "OD02V6774", "Pantiss, GUF4C76395", "EXP-31-03-26", "EXP-08-04-25", "EXP-01-01-2027", "NOT CHANGED", "04-03-2026", "BBSR", "Chandama", "Source serial 14 appears twice. Engine identifier requires verification."],
  ["13", "Mahindra Xylo", "OD02T-4985", "Pantiss, MLE4J13803", "Life Time", "06-07-2026", "08-07-2026", "CHANGED", "10-07-2026", "BBSR", "Kalahandi", "Serial appears after 14 in the photograph; engine identifier requires verification."],
  ["14", "Eicher Truck", "OD-02-BH-7524", "Pantiss", "12-08-2025", "07-02-2026", "26-12-2026", "NOT CHANGED", "22-06-2026", "", "Under Rep.", "Source serial 14 appears twice. Engine number and physical location are not listed; location cell says Under Rep."],
  ["15", "Hydraulic Excavator · BLC", "EL2-10", "PANTISS", "Life Time", "20-05-2026", "10-12-2025", "CHANGED", "16-06-2026", "", "Chandama", "Equipment identifier appears as EL2-10; spelling and engine number require verification."],
];

export const sourceVehicles: Asset[] = rows.map(([sourceSerial, name, registration, ownerEngine, roadTax, fitness, insurance, ownership, puc, rto, location, sourceNote = ""], index) => ({
  id: `VEH-SOURCE-${String(index + 1).padStart(3, "0")}`,
  name, category: "Vehicles", location, projectId: "", centerId: "", quantity: 1,
  custodian: "", value: 0, status: location === "Under Rep." ? "Maintenance" : "Not recorded", serviceDate: "",
  vehicle: { sourceSerial, registration, ownerEngine, roadTax, fitness, insurance, ownership, puc, rto, sourceNote },
}));

export const emptyVehicle: VehicleDetails = { sourceSerial: "", registration: "", ownerEngine: "", roadTax: "", fitness: "", insurance: "", ownership: "", puc: "", rto: "", sourceNote: "" };

export function mergeVehicleRegister(assets: Asset[]): Asset[] {
  // shortcut: replace only the unchanged demo vehicle; retain any edited or user-created vehicles.
  const records = assets.filter(asset => !(asset.id === "AST-005" && asset.name === "Field operations vehicle" && asset.location === "Koraput · Field office" && asset.custodian === "Operations team" && asset.category === "Vehicles" && asset.value === 845000 && asset.status === "In use" && asset.serviceDate === "2026-12-18" && asset.projectId === "" && asset.centerId === "" && asset.quantity === 1 && !asset.vehicle));
  const ids = new Set(records.map(asset => asset.id));
  return [...records, ...sourceVehicles.filter(asset => !ids.has(asset.id))];
}
