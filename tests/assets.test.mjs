import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assetError, filterAssets, groupBrandingAssets, isAssetList, migrateAssets, sampleAssets } from "../src/features/assets/model.ts";

test("saved asset records reject malformed data, duplicate IDs and invalid assignments", () => {
  assert.equal(isAssetList(sampleAssets), true);
  for (const data of [null, {}, [null], [{}], [{ ...sampleAssets[0], value: -1 }], [{ ...sampleAssets[0], status: "Unknown" }], [{ ...sampleAssets[0], custodian: " " }], [sampleAssets[0], sampleAssets[0]]]) assert.equal(isAssetList(data), false);
  assert.match(assetError({ ...sampleAssets[0], serviceDate: "2026-02-30" }), /date/);
  assert.equal(assetError({ ...sampleAssets[0], status: "Available", custodian: "", value: 0, serviceDate: "" }), null);
});

test("asset search combines status, custodian and maintenance scope", () => {
  assert.deepEqual(filterAssets(sampleAssets, " ritika ", "All").map(asset => asset.id), ["AST-001"]);
  assert.equal(filterAssets(sampleAssets, "", "Maintenance").length, 2);
  assert.equal(filterAssets(sampleAssets, "KALAHANDI", "All", true).length, 1);
  assert.equal(filterAssets(sampleAssets, "nothing matches", "All").length, 0);
  assert.equal(filterAssets(sampleAssets, "", "In use", true).length, 0);
});

test("asset manager demo role is unique and assigned to its module", () => {
  const { users } = JSON.parse(readFileSync(new URL("../dummy-users.json", import.meta.url)));
  const accounts = users.filter(user => user.moduleId === "asset-management");
  assert.equal(accounts.length, 1);
  assert.equal(accounts[0].role, "asset-manager");
  assert.equal(new Set(users.map(user => user.id)).size, users.length);
});


test("legacy assets migrate without losing records or inventing assignments", () => {
  const { projectId, centerId, quantity, ...legacy } = sampleAssets[0];
  const migrated = migrateAssets([{ ...legacy, category: "IT equipment" }]);
  assert.equal(migrated.length, 1);
  assert.equal(migrated[0].id, legacy.id);
  assert.equal(migrated[0].category, "Electronic items");
  assert.equal(migrated[0].quantity, 1);
  assert.equal(migrated[0].projectId, "");
  assert.equal(migrated[0].centerId, "");
  assert.equal(migrateAssets([{ ...legacy, category: "Unknown" }]), null);
  assert.equal(migrateAssets([{ ...sampleAssets[0], quantity: null }]), null);
  assert.deepEqual(migrateAssets([]), []);
});

test("branding requires project, centre and valid whole quantities", () => {
  const branding = sampleAssets.find(asset => asset.category === "Branding materials");
  assert.equal(assetError(branding), null);
  assert.match(assetError({ ...branding, projectId: "", centerId: "" }), /project and centre/);
  assert.match(assetError({ ...branding, centerId: "" }), /project and centre/);
  for (const quantity of [0, -1, 1.5, NaN, 1000001]) assert.match(assetError({ ...branding, quantity }), /Quantity/);
});

test("category and project-centre scopes remain separate and branding totals count units", () => {
  const scoped = filterAssets(sampleAssets, "", "All", false, { category: "Branding materials", projectId: "FIN-SKI-01", centerId: "angul" });
  assert.equal(scoped.length, 2);
  assert.deepEqual(groupBrandingAssets(scoped), [{ projectId: "FIN-SKI-01", centerId: "angul", records: 2, quantity: 502, value: 16500 }]);
  assert.equal(filterAssets(sampleAssets, "", "All", false, { category: "Vehicles" }).length, 1);
  assert.equal(filterAssets(sampleAssets, "", "All", false, { category: "Electronic items" }).length, 4);
  assert.equal(filterAssets(sampleAssets, "", "All", false, { projectId: "FIN-LIV-01", centerId: "angul" }).length, 0);
  assert.equal(groupBrandingAssets(sampleAssets).length, 3);
});

test("vehicle photograph import preserves all 16 rows, source serials and literal document entries", async () => {
  const { sourceVehicles } = await import("../src/features/assets/vehicles.ts");
  assert.equal(sourceVehicles.length, 16);
  assert.equal(isAssetList(sourceVehicles), true);
  assert.equal(new Set(sourceVehicles.map(asset => asset.id)).size, 16);
  assert.equal(sourceVehicles.filter(asset => asset.vehicle.sourceSerial === "14").length, 2);
  assert.equal(sourceVehicles[4].vehicle.puc, "EXP-12-0925");
  assert.match(sourceVehicles[4].vehicle.sourceNote, /unclear/);
  assert.equal(sourceVehicles[7].location, "Keonjhar");
  assert.match(sourceVehicles[7].vehicle.sourceNote, /ditto/);
  assert.equal(sourceVehicles[1].vehicle.puc, "N/A");
  assert.equal(sourceVehicles[1].vehicle.ownerEngine, "");
  assert.equal(sourceVehicles[9].vehicle.roadTax, "Life Time");
  assert.equal(sourceVehicles[14].status, "Maintenance");
  assert.equal(sourceVehicles[0].status, "Not recorded");
  assert.equal(filterAssets(sourceVehicles, "OD02AM-7135", "All").length, 1);
});

test("vehicle import is repeatable and preserves saved edits and non-vehicle assets", async () => {
  const { mergeVehicleRegister, sourceVehicles } = await import("../src/features/assets/vehicles.ts");
  const initial = mergeVehicleRegister(sampleAssets);
  assert.equal(initial.filter(asset => asset.category === "Vehicles").length, 16);
  assert.equal(initial.some(asset => asset.id === "AST-005"), false);
  assert.deepEqual(mergeVehicleRegister(initial), initial);
  const edited = { ...sourceVehicles[0], vehicle: { ...sourceVehicles[0].vehicle, insurance: "User-verified date" } };
  const preserved = mergeVehicleRegister([sampleAssets[0], edited]);
  assert.equal(preserved.find(asset => asset.id === edited.id).vehicle.insurance, "User-verified date");
  assert.deepEqual(preserved[0], sampleAssets[0]);
  const customDemo = { ...sampleAssets.find(asset => asset.id === "AST-005"), location: "User-updated location" };
  assert.ok(mergeVehicleRegister([customDemo]).some(asset => asset.id === customDemo.id));
  assert.equal(isAssetList([{ ...sourceVehicles[0], vehicle: { ...sourceVehicles[0].vehicle, puc: null } }]), false);
});
