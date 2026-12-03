// Private DICOM explorer: wires the page to the header reader, the series picker and the viewer.
// Files arrive only through the folder input and are never sent anywhere.
import "./style.css";
import { readHeader } from "./headers.js";
import { geometry, pickSeries } from "./series.js";
import * as viewer from "./viewer.js";

const $ = id => document.getElementById(id);
const say = text => { $("status").textContent = text; };
const controls = [$("window-button"), $("ruler-button"), $("preset-select")];
let loaded = false;

function fillPresets() {
  const names = viewer.presetNames();
  $("preset-select").replaceChildren(...names.map(n => new Option(n, n)));
  $("preset-select").value = names.includes("CT-Bone") ? "CT-Bone" : names[0];
}

async function open(files) {
  if (loaded) throw new Error("reload the page to open another folder");
  $("folder-input").disabled = true;
  const headers = [];
  for (const [i, f] of files.entries()) {
    const h = await readHeader(f);
    if (h) headers.push(h);
    if (i % 25 === 24 || i === files.length - 1) say(`Reading headers locally: ${i + 1} / ${files.length}`);
  }
  const slices = pickSeries(headers);
  await viewer.show(slices, $("preset-select").value, say);
  for (const [k, v] of Object.entries(geometry(slices))) $(`stat-${k}`).textContent = v;
  loaded = true;
  controls.forEach(c => { c.disabled = false; });
  say(`Loaded ${slices.length} slices. Nothing left this browser.`);
}

function pick(which) {
  viewer.useTool(which);
  $("window-button").classList.toggle("active", which === "window");
  $("ruler-button").classList.toggle("active", which === "ruler");
}

$("folder-input").addEventListener("change", e => {
  const files = [...e.target.files];
  if (files.length) open(files).catch(err => say(`Load stopped: ${err.message ?? err}`));
});
$("window-button").addEventListener("click", () => pick("window"));
$("ruler-button").addEventListener("click", () => pick("ruler"));
$("preset-select").addEventListener("change", e => { if (loaded) viewer.setPreset(e.target.value); });

viewer.start()
  .then(() => { fillPresets(); say("Ready: pick a folder of DICOM files."); })
  .catch(err => say(`Could not start the viewer: ${err.message ?? err}`));
