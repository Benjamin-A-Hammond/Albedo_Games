// 统一铃铛触摸/鼠标拖动与点击手势状态机（原生 ES2017，防跳线局部窗口 + 0.35x 精调 + 2.0x 放大镜）
(function (root) {
  'use strict';
  var GS = (root.GiftSquare = root.GiftSquare || {});
  var MC = GS.MathCore;
  var RN = GS.Renderer;

  var LANDING_ANCHOR_HIT_RADIUS_PX = 28;
  var LANDING_CURVE_SNAP_RADIUS_PX = 28;
  var LANDING_DRAG_START_PX = 3.5;
  var LANDING_TAP_CANCEL_MAX_MS = 220;
  var LANDING_MAGNIFIER_DELAY_MS = 120;
  var LANDING_MIN_PLACE_GAP_PX = 10;

  function createIdleDragSession() {
    return {
      mode: 'idle',
      anchorIndex: -1,
      startX: 0,
      startY: 0,
      startTime: 0,
      moved: false,
      maxDisplacementPx: 0,
      magnifierTriggered: false,
      prevCurvePt: { x: 0, y: 0 },
      snapshotBeforeDrag: []
    };
  }

  function extractCanvasLocalPoint(ev, canvasEl, trackedTouchId) {
    if (!ev || !canvasEl) return null;
    var rect = canvasEl.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return null;

    var clientX = null;
    var clientY = null;
    var touchId = null;

    var touchList = ev.touches && ev.touches.length > 0 ? ev.touches : ev.changedTouches;
    if (touchList && touchList.length > 0) {
      var chosen = null;
      if (trackedTouchId !== null && trackedTouchId !== undefined) {
        for (var i = 0; i < touchList.length; i++) {
          if (touchList[i].identifier === trackedTouchId) {
            chosen = touchList[i];
            break;
          }
        }
        if (!chosen && ev.changedTouches) {
          for (var j = 0; j < ev.changedTouches.length; j++) {
            if (ev.changedTouches[j].identifier === trackedTouchId) {
              chosen = ev.changedTouches[j];
              break;
            }
          }
        }
      }
      if (!chosen) chosen = touchList[0];
      if (chosen) {
        clientX = chosen.clientX;
        clientY = chosen.clientY;
        touchId = chosen.identifier;
      }
    } else if (typeof ev.clientX === 'number' && typeof ev.clientY === 'number') {
      clientX = ev.clientX;
      clientY = ev.clientY;
    }

    if (clientX === null || clientY === null) return null;
    var x = clientX - rect.left;
    var y = clientY - rect.top;
    if (!isFinite(x) || !isFinite(y)) return null;
    return { x: x, y: y, touchId: touchId, width: rect.width, height: rect.height };
  }

  function findHitAnchorIndex(anchorsS, curve, vp, localPt, hitRadiusOpt) {
    var hitRadiusPx = typeof hitRadiusOpt === 'number' ? hitRadiusOpt : LANDING_ANCHOR_HIT_RADIUS_PX;
    var hitIdx = -1;
    var bestDist = hitRadiusPx;
    for (var i = 0; i < anchorsS.length; i++) {
      var cp = RN.curveToCanvas(vp, curve.pointAtS(anchorsS[i]));
      var d = Math.hypot(localPt.x - cp.x, localPt.y - cp.y);
      if (d <= bestDist) {
        bestDist = d;
        hitIdx = i;
      }
    }
    return hitIdx;
  }

  function beginAnchorPointer(params) {
    var anchorsS = params.anchorsS;
    var curve = params.curve;
    var vp = params.vp;
    var localPt = params.localPt;
    var now = params.now;
    var dragAllowed = params.dragAllowed;
    var fineTuneActive = params.fineTuneActive;
    var hitRadiusPx =
      params.hitRadiusPx !== undefined ? params.hitRadiusPx : LANDING_ANCHOR_HIT_RADIUS_PX;

    var hitIdx = findHitAnchorIndex(anchorsS, curve, vp, localPt, hitRadiusPx);
    if (hitIdx >= 0) {
      var startCurvePt = RN.canvasToCurve(vp, localPt.x, localPt.y);
      var session = {
        mode: 'pending_anchor',
        anchorIndex: hitIdx,
        startX: localPt.x,
        startY: localPt.y,
        startTime: now,
        moved: false,
        maxDisplacementPx: 0,
        magnifierTriggered: false,
        prevCurvePt: startCurvePt,
        snapshotBeforeDrag: anchorsS.slice()
      };
      var dragVisual = dragAllowed
        ? {
            anchorIndex: hitIdx,
            pointerX: localPt.x,
            pointerY: localPt.y,
            magnifierVisible: false,
            fineTuneDamped: fineTuneActive
          }
        : null;
      return {
        session: session,
        dragVisual: dragVisual,
        hitAnchorIndex: hitIdx,
        shouldArmMagnifier: dragAllowed
      };
    }

    return {
      session: {
        mode: 'tap_canvas',
        anchorIndex: -1,
        startX: localPt.x,
        startY: localPt.y,
        startTime: now,
        moved: false,
        maxDisplacementPx: 0,
        magnifierTriggered: false,
        prevCurvePt: { x: 0, y: 0 },
        snapshotBeforeDrag: []
      },
      dragVisual: null,
      hitAnchorIndex: -1,
      shouldArmMagnifier: false
    };
  }

  function activateAnchorMagnifier(session, dragVisual) {
    if ((session.mode !== 'pending_anchor' && session.mode !== 'dragging_anchor') || !dragVisual) {
      return { session: session, dragVisual: dragVisual };
    }
    return {
      session: Object.assign({}, session, { magnifierTriggered: true }),
      dragVisual: Object.assign({}, dragVisual, { magnifierVisible: true })
    };
  }

  function moveAnchorPointer(params) {
    var session = params.session;
    var anchorsS = params.anchorsS;
    var dragVisual = params.dragVisual;
    var curve = params.curve;
    var vp = params.vp;
    var localPt = params.localPt;
    var now = params.now;
    var dragAllowed = params.dragAllowed;
    var manualFineTune = params.manualFineTune;
    var autoFineTune = params.autoFineTune;

    if (session.mode === 'idle') {
      return {
        session: session,
        nextAnchorsS: anchorsS.slice(),
        dragVisual: dragVisual,
        anchorMoved: false,
        damped: false,
        jumped: false
      };
    }

    var distFromStart = Math.hypot(localPt.x - session.startX, localPt.y - session.startY);
    var maxDisp = Math.max(session.maxDisplacementPx, distFromStart);

    if (session.mode === 'tap_canvas') {
      var movedTap = session.moved || maxDisp > 12;
      return {
        session: Object.assign({}, session, { moved: movedTap, maxDisplacementPx: maxDisp }),
        nextAnchorsS: anchorsS.slice(),
        dragVisual: dragVisual,
        anchorMoved: false,
        damped: false,
        jumped: false
      };
    }

    if (!dragAllowed || session.anchorIndex < 0 || session.anchorIndex >= anchorsS.length) {
      return {
        session: Object.assign({}, session, { maxDisplacementPx: maxDisp }),
        nextAnchorsS: anchorsS.slice(),
        dragVisual: dragVisual,
        anchorMoved: false,
        damped: false,
        jumped: false
      };
    }

    var enteringDrag = session.mode === 'dragging_anchor' || maxDisp > LANDING_DRAG_START_PX;
    var magnifierVisible =
      session.magnifierTriggered ||
      now - session.startTime >= LANDING_MAGNIFIER_DELAY_MS ||
      Boolean(dragVisual && dragVisual.magnifierVisible);

    if (!enteringDrag) {
      return {
        session: Object.assign({}, session, {
          maxDisplacementPx: maxDisp,
          magnifierTriggered: session.magnifierTriggered || magnifierVisible
        }),
        nextAnchorsS: anchorsS.slice(),
        dragVisual: dragVisual
          ? Object.assign({}, dragVisual, {
              pointerX: localPt.x,
              pointerY: localPt.y,
              magnifierVisible: magnifierVisible
            })
          : null,
        anchorMoved: false,
        damped: false,
        jumped: false
      };
    }

    var nextCurvePt = RN.canvasToCurve(vp, localPt.x, localPt.y);
    var fineTuneActive = manualFineTune || autoFineTune;
    var tracked = MC.trackDragAlongCurve(
      curve,
      anchorsS[session.anchorIndex],
      session.prevCurvePt,
      nextCurvePt,
      {
        windowFraction: 0.07,
        fineTuneActive: fineTuneActive,
        fineTuneDamping: 0.35,
        fastFlickThreshold: manualFineTune ? Infinity : undefined
      }
    );

    var nextAnchorsS = anchorsS.slice();
    nextAnchorsS[session.anchorIndex] = tracked.s;

    return {
      session: Object.assign({}, session, {
        mode: 'dragging_anchor',
        moved: true,
        maxDisplacementPx: maxDisp,
        magnifierTriggered: session.magnifierTriggered || magnifierVisible,
        prevCurvePt: nextCurvePt
      }),
      nextAnchorsS: nextAnchorsS,
      dragVisual: {
        anchorIndex: session.anchorIndex,
        pointerX: localPt.x,
        pointerY: localPt.y,
        magnifierVisible: magnifierVisible,
        fineTuneDamped: tracked.damped
      },
      anchorMoved: true,
      damped: tracked.damped,
      jumped: tracked.jumped
    };
  }

  function endAnchorPointer(params) {
    var session = params.session;
    var anchorsS = params.anchorsS;
    var curve = params.curve;
    var vp = params.vp;
    var endPt = params.endPt;
    var now = params.now;
    var cancelAllowed = params.cancelAllowed;
    var snapRadiusPx =
      params.snapRadiusPx !== undefined ? params.snapRadiusPx : LANDING_CURVE_SNAP_RADIUS_PX;

    if (session.mode === 'idle') {
      return {
        kind: 'noop',
        nextAnchorsS: anchorsS.slice(),
        undoSnapshot: null,
        movedAnchorIndex: -1,
        removedAnchorIndex: -1
      };
    }

    if (session.mode === 'pending_anchor' || session.mode === 'dragging_anchor') {
      var isQuickTap =
        !session.moved &&
        !session.magnifierTriggered &&
        now - session.startTime < LANDING_TAP_CANCEL_MAX_MS;

      if (isQuickTap) {
        if (!cancelAllowed) {
          return {
            kind: 'cancel_blocked',
            nextAnchorsS: anchorsS.slice(),
            undoSnapshot: null,
            movedAnchorIndex: -1,
            removedAnchorIndex: -1
          };
        }
        var filtered = anchorsS.filter(function (_, idx) {
          return idx !== session.anchorIndex;
        });
        return {
          kind: 'removed_anchor',
          nextAnchorsS: filtered,
          undoSnapshot: session.snapshotBeforeDrag.slice(),
          movedAnchorIndex: -1,
          removedAnchorIndex: session.anchorIndex
        };
      }

      if (session.moved) {
        var prevS = session.snapshotBeforeDrag[session.anchorIndex];
        var nextS = anchorsS[session.anchorIndex];
        var changed = prevS !== undefined && nextS !== undefined && Math.abs(prevS - nextS) > 1e-4;
        return {
          kind: changed ? 'moved_anchor' : 'noop',
          nextAnchorsS: anchorsS.slice(),
          undoSnapshot: changed ? session.snapshotBeforeDrag.slice() : null,
          movedAnchorIndex: changed ? session.anchorIndex : -1,
          removedAnchorIndex: -1
        };
      }

      return {
        kind: 'noop',
        nextAnchorsS: anchorsS.slice(),
        undoSnapshot: null,
        movedAnchorIndex: -1,
        removedAnchorIndex: -1
      };
    }

    if (session.mode === 'tap_canvas' && !session.moved) {
      if (anchorsS.length >= 4) {
        return {
          kind: 'full_four_flash',
          nextAnchorsS: anchorsS.slice(),
          undoSnapshot: null,
          movedAnchorIndex: -1,
          removedAnchorIndex: -1
        };
      }
      var px = endPt ? endPt.x : session.startX;
      var py = endPt ? endPt.y : session.startY;
      var tapCurvePt = RN.canvasToCurve(vp, px, py);
      var snapped = MC.snapPointToCurve(
        curve,
        tapCurvePt.x,
        tapCurvePt.y,
        snapRadiusPx / Math.max(vp.scale, 0.5)
      );
      if (!snapped) {
        return {
          kind: 'missed_curve',
          nextAnchorsS: anchorsS.slice(),
          undoSnapshot: null,
          movedAnchorIndex: -1,
          removedAnchorIndex: -1
        };
      }
      var snappedCanvas = RN.curveToCanvas(vp, snapped);
      for (var i = 0; i < anchorsS.length; i++) {
        var existingCanvas = RN.curveToCanvas(vp, curve.pointAtS(anchorsS[i]));
        if (Math.hypot(snappedCanvas.x - existingCanvas.x, snappedCanvas.y - existingCanvas.y) < LANDING_MIN_PLACE_GAP_PX) {
          return {
            kind: 'too_close',
            nextAnchorsS: anchorsS.slice(),
            undoSnapshot: null,
            movedAnchorIndex: -1,
            removedAnchorIndex: -1
          };
        }
      }
      var added = anchorsS.slice();
      added.push(snapped.s);
      return {
        kind: 'placed_anchor',
        nextAnchorsS: added,
        undoSnapshot: anchorsS.slice(),
        movedAnchorIndex: -1,
        removedAnchorIndex: -1
      };
    }

    return {
      kind: 'noop',
      nextAnchorsS: anchorsS.slice(),
      undoSnapshot: null,
      movedAnchorIndex: -1,
      removedAnchorIndex: -1
    };
  }

  GS.DragLogic = {
    LANDING_ANCHOR_HIT_RADIUS_PX: LANDING_ANCHOR_HIT_RADIUS_PX,
    LANDING_CURVE_SNAP_RADIUS_PX: LANDING_CURVE_SNAP_RADIUS_PX,
    LANDING_MAGNIFIER_DELAY_MS: LANDING_MAGNIFIER_DELAY_MS,
    createIdleDragSession: createIdleDragSession,
    extractCanvasLocalPoint: extractCanvasLocalPoint,
    findHitAnchorIndex: findHitAnchorIndex,
    beginAnchorPointer: beginAnchorPointer,
    activateAnchorMagnifier: activateAnchorMagnifier,
    moveAnchorPointer: moveAnchorPointer,
    endAnchorPointer: endAnchorPointer
  };
})(typeof window !== 'undefined' ? window : global);
