// Read just the header fields the viewer needs from one local file. Pixel data is never parsed here, and identifying
// fields (names, IDs, dates, institutions) are never read at all.
import dicomParser from "dicom-parser";

const TAG = {
  modality: "x00080060",
  thickness: "x00180050",
  series: "x0020000e",
  instance: "x00200013",
  position: "x00200032",
  orientation: "x00200037",
  frameOfReference: "x00200052",
  frames: "x00280008",
  rows: "x00280010",
  cols: "x00280011",
  spacing: "x00280030",
};
const PIXELS = "x7fe00010";

function numbers(ds, tag, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const v = ds.floatString(tag, i);
    if (Number.isFinite(v)) out.push(v);
  }
  return out.length === count ? out : null;
}

/** Resolves to a small plain object, or null when the file isn't a usable single-frame image. */
export async function readHeader(file) {
  let ds;
  try {
    ds = dicomParser.parseDicom(new Uint8Array(await file.arrayBuffer()), { untilTag: PIXELS });
  } catch {
    return null;                       // not DICOM, or truncated: just skip it
  }
  const rows = ds.uint16(TAG.rows), cols = ds.uint16(TAG.cols), series = ds.string(TAG.series);
  if (!rows || !cols || !series) return null;
  return {
    file,
    series,
    frameOfReference: ds.string(TAG.frameOfReference) || "",
    orientation: numbers(ds, TAG.orientation, 6),
    position: numbers(ds, TAG.position, 3),
    instance: ds.intString(TAG.instance) ?? 0,
    frames: ds.intString(TAG.frames) ?? 1,
    modality: ds.string(TAG.modality) || "not given",
    rows,
    cols,
    spacing: numbers(ds, TAG.spacing, 2),
    thickness: ds.floatString(TAG.thickness),
  };
}
