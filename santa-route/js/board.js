(function (global) {
  'use strict';

  var ns = global.SantaRoute || (global.SantaRoute = {});

  // 选点纯逻辑：点选/拖动吸附/取消路段共用。
  // route[0]=0 中心礼物工坊，route 末尾为当前点；done 时 route 末尾再加 0 闭合。
  function applyPick(route, n, city) {
    if (city < 0 || city >= n) return null;
    var head = route[route.length - 1];
    if (city === head) {
      if (route.length > 1) return { route: route.slice(0, -1), done: false };
      return null;
    }
    if (city === 0) {
      if (route.length === n) return { route: route.concat([0]), done: true };
      return null;
    }
    if (route.indexOf(city) !== -1) return null;
    return { route: route.concat([city]), done: false };
  }

  // 拖动吸附候选：未送礼盒；全部送完时候选为工坊。返回半径内最近者，-1 表示无。
  function snapCandidate(points, route, x, y, radius) {
    var n = points.length;
    var best = -1;
    var bestD = radius;
    for (var i = 0; i < n; i++) {
      var isCandidate = i === 0 ? route.length === n : route.indexOf(i) === -1;
      if (!isCandidate) continue;
      var d = Math.hypot(points[i][0] - x, points[i][1] - y);
      if (d <= bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  // 点选命中：半径内最近的任意节点（含当前点/已送点，交给 applyPickWithLock 判定），-1 表示无。
  function nearestNode(points, x, y, radius) {
    var best = -1;
    var bestD = radius;
    for (var i = 0; i < points.length; i++) {
      var d = Math.hypot(points[i][0] - x, points[i][1] - y);
      if (d <= bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function quadrantName(x, y) {
    var lr = x < 38 ? '左' : x > 62 ? '右' : '';
    var ud = y < 38 ? '上' : y > 62 ? '下' : '';
    if (lr && ud) return lr + ud + '角';
    if (ud) return ud + '边';
    if (lr) return lr + '边';
    return '中间附近';
  }

  function tutorialGuide(phase, tour, route) {
    if (phase === 'pick1') return tour[1];
    if (phase === 'pick2' || phase === 'repick') return tour[2];
    if (phase === 'cancel') return route[route.length - 1];
    return -1;
  }

  var CARD_GOAL_TITLE = '连出最短送礼路线';

  var REVIEW_LINE_SPEC = {
    playerOpacity: 0.12,
    playerColor: 'rgba(208, 226, 220, 0.78)',
    playerWidthLanding: 1.5,
    playerWidthDense: 1.2,
    optimalOpacity: 1,
    optimalGradient: 'linear-gradient(90deg, #ffae1a 0%, #fff7bf 50%, #ffd859 100%)',
    optimalBorderColor: 'rgba(255, 251, 224, 0.95)',
    optimalGlow: '0 0 16px rgba(255, 216, 89, 0.95), 0 0 5px rgba(255, 250, 220, 0.9)',
    optimalWidthLanding: 5.2,
    optimalWidthDense: 4.4
  };

  function resolvePlayerLineVisual(showBench, dense, isLatest) {
    if (showBench) {
      return {
        opacity: REVIEW_LINE_SPEC.playerOpacity,
        color: REVIEW_LINE_SPEC.playerColor,
        width: dense ? REVIEW_LINE_SPEC.playerWidthDense : REVIEW_LINE_SPEC.playerWidthLanding,
        glow: 'none',
        isDimmed: true
      };
    }
    var baseW = dense ? 3.2 : 3.8;
    return {
      opacity: 1,
      color: isLatest ? '#fff3b0' : '#ffd859',
      width: isLatest ? baseW + 0.6 : baseW,
      glow: isLatest ? '0 0 11px rgba(255, 243, 176, 0.85)' : '0 0 8px rgba(255, 216, 89, 0.55)',
      isDimmed: false
    };
  }

  // 可选点高亮动态收缩、大关卡降级与手指指引策略
  // 候选 <= 16 全量呼吸收缩脉冲；> 16 自动降级为离当前点最近的 6 个呼吸脉冲，其余静态微光。
  // 手指指引仅在第 1 关出现；第 2 关起一律不出现手指。
  var HIGHLIGHT_POLICY = {
    fullPulseMaxCandidates: 16,
    degradedNearestCount: 6,
    fingerMaxLevelId: 1,
    subsequentLevelBriefMs: 3200,
    fingerCycleIntervalMs: 1650,
    fingerCycleMaxStops: 4
  };

  function resolveSelectableHighlights(input) {
    var points = input.points;
    var route = input.route;
    var done = input.done;
    var showBench = input.showBench;
    var isTutorial = input.isTutorial;
    var phase = input.phase;
    var guide = input.guide;

    if (done || showBench || !points || points.length === 0 || !route || route.length === 0) {
      return {
        mode: 'none',
        selectableIds: [],
        pulsingIds: [],
        subtleIds: [],
        priorityGuideId: -1,
        degraded: false
      };
    }

    var n = points.length;
    var rawSelectable = [];
    if (route.length >= n) {
      rawSelectable.push(0);
    } else {
      var visited = {};
      for (var r = 0; r < route.length; r++) {
        visited[route[r]] = true;
      }
      for (var i = 1; i < n; i++) {
        if (!visited[i]) rawSelectable.push(i);
      }
    }

    if (isTutorial && guide >= 0 && (phase === 'pick1' || phase === 'pick2' || phase === 'cancel')) {
      return {
        mode: 'tutorial',
        selectableIds: [guide],
        pulsingIds: [],
        subtleIds: [],
        priorityGuideId: guide,
        degraded: false
      };
    }

    if (isTutorial && guide >= 0 && phase === 'repick') {
      var others = [];
      for (var o = 0; o < rawSelectable.length; o++) {
        if (rawSelectable[o] !== guide) others.push(rawSelectable[o]);
      }
      return {
        mode: 'tutorial',
        selectableIds: rawSelectable,
        pulsingIds: others,
        subtleIds: [],
        priorityGuideId: guide,
        degraded: false
      };
    }

    if (route.length >= n && guide === 0) {
      return {
        mode: 'full',
        selectableIds: [0],
        pulsingIds: [],
        subtleIds: [],
        priorityGuideId: 0,
        degraded: false
      };
    }

    var head = route[route.length - 1];
    var headPt = points[head] || [50, 50];
    var hx = headPt[0];
    var hy = headPt[1];
    var sortedByDist = rawSelectable.slice().sort(function (a, b) {
      var da = Math.hypot(points[a][0] - hx, points[a][1] - hy);
      var db = Math.hypot(points[b][0] - hx, points[b][1] - hy);
      return Math.abs(da - db) > 1e-6 ? da - db : a - b;
    });

    if (rawSelectable.length > HIGHLIGHT_POLICY.fullPulseMaxCandidates) {
      var k = HIGHLIGHT_POLICY.degradedNearestCount;
      return {
        mode: 'degraded',
        selectableIds: rawSelectable,
        pulsingIds: sortedByDist.slice(0, k),
        subtleIds: sortedByDist.slice(k),
        priorityGuideId: -1,
        degraded: true
      };
    }

    return {
      mode: 'full',
      selectableIds: rawSelectable,
      pulsingIds: sortedByDist,
      subtleIds: [],
      priorityGuideId: -1,
      degraded: false
    };
  }

  function orderFingerStops(points, head, candidateIds, maxStops) {
    if (!candidateIds || candidateIds.length === 0) return [];
    var headPt = points[head] || [50, 50];
    var hx = headPt[0];
    var hy = headPt[1];
    var startRad = -Math.PI;
    var twoPi = Math.PI * 2;
    var sorted = candidateIds.slice().sort(function (a, b) {
      var aa = (Math.atan2(points[a][1] - hy, points[a][0] - hx) - startRad + twoPi) % twoPi;
      var ab = (Math.atan2(points[b][1] - hy, points[b][0] - hx) - startRad + twoPi) % twoPi;
      return Math.abs(aa - ab) > 1e-6 ? aa - ab : a - b;
    });
    if (sorted.length <= maxStops) return sorted;
    var picked = [];
    for (var i = 0; i < maxStops; i++) {
      var idx = Math.floor((i * sorted.length) / maxStops);
      picked.push(sorted[idx]);
    }
    return picked;
  }

  function resolveFingerGuide(input) {
    var levelId = input.levelId;
    var points = input.points;
    var route = input.route;
    var highlight = input.highlight;
    var done = input.done;
    var showBench = input.showBench;
    var isTutorial = input.isTutorial;
    var phase = input.phase;
    var isDragging = input.isDragging;
    var hasPickedBefore = input.hasPickedBefore;
    var hasPickedThisRound = input.hasPickedThisRound;
    var briefExpired = input.briefExpired;

    // 仅第 1 关允许出现手指，第 2 关起一律隐藏
    if (
      !isFinite(levelId) ||
      levelId < 1 ||
      levelId > HIGHLIGHT_POLICY.fingerMaxLevelId ||
      done ||
      showBench ||
      isDragging ||
      highlight.mode === 'none'
    ) {
      return { visible: false, mode: 'hidden', targetIds: [], isBrief: false };
    }

    if (
      isTutorial &&
      highlight.priorityGuideId >= 0 &&
      (phase === 'pick1' || phase === 'pick2' || phase === 'cancel' || phase === 'repick')
    ) {
      return {
        visible: true,
        mode: 'tutorial',
        targetIds: [highlight.priorityGuideId],
        isBrief: false
      };
    }

    // H5 无卡面自动连路，开局 route=[0] 长度为 1；玩家选点后淡出
    if (route.length > 1 || hasPickedThisRound) {
      return { visible: false, mode: 'hidden', targetIds: [], isBrief: false };
    }

    var head = route[route.length - 1] || 0;
    var pool = highlight.pulsingIds.length > 0
      ? highlight.pulsingIds
      : highlight.priorityGuideId >= 0
        ? [highlight.priorityGuideId]
        : [];
    var targetIds = orderFingerStops(points, head, pool, HIGHLIGHT_POLICY.fingerCycleMaxStops);
    if (targetIds.length === 0) {
      return { visible: false, mode: 'hidden', targetIds: [], isBrief: false };
    }

    if (!hasPickedBefore) {
      return { visible: true, mode: 'any', targetIds: targetIds, isBrief: false };
    }

    if (briefExpired) {
      return { visible: false, mode: 'hidden', targetIds: [], isBrief: false };
    }
    return { visible: true, mode: 'any', targetIds: targetIds, isBrief: true };
  }

  function resolveFingerPlacement(point, nodeSizePx, avoidPoint) {
    var tx = point[0];
    var ty = point[1];
    var radius = Math.round(nodeSizePx / 2);
    var clampedY = Math.min(86, ty);

    var rightBelow = { anchorX: tx, anchorY: ty, offsetXpx: radius + 11, offsetYpx: radius + 16, rotateDeg: -26 };
    var leftBelow = { anchorX: tx, anchorY: ty, offsetXpx: -(radius + 11), offsetYpx: radius + 16, rotateDeg: 26 };
    var rightSide = { anchorX: tx, anchorY: clampedY, offsetXpx: radius + 20, offsetYpx: -2, rotateDeg: -86 };
    var leftSide = { anchorX: tx, anchorY: clampedY, offsetXpx: -(radius + 20), offsetYpx: -2, rotateDeg: 86 };
    var rightAbove = { anchorX: tx, anchorY: ty, offsetXpx: radius + 11, offsetYpx: -(radius + 16), rotateDeg: -152 };
    var leftAbove = { anchorX: tx, anchorY: ty, offsetXpx: -(radius + 11), offsetYpx: -(radius + 16), rotateDeg: 152 };

    var primary = ty <= 70 && tx <= 72
      ? rightBelow
      : ty <= 70 && tx > 72
        ? leftBelow
        : tx <= 50
          ? rightSide
          : leftSide;

    if (!avoidPoint) return primary;

    var ax = avoidPoint[0];
    var ay = avoidPoint[1];
    function clearanceOf(p) {
      var px = p.anchorX + p.offsetXpx * 0.32;
      var py = p.anchorY + p.offsetYpx * 0.32;
      return Math.hypot(px - ax, py - ay);
    }

    if (clearanceOf(primary) >= 13) return primary;

    var preferLeft = tx <= ax;
    var rawCandidates = [];
    if (ty <= 72) {
      rawCandidates.push(preferLeft ? leftBelow : rightBelow);
      rawCandidates.push(preferLeft ? rightBelow : leftBelow);
    }
    rawCandidates.push(preferLeft ? leftSide : rightSide);
    rawCandidates.push(preferLeft ? rightSide : leftSide);
    if (ty >= 26) {
      rawCandidates.push(preferLeft ? leftAbove : rightAbove);
      rawCandidates.push(preferLeft ? rightAbove : leftAbove);
    }

    var candidates = [];
    for (var i = 0; i < rawCandidates.length; i++) {
      var c = rawCandidates[i];
      var px = c.anchorX + c.offsetXpx * 0.32;
      var py = c.anchorY + c.offsetYpx * 0.32;
      if (px >= 10 && px <= 90 && py >= 10 && py <= 90) {
        candidates.push(c);
      }
    }

    for (var j = 0; j < candidates.length; j++) {
      if (clearanceOf(candidates[j]) >= 13) return candidates[j];
    }
    if (candidates.length > 0) {
      candidates.sort(function (a, b) {
        return clearanceOf(b) - clearanceOf(a);
      });
      return candidates[0];
    }
    return primary;
  }

  // H5 恒不自动连路，开局起点永远是 [0]
  function createInitialHintState() {
    return { usedHint: false, lockedSegments: 0, confirmOpen: false, direction: 'forward' };
  }

  function buildTourLoop(tour, direction) {
    if (!tour || tour.length === 0) return [];
    var start = tour[0];
    if (direction === 'reverse') {
      var reversed = tour.slice(1).reverse();
      return [start].concat(reversed, [start]);
    }
    return tour.concat([start]);
  }

  function countMatchedPrefixSegments(route, loop) {
    if (route.length <= 1 || loop.length <= 1) return 0;
    if (route[0] !== loop[0]) return 0;
    var limit = Math.min(route.length, loop.length);
    var matched = 0;
    for (var i = 1; i < limit; i++) {
      if (route[i] === loop[i]) matched++;
      else break;
    }
    return matched;
  }

  // 无向环前缀匹配（正/反向均算对，平局优先 preferredDirection）
  function matchRouteAgainstTour(route, tour, preferredDirection) {
    var pref = preferredDirection || 'forward';
    var forwardLoop = buildTourLoop(tour, 'forward');
    var reverseLoop = buildTourLoop(tour, 'reverse');
    var totalSegments = tour.length;
    var fwd = countMatchedPrefixSegments(route, forwardLoop);
    var rev = countMatchedPrefixSegments(route, reverseLoop);

    var direction;
    if (rev > fwd) direction = 'reverse';
    else if (fwd > rev) direction = 'forward';
    else direction = pref === 'reverse' ? 'reverse' : 'forward';

    var loop = direction === 'reverse' ? reverseLoop : forwardLoop;
    var matchedSegments = direction === 'reverse' ? rev : fwd;
    var userSegments = Math.max(0, route.length - 1);
    var wrongSegments = Math.max(0, userSegments - matchedSegments);
    var allCorrect = wrongSegments === 0;
    var isCompleteOptimal = totalSegments > 0 && matchedSegments === totalSegments && wrongSegments === 0;

    return {
      direction: direction,
      loop: loop,
      totalSegments: totalSegments,
      userSegments: userSegments,
      matchedSegments: matchedSegments,
      wrongSegments: wrongSegments,
      allCorrect: allCorrect,
      isCompleteOptimal: isCompleteOptimal
    };
  }

  function resolveLevelAssistAction(hasClearedOnce) {
    return hasClearedOnce ? 'review' : 'hint';
  }

  function lockedRouteLength(hint) {
    return Math.max(1, hint.lockedSegments + 1);
  }

  function canUndoRoute(route, hint, done) {
    if (done) return false;
    return route.length > lockedRouteLength(hint);
  }

  function applyPickWithLock(route, n, city, lockedSegments) {
    if (city < 0 || city >= n) return null;
    var head = route[route.length - 1];
    var minLen = Math.max(1, lockedSegments + 1);
    if (city === head) {
      if (route.length <= 1) return null;
      if (route.length <= minLen) {
        return { route: route, done: false, blockedByLock: true };
      }
      return { route: route.slice(0, -1), done: false };
    }
    return applyPick(route, n, city);
  }

  function cancelHintConfirm(hint) {
    return Object.assign({}, hint, { confirmOpen: false });
  }

  function revealNextHintSegment(hint, tour, route) {
    var preferredDir = hint.lockedSegments > 0 ? hint.direction : 'forward';
    var effectiveRoute = route || buildTourLoop(tour, preferredDir).slice(0, Math.max(1, hint.lockedSegments + 1));
    var match = matchRouteAgainstTour(effectiveRoute, tour, preferredDir);

    if (match.isCompleteOptimal) {
      return {
        hint: {
          usedHint: true,
          lockedSegments: match.totalSegments,
          confirmOpen: false,
          direction: match.direction
        },
        route: match.loop,
        done: true,
        revealed: false,
        keptSegments: match.totalSegments,
        clearedSegments: 0,
        direction: match.direction,
        outcome: 'already_complete'
      };
    }

    var baseSegments = Math.max(hint.lockedSegments, match.matchedSegments);
    var nextLocked = Math.min(match.totalSegments, baseSegments + 1);
    var nextRoute = match.loop.slice(0, nextLocked + 1);
    var nextDone = nextLocked >= match.totalSegments;

    var outcome;
    if (match.wrongSegments > 0 && match.matchedSegments > 0) {
      outcome = 'partial_trimmed';
    } else if (match.wrongSegments > 0 && match.matchedSegments === 0) {
      outcome = 'cleared_all';
    } else if (match.matchedSegments > 0) {
      outcome = 'kept_all';
    } else {
      outcome = 'started_fresh';
    }

    return {
      hint: {
        usedHint: true,
        lockedSegments: nextLocked,
        confirmOpen: false,
        direction: match.direction
      },
      route: nextRoute,
      done: nextDone,
      revealed: nextLocked > baseSegments,
      keptSegments: match.matchedSegments,
      clearedSegments: match.wrongSegments,
      direction: match.direction,
      outcome: outcome
    };
  }

  function requestHintAction(hint, route, tour, hasClearedOnce, done) {
    var preferredDir = hint.lockedSegments > 0 ? hint.direction : 'forward';
    var match = matchRouteAgainstTour(route, tour, preferredDir);
    if (hasClearedOnce) {
      return {
        hint: hint,
        route: route,
        done: done,
        revealed: false,
        keptSegments: match.matchedSegments,
        clearedSegments: match.wrongSegments,
        direction: match.direction,
        outcome: 'noop'
      };
    }
    if (match.isCompleteOptimal) {
      return {
        hint: Object.assign({}, hint, { confirmOpen: false, direction: match.direction }),
        route: route.slice(),
        done: true,
        revealed: false,
        keptSegments: match.totalSegments,
        clearedSegments: 0,
        direction: match.direction,
        outcome: 'already_complete'
      };
    }
    if (done) {
      return {
        hint: hint,
        route: route,
        done: true,
        revealed: false,
        keptSegments: match.matchedSegments,
        clearedSegments: match.wrongSegments,
        direction: match.direction,
        outcome: 'noop'
      };
    }
    if (!hint.usedHint) {
      return {
        hint: Object.assign({}, hint, { confirmOpen: true }),
        route: route,
        done: false,
        revealed: false,
        keptSegments: match.matchedSegments,
        clearedSegments: match.wrongSegments,
        direction: match.direction,
        outcome: 'confirm_opened'
      };
    }
    return revealNextHintSegment(hint, tour, route);
  }

  function formatHintFeedback(res, totalSegments, exact, prevLockedSegments) {
    var prevLocked = prevLockedSegments || 0;
    var bench = exact ? '最优路线' : '高手路线';
    var locked = res.hint.lockedSegments;
    switch (res.outcome) {
      case 'already_complete':
        return '当前已是完整' + bench + '，未清除';
      case 'partial_trimmed':
        return '保留选对' + res.keptSegments + '段、清除错误段，锁定' + locked + '/' + totalSegments + '段';
      case 'kept_all':
        if (res.keptSegments > prevLocked) {
          return '保留已选对' + res.keptSegments + '段，锁定至' + locked + '/' + totalSegments + '段';
        }
        return '已锁定第 ' + locked + '/' + totalSegments + ' 段（不计成绩）';
      case 'cleared_all':
        return '已清空错误路线，锁定第 ' + locked + '/' + totalSegments + ' 段（不计成绩）';
      case 'started_fresh':
        return '已锁定第 ' + locked + '/' + totalSegments + ' 段（不计成绩）';
      default:
        return '';
    }
  }

  function restartLevelAttempt() {
    return {
      hint: createInitialHintState(),
      route: [0]
    };
  }

  function shouldRecordScore(usedHint) {
    return !usedHint;
  }

  var HINT_COPY = {
    buttonInitial: '提示',
    modalTitle: '使用路线提示？',
    modalWarning: '选择提示后，本局成绩不计入个人记录，也不解锁新关卡。',
    modalDetailExact: '保留已选对路段，仅清除错误部分，再逐段锁定最优路线（不可撤回）。',
    modalDetailPro: '保留已选对路段，仅清除错误部分，再逐段锁定高手路线（不可撤回）。',
    modalCancel: '取消',
    modalConfirm: '确定提示',
    lockedUndoToast: '提示路段已锁定，不可撤回',
    lockedTapToast: '提示路段已锁定，不可取消',
    restartedScoredToast: '已重开新局，本次恢复计成绩',
    settleBadge: '已用提示 · 本次不计入成绩',
    settleHeadline: '提示完成 · 仅供参考',
    settleSubnote: '星级仅作路线参考，不计入个人记录与关卡解锁',
    settleReplayScored: '重玩计成绩'
  };

  ns.board = {
    CARD_GOAL_TITLE: CARD_GOAL_TITLE,
    REVIEW_LINE_SPEC: REVIEW_LINE_SPEC,
    HIGHLIGHT_POLICY: HIGHLIGHT_POLICY,
    HINT_COPY: HINT_COPY,
    applyPick: applyPick,
    applyPickWithLock: applyPickWithLock,
    snapCandidate: snapCandidate,
    nearestNode: nearestNode,
    quadrantName: quadrantName,
    tutorialGuide: tutorialGuide,
    resolvePlayerLineVisual: resolvePlayerLineVisual,
    resolveSelectableHighlights: resolveSelectableHighlights,
    resolveFingerGuide: resolveFingerGuide,
    resolveFingerPlacement: resolveFingerPlacement,
    createInitialHintState: createInitialHintState,
    buildTourLoop: buildTourLoop,
    matchRouteAgainstTour: matchRouteAgainstTour,
    resolveLevelAssistAction: resolveLevelAssistAction,
    lockedRouteLength: lockedRouteLength,
    canUndoRoute: canUndoRoute,
    requestHintAction: requestHintAction,
    cancelHintConfirm: cancelHintConfirm,
    revealNextHintSegment: revealNextHintSegment,
    formatHintFeedback: formatHintFeedback,
    restartLevelAttempt: restartLevelAttempt,
    shouldRecordScore: shouldRecordScore
  };
})(typeof window !== 'undefined' ? window : global);
