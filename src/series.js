// Pick the one series worth turning into a volume, and put its slices in spatial order.

function sameStack(h) {
  // Slices only stack into one volume if they share series, frame of reference, orientation and matrix.
  const o = h.orientation ? h.orientation.map(v => v.toFixed(4)).join(",") : "?";
  return `${h.series}#${h.frameOfReference}#${o}#${h.rows}x${h.cols}`;
}

function normal(o) {
  // The slice normal is the cross product of the row and column direction cosines.
  const [a, b, c, d, e, f] = o;
  return [b * f - c * e, c * d - a * f, a * e - b * d];
}

/** Orders slices by their position along the normal when every slice has one, otherwise by instance number. */
export function orderSlices(slices) {
  const withGeometry = slices.every(s => s.position && s.orientation);
  if (withGeometry) {
    const n = normal(slices[0].orientation);
    const depth = s => s.position[0] * n[0] + s.position[1] * n[1] + s.position[2] * n[2];
    return [...slices].sort((x, y) => depth(x) - depth(y));
  }
  return [...slices].sort((x, y) => x.instance - y.instance || x.file.name.localeCompare(y.file.name));
}

/** The biggest stack of single-frame slices. Throws if there isn't one with at least two slices. */
export function pickSeries(headers) {
  const stacks = new Map();
  for (const h of headers) {
    if (h.frames !== 1) continue;      // enhanced multi-frame objects need a different loader path
    const key = sameStack(h);
    stacks.set(key, [...(stacks.get(key) || []), h]);
  }
  let best = [];
  for (const stack of stacks.values()) if (stack.length > best.length) best = stack;
  if (best.length < 2) throw new Error("no series with two or more single-frame slices in this folder");
  return orderSlices(best);
}

/** The only facts the side panel shows: nothing that identifies a person. */
export function geometry(slices) {
  const s = slices[0];
  const mm = v => `${v.toFixed(3)} mm`;
  return {
    modality: s.modality,
    slices: String(slices.length),
    matrix: `${s.rows} × ${s.cols}`,
    spacing: s.spacing ? s.spacing.map(v => v.toFixed(3)).join(" × ") + " mm" : "not given",
    thickness: Number.isFinite(s.thickness) ? mm(s.thickness) : "not given",
  };
}
