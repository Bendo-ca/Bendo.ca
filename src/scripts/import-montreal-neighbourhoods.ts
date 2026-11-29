/** Import a manually downloaded, licence-permitted Montréal GeoJSON boundary file. */
import "dotenv/config";
import fs from "fs/promises";
import path from "path";
import mongoose from "mongoose";
import MarketDataSource from "@/models/MarketDataSource";
import Neighbourhood from "@/models/Neighbourhood";

const file = process.argv[2];
const args = new Map(process.argv.slice(3).map((arg) => { const [key, value = ""] = arg.split("="); return [key, value]; }));
const get = (name: string) => args.get(`--${name}`)?.trim() || "";
const slugify = (value: string) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
async function main() {
  if (!file) throw new Error("Provide a manually downloaded GeoJSON file.");
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required for imports.");
  const sourceUrl = get("source-url"), licence = get("licence"), period = get("period");
  if (!sourceUrl || !licence || !period) throw new Error("--source-url, --licence, and --period are required.");
  const parsed = JSON.parse(await fs.readFile(path.resolve(file), "utf8"));
  if (parsed.type !== "FeatureCollection" || !Array.isArray(parsed.features)) throw new Error("Expected a GeoJSON FeatureCollection.");
  await mongoose.connect(process.env.MONGODB_URI, { bufferCommands: false });
  const source = await MarketDataSource.findOneAndUpdate({ provider: "bendo", datasetName: "City of Montréal open-data neighbourhood boundaries", datasetVersionOrPeriod: period }, { $set: { licenceName: licence, sourceUrl, retrievedAt: new Date(), methodologyNote: "Official City of Montréal display boundaries, retained with external identifiers and attribution.", isActive: true } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  let imported = 0, skipped = 0;
  for (const feature of parsed.features) { const properties = feature.properties || {}; const name = String(properties.name || properties.nom || properties.NAME || "").trim(); const code = String(properties.id || properties.code || properties.ID || name).trim(); if (!name || !feature.geometry) { skipped++; continue; } const slug = `montreal-${slugify(code)}`; await Neighbourhood.findOneAndUpdate({ slug }, { $set: { municipality: "Montréal", provinceCode: "QC", name, externalGeographyCode: code, boundarySourceId: source._id, boundaryGeojson: feature.geometry, isActive: true } }, { upsert: true, new: true, setDefaultsOnInsert: true }); imported++; }
  console.log(JSON.stringify({ imported, skipped, sourceId: String(source._id) }, null, 2)); await mongoose.disconnect();
}
main().catch((error) => { console.error(`Boundary import failed: ${error.message}`); process.exitCode = 1; });
