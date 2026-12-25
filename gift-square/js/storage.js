// 本地进度、弹性解锁（过 k 关解锁 k+1 与 k+2 关）、星级与个人记录 localStorage 持久化（原生 ES2017）
(function (root) {
  'use strict';
  var GS = (root.GiftSquare = root.GiftSquare || {});
  var LD = GS.LevelsData;
  var MC = GS.MathCore;

  var STORAGE_KEY = 'gift_square_progress_v2';

  function createEmptyProgress(tutorialDoneOpt) {
    return {
      version: LD.LEVEL_SET_VERSION,
      tutorialDone: Boolean(tutorialDoneOpt),
      bests: {},
      manualLockLevels: []
    };
  }

  function normalizeManualLockLevels(raw) {
    if (!Array.isArray(raw)) return [];
    var seen = {};
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var id = Number(raw[i]);
      if (Math.floor(id) === id && id >= 1 && id <= LD.TOTAL_LEVELS && !seen[id]) {
        seen[id] = true;
        out.push(id);
      }
    }
    return out.sort(function (a, b) { return a - b; });
  }

  function parsePlayerProgress(raw) {
    if (!raw) return createEmptyProgress(false);
    var obj = raw;
    if (typeof raw === 'string') {
      try {
        obj = JSON.parse(raw);
      } catch (e) {
        return createEmptyProgress(false);
      }
    }
    if (!obj || typeof obj !== 'object') return createEmptyProgress(false);
    if (Number(obj.version) !== LD.LEVEL_SET_VERSION) {
      return createEmptyProgress(Boolean(obj.tutorialDone));
    }

    var bests = {};
    var rawBests = obj.bests;
    if (rawBests && typeof rawBests === 'object') {
      var keys = Object.keys(rawBests);
      for (var k = 0; k < keys.length; k++) {
        var id = Number(keys[k]);
        if (Math.floor(id) !== id || id < 1 || id > LD.TOTAL_LEVELS) continue;
        var item = rawBests[keys[k]];
        if (!item || typeof item !== 'object') continue;
        var starsRaw = Number(item.stars);
        var stars = starsRaw >= 3 ? 3 : starsRaw === 2 ? 2 : 1;
        var score = Number(item.score);
        if (!isFinite(score) || score <= 0) continue;
        var lvMeta = LD.getLevelById(id);
        var maxSolCount = lvMeta ? Math.max(1, lvMeta.solutionCount) : 1;
        var discoveredSolutions = [];
        if (Array.isArray(item.discoveredSolutions)) {
          var solSeen = {};
          for (var s = 0; s < item.discoveredSolutions.length; s++) {
            var sv = Number(item.discoveredSolutions[s]);
            if (Math.floor(sv) === sv && sv >= 0 && sv < maxSolCount && !solSeen[sv]) {
              solSeen[sv] = true;
              discoveredSolutions.push(sv);
            }
          }
          discoveredSolutions.sort(function (a, b) { return a - b; });
        }
        bests[id] = {
          score: Math.round(Math.min(100, Math.max(0, score)) * 100) / 100,
          stars: stars,
          sideDiffPct: isFinite(Number(item.sideDiffPct)) ? Number(item.sideDiffPct) : 0,
          maxAngleDiffDeg: isFinite(Number(item.maxAngleDiffDeg)) ? Number(item.maxAngleDiffDeg) : 0,
          bestTimeMs:
            isFinite(Number(item.bestTimeMs)) && Number(item.bestTimeMs) > 0
              ? Math.round(Number(item.bestTimeMs))
              : 0,
          discoveredSolutions: discoveredSolutions,
          updatedAt: isFinite(Number(item.updatedAt)) ? Number(item.updatedAt) : 0
        };
      }
    }

    return {
      version: LD.LEVEL_SET_VERSION,
      tutorialDone: Boolean(obj.tutorialDone),
      bests: bests,
      manualLockLevels: normalizeManualLockLevels(obj.manualLockLevels)
    };
  }

  function loadProgress() {
    try {
      if (typeof root.localStorage === 'undefined') return createEmptyProgress(false);
      var raw = root.localStorage.getItem(STORAGE_KEY);
      return parsePlayerProgress(raw);
    } catch (e) {
      return createEmptyProgress(false);
    }
  }

  function saveProgress(progress) {
    try {
      if (typeof root.localStorage === 'undefined') return false;
      root.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
      return true;
    } catch (e) {
      return false;
    }
  }

  function getCompletedLevelIds(progress) {
    return Object.keys(progress.bests)
      .map(function (k) { return Number(k); })
      .filter(function (id) { return Math.floor(id) === id && id >= 1 && id <= LD.TOTAL_LEVELS; })
      .sort(function (a, b) { return a - b; });
  }

  function getUnlockedLevelIdSet(progress) {
    return new Set(LD.getUnlockedLevelIds(getCompletedLevelIds(progress), LD.TOTAL_LEVELS));
  }

  function getTotalStars(progress) {
    var sum = 0;
    var keys = Object.keys(progress.bests);
    for (var i = 0; i < keys.length; i++) {
      var rec = progress.bests[Number(keys[i])];
      if (rec && rec.stars > 0) sum += rec.stars;
    }
    return sum;
  }

  function getNextPlayableLevelId(progress) {
    var unlockedIds = LD.getUnlockedLevelIds(getCompletedLevelIds(progress), LD.TOTAL_LEVELS);
    for (var i = 0; i < unlockedIds.length; i++) {
      var id = unlockedIds[i];
      if (!progress.bests[id]) return id;
    }
    return unlockedIds.length ? unlockedIds[unlockedIds.length - 1] : 1;
  }

  function getHomePrimaryActionLabel(completedCount, nextLevelId) {
    var safeLevel = Math.min(LD.TOTAL_LEVELS, Math.max(1, Math.round(nextLevelId)));
    if (completedCount <= 0) return '开始寻方';
    if (completedCount >= LD.TOTAL_LEVELS) return '重温第 ' + safeLevel + ' 关';
    return '继续第 ' + safeLevel + ' 关';
  }

  /** 未通关自动判定开盒；已通关或曾选择「微调本关」后切换为手动点亮按钮模式 */
  function isLevelManualLock(progress, levelId) {
    if (progress.bests && progress.bests[levelId]) return true;
    return Array.isArray(progress.manualLockLevels) && progress.manualLockLevels.indexOf(levelId) !== -1;
  }

  function enableLevelManualLock(progress, levelId) {
    if (Math.floor(levelId) !== levelId || levelId < 1 || levelId > LD.TOTAL_LEVELS) {
      return progress;
    }
    var current = normalizeManualLockLevels(progress.manualLockLevels);
    if (current.indexOf(levelId) === -1) {
      current.push(levelId);
      current.sort(function (a, b) { return a - b; });
    }
    return Object.assign({}, progress, { manualLockLevels: current });
  }

  function resolveSolutionIndex(level, evaluation) {
    if (!evaluation.passed || evaluation.isDegenerate) return -1;
    if (level.hasContinuousFamily) {
      return level.solutions.length > 0 ? 0 : -1;
    }
    var exactMatch = MC.matchDiscoveredSolution(evaluation, level.solutions);
    if (exactMatch >= 0) return exactMatch;
    return MC.matchDiscoveredSolution(evaluation, level.solutions, {
      center: Math.max(7.0, evaluation.idealSquare.side * 0.22),
      sideRatio: 0.22,
      angleDeg: 18.0
    });
  }

  function getManualLockFeedback(anchorCount, evaluation) {
    if (anchorCount < 4) {
      return '还差 ' + (4 - anchorCount) + ' 枚金铃铛，挂满 4 铃即可点亮';
    }
    if (!evaluation || evaluation.isDegenerate) {
      return '铃铛间距过小，再拉开一点才能点亮';
    }
    if (evaluation.score < 90) {
      return '当前 ' + evaluation.score.toFixed(1) + '%，达到 90% 方正度才能点亮';
    }
    if (!evaluation.passed) {
      return '边差或角差略超标，再微调一点即可点亮';
    }
    return '';
  }

  function recordLevelClear(progress, level, evaluation, elapsedMs, nowOpt) {
    var now = typeof nowOpt === 'number' ? nowOpt : Date.now();
    var roundedScore = Math.round(evaluation.score * 100) / 100;
    var earnedStars = evaluation.stars >= 3 ? 3 : evaluation.stars === 2 ? 2 : 1;
    var prevUnlocked = getUnlockedLevelIdSet(progress);
    var prevBest = progress.bests[level.id] || null;
    var isFirstClear = !prevBest;

    var matchedSolutionIndex = resolveSolutionIndex(level, evaluation);
    var prevSolutions = prevBest ? prevBest.discoveredSolutions : [];
    var isNewSolution =
      matchedSolutionIndex >= 0 && prevSolutions.indexOf(matchedSolutionIndex) === -1;
    var nextSolutions = prevSolutions.slice();
    if (isNewSolution) {
      nextSolutions.push(matchedSolutionIndex);
      nextSolutions.sort(function (a, b) { return a - b; });
    }

    var isBetterScore =
      !prevBest ||
      earnedStars > prevBest.stars ||
      (earnedStars === prevBest.stars && roundedScore > prevBest.score + 0.004);

    var safeElapsed = Math.max(100, Math.round(elapsedMs));
    var nextRecord = prevBest
      ? {
          score: isBetterScore ? roundedScore : prevBest.score,
          stars: earnedStars > prevBest.stars ? earnedStars : prevBest.stars,
          sideDiffPct: isBetterScore
            ? Math.round(evaluation.sideDiffPct * 100) / 100
            : prevBest.sideDiffPct,
          maxAngleDiffDeg: isBetterScore
            ? Math.round(evaluation.maxAngleDiffDeg * 100) / 100
            : prevBest.maxAngleDiffDeg,
          bestTimeMs:
            prevBest.bestTimeMs > 0 ? Math.min(prevBest.bestTimeMs, safeElapsed) : safeElapsed,
          discoveredSolutions: nextSolutions,
          updatedAt: now
        }
      : {
          score: roundedScore,
          stars: earnedStars,
          sideDiffPct: Math.round(evaluation.sideDiffPct * 100) / 100,
          maxAngleDiffDeg: Math.round(evaluation.maxAngleDiffDeg * 100) / 100,
          bestTimeMs: safeElapsed,
          discoveredSolutions: nextSolutions,
          updatedAt: now
        };

    var nextBests = Object.assign({}, progress.bests);
    nextBests[level.id] = nextRecord;

    var nextManual = normalizeManualLockLevels(progress.manualLockLevels);
    if (nextManual.indexOf(level.id) === -1) {
      nextManual.push(level.id);
      nextManual.sort(function (a, b) { return a - b; });
    }

    var nextProgress = {
      version: LD.LEVEL_SET_VERSION,
      tutorialDone: progress.tutorialDone || level.id === 1,
      bests: nextBests,
      manualLockLevels: nextManual
    };

    var nextUnlocked = getUnlockedLevelIdSet(nextProgress);
    var newlyUnlockedIds = [];
    for (var id = 1; id <= LD.LEVELS.length; id++) {
      if (nextUnlocked.has(id) && !prevUnlocked.has(id)) {
        newlyUnlockedIds.push(id);
      }
    }

    var totalSolutions = Math.max(1, level.solutionCount);
    var discoveredCount = Math.min(totalSolutions, nextSolutions.length);

    return {
      nextProgress: nextProgress,
      isNewBest: isBetterScore,
      isFirstClear: isFirstClear,
      matchedSolutionIndex: matchedSolutionIndex,
      isNewSolution: isNewSolution,
      discoveredCount: discoveredCount,
      totalSolutions: totalSolutions,
      newlyUnlockedIds: newlyUnlockedIds
    };
  }

  function vibrateLight() {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(10);
      }
    } catch (e) {
      // ignore unsupported environments
    }
  }

  GS.Storage = {
    STORAGE_KEY: STORAGE_KEY,
    createEmptyProgress: createEmptyProgress,
    parsePlayerProgress: parsePlayerProgress,
    loadProgress: loadProgress,
    saveProgress: saveProgress,
    getCompletedLevelIds: getCompletedLevelIds,
    getUnlockedLevelIdSet: getUnlockedLevelIdSet,
    getTotalStars: getTotalStars,
    getNextPlayableLevelId: getNextPlayableLevelId,
    getHomePrimaryActionLabel: getHomePrimaryActionLabel,
    isLevelManualLock: isLevelManualLock,
    enableLevelManualLock: enableLevelManualLock,
    getManualLockFeedback: getManualLockFeedback,
    recordLevelClear: recordLevelClear,
    vibrateLight: vibrateLight
  };
})(typeof window !== 'undefined' ? window : global);
