ObjC.import("Foundation");
ObjC.import("AppKit");
ObjC.import("WebKit");
ObjC.import("CoreGraphics");

function run() {
  var app = $.NSApplication.sharedApplication;
  app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);

  var myPid = $.NSProcessInfo.processInfo.processIdentifier;
  var screen = $.NSScreen.mainScreen;
  var vf = screen.visibleFrame;
  // BEGIN SHARED PET GEOMETRY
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
  var PetGeometry = createPetGeometry();
  // END SHARED PET GEOMETRY
  var ASPECT = 1.5;
  var EXTRA_H = 104; // 50px top bubble strip + 54px bottom controls/pill/shadow strip
  var MIN_STAGE_W = 432; // wide enough so quota pills & 2-line bubbles never clip even on small pet size!
  var PANEL_W = 400;
  var PANEL_H = 384;
  var dragQuiet = false;

  // Hydrate prefs synchronously on Frame 0 so pet opens at exact saved size/binding (zero flash)
  var initialPrefs = { sizePx: 240, boundToAgy: false, petVisible: true };
  try {
    var prefsPath = $.NSString.stringWithString("~/.agent-theme/gemini-loop/prefs.json").stringByExpandingTildeInPath;
    var rawPrefs = $.NSString.stringWithContentsOfFileEncodingError(
      prefsPath,
      $.NSUTF8StringEncoding,
      null
    );
    if (rawPrefs) {
      var parsed = JSON.parse(String(ObjC.unwrap(rawPrefs)));
      if (parsed && typeof parsed.sizePx === "number") {
        initialPrefs.sizePx = Math.max(180, Math.min(340, Math.round(parsed.sizePx)));
      }
      if (parsed && typeof parsed.boundToAgy === "boolean") initialPrefs.boundToAgy = parsed.boundToAgy;
      if (parsed && typeof parsed.petVisible === "boolean") initialPrefs.petVisible = parsed.petVisible;
    }
  } catch (e) {}

  var savedSizeH = initialPrefs.sizePx;

  function calcPetDims(sizeH) {
    return {
      w: Math.max(MIN_STAGE_W, Math.round(sizeH * ASPECT) + 56),
      h: Math.round(sizeH + EXTRA_H)
    };
  }

  var initDims = calcPetDims(savedSizeH);
  var initX = vf.origin.x + vf.size.width - initDims.w - 8;
  var initY = vf.origin.y + 32;

  // Borderless NSWindow subclass that can become key window (fixes Esc key & single-tap clicks in panelWin)
  ObjC.registerSubclass({
    name: "PetKeyWindow",
    superclass: "NSWindow",
    methods: {
      "canBecomeKeyWindow": {
        types: ["bool", []],
        implementation: function () { return true; }
      },
      "canBecomeMainWindow": {
        types: ["bool", []],
        implementation: function () { return false; }
      }
    }
  });

  function makeFloatingWindow(rect, level, keyable) {
    var cls = keyable ? $.PetKeyWindow : $.NSWindow;
    var w = cls.alloc.initWithContentRectStyleMaskBackingDefer(
      rect,
      $.NSWindowStyleMaskBorderless,
      $.NSBackingStoreBuffered,
      false
    );
    w.setOpaque(false);
    w.setBackgroundColor($.NSColor.clearColor);
    w.setHasShadow(false);
    w.setLevel(level);
    w.setCollectionBehavior(
      $.NSWindowCollectionBehaviorCanJoinAllSpaces |
      $.NSWindowCollectionBehaviorFullScreenAuxiliary
    );
    w.setMovableByWindowBackground(false);
    w.setAcceptsMouseMovedEvents(true);
    return w;
  }

  // Primary pet window (NEVER resized when quick panel opens/closes -> zero jump!)
  var win = makeFloatingWindow(
    $.NSMakeRect(initX, initY, initDims.w, initDims.h),
    $.NSFloatingWindowLevel,
    false
  );

  // Separate dedicated quick-panel window (keyable for instant 1-tap + Esc dismiss)
  var panelWin = makeFloatingWindow(
    $.NSMakeRect(initX, initY + initDims.h, PANEL_W, PANEL_H),
    $.NSFloatingWindowLevel + 1,
    true
  );

  var isPetVisible = initialPrefs.petVisible;
  var boundToAgy = initialPrefs.boundToAgy;
  var isOrbMode = false;
  var isPanelOpen = false;
  var isShowingOnScreen = false;
  var savedFullOrigin = { x: initX, y: initY };
  var lastAgyRunning = false;
  var lastAgyRect = null;
  var dockedOnce = false;
  var strollSubX = null;
  var strollSubY = null;

  // Persistent JXA block callback prevents ObjC bridge TypeError crash when WebKit finishes evaluateJavaScript
  var noopJsEvalHandler = function (_res, _err) {};
  function evalPetJs(code) {
    try {
      if (wv) wv.evaluateJavaScriptCompletionHandler(code, noopJsEvalHandler);
    } catch (e) {}
  }

  function getScreenVisibleFrameAtPoint(px, py) {
    try {
      var screens = $.NSScreen.screens;
      var count = screens ? screens.count : 0;
      for (var i = 0; i < count; i++) {
        var sc = screens.objectAtIndex(i);
        var sf = sc.frame;
        if (
          px >= sf.origin.x &&
          px < sf.origin.x + sf.size.width &&
          py >= sf.origin.y &&
          py < sf.origin.y + sf.size.height
        ) {
          return sc.visibleFrame;
        }
      }
    } catch (e) {}
    try {
      if (win && win.screen) return win.screen.visibleFrame;
    } catch (e) {}
    return $.NSScreen.mainScreen.visibleFrame;
  }

  var edgeSide = "none", edgeAnimating = false, edgeFrame = null;
  var edgeEnabled = true, edgeFromX = 0, edgeTargetX = 0, edgeStartedAt = 0;
  function getPetScreenVisibleFrame() {
    if (edgeFrame && (edgeSide !== "none" || edgeAnimating)) return edgeFrame;
    try {
      if (win && win.screen) return win.screen.visibleFrame;
    } catch (e) {}
    return $.NSScreen.mainScreen.visibleFrame;
  }

  function macLimits(vf, f, area) {
    var work = { left: vf.origin.x, right: vf.origin.x + vf.size.width,
      top: -(vf.origin.y + vf.size.height), bottom: -vf.origin.y };
    if (area) { work.left = Math.max(work.left, area.x); work.right = Math.min(work.right, area.x + area.w);
      work.top = Math.max(work.top, -(area.y + area.h)); work.bottom = Math.min(work.bottom, -area.y); }
    var b = PetGeometry.limits(work, savedSizeH, f.size.width, f.size.height, 1, isOrbMode);
    return { minX: b.minX, maxX: b.maxX, minY: -b.maxY - f.size.height, maxY: -b.minY - f.size.height };
  }
  var lastViewportKey = "", lastViewportAt = 0, viewportDirty = true;
  function publishViewport() {
    if (Date.now() - lastViewportAt < 60 || !win) return;
    lastViewportAt = Date.now();
    var f = win.frame, v = getPetScreenVisibleFrame();
    var info = PetGeometry.viewport(f.origin.x, -f.origin.y - f.size.height, f.size.width, f.size.height,
      { left: v.origin.x, top: -v.origin.y - v.size.height, right: v.origin.x + v.size.width, bottom: -v.origin.y }, 1);
    var key = JSON.stringify(info);
    viewportDirty = false;
    if (key !== lastViewportKey) { lastViewportKey = key;
      evalPetJs("window.__petSetViewport && window.__petSetViewport(" + key + ");"); }
  }

  // Native drag, stroll and alpha-mask click-through state
  var nativeDragging = false;
  var nativeStrolling = false;
  var nativeStrollVx = 0;
  var nativeStrollVy = 0;
  var lastStrollTickMs = 0;
  var wandActive = false;
  var lastWandTickMs = 0;
  var lastWandSentX = -9999;
  var lastWandSentY = -9999;
  var lastWandSentInside = false;
  var lastWandSentNear = false;
  var lastIgnoresMouse = false;
  var hitMasks = Object.create(null), hitPose = "rest", hitFlipped = false;
  var hitBoxes = [], hitBridge = null, catHover = false, hitDirty = true;
  var lastMouseX, lastMouseY;
  var dragMouseStartX = 0;
  var dragMouseStartY = 0;
  var dragWinStartX = 0;
  var dragWinStartY = 0;
  var dragLastMX = 0;
  var dragVelX = 0;
  var dragLastTiltSentAt = 0;
  var dragShakeDir = 0;
  var dragShakeFlips = 0;
  var dragShakeAt = 0;
  var dragDizzySent = false;
  var landCoastActive = false;
  var landCoastVx = 0;
  var landCoastUntil = 0;

  function setWinIgnoresMouse(flag) {
    var next = Boolean(flag);
    if (next === lastIgnoresMouse) return;
    lastIgnoresMouse = next;
    try { win.setIgnoresMouseEvents(next); } catch (e) {}
  }

  function setHostHover(hover) {
    if (catHover !== hover) {
      catHover = hover;
      evalPetJs("window.__petSetHover && window.__petSetHover(" + JSON.stringify(hover) + ");");
    }
  }

  function hitSprite(pose, flipped, x, y, stageWidth) {
    return PetGeometry.hitStage(hitMasks[pose] || hitMasks.rest, x, y, savedSizeH, stageWidth, flipped);
  }

  function updateMouseHit(mouse, frame) {
    if (!lastIgnoresMouse && (Number($.NSEvent.pressedMouseButtons) & 1)) { hitDirty = true; return; }
    var x = mouse.x - frame.origin.x, y = frame.origin.y + frame.size.height - mouse.y;
    var width = frame.size.width, height = frame.size.height;
    var inWindow = x >= 0 && x < width && y >= 0 && y < height;
    if (edgeFrame && (edgeSide !== "none" || edgeAnimating)) {
      inWindow = inWindow && mouse.x >= edgeFrame.origin.x && mouse.x < edgeFrame.origin.x + edgeFrame.size.width &&
        mouse.y >= edgeFrame.origin.y && mouse.y < edgeFrame.origin.y + edgeFrame.size.height;
    }
    if (!inWindow) {
      setWinIgnoresMouse(true);
      setHostHover(false);
      return;
    }
    var ui = hitBoxes.some(function (box) { return PetGeometry.contains(box, x, y); });
    var hit = isOrbMode ? ui || (!hitBoxes.length && x >= 6 && x < width - 6 && y >= 6 && y < height - 6)
      : hitSprite(hitPose, hitFlipped, x, y, width);
    var hold = !isOrbMode && catHover && PetGeometry.contains(hitBridge, x, y);
    setWinIgnoresMouse(!(hit || ui));
    setHostHover(!isOrbMode && (hit || ui || hold));
  }

  function activeMotion() {
    return nativeDragging || nativeStrolling || landCoastActive || edgeAnimating || wandActive;
  }

  function edgeMotionNow() { return Number($.NSProcessInfo.processInfo.systemUptime) * 1000; }
  function sendEdgeState() {
    hitDirty = true;
    lastViewportKey = ""; lastViewportAt = 0; publishViewport();
    evalPetJs("window.__petEdgeState && window.__petEdgeState(" + JSON.stringify({ side: edgeSide,
      settling: edgeAnimating, clipping: edgeSide !== "none" || edgeAnimating }) + ");");
  }
  function beginEdgeMotion() {
    if (!edgeFrame || isOrbMode) return;
    var f = win.frame, b = macLimits(edgeFrame, f);
    var work = { left: edgeFrame.origin.x, right: edgeFrame.origin.x + edgeFrame.size.width };
    edgeFromX = f.origin.x;
    edgeTargetX = edgeSide === "none" ? Math.max(b.minX, Math.min(b.maxX, f.origin.x)) :
      PetGeometry.dockTarget(work, savedSizeH, f.size.width, 1, edgeSide);
    edgeStartedAt = edgeMotionNow();
    edgeAnimating = edgeFromX !== edgeTargetX || f.origin.y < b.minY || f.origin.y > b.maxY;
    if (!edgeAnimating && edgeSide === "none") edgeFrame = null;
    landCoastActive = false; landCoastVx = 0;
    sendEdgeState();
  }
  function undockEdge(animate) {
    if (edgeSide === "none" && !edgeAnimating) return;
    edgeSide = "none";
    if (animate && edgeFrame) beginEdgeMotion();
    else { edgeAnimating = false; edgeFrame = null; sendEdgeState(); }
  }
  function tryDockEdge(velocity) {
    if (!edgeEnabled || isOrbMode || wandActive) return false;
    var m = $.NSEvent.mouseLocation, frame = getScreenVisibleFrameAtPoint(m.x,m.y), f = win.frame;
    var visible = PetGeometry.layout(savedSizeH,f.size.width,f.size.height);
    var work = { left:frame.origin.x,right:frame.origin.x+frame.size.width };
    var side = PetGeometry.dockSide(work,{left:f.origin.x+visible.left,right:f.origin.x+visible.right},velocity,1,edgeEnabled);
    if (side === "none") return false;
    edgeSide = side;
    edgeFrame = { origin:{x:frame.origin.x,y:frame.origin.y},size:{width:frame.size.width,height:frame.size.height} };
    nativeStrolling = false; nativeStrollVx = 0; nativeStrollVy = 0;
    beginEdgeMotion(); return true;
  }
  function tickEdgeMotion() {
    if (!edgeAnimating || nativeDragging || isOrbMode) return;
    var f=win.frame, b=macLimits(edgeFrame,f), t=Math.min(1,Math.max(0,(edgeMotionNow()-edgeStartedAt)/340));
    var x=Math.round(edgeFromX+(edgeTargetX-edgeFromX)*PetGeometry.easeOutCubic(t));
    var y=Math.max(b.minY,Math.min(b.maxY,f.origin.y));
    movePetOrigin(x,y); savedFullOrigin={x:x,y:y}; strollSubX=null; strollSubY=null;
    if(isPanelOpen) positionPanelNearPet();
    if (t >= 1) {
      edgeAnimating = false;
      if (edgeSide === "none") edgeFrame = null;
      sendEdgeState();
    }
  }

  function finishNativeDrag() {
    if (!nativeDragging) return;
    nativeDragging = false;
    strollSubX = null;
    strollSubY = null;
    var rvx = Math.max(-18, Math.min(18, dragVelX));
    dragVelX = 0;
    var quiet = tryDockEdge(rvx) || dragQuiet;
    dragQuiet = false;
    if (!quiet && Math.abs(rvx) >= 1.4 && !isOrbMode) {
      landCoastActive = true;
      landCoastVx = rvx * 0.55;
      landCoastUntil = Date.now() + 170;
    } else {
      landCoastActive = false;
      landCoastVx = 0;
    }
    evalPetJs("window.__petDragEnd && window.__petDragEnd(" + rvx.toFixed(1) + "," + (quiet ? "true" : "false") + ");");
  }

  function fastMotionTick() {
    try {
      if (!isShowingOnScreen) return;
      var m = $.NSEvent.mouseLocation;
      if (!activeMotion() && !hitDirty && !viewportDirty && m.x === lastMouseX && m.y === lastMouseY) return;
      lastMouseX = m.x;
      lastMouseY = m.y;
      hitDirty = false;
      tickEdgeMotion();
      if (viewportDirty) publishViewport();
      if (!nativeDragging && !nativeStrolling && !landCoastActive && !edgeAnimating) {
        if (wandActive) {
          var nowWandMs = Date.now();
          if (nowWandMs - lastWandTickMs < 16) return;
          lastWandTickMs = nowWandMs;
          var wf = win.frame;
          var wx = m.x - wf.origin.x;
          var wy = (wf.origin.y + wf.size.height) - m.y;
          var wIn = wx >= 0 && wx <= wf.size.width && wy >= 0 && wy <= wf.size.height;
          var wNear = wx >= -160 && wx <= wf.size.width + 160 && wy >= -90 && wy <= wf.size.height + 90;
          setWinIgnoresMouse(!wIn);
          if (
            wIn !== lastWandSentInside ||
            wNear !== lastWandSentNear ||
            (wNear && (Math.abs(wx - lastWandSentX) >= 1 || Math.abs(wy - lastWandSentY) >= 1))
          ) {
            lastWandSentX = wx;
            lastWandSentY = wy;
            lastWandSentInside = wIn;
            lastWandSentNear = wNear;
            evalPetJs(
              "window.__petWandMove && window.__petWandMove(" +
                wx.toFixed(1) + "," + wy.toFixed(1) + "," +
                (wIn ? "true" : "false") + "," +
                (wNear ? "true" : "false") + ");"
            );
          }
          return;
        }
      }
      var f = win.frame;

      if (nativeDragging) {
        setWinIgnoresMouse(false);
        var btns = Number($.NSEvent.pressedMouseButtons) || 0;
        if ((btns & 1) === 0) {
          finishNativeDrag();
          return;
        }
        var dx = m.x - dragLastMX;
        dragLastMX = m.x;
        dragVelX = dragVelX * 0.55 + dx * 0.45;
        var curVf = getScreenVisibleFrameAtPoint(m.x, m.y);
        var b = macLimits(curVf, f);
        var minX = b.minX, maxX = b.maxX, minY = b.minY, maxY = b.maxY;
        var rawNx = Math.round(dragWinStartX + (m.x - dragMouseStartX));
        var rawNy = Math.round(dragWinStartY + (m.y - dragMouseStartY));
        var nx = Math.max(minX, Math.min(maxX, rawNx));
        var ny = Math.max(minY, Math.min(maxY, rawNy));
        if (nx !== Math.round(f.origin.x) || ny !== Math.round(f.origin.y)) {
          movePetOrigin(nx, ny);
          if (!isOrbMode) savedFullOrigin = { x: nx, y: ny };
          strollSubX = nx;
          strollSubY = ny;
          if (isPanelOpen) positionPanelNearPet();
        }
        var quiet = PetGeometry.nearBoundary(nx, ny, b, 1);
        if (quiet !== dragQuiet) {
          dragQuiet = quiet;
          dragShakeDir = 0;
          dragShakeFlips = 0;
          evalPetJs("window.__petSetDragQuiet && window.__petSetDragQuiet(" + (quiet ? "true" : "false") + ");");
        }
        if (quiet) return;
        var nowMs = Date.now();
        if (Math.abs(dx) >= 1 && nowMs - dragLastTiltSentAt > 28) {
          dragLastTiltSentAt = nowMs;
          evalPetJs("window.__petDragTilt && window.__petDragTilt(" + dx.toFixed(1) + ");");
        }
        if (Math.abs(dx) >= 5) {
          var curDir = dx > 0 ? 1 : -1;
          if (nowMs - dragShakeAt > 1500) {
            dragShakeFlips = 0;
            dragShakeAt = nowMs;
          }
          if (dragShakeDir !== 0 && curDir !== dragShakeDir) {
            dragShakeFlips += 1;
            if (dragShakeFlips >= 5 && !dragDizzySent) {
              dragDizzySent = true;
              evalPetJs("window.__petOnShakeDizzy && window.__petOnShakeDizzy();");
            }
          }
          dragShakeDir = curDir;
        }
        return;
      }

      if (landCoastActive && !nativeDragging && !isOrbMode) {
        var nowCoast = Date.now();
        if (nowCoast >= landCoastUntil || Math.abs(landCoastVx) < 0.25) {
          landCoastActive = false;
          landCoastVx = 0;
        } else {
          var coastVf = getPetScreenVisibleFrame();
          var b = macLimits(coastVf, f);
          var minCX = b.minX, maxCX = b.maxX;
          var cnx = Math.max(minCX, Math.min(maxCX, Math.round(f.origin.x + landCoastVx)));
          landCoastVx *= 0.84;
          if (cnx !== Math.round(f.origin.x)) {
            movePetOrigin(cnx, Math.round(f.origin.y));
            savedFullOrigin = { x: cnx, y: Math.round(f.origin.y) };
            strollSubX = cnx;
            strollSubY = Math.round(f.origin.y);
            if (isPanelOpen) positionPanelNearPet();
          }
        }
      }

      // 120Hz frame-rate-independent 2D native stroll with 4-border bounce (zero per-frame WebKit IPC)
      if (nativeStrolling && !isOrbMode && !edgeAnimating && edgeSide === "none") {
        var nowStroll = Date.now();
        var dtSec =
          lastStrollTickMs > 0
            ? Math.min(0.05, Math.max(0, (nowStroll - lastStrollTickMs) / 1000.0))
            : 0.008;
        lastStrollTickMs = nowStroll;
        if (dtSec > 0) {
          var curVfS = getPetScreenVisibleFrame();
          var agyRectS = boundToAgy && lastAgyRunning ? lastAgyRect : null;
          var insideAgySpan =
            agyRectS &&
            f.origin.x + f.size.width > agyRectS.x &&
            f.origin.x < agyRectS.x + agyRectS.w &&
            f.origin.y + f.size.height > agyRectS.y &&
            f.origin.y < agyRectS.y + agyRectS.h;
          var b = macLimits(curVfS, f, insideAgySpan ? agyRectS : null);
          var minXS = b.minX, maxXS = b.maxX, minYS = b.minY, maxYS = b.maxY;
          if (strollSubX === null || Math.abs(strollSubX - f.origin.x) > 3) {
            strollSubX = f.origin.x;
          }
          if (strollSubY === null || Math.abs(strollSubY - f.origin.y) > 3) {
            strollSubY = f.origin.y;
          }
          var sdx = nativeStrollVx * dtSec;
          var sdy = -nativeStrollVy * dtSec; // AppKit Y increases upward; screen vy increases downward
          var rawX = strollSubX + sdx;
          var rawY = strollSubY + sdy;
          var hitH = "";
          var hitV = "";
          if (sdx < 0 && rawX <= minXS) {
            rawX = minXS;
            hitH = "left";
          } else if (sdx > 0 && rawX >= maxXS) {
            rawX = maxXS;
            hitH = "right";
          }
          if (sdy > 0 && rawY >= maxYS) {
            rawY = maxYS;
            hitV = "top";
          } else if (sdy < 0 && rawY <= minYS) {
            rawY = minYS;
            hitV = "bottom";
          }
          strollSubX = rawX;
          strollSubY = rawY;
          var snx = Math.round(rawX);
          var sny = Math.round(rawY);
          if (snx !== Math.round(f.origin.x) || sny !== Math.round(f.origin.y)) {
            movePetOrigin(snx, sny);
            savedFullOrigin = { x: snx, y: sny };
            if (isPanelOpen) positionPanelNearPet();
          }
          var hitSide = hitH && hitV ? (hitH + "-" + hitV) : (hitH || hitV);
          if (hitSide) {
            nativeStrolling = false;
            nativeStrollVx = 0;
            nativeStrollVy = 0;
            evalPetJs("window.__petOnBoundary && window.__petOnBoundary('" + hitSide + "');");
          }
        }
      }

      updateMouseHit(m, win.frame);
    } catch (e) {}
    finally { updateMotionTimer(); }
  }

  function getPrimaryScreenHeight() {
    try {
      var screens = $.NSScreen.screens;
      if (screens && screens.count > 0) {
        return screens.objectAtIndex(0).frame.size.height;
      }
    } catch (e) {}
    return $.NSScreen.mainScreen.frame.size.height;
  }

  function findAntigravityApp() {
    try {
      var apps = $.NSWorkspace.sharedWorkspace.runningApplications;
      var count = apps.count;
      for (var i = 0; i < count; i++) {
        var a = apps.objectAtIndex(i);
        var name = a.localizedName ? String(ObjC.unwrap(a.localizedName)) : "";
        var urlObj = a.bundleURL;
        var pathStr = urlObj && urlObj.path ? String(ObjC.unwrap(urlObj.path)) : "";
        if (name === "Antigravity" || pathStr.indexOf("/Antigravity.app") !== -1) {
          return a;
        }
      }
    } catch (e) {}
    return null;
  }

  function getAntigravityMainWindowAppKitRect(agyPid) {
    try {
      var raw = $.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly, $.kCGNullWindowID);
      if (!raw) return null;
      var list = ObjC.deepUnwrap(ObjC.castRefToObject(raw));
      if (!list || !list.length) return null;
      var best = null;
      var bestArea = 0;
      for (var i = 0; i < list.length; i++) {
        var w = list[i];
        if (w.kCGWindowOwnerPID !== agyPid) continue;
        if (w.kCGWindowLayer !== 0) continue;
        var b = w.kCGWindowBounds;
        if (!b || b.Width < 360 || b.Height < 260) continue;
        var area = b.Width * b.Height;
        if (area > bestArea) {
          bestArea = area;
          best = b;
        }
      }
      if (!best) return null;
      var screenH = getPrimaryScreenHeight();
      return {
        x: best.X,
        y: screenH - (best.Y + best.Height),
        w: best.Width,
        h: best.Height
      };
    } catch (e) {
      return null;
    }
  }

  function movePetOrigin(x, y) {
    hitDirty = true;
    viewportDirty = true;
    win.setFrameOrigin($.NSMakePoint(x, y));
  }

  function setPetWindowRect(x, y, w, h) {
    hitDirty = true;
    viewportDirty = true;
    lastViewportKey = ""; lastViewportAt = 0;
    var rect = $.NSMakeRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    win.setFrameDisplay(rect, true);
    wv.setFrame($.NSMakeRect(0, 0, Math.round(w), Math.round(h)));
  }

  function positionPanelNearPet() {
    var cur = win.frame;
    var curVf = getPetScreenVisibleFrame();
    var px = Math.round(cur.origin.x + (cur.size.width - PANEL_W) / 2.0);
    var py = Math.round(cur.origin.y + cur.size.height - 6);

    // Clamp horizontally within screen visibleFrame
    if (px + PANEL_W > curVf.origin.x + curVf.size.width - 8) {
      px = Math.round(curVf.origin.x + curVf.size.width - PANEL_W - 8);
    }
    if (px < curVf.origin.x + 8) {
      px = Math.round(curVf.origin.x + 8);
    }

    // Flip below pet if not enough room above (pet itself NEVER moves!)
    if (py + PANEL_H > curVf.origin.y + curVf.size.height - 8) {
      var belowY = Math.round(cur.origin.y - PANEL_H + 6);
      if (belowY >= curVf.origin.y + 8) {
        py = belowY;
      } else {
        py = Math.round(curVf.origin.y + curVf.size.height - PANEL_H - 8);
      }
    }

    panelWin.setFrameDisplay($.NSMakeRect(px, py, PANEL_W, PANEL_H), true);
    panelWv.setFrame($.NSMakeRect(0, 0, PANEL_W, PANEL_H));
  }

  function setPanelOpenState(open) {
    var next = Boolean(open);
    if (isOrbMode) next = false;
    isPanelOpen = next;
    postCompanion("/api/panel-state", { open: isPanelOpen });
    if (isPanelOpen) {
      positionPanelNearPet();
      panelWin.orderFrontRegardless;
      panelWin.makeKeyWindow;
    } else {
      panelWin.orderOut(null);
    }
  }

  function dockToAntigravity() {
    var agy = boundToAgy ? findAntigravityApp() : null;
    var rect = agy ? getAntigravityMainWindowAppKitRect(agy.processIdentifier) : null;
    var dims = isOrbMode ? { w: 52, h: 52 } : calcPetDims(savedSizeH);
    var tx, ty;
    if (boundToAgy && rect) {
      tx = rect.x + rect.w - dims.w - 6;
      ty = rect.y + 30;
    } else {
      var curVf = getPetScreenVisibleFrame();
      tx = curVf.origin.x + curVf.size.width - dims.w - 8;
      ty = curVf.origin.y + 34;
    }
    if (!isOrbMode) {
      savedFullOrigin = { x: tx, y: ty };
    }
    setPetWindowRect(tx, ty, dims.w, dims.h);
    if (isPanelOpen) positionPanelNearPet();
    if (rect) lastAgyRect = rect;
  }

  function enterOrbMode() {
    nativeStrolling = false;
    nativeStrollVx = 0;
    nativeStrollVy = 0;
    if (isPanelOpen) setPanelOpenState(false);
    if (!isOrbMode) {
      var cur = win.frame;
      savedFullOrigin = { x: cur.origin.x, y: cur.origin.y };
      isOrbMode = true;
      var orbSize = 52;
      var ox = savedFullOrigin.x + cur.size.width - orbSize - 8;
      var oy = savedFullOrigin.y + 8;
      setPetWindowRect(ox, oy, orbSize, orbSize);
    }
    win.orderFrontRegardless;
    isShowingOnScreen = true;
  }

  function exitOrbMode() {
    if (isOrbMode) {
      isOrbMode = false;
      var fDims = calcPetDims(savedSizeH);
      setPetWindowRect(savedFullOrigin.x, savedFullOrigin.y, fDims.w, fDims.h);
    }
  }

  function postCompanion(pathname, payload) {
    try {
      var url = $.NSURL.URLWithString("http://127.0.0.1:19829" + pathname);
      var req = $.NSMutableURLRequest.requestWithURL(url);
      req.setHTTPMethod("POST");
      req.setValueForHTTPHeaderField("application/json", "Content-Type");
      var jsonStr = $.NSString.stringWithString(JSON.stringify(payload || {}));
      req.setHTTPBody(jsonStr.dataUsingEncoding($.NSUTF8StringEncoding));
      $.NSURLSession.sharedSession.dataTaskWithRequest(req).resume;
    } catch (e) {}
  }

  function triggerEntrance(reason) {
    postCompanion("/api/pet-entrance", { reason: reason || "launch" });
  }

  function applyVisibility(visible, useOrb, playEntrance) {
    hitDirty = true;
    viewportDirty = true;
    isPetVisible = !!visible;
    if (isPetVisible) {
      exitOrbMode();
      win.orderFrontRegardless;
      isShowingOnScreen = true;
      if (playEntrance) {
        triggerEntrance("summon");
      }
    } else if (useOrb) {
      enterOrbMode();
    } else {
      nativeDragging = false;
      nativeStrolling = false;
      nativeStrollVx = 0;
      nativeStrollVy = 0;
      if (isPanelOpen) setPanelOpenState(false);
      exitOrbMode();
      win.orderOut(null);
      isShowingOnScreen = false;
      setHostHover(false);
    }
  }

  function syncBindingTick() {
    try {
      // Never run CGWindowListCopyWindowInfo / findAntigravityApp mid-drag (prevents 10-60ms native drag hitches!)
      if (nativeDragging) return;
      if (!boundToAgy) {
        dockedOnce = true;
        if (isPetVisible || isOrbMode) {
          if (!isShowingOnScreen) {
            win.orderFrontRegardless;
            if (isPanelOpen) panelWin.orderFrontRegardless;
            isShowingOnScreen = true;
          }
        }
        return;
      }

      var agy = findAntigravityApp();
      var agyRunning = Boolean(agy);
      var agyPid = agyRunning ? agy.processIdentifier : -1;
      var agyRect = agyRunning ? getAntigravityMainWindowAppKitRect(agyPid) : null;

      if (agyRunning && agyRect && !dockedOnce && edgeSide === "none") {
        dockedOnce = true;
        dockToAntigravity();
      }

      var frontApp = $.NSWorkspace.sharedWorkspace.frontmostApplication;
      var frontPid = frontApp ? frontApp.processIdentifier : -1;
      var agyHidden = agyRunning ? Boolean(agy.isHidden) : true;
      var shouldBeVisible = agyRunning && !agyHidden && Boolean(agyRect) && (frontPid === agyPid || frontPid === myPid);

      if (!shouldBeVisible) {
        if (isShowingOnScreen) {
          win.orderOut(null);
          panelWin.orderOut(null);
          isShowingOnScreen = false;
        }
        lastAgyRunning = agyRunning;
        return;
      }

      if (!nativeDragging) {
        if (lastAgyRect && agyRect && edgeSide === "none" && !edgeAnimating) {
          var dRight = (agyRect.x + agyRect.w) - (lastAgyRect.x + lastAgyRect.w);
          var dBottom = agyRect.y - lastAgyRect.y;
          if (Math.abs(dRight) >= 1 || Math.abs(dBottom) >= 1) {
            var cur = win.frame;
            var nx = cur.origin.x + dRight;
            var ny = cur.origin.y + dBottom;
            movePetOrigin(Math.round(nx), Math.round(ny));
            savedFullOrigin.x += dRight;
            savedFullOrigin.y += dBottom;
            if (strollSubX !== null) strollSubX += dRight;
            if (strollSubY !== null) strollSubY += dBottom;
            if (isPanelOpen) positionPanelNearPet();
            lastAgyRect = agyRect;
          }
        } else if (agyRect) {
          lastAgyRect = agyRect;
        }
      }

      if (isPetVisible || isOrbMode) {
        var freshlyOpened = !lastAgyRunning && agyRunning;
        if (!isShowingOnScreen) {
          win.orderFrontRegardless;
          if (isPanelOpen) {
            positionPanelNearPet();
            panelWin.orderFrontRegardless;
          }
          isShowingOnScreen = true;
          if (freshlyOpened && isPetVisible) {
            triggerEntrance("launch");
          }
        }
      }
      lastAgyRunning = agyRunning;
    } catch (e) {
      console.log("syncBindingTick error:", e);
    }
  }

  ObjC.registerSubclass({
    name: "PetMessageHandler",
    superclass: "NSObject",
    methods: {
      "userContentController:didReceiveScriptMessage:": {
        types: ["void", ["id", "id"]],
        implementation: function (_controller, message) {
          try {
            var body = message.body;
            if (!body) return;
            var type = String(ObjC.unwrap(body.objectForKey("type")));
            if (type === "dragStart") {
              undockEdge(false);
              if (isOrbMode) return;
              nativeStrolling = false;
              nativeStrollVx = 0;
              nativeStrollVy = 0;
              var dm = $.NSEvent.mouseLocation;
              var df = win.frame;
              var rawGrabX = ObjC.unwrap(body.objectForKey("grabX"));
              var rawGrabY = ObjC.unwrap(body.objectForKey("grabY"));
              var hasGrab =
                typeof rawGrabX === "number" &&
                typeof rawGrabY === "number" &&
                isFinite(rawGrabX) &&
                isFinite(rawGrabY);
              nativeDragging = true;
              landCoastActive = false;
              landCoastVx = 0;
              dragVelX = 0;
              setWinIgnoresMouse(false);
              dragMouseStartX = dm.x;
              dragMouseStartY = dm.y;
              dragWinStartX = hasGrab ? dm.x - rawGrabX : df.origin.x;
              dragWinStartY = hasGrab ? dm.y - rawGrabY : df.origin.y;
              dragLastMX = dm.x;
              dragShakeDir = 0;
              dragShakeFlips = 0;
              dragShakeAt = Date.now();
              dragDizzySent = false;
              dragQuiet = false;
            } else if (type === "dragRelease") {
              finishNativeDrag();
            } else if (type === "dragCancel") {
              nativeDragging = false;
              dragVelX = 0;
              landCoastActive = false;
              dragQuiet = false;
            } else if (type === "setName") {
              var name=String(ObjC.unwrap(body.objectForKey("name")) || "StarPet");
              win.setTitle(name); panelWin.setTitle(name + " · StarPet");
            } else if (type === "edgeConfig") {
              edgeEnabled = Boolean(ObjC.unwrap(body.objectForKey("enabled")));
              if (!edgeEnabled) undockEdge(true);
            } else if (type === "edgeUndock") {
              undockEdge(true);
            } else if (type === "viewportRequest") {
              lastViewportKey = ""; lastViewportAt = 0; publishViewport();
              if (catHover) evalPetJs("window.__petSetHover && window.__petSetHover(true);");
              hitDirty = true;
            } else if (type === "hitMasks") {
              hitMasks = PetGeometry.decodeMasks(ObjC.deepUnwrap(body.objectForKey("catalog")));
              hitDirty = true;
            } else if (type === "hitPose") {
              hitPose = String(ObjC.unwrap(body.objectForKey("key")) || "rest");
              hitFlipped = Boolean(ObjC.unwrap(body.objectForKey("flipped")));
              hitDirty = true;
            } else if (type === "hitRegions") {
              var regions = ObjC.deepUnwrap(body);
              hitBoxes = Array.isArray(regions.boxes) ? regions.boxes : [];
              hitBridge = regions.bridge || null;
              hitDirty = true;
            } else if (type === "setWand") {
              wandActive = Boolean(ObjC.unwrap(body.objectForKey("active")));
              hitDirty = true;
              if(wandActive) undockEdge(true);
              lastWandTickMs = 0;
              if (!wandActive) {
                lastWandSentInside = false;
                lastWandSentNear = false;
                lastWandSentX = -9999;
                lastWandSentY = -9999;
              }
            } else if (type === "strollState") {
              var stActive = Boolean(ObjC.unwrap(body.objectForKey("active")));
              var stVx = Number(ObjC.unwrap(body.objectForKey("vx"))) || 0;
              var stVy = Number(ObjC.unwrap(body.objectForKey("vy"))) || 0;
              if (stActive && !isOrbMode && !nativeDragging && (Math.abs(stVx) > 0.1 || Math.abs(stVy) > 0.1)) {
                undockEdge(true);
                nativeStrolling = true;
                nativeStrollVx = stVx;
                nativeStrollVy = stVy;
                lastStrollTickMs = Date.now();
              } else {
                nativeStrolling = false;
                nativeStrollVx = 0;
                nativeStrollVy = 0;
              }
            } else if (type === "drag") {
              var dx = Number(ObjC.unwrap(body.objectForKey("dx"))) || 0;
              var dy = Number(ObjC.unwrap(body.objectForKey("dy"))) || 0;
              var f = win.frame;
              var curVf = getPetScreenVisibleFrame();
              var b = macLimits(curVf, f);
              var minX = b.minX, maxX = b.maxX, minY = b.minY, maxY = b.maxY;
              var rawNx = Math.round(f.origin.x + dx);
              var rawNy = Math.round(f.origin.y - dy);
              var nx = Math.max(minX, Math.min(maxX, rawNx));
              var ny = Math.max(minY, Math.min(maxY, rawNy));
              movePetOrigin(nx, ny);
              if (!isOrbMode) {
                savedFullOrigin = { x: nx, y: ny };
              }
              strollSubX = nx;
              strollSubY = ny;
              if (isPanelOpen) positionPanelNearPet();

            } else if (type === "strollStep") {
              if (isOrbMode || nativeDragging || edgeSide !== "none" || edgeAnimating) return;
              var sdx = Number(ObjC.unwrap(body.objectForKey("dx"))) || 0;
              var sdy = Number(ObjC.unwrap(body.objectForKey("dy"))) || 0;
              var sf = win.frame;
              var curVfS = getPetScreenVisibleFrame();
              var agyS = boundToAgy ? findAntigravityApp() : null;
              var agyRectS = agyS ? getAntigravityMainWindowAppKitRect(agyS.processIdentifier) : null;
              var insideAgySpan =
                agyRectS &&
                sf.origin.x + sf.size.width > agyRectS.x &&
                sf.origin.x < agyRectS.x + agyRectS.w;
              var b = macLimits(curVfS, sf, insideAgySpan ? agyRectS : null);
              var minXS = b.minX, maxXS = b.maxX, minYS = b.minY, maxYS = b.maxY;
              if (strollSubX === null || Math.abs(strollSubX - sf.origin.x) > 3) {
                strollSubX = sf.origin.x;
              }
              var rawX = strollSubX + sdx;
              var rawY = sf.origin.y + sdy;
              var hitSide = "";
              if (sdx < 0 && rawX <= minXS) {
                rawX = minXS;
                hitSide = "left";
              } else if (sdx > 0 && rawX >= maxXS) {
                rawX = maxXS;
                hitSide = "right";
              }
              strollSubX = rawX;
              rawY = Math.max(minYS, Math.min(maxYS, rawY));
              var snx = Math.round(rawX);
              var sny = Math.round(rawY);
              movePetOrigin(snx, sny);
              savedFullOrigin = { x: snx, y: sny };
              if (isPanelOpen) positionPanelNearPet();
              if (hitSide) {
                evalPetJs("window.__petOnBoundary && window.__petOnBoundary('" + hitSide + "');");
              }
            } else if (type === "floatOffset") {
              if (isOrbMode || nativeDragging || edgeSide !== "none" || edgeAnimating) return;
              var offY = Number(ObjC.unwrap(body.objectForKey("y"))) || 0;
              var offX = Number(ObjC.unwrap(body.objectForKey("x"))) || 0;
              var curVfF = getPetScreenVisibleFrame();
              var ff = win.frame;
              var b = macLimits(curVfF, ff);
              var fx = Math.max(b.minX, Math.min(b.maxX, Math.round(savedFullOrigin.x + offX)));
              var fy = Math.max(b.minY, Math.min(b.maxY, Math.round(savedFullOrigin.y + offY)));
              movePetOrigin(fx, fy);
              if (isPanelOpen) positionPanelNearPet();
            } else if (type === "setSize") {
              var targetSize = Number(ObjC.unwrap(body.objectForKey("size"))) || 240;
              targetSize = Math.max(180, Math.min(340, Math.round(targetSize)));
              if (targetSize === savedSizeH) return;
              var previousSize = savedSizeH;
              savedSizeH = targetSize;
              var cur2 = win.frame;
              var d2 = calcPetDims(savedSizeH);
              var rx2 = Math.round(cur2.origin.x + (cur2.size.width - d2.w) / 2.0);
              var oldBox = PetGeometry.layout(previousSize, cur2.size.width, cur2.size.height);
              var newBox = PetGeometry.layout(targetSize, d2.w, d2.h);
              var ry2 = cur2.origin.y + cur2.size.height - oldBox.bottom - d2.h + newBox.bottom;
              var resizedFrame = { size: { width: d2.w, height: d2.h } };
              var b = macLimits(getPetScreenVisibleFrame(), resizedFrame);
              rx2 = Math.max(b.minX, Math.min(b.maxX, rx2));
              ry2 = Math.round(Math.max(b.minY, Math.min(b.maxY, ry2)));
              savedFullOrigin = { x: rx2, y: ry2 };
              strollSubX = rx2;
              strollSubY = ry2;
              setPetWindowRect(rx2, ry2, d2.w, d2.h);
              if(edgeSide!=="none") beginEdgeMotion();
              if (isPanelOpen) positionPanelNearPet();
            } else if (type === "panelToggle") {
              setPanelOpenState(!isPanelOpen);
            } else if (type === "panel") {
              var openFlag = Boolean(ObjC.unwrap(body.objectForKey("open")));
              setPanelOpenState(openFlag);
            } else if (type === "setBound") {
              boundToAgy = Boolean(ObjC.unwrap(body.objectForKey("bound")));
              syncBindingTick();
            } else if (type === "dock") {
              undockEdge(false);
              nativeStrolling = false;
              nativeStrollVx = 0;
              nativeStrollVy = 0;
              var beforeF = win.frame;
              dockToAntigravity();
              var afterF = win.frame;
              strollSubX = afterF.origin.x;
              strollSubY = afterF.origin.y;
              var distDock = Math.round(Math.hypot(afterF.origin.x - beforeF.origin.x, afterF.origin.y - beforeF.origin.y));
              evalPetJs("window.__petOnDock && window.__petOnDock(" + distDock + ");");
            } else if (type === "focusAgy") {
              var agyApp = findAntigravityApp();
              if (agyApp) {
                agyApp.activateWithOptions($.NSApplicationActivateIgnoringOtherApps);
              }
            } else if (type === "hide") {
              var useOrb = false;
              try { useOrb = Boolean(ObjC.unwrap(body.objectForKey("orb"))); } catch (e) {}
              applyVisibility(false, useOrb, false);
            } else if (type === "show") {
              var withEntrance = false;
              try { withEntrance = Boolean(ObjC.unwrap(body.objectForKey("entrance"))); } catch (e) {}
              applyVisibility(true, false, withEntrance);
            } else if (type === "close") {
              var closeOrb = false;
              try { closeOrb = Boolean(ObjC.unwrap(body.objectForKey("orb"))); } catch (e) {}
              applyVisibility(false, closeOrb, false);
              postCompanion("/api/pet-visibility", { visible: false });
            } else if (type === "quit") {
              app.terminate(null);
            }
          } catch (e) {
            console.log("PetMessageHandler error:", e);
          } finally { updateMotionTimer(); }
        }
      }
    }
  });

  var handler = $.PetMessageHandler.alloc.init;

  var cfgPet = $.WKWebViewConfiguration.alloc.init;
  cfgPet.userContentController.addScriptMessageHandlerName(handler, "pet");
  var wv = $.WKWebView.alloc.initWithFrameConfiguration($.NSMakeRect(0, 0, initDims.w, initDims.h), cfgPet);
  wv.setValueForKey(false, "drawsBackground");
  win.setContentView(wv);
  wv.loadRequest($.NSURLRequest.requestWithURL($.NSURL.URLWithString("http://127.0.0.1:19829/pet-window.html")));

  var cfgPanel = $.WKWebViewConfiguration.alloc.init;
  cfgPanel.userContentController.addScriptMessageHandlerName(handler, "pet");
  var panelWv = $.WKWebView.alloc.initWithFrameConfiguration($.NSMakeRect(0, 0, PANEL_W, PANEL_H), cfgPanel);
  panelWv.setValueForKey(false, "drawsBackground");
  panelWin.setContentView(panelWv);
  panelWv.loadRequest($.NSURLRequest.requestWithURL($.NSURL.URLWithString("http://127.0.0.1:19829/pet-window.html?view=panel")));

  ObjC.registerSubclass({
    name: "PetTimerTarget",
    superclass: "NSObject",
    methods: {
      "onTick:": {
        types: ["void", ["id"]],
        implementation: function (_timer) {
          syncBindingTick();
        }
      },
      "onFastTick:": {
        types: ["void", ["id"]],
        implementation: function (_timer) {
          fastMotionTick();
        }
      }
    }
  });

  var timerTarget = $.PetTimerTarget.alloc.init;
  var bindTimer = $.NSTimer.timerWithTimeIntervalTargetSelectorUserInfoRepeats(
    0.35,
    timerTarget,
    "onTick:",
    null,
    true
  );
  var fastTimer, fastInterval;
  var mainLoop = $.NSRunLoop.currentRunLoop;
  function updateMotionTimer() {
    if (!mainLoop) return;
    var interval = activeMotion() ? 0.016 : 0.06;
    if (fastTimer && fastInterval === interval) return;
    if (fastTimer) fastTimer.invalidate;
    fastInterval = interval;
    fastTimer = $.NSTimer.timerWithTimeIntervalTargetSelectorUserInfoRepeats(interval, timerTarget, "onFastTick:", null, true);
    mainLoop.addTimerForMode(fastTimer, $.NSRunLoopCommonModes);
  }
  mainLoop.addTimerForMode(bindTimer, $.NSRunLoopCommonModes);
  updateMotionTimer();

  win.orderFrontRegardless;
  panelWin.orderOut(null);
  isShowingOnScreen = true;
  syncBindingTick();
  app.run;
}
