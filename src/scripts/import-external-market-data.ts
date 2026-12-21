/**
 * Imports manually downloaded CMHC or Statistics Canada CSV/XLSX exports.
 * This script deliberately has no network code.
 *
 * npm run market:import-cmhc -- ./cmhc-rental-market.csv --source-url=... --licence=...
 * npm run market:import-statcan -- ./statcan-46-10-0092-01.xlsx --source-url=... --licence=...
 */
import "dotenv/config";
import ExcelJS from "exceljs";
import mongoose from "mongoose";
import path from "path";
import MarketDataSource from "@/models/MarketDataSource";
import ExternalMarketObservation from "@/models/ExternalMarketObservation";

type Provider = "cmhc" | "statcan";
const provider = process.argv[2] as Provider;
const input = process.argv[3];
const args = new Map(process.argv.slice(4).map((arg) => { const [key, value = ""] = arg.split("="); return [key, value]; }));
const option = (name: string) => args.get(`--${name}`)?.trim() || "";
const required = ["external_geography_code", "geography_name", "geography_type", "period_start", "period_end", "metric_name", "metric_value"];
const optional = ["municipality", "province_code", "unit_type", "bedrooms_group", "metric_unit"];
const normalize = (value: unknown) => String(value ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
const val = (row: Record<string, unknown>, name: string) => String(row[name] ?? "").trim();

async function rowsFromFile(file: string) {
  const workbook = new ExcelJS.Workbook();
  if (/\.csv$/i.test(file)) await workbook.csv.readFile(file);
  else if (/\.xlsx$/i.test(file)) await workbook.xlsx.readFile(file);
  else throw new Error("Only .csv and .xlsx files are accepted.");
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new Error("The workbook contains no worksheet.");
  const headerRow = sheet.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, number) => { headers[number - 1] = normalize(cell.text); });
  const missing = required.filter((name) => !headers.includes(name));
  if (missing.length) throw new Error(`Source schema changed or is unsupported. Missing required columns: ${missing.join(", ")}. Expected columns: ${[...required, ...optional].join(", ")}.`);
  const rows: Record<string, unknown>[] = [];
  sheet.eachRow((row, rowNumber) => { if (rowNumber > 1 && (row.values as unknown[]).some((value, i) => i > 0 && String(value ?? "").trim())) { const record: Record<string, unknown> = {}; headers.forEach((header, i) => { if (header) record[header] = row.getCell(i + 1).text; }); rows.push(record); } });
  return rows;
}

async function main() {
  if (provider !== "cmhc" && provider !== "statcan") throw new Error("First argument must be cmhc or statcan.");
  if (!input) throw new Error("Provide the path to a manually downloaded CSV or XLSX file.");
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required for imports.");
  const sourceUrl = option("source-url"); const licence = option("licence"); const period = option("period");
  if (!sourceUrl || !licence || !period) throw new Error("--source-url, --licence, and --period are required to preserve provenance.");
  await mongoose.connect(process.env.MONGODB_URI, { bufferCommands: false });
  const rows = await rowsFromFile(path.resolve(input));
  const datasetName = provider === "cmhc" ? "CMHC Rental Market Survey" : "Statistics Canada 46-10-0092-01";
  const source = await MarketDataSource.findOneAndUpdate({ provider, datasetName, datasetVersionOrPeriod: period }, { $set: { licenceName: licence, sourceUrl, retrievedAt: new Date(), methodologyNote: provider === "statcan" ? "Montréal-CMA-level quarterly trend benchmark only; never a neighbourhood measure." : "CMHC-defined market geography; do not represent it as a municipal neighbourhood where boundaries differ.", isActive: true } }, { new: true, upsert: true, setDefaultsOnInsert: true });
  const counts = { imported: 0, skipped: 0, invalid: 0, updated: 0 };
  for (const [index, row] of rows.entries()) {
    const metricValue = Number(val(row, "metric_value"));
    const starts = new Date(val(row, "period_start")); const ends = new Date(val(row, "period_end"));
    if (!Number.isFinite(metricValue) || Number.isNaN(starts.valueOf()) || Number.isNaN(ends.valueOf())) { counts.invalid++; console.warn(`INVALID row ${index + 2}: metric_value and periods must be valid.`); continue; }
    if (provider === "statcan" && !/montreal|montréal/i.test(val(row, "geography_name"))) { counts.skipped++; console.warn(`SKIPPED row ${index + 2}: Statistics Canada data is limited to Montréal CMA.`); continue; }
    const filter = { marketDataSourceId: source._id, externalGeographyCode: val(row, "external_geography_code"), periodStart: starts, unitType: val(row, "unit_type") || null, bedroomsGroup: val(row, "bedrooms_group") || null, metricName: val(row, "metric_name") };
    const result = await ExternalMarketObservation.updateOne(filter, { $set: { ...filter, geographyName: val(row, "geography_name"), geographyType: val(row, "geography_type"), municipality: val(row, "municipality") || undefined, provinceCode: val(row, "province_code") || "QC", periodEnd: ends, metricValue, metricUnit: val(row, "metric_unit") || undefined, rawMetadata: row } }, { upsert: true });
    if (result.upsertedCount) counts.imported++; else if (result.modifiedCount) counts.updated++; else counts.skipped++;
  }
  console.log(JSON.stringify({ provider, file: input, sourceId: String(source._id), rows: rows.length, ...counts }, null, 2));
  await mongoose.disconnect();
}
main().catch((error) => { console.error(`Import failed: ${error.message}`); process.exitCode = 1; });
