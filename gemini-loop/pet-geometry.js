// Pure, top-down logical geometry shared by the browser, embedded host and macOS.
// rcWork/visibleFrame already exclude taskbars, menu bars and reserved desktop areas.
function createPetGeometry() {
  var rest = { left: 245 / 720, top: 108 / 480, right: 474 / 720, bottom: 459 / 480 };
  // Dock and peek artwork share a hard crop at these columns of the 720px source.
  var edgeCut = { left: 264 / 720, right: 456 / 720 };
  function layout(size, width, height, orb) {
    size = Math.max(180, Math.min(340, Math.round(Number(size) || 240)));
    width = width || Math.max(432, Math.round(size * 1.5) + 56);
    height = height || size + 104;
    if (orb) return { left: 0, top: 0, right: width, bottom: height };
    var canvasW = Math.round(size * 1.5);
    var x = (width - canvasW) / 2;
    return { left: x + canvasW * rest.left, top: 50 + size * rest.top,
      right: x + canvasW * rest.right, bottom: 50 + size * rest.bottom };
  }
  function limits(work, size, width, height, scale, orb) {
    scale = scale || 1;
    var box = layout(size, width / scale, height / scale, orb);
    var minX = work.left - Math.round(box.left * scale);
    var minY = work.top - Math.round(box.top * scale);
    return { minX: minX, maxX: Math.max(minX, work.right - Math.round(box.right * scale)),
      minY: minY, maxY: Math.max(minY, work.bottom - Math.round(box.bottom * scale)) };
  }
  function clamp(x, y, bounds) {
    return { x: Math.max(bounds.minX, Math.min(bounds.maxX, x)),
      y: Math.max(bounds.minY, Math.min(bounds.maxY, y)) };
  }
  function resize(x, y, oldSize, newSize, oldW, oldH, newW, newH, work, scale) {
    scale = scale || 1;
    var oldBox = layout(oldSize, oldW / scale, oldH / scale);
    var newBox = layout(newSize, newW / scale, newH / scale);
    return clamp(Math.round(x + (oldW - newW) / 2),
      Math.round(y + (oldBox.bottom - newBox.bottom) * scale),
      limits(work, newSize, newW, newH, scale));
  }
  function viewport(x, y, width, height, work, scale) {
    scale = scale || 1;
    return { left: Math.max(0, (work.left - x) / scale), top: Math.max(0, (work.top - y) / scale),
      right: Math.min(width / scale, (work.right - x) / scale),
      bottom: Math.min(height / scale, (work.bottom - y) / scale) };
  }
  function dockSide(work, visible, velocity, scale, enabled) {
    if (enabled === false || !Number.isFinite(velocity) || Math.abs(velocity) / 18 >= 0.35) return 'none';
    var left = Math.abs(visible.left - work.left), right = Math.abs(visible.right - work.right);
    var threshold = 24 * (scale || 1);
    if (Math.min(left, right) > threshold) return 'none';
    return left <= right ? 'left' : 'right';
  }
  function dockAnchor(size, width, side) {
    var canvasW = Math.round(size * 1.5);
    return (width - canvasW) / 2 + canvasW * edgeCut[side];
  }
  function dockTarget(work, size, width, scale, side) {
    return work[side] - Math.round(dockAnchor(size, width / scale, side) * scale);
  }
  function nearBoundary(x, y, limits, scale) {
    return x <= limits.minX + 24 * scale || x >= limits.maxX - 24 * scale ||
      y <= limits.minY + 8 * scale || y >= limits.maxY - 8 * scale;
  }
  function decodeMasks(catalog) {
    var masks = Object.create(null);
    var width = catalog && catalog.width, height = catalog && catalog.height;
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width * height > 16384) return masks;
    var length = Math.ceil(width * height / 4);
    Object.keys(catalog.masks || {}).forEach(function (key) {
      var hex = catalog.masks[key];
      if (typeof hex !== 'string' || hex.length !== length || !/^[0-9a-f]+$/i.test(hex)) return;
      var bits = new Uint8Array(length);
      for (var i = 0; i < length; i++) bits[i] = parseInt(hex[i], 16);
      masks[key] = { width: width, height: height, bits: bits };
    });
    return masks;
  }
  function hitMask(mask, x, y, flipped) {
    if (!(x >= 0 && x < 1 && y >= 0 && y < 1)) return false;
    if (flipped) x = 1 - x;
    if (!mask) return x >= rest.left && x <= rest.right && y >= rest.top && y <= rest.bottom;
    var px = Math.max(0, Math.min(mask.width - 1, Math.floor(x * mask.width - 0.5)));
    var py = Math.max(0, Math.min(mask.height - 1, Math.floor(y * mask.height - 0.5)));
    for (var row = py; row <= Math.min(py + 1, mask.height - 1); row++) {
      for (var col = px; col <= Math.min(px + 1, mask.width - 1); col++) {
        var bit = row * mask.width + col;
        if (mask.bits[bit >> 2] & (1 << (bit & 3))) return true;
      }
    }
    return false;
  }
  function hitStage(mask, x, y, size, stageWidth, flipped) {
    var width = Math.round(size * 1.5);
    return hitMask(mask, (x - (stageWidth - width) / 2) / width, (y - 50) / size, flipped);
  }
  function contains(box, x, y) {
    return Boolean(box && x >= box.left && x < box.right && y >= box.top && y < box.bottom);
  }
  function easeOutCubic(progress) { var p = Math.max(0, Math.min(1, progress)); return 1 - Math.pow(1 - p, 3); }
  return { rest: rest, layout: layout, limits: limits, clamp: clamp, resize: resize,
    edgeCut: edgeCut, dockAnchor: dockAnchor, dockSide: dockSide, dockTarget: dockTarget,
    nearBoundary: nearBoundary, easeOutCubic: easeOutCubic,
    decodeMasks: decodeMasks, hitMask: hitMask, hitStage: hitStage, contains: contains,
    viewport: viewport, create: createPetGeometry };
}
if (typeof module === 'object' && module.exports) module.exports = createPetGeometry();
else (typeof globalThis === 'object' ? globalThis : this).PetGeometry = createPetGeometry();
