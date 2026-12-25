(function (global) {
  'use strict';

  var ns = global.SantaRoute || (global.SantaRoute = {});

  var MAX_LEVEL = 20;
  var STORAGE_KEYS = {
    bests: 'santa_route_bests_v1',
    unlocked: 'santa_route_unlocked_v1',
    tutorialDone: 'santa_route_tutorial_done_v1'
  };

  function clampInt(value, min, max) {
    var n = typeof value === 'number' ? value : Number(value);
    if (!isFinite(n)) return min;
    return Math.min(max, Math.max(min, Math.floor(n)));
  }

  function normalizeRecord(raw, fallbackAt) {
    if (!raw || typeof raw !== 'object') return null;
    var len = Number(raw.len);
    var stars = Number(raw.stars);
    if (!isFinite(len) || len <= 0 || len >= 100000) return null;
    if (!isFinite(stars)) return null;
    var atRaw = Number(raw.at);
    return {
      len: Math.round(len * 10) / 10,
      stars: Math.min(3, Math.max(1, Math.round(stars))),
      at: isFinite(atRaw) && atRaw > 0 ? atRaw : (fallbackAt || 0)
    };
  }

  // 解锁规则：初始解锁第 1 关；完成最高关 H 后解锁至 min(20, H + 2)，可跳关。
  function unlockedFor(highestCompleted, maxLevel) {
    var cap = maxLevel || MAX_LEVEL;
    var h = clampInt(highestCompleted, 0, cap);
    return h <= 0 ? 1 : Math.min(cap, h + 2);
  }

  function pickBetterRecord(a, b, fallbackAt) {
    var fb = fallbackAt || 0;
    var na = normalizeRecord(a, fb);
    var nb = normalizeRecord(b, fb);
    if (!na) return nb;
    if (!nb) return na;
    if (nb.len < na.len - 1e-6) return nb;
    if (na.len < nb.len - 1e-6) return na;
    if (nb.stars > na.stars) return nb;
    return na;
  }

  function mergeBests(localBests, incomingBests, now) {
    var ts = now || 0;
    var merged = {};
    function ingest(source) {
      if (!source || typeof source !== 'object') return;
      var keys = Object.keys(source);
      for (var i = 0; i < keys.length; i++) {
        var id = Number(keys[i]);
        if (Math.floor(id) !== id || id < 1 || id > MAX_LEVEL) continue;
        var better = pickBetterRecord(merged[id], source[keys[i]], ts);
        if (better) merged[id] = better;
      }
    }
    ingest(localBests);
    ingest(incomingBests);
    return merged;
  }

  function highestCompletedLevel(bests, maxLevel) {
    var cap = maxLevel || MAX_LEVEL;
    var highest = 0;
    if (bests && typeof bests === 'object') {
      var keys = Object.keys(bests);
      for (var i = 0; i < keys.length; i++) {
        var id = Number(keys[i]);
        if (Math.floor(id) === id && id >= 1 && id <= cap && normalizeRecord(bests[keys[i]], 0)) {
          if (id > highest) highest = id;
        }
      }
    }
    return highest;
  }

  function resolveNextPlayableLevel(bests, unlocked, maxLevel) {
    var cap = maxLevel || MAX_LEVEL;
    var safeUnlocked = clampInt(unlocked, 1, cap);
    for (var lv = 1; lv <= safeUnlocked; lv++) {
      if (!bests || !normalizeRecord(bests[lv], 0)) {
        return lv;
      }
    }
    return safeUnlocked;
  }

  function loadProgress() {
    var bests = {};
    var unlocked = 1;
    var tutorialDone = false;
    try {
      if (typeof localStorage !== 'undefined') {
        var rawBests = localStorage.getItem(STORAGE_KEYS.bests);
        if (rawBests) {
          bests = mergeBests({}, JSON.parse(rawBests), 0);
        }
        var rawUnlocked = localStorage.getItem(STORAGE_KEYS.unlocked);
        if (rawUnlocked) {
          unlocked = clampInt(rawUnlocked, 1, MAX_LEVEL);
        }
        tutorialDone = localStorage.getItem(STORAGE_KEYS.tutorialDone) === '1';
      }
    } catch (err) {
      bests = {};
      unlocked = 1;
      tutorialDone = false;
    }
    var highest = highestCompletedLevel(bests, MAX_LEVEL);
    unlocked = Math.min(MAX_LEVEL, Math.max(unlocked, unlockedFor(highest, MAX_LEVEL)));
    if (bests[1]) tutorialDone = true;
    return {
      bests: bests,
      unlocked: unlocked,
      tutorialDone: tutorialDone
    };
  }

  function saveProgress(state) {
    try {
      if (typeof localStorage === 'undefined') return;
      if (state.bests) {
        localStorage.setItem(STORAGE_KEYS.bests, JSON.stringify(state.bests));
      }
      if (typeof state.unlocked === 'number') {
        localStorage.setItem(STORAGE_KEYS.unlocked, String(clampInt(state.unlocked, 1, MAX_LEVEL)));
      }
      if (state.tutorialDone) {
        localStorage.setItem(STORAGE_KEYS.tutorialDone, '1');
      }
    } catch (err) {
      // 无痕模式或受限容器静默降级为内存态
    }
  }

  ns.progress = {
    MAX_LEVEL: MAX_LEVEL,
    STORAGE_KEYS: STORAGE_KEYS,
    unlockedFor: unlockedFor,
    pickBetterRecord: pickBetterRecord,
    mergeBests: mergeBests,
    highestCompletedLevel: highestCompletedLevel,
    resolveNextPlayableLevel: resolveNextPlayableLevel,
    loadProgress: loadProgress,
    saveProgress: saveProgress
  };
})(typeof window !== 'undefined' ? window : global);
