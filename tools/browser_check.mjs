// Browser check run in headless Chrome through Playwright (this Linux box has no Safari).
// The folder is handed to the page through the file input, the same browser-granted path as the picker.
// Prints only counts and status text: no filenames, identifiers or header values.
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
const [url, folder, outDir] = process.argv.slice(2);
const files = fs.readdirSync(folder).map((f) => path.join(folder, f));
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome",
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [], requests = new Set();
page.on("pageerror", (e) => errors.push(String(e)));
page.on("request", (r) => requests.add(new URL(r.url()).host));
await page.goto(url);
await page.waitForFunction(() => document.getElementById("status").textContent.startsWith("Ready"), null, { timeout: 60000 });
console.log("init status:", await page.textContent("#status"));
console.log("preset options:", await page.$$eval("#preset-select option", (o) => o.length), "first:", await page.inputValue("#preset-select"));
await page.setInputFiles("#folder-input", folder);  // a whole directory, as the folder picker grants
console.log("files in selected folder:", files.length);
await page.waitForFunction(() => /^(Loaded|Load stopped)/.test(document.getElementById("status").textContent), null, { timeout: 180000 });
const st = await page.textContent("#status"); console.log("load status:", st);
const stats = await page.$$eval(".stats dd", (d) => d.map((x) => x.textContent));
console.log("stats (modality, slices, matrix, spacing, thickness):", JSON.stringify(stats));
console.log("controls enabled:", !(await page.isDisabled("#window-button")), !(await page.isDisabled("#ruler-button")), !(await page.isDisabled("#preset-select")));
await page.waitForTimeout(2500);
fs.mkdirSync(outDir, { recursive: true });
for (const id of ["axial", "sagittal", "coronal", "volume-3d"]) await page.locator("#" + id).screenshot({ path: `${outDir}/panel-${id}.png` });
await page.screenshot({ path: `${outDir}/viewer-loaded.png` });
// Window/level: drag on axial with the default/Window tool.
const box = async (id) => page.locator("#" + id).boundingBox();
let b = await box("axial");
await page.click("#window-button");
await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
await page.mouse.move(b.x + b.width / 2 + 120, b.y + b.height / 2 + 60, { steps: 10 }); await page.mouse.up();
await page.waitForTimeout(800);
await page.locator("#axial").screenshot({ path: `${outDir}/panel-axial-window-level.png` });
// Ruler: measure across the phantom body on the coronal view.
await page.click("#ruler-button");
b = await box("axial");
await page.mouse.move(b.x + b.width * 0.25, b.y + b.height / 2); await page.mouse.down();
await page.mouse.move(b.x + b.width * 0.75, b.y + b.height / 2, { steps: 12 }); await page.mouse.up();
await page.waitForTimeout(800);
await page.locator("#axial").screenshot({ path: `${outDir}/panel-axial-ruler.png` });
const rulerText = await page.locator("#axial svg text").allTextContents().catch(() => []);
console.log("ruler annotation text:", JSON.stringify(rulerText.filter((t) => /mm/.test(t))));
// Rotate 3D and switch preset.
b = await box("volume-3d");
await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
await page.mouse.move(b.x + b.width / 2 + 90, b.y + b.height / 2 + 30, { steps: 10 }); await page.mouse.up();
const opts = await page.$$eval("#preset-select option", (o) => o.map((x) => x.value));
const alt = opts.find((v) => /MR-Default|CT-Soft|CT-MIP/.test(v)) || opts[1];
await page.selectOption("#preset-select", alt); await page.waitForTimeout(1500);
await page.locator("#volume-3d").screenshot({ path: `${outDir}/panel-volume-3d-rotated-${alt}.png` });
console.log("3D rotated + preset switched to:", alt);
console.log("hosts requested:", JSON.stringify([...requests]));
console.log("page errors:", errors.length, errors.slice(0, 3).join(" | ").slice(0, 300));
await browser.close();
process.exit(st.startsWith("Loaded") && errors.length === 0 ? 0 : 1);
