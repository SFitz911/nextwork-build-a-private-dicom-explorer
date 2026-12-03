// Cornerstone3D setup: three orthographic planes plus one 3D panel, all showing the same cached volume.
import dicomImageLoader, { init as initLoader } from "@cornerstonejs/dicom-image-loader";
import * as cs from "@cornerstonejs/core";
import * as tools from "@cornerstonejs/tools";

const ENGINE = "local-dicom-engine";
const VOLUME = "cornerstoneStreamingImageVolume:local-series";
const PLANES = { axial: "AXIAL", sagittal: "SAGITTAL", coronal: "CORONAL" };
const THREE_D = "volume-3d";
const { MouseBindings } = tools.Enums;
const PRIMARY = [{ mouseButton: MouseBindings.Primary }];

let engine, planeTools;

export const presetNames = () => cs.CONSTANTS.VIEWPORT_PRESETS.map(p => p.name);

export async function start() {
  await initLoader();
  await cs.init();
  await tools.init();
  for (const T of [tools.WindowLevelTool, tools.LengthTool, tools.StackScrollTool, tools.TrackballRotateTool]) tools.addTool(T);

  engine = new cs.RenderingEngine(ENGINE);
  const { ViewportType, OrientationAxis } = cs.Enums;
  const black = [0, 0, 0];
  engine.setViewports([
    ...Object.entries(PLANES).map(([id, axis]) => ({
      viewportId: id, type: ViewportType.ORTHOGRAPHIC, element: document.getElementById(id),
      defaultOptions: { orientation: OrientationAxis[axis], background: black },
    })),
    { viewportId: THREE_D, type: ViewportType.VOLUME_3D, element: document.getElementById(THREE_D),
      defaultOptions: { orientation: OrientationAxis.CORONAL, background: black } },
  ]);

  // 2D planes: drag = window/level (or ruler when picked), wheel = move through slices.
  planeTools = tools.ToolGroupManager.createToolGroup("planes");
  planeTools.addTool(tools.WindowLevelTool.toolName);
  planeTools.addTool(tools.LengthTool.toolName, { volumeId: VOLUME });
  planeTools.addTool(tools.StackScrollTool.toolName);
  for (const id of Object.keys(PLANES)) planeTools.addViewport(id, ENGINE);
  planeTools.setToolActive(tools.WindowLevelTool.toolName, { bindings: PRIMARY });
  planeTools.setToolPassive(tools.LengthTool.toolName);
  planeTools.setToolActive(tools.StackScrollTool.toolName, { bindings: [{ mouseButton: MouseBindings.Wheel }] });

  // 3D panel: drag = rotate.
  const spin = tools.ToolGroupManager.createToolGroup("spin");
  spin.addTool(tools.TrackballRotateTool.toolName);
  spin.addViewport(THREE_D, ENGINE);
  spin.setToolActive(tools.TrackballRotateTool.toolName, { bindings: PRIMARY });
}

/** Loads the ordered slices (File objects stay in the browser) and shows them in all four panels. */
export async function show(slices, preset, onStep = () => {}) {
  const ids = slices.map(s => dicomImageLoader.wadouri.fileManager.add(s.file));
  onStep(`Preloading ${ids.length} slices in this browser…`);
  await Promise.all(cs.imageLoader.loadAndCacheImages(ids));    // every slice decoded before the volume is built
  onStep("Building the volume…");
  const volume = await cs.volumeLoader.createAndCacheVolume(VOLUME, { imageIds: ids });
  volume.load();
  const all = [...Object.keys(PLANES), THREE_D];
  await cs.setVolumesForViewports(engine, [{ volumeId: VOLUME }], all);
  setPreset(preset);
  engine.renderViewports(all);
}

export function setPreset(name) {
  const vp = engine.getViewport(THREE_D);
  vp.setProperties({ preset: name });
  vp.render();
}

/** "window" or "ruler" takes the primary mouse button on the 2D planes. */
export function useTool(which) {
  const chosen = which === "ruler" ? tools.LengthTool : tools.WindowLevelTool;
  for (const T of [tools.WindowLevelTool, tools.LengthTool]) planeTools.setToolPassive(T.toolName, { removeAllBindings: true });
  planeTools.setToolActive(chosen.toolName, { bindings: PRIMARY });
}
