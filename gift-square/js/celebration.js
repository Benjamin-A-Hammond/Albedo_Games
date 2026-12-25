// 庆祝动画状态机、第 1 关首屏预置 3 铃引导动效、停滞思维启发与冬日主题文案（原生 ES2017）
(function (root) {
  'use strict';
  var GS = (root.GiftSquare = root.GiftSquare || {});
  var MC = GS.MathCore;

  var TWO_PI = Math.PI * 2;

  // ---------------- 冬日主题文案 ----------------

  var WINTER_CHAPTER_COPY = {
    1: { roman: 'I', title: '初雪启环', subtitle: '初雪微光 · 圆方初遇' },
    2: { roman: 'II', title: '松枝凹影', subtitle: '折枝深湾 · 奇偶错落' },
    3: { roman: 'III', title: '霜镜斜影', subtitle: '破缺迷光 · 错觉辨方' },
    4: { roman: 'IV', title: '寒渊回廊', subtitle: '深峡高曲 · 曲径藏方' },
    5: { roman: 'V', title: '极夜星界', subtitle: '百年猜想 · 冬夜终章' }
  };

  function getWinterStarAward(stars) {
    if (stars >= 3) {
      return {
        title: '冬夜星冠',
        remark: '金铃齐鸣，雪夜因你的完美正方形璀璨点亮'
      };
    }
    if (stars === 2) {
      return {
        title: '暖灯巧匠',
        remark: '松枝映金光，花环里的隐藏正方形清晰浮现'
      };
    }
    return {
      title: '初雪点亮',
      remark: '第一缕暖金亮起，继续微调可点亮三星星冠'
    };
  }

  function getWinterLevelDisplayName(levelId, fallbackName) {
    var clean = typeof fallbackName === 'string' ? fallbackName.trim() : '';
    return clean || '第 ' + levelId + ' 关花环';
  }

  // ---------------- 庆祝动画状态机（4! = 24 置换最短位移归位 + 礼盒浮现） ----------------

  var LANDING_CELEBRATION_DURATION_MS = 1580;
  var CELEBRATION_POST_HOLD_MS = 400;

  var PERMS_4 = [
    [0, 1, 2, 3], [0, 1, 3, 2], [0, 2, 1, 3], [0, 2, 3, 1], [0, 3, 1, 2], [0, 3, 2, 1],
    [1, 0, 2, 3], [1, 0, 3, 2], [1, 2, 0, 3], [1, 2, 3, 0], [1, 3, 0, 2], [1, 3, 2, 0],
    [2, 0, 1, 3], [2, 0, 3, 1], [2, 1, 0, 3], [2, 1, 3, 0], [2, 3, 0, 1], [2, 3, 1, 0],
    [3, 0, 1, 2], [3, 0, 2, 1], [3, 1, 0, 2], [3, 1, 2, 0], [3, 2, 0, 1], [3, 2, 1, 0]
  ];

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutCubic(t) {
    var c = clamp01(t);
    var inv = 1 - c;
    return 1 - inv * inv * inv;
  }

  function easeOutBack(t) {
    var c = clamp01(t);
    var c1 = 1.70158;
    var c3 = c1 + 1;
    var x = c - 1;
    return 1 + c3 * x * x * x + c1 * x * x;
  }

  function normalizeGiftAngleDeg(angleDeg) {
    var mod = MC.normalizeAngleMod90(angleDeg);
    return mod > 45 ? mod - 90 : mod;
  }

  function matchMinimalDisplacementMapping(fromAnchorsS, fromPoints, targetPoints, targetAnchorsS, totalLength) {
    var bestPerm = [0, 1, 2, 3];
    var bestPrimary = Infinity;
    var bestSecondary = Infinity;

    for (var p = 0; p < PERMS_4.length; p++) {
      var perm = PERMS_4[p];
      var euclid = 0;
      var arc = 0;
      for (var i = 0; i < 4; i++) {
        var ti = perm[i];
        euclid += Math.hypot(
          fromPoints[i].x - targetPoints[ti].x,
          fromPoints[i].y - targetPoints[ti].y
        );
        if (targetAnchorsS !== null) {
          arc += Math.abs(MC.signedArcDelta(fromAnchorsS[i], targetAnchorsS[ti], totalLength));
        }
      }
      var primary = targetAnchorsS !== null ? arc : euclid;
      var secondary = targetAnchorsS !== null ? euclid : arc;
      if (
        primary < bestPrimary - 1e-9 ||
        (Math.abs(primary - bestPrimary) <= 1e-9 && secondary < bestSecondary)
      ) {
        bestPrimary = primary;
        bestSecondary = secondary;
        bestPerm = [perm[0], perm[1], perm[2], perm[3]];
      }
    }

    return {
      perm: bestPerm,
      totalArcCost: targetAnchorsS !== null ? bestPrimary : bestSecondary,
      totalEuclidCost: targetAnchorsS !== null ? bestSecondary : bestPrimary
    };
  }

  function buildContinuousFamilyTarget(curve, evaluation) {
    var cx = curve.bbox.cx;
    var cy = curve.bbox.cy;
    var radius = (curve.bbox.width + curve.bbox.height) * 0.25;
    if (radius < 5) return null;

    function buildAtBaseAngle(baseAng) {
      var targetS = [];
      var targetPts = [];
      for (var k = 0; k < 4; k++) {
        var ang = baseAng + (k * Math.PI) / 2;
        var rx = cx + Math.cos(ang) * radius;
        var ry = cy + Math.sin(ang) * radius;
        var snap = MC.nearestPointOnCurve(curve, rx, ry);
        targetS.push(snap.s);
        targetPts.push({ x: snap.x, y: snap.y });
      }
      var check = MC.evaluateSquare(targetPts, curve.bbox.diag);
      if (check.isDegenerate || check.residualE > 1e-4) return null;
      return { targetS: targetS, targetPts: targetPts };
    }

    var upright = buildAtBaseAngle(Math.PI / 4);
    if (upright) return upright;

    var v0 = evaluation.idealSquare.vertices[0];
    return buildAtBaseAngle(Math.atan2(v0.y - cy, v0.x - cx));
  }

  function copyPt(p) {
    return { x: p.x, y: p.y };
  }

  function finalizeCurveTargetPlan(
    source,
    fromAnchorsS,
    fromPoints,
    candS,
    candPts,
    totalLength,
    matchedCandidateIndex,
    durationMs
  ) {
    var match = matchMinimalDisplacementMapping(
      fromAnchorsS,
      fromPoints,
      candPts,
      candS,
      totalLength
    );
    var toAnchorsS = [
      candS[match.perm[0]],
      candS[match.perm[1]],
      candS[match.perm[2]],
      candS[match.perm[3]]
    ];
    var toPoints = [
      copyPt(candPts[match.perm[0]]),
      copyPt(candPts[match.perm[1]]),
      copyPt(candPts[match.perm[2]]),
      copyPt(candPts[match.perm[3]])
    ];
    var sorted = MC.sortQuadVerticesCCW(candPts).vertices;
    var sig = MC.computeSquareSignature(sorted);
    return {
      source: source,
      fromAnchorsS: fromAnchorsS,
      fromPoints: fromPoints,
      toAnchorsS: toAnchorsS,
      toPoints: toPoints,
      targetSquareVertices: [copyPt(sorted[0]), copyPt(sorted[1]), copyPt(sorted[2]), copyPt(sorted[3])],
      targetSquare: sig,
      giftAngleDeg: normalizeGiftAngleDeg(sig.angleDeg),
      totalDisplacement: match.totalArcCost,
      matchedCandidateIndex: matchedCandidateIndex,
      durationMs: durationMs
    };
  }

  function buildCelebrationPlan(params) {
    var curve = params.curve;
    var currentAnchorsS = params.currentAnchorsS;
    var evaluation = params.evaluation;
    var candidates = params.candidates || [];
    var hasContinuousFamily = Boolean(params.hasContinuousFamily);
    var allowRealtimeRefine = Boolean(params.allowRealtimeRefine);
    var durationMs = params.durationMs !== undefined ? params.durationMs : LANDING_CELEBRATION_DURATION_MS;

    var fromAnchorsS = [
      curve.wrapS(currentAnchorsS[0] || 0),
      curve.wrapS(currentAnchorsS[1] || 0),
      curve.wrapS(currentAnchorsS[2] || 0),
      curve.wrapS(currentAnchorsS[3] || 0)
    ];
    var fromPoints = [
      curve.pointAtS(fromAnchorsS[0]),
      curve.pointAtS(fromAnchorsS[1]),
      curve.pointAtS(fromAnchorsS[2]),
      curve.pointAtS(fromAnchorsS[3])
    ];

    if (hasContinuousFamily) {
      var cont = buildContinuousFamilyTarget(curve, evaluation);
      if (cont) {
        return finalizeCurveTargetPlan(
          'continuous_family',
          fromAnchorsS,
          fromPoints,
          cont.targetS,
          cont.targetPts,
          curve.totalLength,
          0,
          durationMs
        );
      }
    }

    var bestPrecomputed = null;
    for (var i = 0; i < candidates.length; i++) {
      var cand = candidates[i];
      if (!cand || !cand.paramsT || cand.paramsT.length !== 4) continue;
      var candS = [
        curve.tToS(cand.paramsT[0]),
        curve.tToS(cand.paramsT[1]),
        curve.tToS(cand.paramsT[2]),
        curve.tToS(cand.paramsT[3])
      ];
      var candPts = [
        curve.pointAt(cand.paramsT[0]),
        curve.pointAt(cand.paramsT[1]),
        curve.pointAt(cand.paramsT[2]),
        curve.pointAt(cand.paramsT[3])
      ];
      var plan = finalizeCurveTargetPlan(
        'precomputed',
        fromAnchorsS,
        fromPoints,
        candS,
        candPts,
        curve.totalLength,
        i,
        durationMs
      );
      if (!bestPrecomputed || plan.totalDisplacement < bestPrecomputed.totalDisplacement) {
        bestPrecomputed = plan;
      }
    }

    var closeThreshold = curve.bbox.diag * 0.56;
    if (bestPrecomputed && (!allowRealtimeRefine || bestPrecomputed.totalDisplacement <= closeThreshold)) {
      return bestPrecomputed;
    }

    if (allowRealtimeRefine) {
      var sortedIndices = evaluation.originalIndices;
      var initialT = [
        curve.sToT(fromAnchorsS[sortedIndices[0]]),
        curve.sToT(fromAnchorsS[sortedIndices[1]]),
        curve.sToT(fromAnchorsS[sortedIndices[2]]),
        curve.sToT(fromAnchorsS[sortedIndices[3]])
      ];
      var refined = MC.refineSquareNewtonLM(curve, initialT, {
        maxIterations: 24,
        residualTolerance: 1e-7,
        minSideRatio: 0.08
      });
      if (refined) {
        var refinedPlan = finalizeCurveTargetPlan(
          'realtime_refined',
          fromAnchorsS,
          fromPoints,
          refined.paramsS,
          refined.vertices,
          curve.totalLength,
          -1,
          durationMs
        );
        if (
          refinedPlan.totalDisplacement <= curve.bbox.diag * 0.9 &&
          (!bestPrecomputed || refinedPlan.totalDisplacement < bestPrecomputed.totalDisplacement)
        ) {
          return refinedPlan;
        }
      }
    }

    if (bestPrecomputed && bestPrecomputed.totalDisplacement <= curve.bbox.diag * 1.1) {
      return bestPrecomputed;
    }

    var idealVerts = evaluation.idealSquare.vertices;
    var match = matchMinimalDisplacementMapping(
      fromAnchorsS,
      fromPoints,
      idealVerts,
      null,
      curve.totalLength
    );
    var toPoints = [
      copyPt(idealVerts[match.perm[0]]),
      copyPt(idealVerts[match.perm[1]]),
      copyPt(idealVerts[match.perm[2]]),
      copyPt(idealVerts[match.perm[3]])
    ];
    var sortedIdeal = MC.sortQuadVerticesCCW(idealVerts).vertices;
    var sig = {
      cx: evaluation.idealSquare.cx,
      cy: evaluation.idealSquare.cy,
      side: evaluation.idealSquare.side,
      angleDeg: evaluation.idealSquare.angleDeg
    };
    return {
      source: 'ideal_square_fit',
      fromAnchorsS: fromAnchorsS,
      fromPoints: fromPoints,
      toAnchorsS: null,
      toPoints: toPoints,
      targetSquareVertices: [
        copyPt(sortedIdeal[0]),
        copyPt(sortedIdeal[1]),
        copyPt(sortedIdeal[2]),
        copyPt(sortedIdeal[3])
      ],
      targetSquare: sig,
      giftAngleDeg: normalizeGiftAngleDeg(sig.angleDeg),
      totalDisplacement: match.totalEuclidCost,
      matchedCandidateIndex: -1,
      durationMs: durationMs
    };
  }

  function sampleCelebrationFrame(plan, curve, rawElapsedMs, skipped) {
    var dur = Math.max(320, plan.durationMs);
    var elapsedMs = skipped ? dur : Math.max(0, rawElapsedMs);
    var u = clamp01(elapsedMs / dur);
    var finished = Boolean(skipped) || elapsedMs >= dur;

    var snapLinear = clamp01(u / 0.28);
    var snapProgress = easeOutCubic(snapLinear);
    var bandProgress = easeOutCubic(clamp01((u - 0.24) / 0.24));
    var boxBodyProgress = easeOutCubic(clamp01((u - 0.42) / 0.26));
    var ribbonProgress = easeOutCubic(clamp01((u - 0.50) / 0.24));
    var lidProgress = easeOutCubic(clamp01((u - 0.58) / 0.22));
    var bowRaw = clamp01((u - 0.68) / 0.24);
    var bowProgress = bowRaw > 0 ? Math.max(0, easeOutBack(bowRaw)) : 0;
    var sparkleProgress = clamp01((u - 0.44) / 0.56);

    var bellPoints;
    if (snapLinear >= 1) {
      bellPoints = [
        copyPt(plan.toPoints[0]),
        copyPt(plan.toPoints[1]),
        copyPt(plan.toPoints[2]),
        copyPt(plan.toPoints[3])
      ];
    } else if (plan.toAnchorsS !== null) {
      var L = curve.totalLength;
      bellPoints = [];
      for (var i = 0; i < 4; i++) {
        var ds = MC.signedArcDelta(plan.fromAnchorsS[i], plan.toAnchorsS[i], L);
        bellPoints.push(curve.pointAtS(plan.fromAnchorsS[i] + ds * snapProgress));
      }
    } else {
      bellPoints = [];
      for (var j = 0; j < 4; j++) {
        bellPoints.push({
          x: plan.fromPoints[j].x + (plan.toPoints[j].x - plan.fromPoints[j].x) * snapProgress,
          y: plan.fromPoints[j].y + (plan.toPoints[j].y - plan.fromPoints[j].y) * snapProgress
        });
      }
    }

    var quadVertices =
      snapLinear >= 1
        ? [
            copyPt(plan.targetSquareVertices[0]),
            copyPt(plan.targetSquareVertices[1]),
            copyPt(plan.targetSquareVertices[2]),
            copyPt(plan.targetSquareVertices[3])
          ]
        : MC.sortQuadVerticesCCW(bellPoints).vertices;

    return {
      elapsedMs: elapsedMs,
      finished: finished,
      snapProgress: snapProgress,
      bandProgress: bandProgress,
      boxBodyProgress: boxBodyProgress,
      ribbonProgress: ribbonProgress,
      lidProgress: lidProgress,
      bowProgress: bowProgress,
      sparkleProgress: sparkleProgress,
      bellPoints: bellPoints,
      quadVertices: quadVertices
    };
  }

  // ---------------- 第 1 关首屏预置 3 铃引导与脉冲参数 ----------------

  var LEVEL1_PRESET_BELLS_T = [0.625, 0.875, 0.125];
  var LEVEL1_GAP_TARGET_T = 0.375;
  var GOAL_BANNER_PREFIX = '挂 4 铃围成';
  var GOAL_BANNER_HIGHLIGHT = '正方形';
  var GOAL_BANNER_SUFFIX = '，解锁冬日礼物';
  var GAP_BUBBLE_TEXT = '点这里挂第4铃';

  var GUIDE_CYCLE_MS = 1400;
  var GUIDE_CONVERGE_MS = 770;
  var GUIDE_FINGER_HOLD_MS = 98;
  var GUIDE_LOCK_END_MS = 896;
  var GUIDE_DEGRADE_BREATH_MS = 8400;
  var GUIDE_STATIC_FREEZE_MS = 20000;
  var GUIDE_WAKE_DURATION_MS = GUIDE_CYCLE_MS * 2;
  var OUTWARD_RIPPLE_DURATION_MS = 380;

  var LEVEL2_STALL_MS = 15000;
  var LEVEL2_STALL_HINT = '先在花环上随意挂 4 枚铃铛，再看彩灯颜色慢慢调';
  var GENERAL_STALL_MS = 60000;
  var GENERAL_STALL_SCORE_CAP = 84.0;

  function createInitialTutorialStep(levelId) {
    return levelId === 1 ? 'place_4_gap' : 'done';
  }

  function createLevel1PresetAnchorsS(step, curve) {
    if (step !== 'place_4_gap' || !curve) return [];
    return [
      curve.tToS(LEVEL1_PRESET_BELLS_T[0]),
      curve.tToS(LEVEL1_PRESET_BELLS_T[1]),
      curve.tToS(LEVEL1_PRESET_BELLS_T[2])
    ];
  }

  function syncTutorialStepOnEvaluation(step, anchorCount, evaluation) {
    if (step === 'done') return 'done';
    if (step === 'place_4_gap') {
      if (anchorCount === 4) {
        if (evaluation && evaluation.passed && !evaluation.isDegenerate) return 'done';
        return 'crooked_fix';
      }
      if (anchorCount < 3) return 'done';
      return 'place_4_gap';
    }
    if (step === 'crooked_fix') {
      if (anchorCount === 4 && evaluation && evaluation.passed && !evaluation.isDegenerate) {
        return 'done';
      }
      if (anchorCount === 3) return 'place_4_gap';
      if (anchorCount < 3) return 'done';
      return 'crooked_fix';
    }
    return step;
  }

  function getTutorialPrompt(step, fourthAnchorT) {
    if (step === 'place_4_gap') {
      return {
        prefix: GOAL_BANNER_PREFIX,
        highlight: GOAL_BANNER_HIGHLIGHT,
        suffix: GOAL_BANNER_SUFFIX,
        instruction: '轻点左下缺口挂第 4 铃，也可按住任意金铃沿花环拖动微调',
        targetT: LEVEL1_GAP_TARGET_T,
        dragArcFromT: null,
        dragArcToT: null,
        tone: 'guide'
      };
    }
    if (step === 'crooked_fix') {
      return {
        prefix: '有点歪！绯红边偏长，冰蓝边偏短',
        highlight: '',
        suffix: '',
        instruction: '按住绯红圈金铃沿花环拖向左下角，每个铃铛都可单独拖动',
        targetT: LEVEL1_GAP_TARGET_T,
        dragArcFromT: fourthAnchorT !== undefined ? fourthAnchorT : null,
        dragArcToT: LEVEL1_GAP_TARGET_T,
        tone: 'warn'
      };
    }
    return null;
  }

  function resolveStallHint(params) {
    if (params.cleared || params.tutorialStep !== 'done') return '';
    if (
      params.levelId === 2 &&
      !params.level2HintDismissed &&
      params.elapsedMs >= LEVEL2_STALL_MS &&
      params.anchorCount < 4
    ) {
      return LEVEL2_STALL_HINT;
    }
    if (params.elapsedMs >= GENERAL_STALL_MS && params.sessionBestScore < GENERAL_STALL_SCORE_CAP) {
      return params.levelHintIdea || '';
    }
    return '';
  }

  function clampContractingRingRadii(targetCanvasPt, vpWidth, vpHeight, compact) {
    var safeMargin = compact ? 5 : 6;
    var maxSafeR = Math.min(
      targetCanvasPt.x - safeMargin,
      vpWidth - targetCanvasPt.x - safeMargin,
      targetCanvasPt.y - safeMargin,
      vpHeight - targetCanvasPt.y - safeMargin
    );
    var idealStart = compact ? 25 : 32;
    var idealEnd = compact ? 9.8 : 11.5;
    var startRadiusPx = clamp(Math.min(idealStart, Math.max(14, maxSafeR)), 14, 32);
    var endRadiusPx = clamp(Math.min(idealEnd, startRadiusPx * 0.56), 8.5, 11.5);
    return { startRadiusPx: startRadiusPx, endRadiusPx: endRadiusPx };
  }

  function resolveGhostFingerVector(targetCanvasPt, vpWidth, vpHeight, compact) {
    var rightSafeLimit = vpWidth - (compact ? 26 : 34);
    var bottomSafeLimit = vpHeight - (compact ? 22 : 28);
    var nearRight = targetCanvasPt.x > Math.min(vpWidth * 0.58, rightSafeLimit - 14);
    var sideSign = nearRight ? -1 : 1;
    var dx = sideSign * (compact ? 12 : 15);
    var dy = targetCanvasPt.y > bottomSafeLimit - 10 ? -(compact ? 10 : 12) : (compact ? 12 : 15);
    return { offsetX: dx, offsetY: dy, sideSign: sideSign };
  }

  function computeSafeBubbleAnchor(targetCanvasPt, vpWidth, vpHeight, bubbleWidthOpt, bubbleHeightOpt) {
    var bubbleWidth = typeof bubbleWidthOpt === 'number' ? bubbleWidthOpt : 108;
    var bubbleHeight = typeof bubbleHeightOpt === 'number' ? bubbleHeightOpt : 26;
    var halfW = bubbleWidth * 0.5;
    var marginX = 6;
    var leftPx = clamp(
      targetCanvasPt.x,
      halfW + marginX,
      Math.max(halfW + marginX, vpWidth - halfW - marginX)
    );
    var preferAboveY = targetCanvasPt.y - 26 - bubbleHeight * 0.5;
    if (preferAboveY >= bubbleHeight * 0.5 + 4) {
      return { leftPx: leftPx, topPx: preferAboveY, placement: 'above' };
    }
    var belowY = clamp(
      targetCanvasPt.y + 26 + bubbleHeight * 0.5,
      bubbleHeight * 0.5 + 4,
      Math.max(bubbleHeight * 0.5 + 4, vpHeight - bubbleHeight * 0.5 - 4)
    );
    return { leftPx: leftPx, topPx: belowY, placement: 'below' };
  }

  function sampleGuidePulseFrame(params) {
    var now = params.now;
    var startAt = params.startAt;
    var stopped = params.stopped;
    var wakeStartAt = params.wakeStartAt;
    var wakeUntil = params.wakeUntil;
    var radii = params.radii;

    if (stopped) {
      return {
        phase: 'off',
        ringVisible: false,
        ringRadiusPx: radii.endRadiusPx,
        ringAlpha: 0,
        ringLineWidth: 1.2,
        fingerVisible: false,
        fingerApproach: 0,
        fingerPressed: false,
        fingerAlpha: 0,
        needsNextFrame: false
      };
    }

    var wakeActive = wakeUntil !== null && now < wakeUntil;
    var elapsedMs = Math.max(0, now - startAt);

    if (!wakeActive && elapsedMs >= GUIDE_STATIC_FREEZE_MS) {
      return {
        phase: 'static',
        ringVisible: true,
        ringRadiusPx: radii.endRadiusPx,
        ringAlpha: 0.72,
        ringLineWidth: 1.6,
        fingerVisible: false,
        fingerApproach: 0,
        fingerPressed: false,
        fingerAlpha: 0,
        needsNextFrame: false
      };
    }

    if (!wakeActive && elapsedMs >= GUIDE_DEGRADE_BREATH_MS) {
      var breath = 0.5 + 0.5 * Math.sin(((elapsedMs - GUIDE_DEGRADE_BREATH_MS) / 2200) * TWO_PI);
      return {
        phase: 'calm_breath',
        ringVisible: true,
        ringRadiusPx: lerp(radii.endRadiusPx + 2.5, radii.endRadiusPx, breath),
        ringAlpha: lerp(0.42, 0.76, breath),
        ringLineWidth: lerp(1.4, 2.0, breath),
        fingerVisible: false,
        fingerApproach: 0,
        fingerPressed: false,
        fingerAlpha: 0,
        needsNextFrame: true
      };
    }

    var phaseBase = wakeActive && wakeStartAt !== null ? wakeStartAt : startAt;
    var cyclePos = Math.max(0, now - phaseBase) % GUIDE_CYCLE_MS;

    if (cyclePos <= GUIDE_CONVERGE_MS) {
      var u = easeOutCubic(cyclePos / GUIDE_CONVERGE_MS);
      return {
        phase: 'active',
        ringVisible: true,
        ringRadiusPx: lerp(radii.startRadiusPx, radii.endRadiusPx, u),
        ringAlpha: lerp(0.16, 0.96, u),
        ringLineWidth: lerp(1.2, 2.6, u),
        fingerVisible: true,
        fingerApproach: u,
        fingerPressed: false,
        fingerAlpha: cyclePos < 140 ? lerp(0.0, 0.94, cyclePos / 140) : 0.94,
        needsNextFrame: true
      };
    }

    if (cyclePos <= GUIDE_LOCK_END_MS) {
      var holdElapsed = cyclePos - GUIDE_CONVERGE_MS;
      var fingerPressed = holdElapsed <= GUIDE_FINGER_HOLD_MS;
      var lockFade =
        holdElapsed <= GUIDE_FINGER_HOLD_MS
          ? 1
          : clamp01(
              1 -
                (holdElapsed - GUIDE_FINGER_HOLD_MS) /
                  Math.max(1, GUIDE_LOCK_END_MS - GUIDE_CONVERGE_MS - GUIDE_FINGER_HOLD_MS)
            );
      return {
        phase: 'active',
        ringVisible: true,
        ringRadiusPx: radii.endRadiusPx,
        ringAlpha: 0.96 * lockFade,
        ringLineWidth: 2.6,
        fingerVisible: lockFade > 0.05,
        fingerApproach: 1,
        fingerPressed: fingerPressed,
        fingerAlpha: 0.96 * lockFade,
        needsNextFrame: true
      };
    }

    return {
      phase: 'active',
      ringVisible: false,
      ringRadiusPx: radii.endRadiusPx,
      ringAlpha: 0,
      ringLineWidth: 1.2,
      fingerVisible: false,
      fingerApproach: 0,
      fingerPressed: false,
      fingerAlpha: 0,
      needsNextFrame: true
    };
  }

  GS.Celebration = {
    WINTER_CHAPTER_COPY: WINTER_CHAPTER_COPY,
    getWinterStarAward: getWinterStarAward,
    getWinterLevelDisplayName: getWinterLevelDisplayName,
    LANDING_CELEBRATION_DURATION_MS: LANDING_CELEBRATION_DURATION_MS,
    CELEBRATION_POST_HOLD_MS: CELEBRATION_POST_HOLD_MS,
    normalizeGiftAngleDeg: normalizeGiftAngleDeg,
    matchMinimalDisplacementMapping: matchMinimalDisplacementMapping,
    buildCelebrationPlan: buildCelebrationPlan,
    sampleCelebrationFrame: sampleCelebrationFrame,
    LEVEL1_PRESET_BELLS_T: LEVEL1_PRESET_BELLS_T,
    LEVEL1_GAP_TARGET_T: LEVEL1_GAP_TARGET_T,
    GAP_BUBBLE_TEXT: GAP_BUBBLE_TEXT,
    GUIDE_WAKE_DURATION_MS: GUIDE_WAKE_DURATION_MS,
    OUTWARD_RIPPLE_DURATION_MS: OUTWARD_RIPPLE_DURATION_MS,
    createInitialTutorialStep: createInitialTutorialStep,
    createLevel1PresetAnchorsS: createLevel1PresetAnchorsS,
    syncTutorialStepOnEvaluation: syncTutorialStepOnEvaluation,
    getTutorialPrompt: getTutorialPrompt,
    resolveStallHint: resolveStallHint,
    clampContractingRingRadii: clampContractingRingRadii,
    resolveGhostFingerVector: resolveGhostFingerVector,
    computeSafeBubbleAnchor: computeSafeBubbleAnchor,
    sampleGuidePulseFrame: sampleGuidePulseFrame
  };
})(typeof window !== 'undefined' ? window : global);
