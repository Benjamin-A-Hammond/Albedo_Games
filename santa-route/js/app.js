(function (global) {
  'use strict';

  var ns = global.SantaRoute;
  var LEVELS = ns.levels.LEVELS;
  var dist = ns.levels.dist;
  var routeLength = ns.levels.routeLength;
  var starsFor = ns.levels.starsFor;
  var benchText = ns.levels.benchText;

  var B = ns.board;
  var P = ns.progress;
  var I = ns.icons;

  var MAX_ZOOM = 4.0;

  function nodeSize(n) {
    if (n <= 14) return 38;
    if (n <= 20) return 34;
    if (n <= 30) return 27;
    if (n <= 42) return 23;
    if (n <= 55) return 20;
    if (n <= 70) return 18;
    if (n <= 86) return 16;
    return 15;
  }

  function vibrateLight() {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(12);
      }
    } catch (err) {
      // 忽略不支持震动的环境
    }
  }

  function clampTranslate(t, k) {
    return Math.min(0, Math.max(100 - 100 * k, t));
  }

  function makeSet(arr) {
    var map = {};
    for (var i = 0; i < arr.length; i++) {
      map[arr[i]] = true;
    }
    return map;
  }

  var initialProgress = P.loadProgress();

  var state = {
    view: 'home',
    levelIdx: 0,
    route: [0],
    done: false,
    settleOpen: false,
    showBench: false,
    bests: initialProgress.bests,
    unlocked: initialProgress.unlocked,
    tutorialDone: initialProgress.tutorialDone,
    newlyUnlocked: [],
    newRecord: false,
    phase: 'free',
    hint: B.createInitialHintState(),
    zoom: { k: 1, tx: 0, ty: 0 },
    drag: null,
    flashMsg: '',
    confirmRestart: false,
    hasPickedBefore: false,
    hasPickedThisRound: false,
    briefExpired: false,
    fingerSlot: 0
  };

  var timers = {
    flash: null,
    restart: null,
    fingerCycle: null,
    fingerBrief: null
  };

  var gesture = {
    mode: 'idle',
    intent: 'drag',
    scx: 0,
    scy: 0,
    sx: 0,
    sy: 0,
    startTx: 0,
    startTy: 0,
    moved: false,
    lastSnap: -1,
    d0: 1,
    k0: 1,
    lcx: 50,
    lcy: 50
  };

  var lastTouchEnd = 0;
  var dom = {
    app: null,
    board: null,
    viewport: null,
    playerLines: null,
    benchLines: null,
    previewLine: null,
    nodesLayer: null,
    fingerHost: null,
    tutOverlay: null,
    hudCount: null,
    statsBar: null,
    statsRow: null,
    progressFill: null,
    footerBar: null,
    actionBar: null,
    modalRoot: null
  };

  function currentLevel() {
    return LEVELS[state.levelIdx];
  }

  function clearTimer(name) {
    if (timers[name]) {
      clearTimeout(timers[name]);
      clearInterval(timers[name]);
      timers[name] = null;
    }
  }

  function clearAllTimers() {
    clearTimer('flash');
    clearTimer('restart');
    clearTimer('fingerCycle');
    clearTimer('fingerBrief');
  }

  function showNotice(msg) {
    state.flashMsg = msg;
    clearTimer('flash');
    if (msg) {
      timers.flash = setTimeout(function () {
        state.flashMsg = '';
        if (state.view === 'game') updateStatsBar();
      }, 2600);
    }
    if (state.view === 'game') updateStatsBar();
  }

  function getDoneCount() {
    return Object.keys(state.bests).length;
  }

  function getTotalStars() {
    var keys = Object.keys(state.bests);
    var total = 0;
    for (var i = 0; i < keys.length; i++) {
      var rec = state.bests[keys[i]];
      if (rec && rec.stars) total += rec.stars;
    }
    return total;
  }

  function getNextPlayableIdx() {
    return P.resolveNextPlayableLevel(state.bests, state.unlocked, LEVELS.length) - 1;
  }

  function markTutorialDone() {
    state.tutorialDone = true;
    P.saveProgress({ tutorialDone: true });
  }

  function resetBoard(toPhase, allowBrief) {
    var restarted = B.restartLevelAttempt();
    state.route = restarted.route;
    state.hint = restarted.hint;
    state.done = false;
    state.settleOpen = false;
    state.showBench = false;
    state.newRecord = false;
    state.drag = null;
    state.zoom = { k: 1, tx: 0, ty: 0 };
    state.phase = toPhase;
    state.newlyUnlocked = [];
    state.flashMsg = '';
    state.confirmRestart = false;
    state.hasPickedThisRound = false;
    state.briefExpired = !allowBrief && state.hasPickedBefore;
    state.fingerSlot = 0;
    gesture.mode = 'idle';
    clearAllTimers();
  }

  function navigate(hash) {
    if (global.location.hash === hash) {
      applyRouteFromHash();
    } else {
      global.location.hash = hash;
    }
  }

  function parseHash(rawHash) {
    var clean = (rawHash || '').replace(/^#\/?/, '').trim();
    if (!clean || clean === 'home') return { view: 'home' };
    if (clean === 'levels') return { view: 'levels' };
    if (clean === 'science') return { view: 'science' };
    var m = /^game\/(\d+)$/.exec(clean);
    if (m) {
      var lv = parseInt(m[1], 10);
      if (lv >= 1 && lv <= LEVELS.length) {
        return { view: 'game', levelId: lv };
      }
    }
    return { view: 'home' };
  }

  function enterLevel(idx) {
    if (idx < 0 || idx >= LEVELS.length || idx >= state.unlocked) return;
    var lvId = idx + 1;
    var targetHash = '#/game/' + lvId;
    if (global.location.hash === targetHash) {
      state.view = 'game';
      state.levelIdx = idx;
      resetBoard(idx === 0 && !state.tutorialDone ? 'intro' : 'free', true);
      renderCurrentView();
    } else {
      global.location.hash = targetHash;
    }
  }

  function applyRouteFromHash() {
    var parsed = parseHash(global.location.hash);
    if (parsed.view === 'game') {
      var idx = parsed.levelId - 1;
      if (idx >= state.unlocked) {
        global.location.hash = '#/levels';
        return;
      }
      state.view = 'game';
      state.levelIdx = idx;
      resetBoard(idx === 0 && !state.tutorialDone ? 'intro' : 'free', true);
      renderCurrentView();
      return;
    }
    clearAllTimers();
    state.view = parsed.view;
    renderCurrentView();
  }

  // ---- 视图 1：极简首页 ----
  function renderHome() {
    var heroPts = [[50, 50], [82, 22], [88, 68], [58, 86], [24, 82], [12, 42], [30, 14]];
    var linesHtml = '';
    for (var i = 0; i < heroPts.length; i++) {
      var p = heroPts[i];
      var q = heroPts[(i + 1) % heroPts.length];
      var w = Math.hypot(q[0] - p[0], q[1] - p[1]);
      var ang = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
      linesHtml +=
        '<div style="position:absolute;left:' + p[0] + '%;top:' + p[1] + '%;width:' + w + '%;height:3px;margin-top:-1.5px;' +
        'background:rgba(255,216,89,0.85);box-shadow:0 0 10px rgba(255,216,89,0.56);border-radius:2px;' +
        'transform-origin:0 50%;transform:rotate(' + ang + 'deg);"></div>';
    }
    var nodesHtml = '';
    for (var j = 0; j < heroPts.length; j++) {
      nodesHtml += I.renderNodeIcon({
        x: heroPts[j][0],
        y: heroPts[j][1],
        size: j === 0 ? 44 : 30,
        depot: j === 0,
        state: 'todo',
        order: 0,
        simple: false
      });
    }

    var doneCount = getDoneCount();
    var totalStars = getTotalStars();
    var startLabel = doneCount > 0 ? '继续送礼' : '开始送礼';
    var progressHtml = doneCount > 0
      ? '<div class="tsp-home-progress tsp-tabular">' + I.renderJingleBellGlyph(13) + '<span>已通 ' + doneCount + '/20 关 · ' + totalStars + '★</span></div>'
      : '';

    dom.app.innerHTML =
      '<section class="tsp-home">' +
        '<div class="tsp-home-brand">' +
          I.renderWinterElderEmblem(40) +
          '<div class="tsp-home-brand-text">' +
            '<h1 class="tsp-gold-text tsp-home-title">谁能成为圣诞老人</h1>' +
            '<span class="tsp-home-tag">' + I.renderJingleBellGlyph(11) + '<span>#冬日奇想</span></span>' +
          '</div>' +
        '</div>' +
        '<h2 class="tsp-snow-title tsp-home-goal">' + B.CARD_GOAL_TITLE + '</h2>' +
        '<p class="tsp-home-sub">从工坊出发驾雪橇送遍每户再返回，路越短星越高</p>' +
        '<div class="tsp-board-grid tsp-home-hero">' +
          '<div style="position:absolute;left:14px;right:14px;top:6px;z-index:9;pointer-events:none;">' + I.renderCandyCaneStrip(4) + '</div>' +
          '<div style="position:absolute;left:50%;top:50%;width:128px;height:128px;margin-left:-64px;margin-top:-64px;border-radius:999px;border:1px solid rgba(255,216,102,0.2);"></div>' +
          '<div style="position:absolute;left:10%;top:12%;pointer-events:none;">' + I.renderSnowflakeDecor(13, 0.34) + '</div>' +
          '<div style="position:absolute;right:30%;top:8%;pointer-events:none;">' + I.renderSnowflakeDecor(11, 0.28) + '</div>' +
          '<div style="position:absolute;left:10px;bottom:8px;pointer-events:none;">' + I.renderPineTreeDecor(26, 0.38) + '</div>' +
          '<div style="position:absolute;right:10px;bottom:8px;pointer-events:none;">' + I.renderPineTreeDecor(26, 0.38) + '</div>' +
          linesHtml +
          nodesHtml +
          '<div class="tsp-beacon-mover">' + I.renderSleighBeacon() + '</div>' +
        '</div>' +
        '<div class="tsp-home-actions">' +
          '<button type="button" class="tsp-btn-primary" data-action="home-start">' + startLabel + '</button>' +
          '<button type="button" class="tsp-btn-secondary" data-action="go-levels">选关</button>' +
        '</div>' +
        progressHtml +
      '</section>';

    bindStaticActions(dom.app);
  }

  // ---- 视图 2：选关数字格 ----
  function renderLevels() {
    var doneCount = getDoneCount();
    var totalStars = getTotalStars();
    var nextIdx = getNextPlayableIdx();
    var tilesHtml = '';

    for (var i = 0; i < LEVELS.length; i++) {
      var lv = LEVELS[i];
      var isUnlocked = i < state.unlocked;
      var best = state.bests[lv.id];
      var isPerfect = Boolean(best && best.stars === 3);
      var isCleared = Boolean(best);
      var isNext = isUnlocked && i === nextIdx && !isCleared;

      var cls = 'tsp-level-tile tsp-tabular ';
      if (!isUnlocked) cls += 'is-locked';
      else if (isPerfect) cls += 'is-perfect';
      else if (isCleared) cls += 'is-cleared';
      else if (isNext) cls += 'is-next';
      else cls += 'is-open';

      tilesHtml +=
        '<button type="button" class="' + cls + '" data-action="open-level" data-idx="' + i + '"' + (!isUnlocked ? ' disabled' : '') + ' aria-label="第' + lv.id + '关">' +
          (!isUnlocked ? I.renderLockGlyph(14) : '') +
          '<span>' + lv.id + '</span>' +
        '</button>';
    }

    dom.app.innerHTML =
      '<section class="tsp-levels">' +
        '<div class="tsp-top-row">' +
          '<button type="button" class="tsp-pill-back" data-action="go-home">' + I.renderBackChevron(7, '#ffffff') + '<span>首页</span></button>' +
          '<div class="tsp-progress-badge tsp-tabular">' + I.renderJingleBellGlyph(13) + '<span>已通 ' + doneCount + '/20 · ' + totalStars + '★</span></div>' +
        '</div>' +
        '<h1 class="tsp-snow-title tsp-page-heading">选关</h1>' +
        '<p class="tsp-page-sub">每通一关解锁后两关（可跳关）· 1–6关精确最优，7–20关高手路线</p>' +
        '<div class="tsp-level-grid">' + tilesHtml + '</div>' +
        '<div class="tsp-legend-row">' +
          '<span class="tsp-legend-item"><span class="tsp-legend-dot" style="background:#18854e;border:1.5px solid #ffd859;"></span><span>3★完美</span></span>' +
          '<span class="tsp-legend-item"><span class="tsp-legend-dot" style="background:#136940;border:1px solid #69eba8;"></span><span>已通关</span></span>' +
          '<span class="tsp-legend-item"><span class="tsp-legend-dot" style="background:#ffd859;"></span><span>下一关</span></span>' +
          '<span class="tsp-legend-item"><span class="tsp-legend-dot" style="background:rgba(220,38,56,0.34);border:1px solid rgba(255,216,102,0.55);"></span><span>可跳关</span></span>' +
        '</div>' +
        '<div class="tsp-levels-footer">' +
          '<button type="button" class="tsp-btn-secondary" data-action="go-science">雪橇路线科普</button>' +
        '</div>' +
      '</section>';

    bindStaticActions(dom.app);
  }

  // ---- 视图 3：离线路线科普 ----
  function renderScience() {
    dom.app.innerHTML =
      '<section class="tsp-levels">' +
        '<div class="tsp-top-row">' +
          '<button type="button" class="tsp-pill-back" data-action="go-levels">' + I.renderBackChevron(7, '#ffffff') + '<span>选关</span></button>' +
        '</div>' +
        '<h1 class="tsp-snow-title tsp-page-heading">圣诞老人送遍百户有多难？</h1>' +
        '<p class="tsp-page-sub">从圣诞老人驾雪橇送礼到计算机科学最著名的「旅行商问题（TSP）」</p>' +
        '<div class="tsp-science-stats">' +
          '<div class="tsp-science-chip" style="background:rgba(24,133,78,0.24);border:1px solid rgba(105,235,168,0.36);">' +
            '<div style="font-size:12px;color:rgba(255,240,224,0.75);">5 站</div>' +
            '<div class="tsp-tabular" style="margin-top:4px;font-size:18px;font-weight:800;color:#78f0b2;">12 条</div>' +
            '<div style="margin-top:2px;font-size:11px;color:rgba(255,240,224,0.62);">肉眼可穷举</div>' +
          '</div>' +
          '<div class="tsp-science-chip" style="background:rgba(255,216,89,0.16);border:1px solid rgba(255,216,89,0.38);">' +
            '<div style="font-size:12px;color:rgba(255,240,224,0.75);">20 站</div>' +
            '<div class="tsp-tabular" style="margin-top:4px;font-size:18px;font-weight:800;color:#ffd859;">6×10¹⁶</div>' +
            '<div style="margin-top:2px;font-size:11px;color:rgba(255,240,224,0.62);">精确极限关</div>' +
          '</div>' +
          '<div class="tsp-science-chip" style="background:rgba(230,50,68,0.22);border:1px solid rgba(255,110,128,0.42);">' +
            '<div style="font-size:12px;color:rgba(255,240,224,0.75);">100 站</div>' +
            '<div class="tsp-tabular" style="margin-top:4px;font-size:18px;font-weight:800;color:#ff96a3;">超原子数</div>' +
            '<div style="margin-top:2px;font-size:11px;color:rgba(255,240,224,0.62);">阶乘级爆炸</div>' +
          '</div>' +
        '</div>' +
        '<div class="tsp-science-card">' +
          I.renderCandyCaneStrip(4, 'margin-bottom:10px') +
          '<div style="font-size:14px;font-weight:800;color:#ffd859;">前6关「最优路线」与 7–20 关「高手路线」</div>' +
          '<p>当你扮演圣诞老人驾着驯鹿雪橇，一夜要跑遍全城住户送完礼物盒再返回礼物工坊，怎么走总路程最短？这就是计算机科学经典的旅行商问题（TSP）。前 6 关（≤20 站）的基准是用精确动态规划算法（Held-Karp）离线算出的绝对最短雪橇回路，货真价实的最优解。</p>' +
          '<p>7–20 关住户达到 22～100 站，穷举所有送礼顺序连超级计算机也算不完。我们用强启发式算法（多重启贪心 + 2-opt/Or-opt + 迭代局部搜索）离线跑出「高手路线」作标杆——如果你凭眼力划出比它更短的雪橇路线，你就是真正的雪夜车神。</p>' +
          '<p>现实里的物流派单、城市配送、芯片布线每天都在解同一道路线规划难题。你顺着雪夜地图凭直觉连线，本身就是在运行一套高效的「人类视觉启发式算法」。</p>' +
        '</div>' +
      '</section>';

    bindStaticActions(dom.app);
  }

  // ---- 视图 4：游戏页（持久化棋盘骨架 + 增量刷新） ----
  function computeGameDerived() {
    var level = currentLevel();
    var len = routeLength(level, state.route);
    var stars = state.done ? starsFor(level, len) : 0;
    var benchName = level.exact ? '最优路线' : '高手路线';
    var reviewBtnLabel = level.exact ? '查看最优路线' : '查看高手路线';
    var hasClearedLevel = Boolean(state.bests[level.id]);
    var assistAction = B.resolveLevelAssistAction(hasClearedLevel);
    var canUndo = B.canUndoRoute(state.route, state.hint, state.done);
    var isTutorial = state.levelIdx === 0 && !state.done && !state.tutorialDone;
    var guide = isTutorial
      ? B.tutorialGuide(state.phase, level.tour, state.route)
      : (state.route.length === level.n && !state.done ? 0 : -1);
    var totalClients = level.n - 1;
    var delivered = Math.min(totalClients, Math.max(0, state.route.length - 1));
    var progressPct = totalClients > 0 ? Math.round((delivered / totalClients) * 100) : 0;
    var size = nodeSize(level.n);
    var depotSize = Math.max(24, Math.round(size * (level.n >= 48 ? 1.48 : 1.3)));

    var highlightPlan = B.resolveSelectableHighlights({
      points: level.points,
      route: state.route,
      done: state.done,
      showBench: state.showBench,
      isTutorial: isTutorial,
      phase: state.phase,
      guide: guide
    });

    var fingerPlan = B.resolveFingerGuide({
      levelId: level.id,
      points: level.points,
      route: state.route,
      highlight: highlightPlan,
      done: state.done,
      showBench: state.showBench,
      isTutorial: isTutorial,
      phase: state.phase,
      isDragging: Boolean(state.drag),
      hasPickedBefore: state.hasPickedBefore,
      hasPickedThisRound: state.hasPickedThisRound,
      briefExpired: state.briefExpired
    });

    var head = state.route[state.route.length - 1];
    return {
      level: level,
      len: len,
      stars: stars,
      benchName: benchName,
      reviewBtnLabel: reviewBtnLabel,
      hasClearedLevel: hasClearedLevel,
      assistAction: assistAction,
      canUndo: canUndo,
      isTutorial: isTutorial,
      guide: guide,
      totalClients: totalClients,
      delivered: delivered,
      progressPct: progressPct,
      size: size,
      depotSize: depotSize,
      highlightPlan: highlightPlan,
      fingerPlan: fingerPlan,
      head: head
    };
  }

  function renderGameScaffold() {
    var level = currentLevel();
    var totalClients = level.n - 1;
    var tagClass = level.exact ? 'is-exact' : 'is-pro';
    var tagText = level.exact ? '精确最优' : '高手路线';

    dom.app.innerHTML =
      '<section class="tsp-game">' +
        '<header class="tsp-hud">' +
          '<button type="button" class="tsp-pill-back" data-action="go-levels">' + I.renderBackChevron(7, '#ffffff') + '<span>选关</span></button>' +
          '<div class="tsp-hud-center">' +
            '<span class="tsp-hud-title">第' + level.id + '关 · ' + I.escapeHtml(level.name) + '</span>' +
            '<span class="tsp-hud-tag ' + tagClass + '">' + tagText + '</span>' +
          '</div>' +
          '<span id="tsp-hud-count" class="tsp-hud-count tsp-tabular">0/' + totalClients + '户</span>' +
        '</header>' +

        '<div id="tsp-stats-bar" class="tsp-stats-bar">' +
          '<div id="tsp-stats-row" class="tsp-stats-row"></div>' +
          '<div class="tsp-progress-track"><div id="tsp-progress-fill" class="tsp-progress-fill"></div></div>' +
        '</div>' +

        '<div class="tsp-board-wrap">' +
          '<div id="tsp-board" class="tsp-board tsp-board-grid">' +
            '<div style="position:absolute;left:12px;right:12px;top:5px;z-index:11;pointer-events:none;">' + I.renderCandyCaneStrip(3) + '</div>' +
            '<div id="tsp-viewport" class="tsp-viewport">' +
              '<div style="position:absolute;left:50%;top:50%;width:32%;height:32%;margin-left:-16%;margin-top:-16%;border-radius:999px;border:1px solid rgba(255,216,102,0.18);pointer-events:none;"></div>' +
              '<div style="position:absolute;left:24%;top:11%;pointer-events:none;">' + I.renderSnowflakeDecor(11, 0.24) + '</div>' +
              '<div style="position:absolute;right:24%;top:12%;pointer-events:none;">' + I.renderSnowflakeDecor(10, 0.22) + '</div>' +
              '<div id="tsp-player-lines" class="tsp-layer" style="z-index:1;"></div>' +
              '<div id="tsp-bench-lines" class="tsp-layer" style="z-index:3;"></div>' +
              '<div id="tsp-preview-line" class="tsp-line" style="display:none;z-index:2;"></div>' +
              '<div id="tsp-nodes" class="tsp-layer-nodes"></div>' +
              (level.id <= B.HIGHLIGHT_POLICY.fingerMaxLevelId
                ? '<div id="tsp-finger-host" class="tsp-finger-layer" style="opacity:0;transform:translate3d(50%,50%,0);"><div id="tsp-finger-inner" class="tsp-finger-inner"><div class="tsp-finger-poke" id="tsp-finger-art"></div></div></div>'
                : '') +
            '</div>' +
          '</div>' +
          '<div id="tsp-tut-overlay"></div>' +
        '</div>' +

        '<div id="tsp-footer-bar" class="tsp-footer-bar"></div>' +
        '<div id="tsp-action-bar" class="tsp-action-bar"></div>' +
        '<div id="tsp-modal-root"></div>' +
      '</section>';

    dom.board = document.getElementById('tsp-board');
    dom.viewport = document.getElementById('tsp-viewport');
    dom.playerLines = document.getElementById('tsp-player-lines');
    dom.benchLines = document.getElementById('tsp-bench-lines');
    dom.previewLine = document.getElementById('tsp-preview-line');
    dom.nodesLayer = document.getElementById('tsp-nodes');
    dom.fingerHost = document.getElementById('tsp-finger-host');
    dom.tutOverlay = document.getElementById('tsp-tut-overlay');
    dom.hudCount = document.getElementById('tsp-hud-count');
    dom.statsBar = document.getElementById('tsp-stats-bar');
    dom.statsRow = document.getElementById('tsp-stats-row');
    dom.progressFill = document.getElementById('tsp-progress-fill');
    dom.footerBar = document.getElementById('tsp-footer-bar');
    dom.actionBar = document.getElementById('tsp-action-bar');
    dom.modalRoot = document.getElementById('tsp-modal-root');

    bindStaticActions(dom.app);
    bindBoardEvents(dom.board);
    updateGameUI();
  }

  function buildLineHtml(x1, y1, x2, y2, color, baseH, opts) {
    var w = Math.hypot(x2 - x1, y2 - y1);
    var ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    var extraCls = opts && opts.cls ? ' ' + opts.cls : '';
    var opacity = opts && typeof opts.opacity === 'number' ? opts.opacity : 1;
    var glow = opts && opts.glow ? opts.glow : 'none';
    var z = opts && opts.z ? opts.z : 1;
    var borderCss = opts && opts.borderColor ? 'border-color:' + opts.borderColor + ';' : '';
    return (
      '<div class="tsp-line' + extraCls + '" style="left:' + x1 + '%;top:' + y1 + '%;width:' + w + '%;' +
      '--base-h:' + baseH + 'px;background:' + color + ';box-shadow:' + glow + ';opacity:' + opacity + ';' +
      borderCss + 'transform:rotate(' + ang + 'deg);z-index:' + z + ';"></div>'
    );
  }

  function applyZoomTransform() {
    if (!dom.viewport) return;
    dom.viewport.style.transform = 'translate(' + state.zoom.tx + '%, ' + state.zoom.ty + '%) scale(' + state.zoom.k + ')';
    dom.viewport.style.setProperty('--inv-k', String(1 / state.zoom.k));
    updateFooterBar();
    updateFingerVisualOnly();
  }

  function updatePreviewLineVisual() {
    if (!dom.previewLine) return;
    var d = state.drag;
    if (!d || state.done || state.showBench) {
      dom.previewLine.style.display = 'none';
      return;
    }
    var level = currentLevel();
    var head = state.route[state.route.length - 1];
    var x1 = level.points[head][0];
    var y1 = level.points[head][1];
    var x2 = d.snap >= 0 ? level.points[d.snap][0] : d.x;
    var y2 = d.snap >= 0 ? level.points[d.snap][1] : d.y;
    var w = Math.hypot(x2 - x1, y2 - y1);
    var ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    var isSnapped = d.snap >= 0;
    dom.previewLine.style.display = 'block';
    dom.previewLine.style.left = x1 + '%';
    dom.previewLine.style.top = y1 + '%';
    dom.previewLine.style.width = w + '%';
    dom.previewLine.style.setProperty('--base-h', (isSnapped ? 4 : 2.6) + 'px');
    dom.previewLine.style.background = isSnapped ? '#fff3b0' : 'rgba(255,250,240,0.72)';
    dom.previewLine.style.boxShadow = isSnapped ? '0 0 12px rgba(255,216,89,0.78)' : 'none';
    dom.previewLine.style.transform = 'rotate(' + ang + 'deg)';
  }

  function updateSnapNodeClass(prevSnap, nextSnap) {
    if (!dom.nodesLayer) return;
    if (prevSnap >= 0) {
      var oldEl = dom.nodesLayer.querySelector('[data-node-index="' + prevSnap + '"]');
      if (oldEl) oldEl.classList.remove('is-snap-live');
    }
    if (nextSnap >= 0) {
      var newEl = dom.nodesLayer.querySelector('[data-node-index="' + nextSnap + '"]');
      if (newEl) newEl.classList.add('is-snap-live');
    }
  }

  function updateStatsBar() {
    if (!dom.statsBar || !dom.statsRow) return;
    var d = computeGameDerived();
    var level = d.level;
    var isDragSnap = Boolean(state.drag && state.drag.snap >= 0 && !state.done && !state.showBench);
    var isBenchLegend = Boolean(state.showBench && !state.settleOpen);
    var isReadyToReturn = Boolean(!state.done && state.route.length === level.n);
    var isHintBanner = Boolean(state.hint.usedHint && !state.done);

    var guidePos = d.guide >= 0 ? B.quadrantName(level.points[d.guide][0], level.points[d.guide][1]) : '';
    var tutStep = '';
    var tutHintText = '';
    if (d.isTutorial) {
      if (state.phase === 'pick1') { tutStep = '1/4'; tutHintText = '去' + guidePos + '发光礼盒，点选或拖动连线'; }
      else if (state.phase === 'pick2') { tutStep = '2/4'; tutHintText = '很棒！再去' + guidePos + '发光礼盒'; }
      else if (state.phase === 'cancel') { tutStep = '3/4'; tutHintText = '再点雪白光圈住户可撤回上一段'; }
      else if (state.phase === 'repick') { tutStep = '4/4'; tutHintText = '撤回成功！重选这户或换一户送礼'; }
    }

    var barClass = 'tsp-stats-bar';
    if (isDragSnap) barClass += ' is-drag';
    else if (state.flashMsg) barClass += ' is-flash';
    else if (isBenchLegend) barClass += ' is-review';
    else if (tutHintText) barClass += ' is-tut';
    else if (isReadyToReturn) barClass += ' is-return';
    else if (isHintBanner) barClass += ' is-hint';
    dom.statsBar.className = barClass;

    var rowHtml = '';
    if (isDragSnap) {
      var dragDelta = dist(level.points[d.head], level.points[state.drag.snap]);
      var snapLabel = state.drag.snap === 0 ? '返回礼物工坊' : '下一户礼物盒';
      rowHtml =
        '<div class="tsp-stats-left" style="align-items:center;">' +
          '<span style="width:8px;height:8px;border-radius:999px;background:#ffd859;box-shadow:0 0 8px rgba(255,216,89,0.9);margin-right:6px;flex-shrink:0;"></span>' +
          '<span class="tsp-stats-truncate" style="font-size:12px;font-weight:800;color:#fff3c4;">松手连线 · ' + snapLabel + '</span>' +
        '</div>' +
        '<div class="tsp-stats-right tsp-tabular" style="gap:6px;">' +
          '<span style="font-size:12px;font-weight:600;color:rgba(255,240,224,0.82);">路程 ' + d.len.toFixed(0) + '</span>' +
          '<span style="font-size:14px;font-weight:900;color:#ffd859;">+' + dragDelta.toFixed(0) + '</span>' +
        '</div>';
    } else if (state.flashMsg) {
      rowHtml = '<span class="tsp-stats-truncate" style="width:100%;font-size:12px;font-weight:700;color:#ffc2cb;">' + I.escapeHtml(state.flashMsg) + '</span>';
    } else if (isBenchLegend) {
      var rightLegend = state.route.length > 1
        ? '<span style="display:inline-flex;align-items:center;gap:6px;">' +
            '<span style="display:inline-block;width:16px;height:2px;border-radius:999px;background:' + B.REVIEW_LINE_SPEC.playerColor + ';opacity:0.48;"></span>' +
            '<span class="tsp-tabular" style="font-size:12px;font-weight:600;color:rgba(216,228,224,0.76);">淡灰=我 ' + d.len.toFixed(0) + '</span>' +
          '</span>'
        : '<span class="tsp-tabular" style="font-size:12px;font-weight:600;color:rgba(255,240,224,0.78);">我的最佳 ' + (state.bests[level.id] ? state.bests[level.id].len.toFixed(0) : '--') + '</span>';
      rowHtml =
        '<span style="display:inline-flex;align-items:center;gap:6px;flex-shrink:0;">' +
          '<span style="display:inline-block;width:16px;height:6px;border-radius:999px;background:' + B.REVIEW_LINE_SPEC.optimalGradient + ';border:1px solid ' + B.REVIEW_LINE_SPEC.optimalBorderColor + ';box-shadow:0 0 8px rgba(255,216,89,0.85);"></span>' +
          '<span class="tsp-tabular" style="font-size:12px;font-weight:800;color:#ffe680;">金线=' + (level.exact ? '最优' : '高手') + ' ' + level.benchmark.toFixed(0) + '</span>' +
        '</span>' +
        rightLegend;
    } else if (tutHintText) {
      rowHtml =
        '<div class="tsp-stats-left" style="align-items:center;width:100%;">' +
          '<span class="tsp-badge-tut">教学 ' + tutStep + '</span>' +
          '<span class="tsp-stats-truncate" style="font-size:12px;font-weight:700;color:#fff3c4;">' + tutHintText + '</span>' +
        '</div>';
    } else if (isReadyToReturn) {
      rowHtml =
        '<div class="tsp-stats-left" style="align-items:center;">' +
          (state.hint.usedHint ? '<span class="tsp-badge-unscored">不计成绩</span>' : '') +
          '<span class="tsp-stats-truncate" style="font-size:12px;font-weight:800;color:#fff3c4;">礼物全部送达！点中间礼物工坊归来</span>' +
        '</div>' +
        '<span class="tsp-tabular" style="font-size:14px;font-weight:900;color:#ffd859;flex-shrink:0;">路程 ' + d.len.toFixed(0) + '</span>';
    } else if (isHintBanner) {
      rowHtml =
        '<div class="tsp-stats-left" style="align-items:center;">' +
          '<span class="tsp-badge-unscored">不计成绩</span>' +
          '<span class="tsp-tabular tsp-stats-truncate" style="font-size:12px;font-weight:700;color:#ffe6a3;">提示 ' + state.hint.lockedSegments + '/' + level.n + '段</span>' +
        '</div>' +
        '<div class="tsp-stats-right tsp-tabular">' +
          '<span style="font-size:14px;font-weight:900;color:#ffd859;">路程 ' + d.len.toFixed(0) + '</span>' +
          '<span style="font-size:12px;font-weight:600;color:rgba(255,236,216,0.78);">' + (level.exact ? '最优' : '高手') + ' ' + level.benchmark.toFixed(0) + '</span>' +
        '</div>';
    } else {
      var bestHtml = state.bests[level.id]
        ? '<span class="tsp-tabular" style="font-size:12px;font-weight:600;color:rgba(255,240,224,0.78);">最佳 ' + state.bests[level.id].len.toFixed(0) + '</span>'
        : '';
      rowHtml =
        '<div class="tsp-stats-left">' +
          '<span style="font-size:12px;color:rgba(255,236,216,0.7);">路程</span>' +
          '<span class="tsp-tabular tsp-gold-text" style="margin-left:6px;font-size:21px;font-weight:900;line-height:1;">' + d.len.toFixed(0) + '</span>' +
        '</div>' +
        '<div class="tsp-stats-right">' +
          bestHtml +
          '<span class="tsp-tabular" style="font-size:12px;font-weight:600;color:rgba(255,216,89,0.9);">' + d.benchName + ' ' + level.benchmark.toFixed(0) + '</span>' +
        '</div>';
    }

    dom.statsRow.innerHTML = rowHtml;
    if (dom.progressFill) dom.progressFill.style.width = d.progressPct + '%';
    if (dom.hudCount) dom.hudCount.textContent = d.delivered + '/' + d.totalClients + '户';
  }

  function updateBoardContents() {
    var d = computeGameDerived();
    var level = d.level;
    var dense = level.n >= 48;

    // 玩家路线图层
    var playerHtml = '';
    for (var i = 0; i < state.route.length - 1; i++) {
      var a = state.route[i];
      var b = state.route[i + 1];
      var isLockedSeg = !state.showBench && i < state.hint.lockedSegments;
      if (isLockedSeg) {
        playerHtml += buildLineHtml(
          level.points[a][0],
          level.points[a][1],
          level.points[b][0],
          level.points[b][1],
          'linear-gradient(90deg, #ffb82e 0%, #fff6be 50%, #ffd859 100%)',
          dense ? 3.8 : 4.6,
          {
            z: 2,
            opacity: 1,
            borderColor: 'rgba(255, 250, 224, 0.85)',
            glow: '0 0 12px rgba(255, 216, 89, 0.82)',
            cls: 'tsp-line-hint'
          }
        );
      } else {
        var isLast = !state.done && !state.showBench && i === state.route.length - 2;
        var vis = B.resolvePlayerLineVisual(state.showBench, dense, isLast);
        playerHtml += buildLineHtml(
          level.points[a][0],
          level.points[a][1],
          level.points[b][0],
          level.points[b][1],
          vis.color,
          vis.width,
          {
            z: 1,
            opacity: vis.opacity,
            glow: vis.glow,
            cls: vis.isDimmed ? 'tsp-line-dim' : ''
          }
        );
      }
    }
    dom.playerLines.innerHTML = playerHtml;

    // 最优/高手路线复盘图层
    if (state.showBench) {
      var tourLoop = level.tour.concat([0]);
      var benchHtml = '';
      for (var t = 0; t < tourLoop.length - 1; t++) {
        var ta = tourLoop[t];
        var tb = tourLoop[t + 1];
        benchHtml += buildLineHtml(
          level.points[ta][0],
          level.points[ta][1],
          level.points[tb][0],
          level.points[tb][1],
          B.REVIEW_LINE_SPEC.optimalGradient,
          dense ? B.REVIEW_LINE_SPEC.optimalWidthDense : B.REVIEW_LINE_SPEC.optimalWidthLanding,
          {
            z: 3,
            opacity: B.REVIEW_LINE_SPEC.optimalOpacity,
            borderColor: B.REVIEW_LINE_SPEC.optimalBorderColor,
            glow: B.REVIEW_LINE_SPEC.optimalGlow,
            cls: 'tsp-line-opt'
          }
        );
      }
      dom.benchLines.innerHTML = benchHtml;
    } else {
      dom.benchLines.innerHTML = '';
    }

    // 节点图层
    var pulsingMap = makeSet(d.highlightPlan.pulsingIds);
    var subtleMap = makeSet(d.highlightPlan.subtleIds);
    var nodesHtml = '';
    for (var idx = 0; idx < level.points.length; idx++) {
      var pt = level.points[idx];
      var routePos = state.route.indexOf(idx);
      var inRoute = routePos !== -1;
      var isLockedNode = !state.showBench && !state.done && idx > 0 && routePos > 0 && routePos <= state.hint.lockedSegments;
      var nodeState = 'todo';
      if (state.drag && state.drag.snap === idx) nodeState = 'snap';
      else if (d.highlightPlan.priorityGuideId === idx) nodeState = 'guide';
      else if (idx === d.head && !state.done) nodeState = 'head';
      else if (pulsingMap[idx]) nodeState = 'selectable';
      else if (subtleMap[idx]) nodeState = 'selectable-subtle';
      else if (inRoute) nodeState = 'done';

      nodesHtml += I.renderNodeIcon({
        index: idx,
        x: pt[0],
        y: pt[1],
        size: idx === 0 ? d.depotSize : d.size,
        depot: idx === 0,
        simple: dense,
        dense: dense,
        levelDone: state.done,
        reviewing: state.showBench,
        locked: isLockedNode,
        order: !state.showBench && idx > 0 && level.n <= 30 && inRoute ? routePos : 0,
        state: nodeState
      });
    }
    dom.nodesLayer.innerHTML = nodesHtml;

    // 第 1 关教学开场浮层
    if (d.isTutorial && state.phase === 'intro') {
      dom.tutOverlay.innerHTML =
        '<div class="tsp-tut-overlay">' +
          '<div class="tsp-tut-text">从工坊送遍每户再回来，越短星越多；点白圈可撤回。</div>' +
          '<div class="tsp-tut-btns">' +
            '<button type="button" class="tsp-tut-start" data-action="tut-start">开始送礼</button>' +
            '<button type="button" class="tsp-tut-skip" data-action="tut-skip">跳过</button>' +
          '</div>' +
        '</div>';
      bindStaticActions(dom.tutOverlay);
    } else {
      dom.tutOverlay.innerHTML = '';
    }

    updatePreviewLineVisual();
    syncFingerTimersAndVisual(d);
  }

  function updateFingerVisualOnly() {
    if (!dom.fingerHost) return;
    var d = computeGameDerived();
    applyFingerDom(d);
  }

  function applyFingerDom(d) {
    if (!dom.fingerHost) return;
    var plan = d.fingerPlan;
    if (!plan.visible || plan.targetIds.length === 0) {
      dom.fingerHost.style.opacity = '0';
      return;
    }
    var targetId = plan.targetIds[state.fingerSlot % plan.targetIds.length];
    var targetSize = targetId === 0 ? d.depotSize : d.size;
    var avoid = targetId !== d.head ? d.level.points[d.head] : null;
    var placement = B.resolveFingerPlacement(d.level.points[targetId], targetSize, avoid);
    var scale = (d.level.n >= 48 ? 0.84 : 1) / Math.max(1, state.zoom.k * 0.85);

    dom.fingerHost.style.opacity = '1';
    dom.fingerHost.style.transform = 'translate3d(' + placement.anchorX + '%, ' + placement.anchorY + '%, 0)';
    var inner = document.getElementById('tsp-finger-inner');
    if (inner) {
      inner.style.transform =
        'translate3d(' + placement.offsetXpx + 'px, ' + placement.offsetYpx + 'px, 0) rotate(' + placement.rotateDeg + 'deg) scale(' + scale + ')';
    }
    var art = document.getElementById('tsp-finger-art');
    if (art) {
      var wantMode = plan.mode === 'tutorial' ? 'gold' : 'normal';
      if (art.getAttribute('data-mode') !== wantMode) {
        art.setAttribute('data-mode', wantMode);
        art.innerHTML = I.renderFingerHandArt(plan.mode === 'tutorial');
      }
    }
  }

  function syncFingerTimersAndVisual(d) {
    clearTimer('fingerCycle');
    clearTimer('fingerBrief');
    if (!dom.fingerHost) return;

    applyFingerDom(d);

    if (d.fingerPlan.visible && d.fingerPlan.targetIds.length > 1) {
      timers.fingerCycle = setInterval(function () {
        state.fingerSlot = (state.fingerSlot + 1) % d.fingerPlan.targetIds.length;
        updateFingerVisualOnly();
      }, B.HIGHLIGHT_POLICY.fingerCycleIntervalMs);
    }

    if (d.fingerPlan.visible && d.fingerPlan.isBrief) {
      timers.fingerBrief = setTimeout(function () {
        state.briefExpired = true;
        clearTimer('fingerCycle');
        updateFingerVisualOnly();
      }, B.HIGHLIGHT_POLICY.subsequentLevelBriefMs);
    }
  }

  function updateFooterBar() {
    if (!dom.footerBar) return;
    var level = currentLevel();
    var showZoomRow = level.n >= 17 || state.zoom.k > 1.02;

    if (showZoomRow) {
      var isZoomed = state.zoom.k > 1.02;
      var modeKey = isZoomed ? 'zoom-active' : 'zoom-1';
      var resetLabel = isZoomed ? state.zoom.k.toFixed(1) + 'x' : '复位';
      if (dom.footerBar.getAttribute('data-mode') === modeKey) {
        var readout = document.getElementById('tsp-zoom-readout');
        if (readout && readout.textContent !== resetLabel) {
          readout.textContent = resetLabel;
        }
        return;
      }
      dom.footerBar.setAttribute('data-mode', modeKey);
      var hintText = isZoomed ? '单指拖动平移 · 双指缩放 · 点礼盒连线' : '点击/拖动连线 · 双指缩放平移';
      var focusBtn = isZoomed
        ? '<button type="button" class="tsp-zoom-btn is-accent" data-action="zoom-focus">定位</button>'
        : '';
      dom.footerBar.innerHTML =
        '<span class="tsp-footer-hint">' + hintText + '</span>' +
        '<div class="tsp-zoom-controls">' +
          '<button type="button" class="tsp-zoom-btn" data-action="zoom-out" aria-label="缩小">－</button>' +
          '<button type="button" id="tsp-zoom-readout" class="tsp-zoom-btn tsp-tabular" data-action="zoom-reset">' + resetLabel + '</button>' +
          '<button type="button" class="tsp-zoom-btn" data-action="zoom-in" aria-label="放大">＋</button>' +
          focusBtn +
        '</div>';
      bindStaticActions(dom.footerBar);
    } else {
      var msg = state.showBench
        ? '复盘对照中 · 金线为参考路线，淡灰为你的路线'
        : state.hint.usedHint
          ? '金色锁定段不可撤回 · 可继续自选或再点提示'
          : '点选或按住拖动连线 · 点雪白光圈当前住户可取消上一段';
      var textKey = 'text:' + msg;
      if (dom.footerBar.getAttribute('data-mode') === textKey) return;
      dom.footerBar.setAttribute('data-mode', textKey);
      dom.footerBar.innerHTML = '<span class="tsp-footer-hint tsp-footer-hint-center">' + msg + '</span>';
    }
  }

  function updateActionBar() {
    if (!dom.actionBar) return;
    var d = computeGameDerived();
    var level = d.level;
    var nextLv = state.levelIdx < LEVELS.length - 1 ? LEVELS[state.levelIdx + 1] : null;
    var html = '';

    if (!state.done) {
      var undoCls = 'tsp-act-btn' + (!d.canUndo || state.showBench ? ' is-disabled' : '');
      var restartCls = 'tsp-act-btn' + (state.confirmRestart ? ' is-danger' : '');
      var restartLabel = state.confirmRestart ? '确认重开？' : '重开';
      var thirdBtn = '';
      if (d.assistAction === 'hint') {
        var hintLabel = state.hint.usedHint
          ? '再提示 ' + state.hint.lockedSegments + '/' + level.n
          : B.HINT_COPY.buttonInitial;
        var hintCls = 'tsp-act-btn tsp-tabular ' + (state.hint.usedHint ? 'is-hint-active' : 'is-gold');
        thirdBtn = '<button type="button" class="' + hintCls + '" data-action="hint-tap">' + hintLabel + '</button>';
      } else {
        var revCls = 'tsp-act-btn ' + (state.showBench ? 'is-review-on' : 'is-gold');
        thirdBtn = '<button type="button" class="' + revCls + '" data-action="toggle-bench">' + (state.showBench ? '退出对比' : d.reviewBtnLabel) + '</button>';
      }
      html =
        '<button type="button" class="' + undoCls + '" data-action="undo-tap">撤销</button>' +
        '<button type="button" class="' + restartCls + '" data-action="restart-tap">' + restartLabel + '</button>' +
        thirdBtn;
    } else if (state.hint.usedHint) {
      html =
        '<button type="button" class="tsp-act-btn" data-action="open-settle">结算详情</button>' +
        '<button type="button" class="tsp-act-btn is-replay-scored" data-action="replay-scored">' + B.HINT_COPY.settleReplayScored + '</button>';
    } else {
      var nextBtn = nextLv
        ? '<button type="button" class="tsp-act-btn is-next" data-action="next-level">下一关</button>'
        : '<button type="button" class="tsp-act-btn is-replay-scored" data-action="replay-free">再刷百户</button>';
      html =
        '<button type="button" class="tsp-act-btn" data-action="open-settle">结算详情</button>' +
        '<button type="button" class="tsp-act-btn ' + (state.showBench ? 'is-review-on' : 'is-gold') + '" data-action="toggle-bench">' + (state.showBench ? '退出对比' : d.reviewBtnLabel) + '</button>' +
        nextBtn;
    }

    dom.actionBar.innerHTML = html;
    bindStaticActions(dom.actionBar);
  }

  function updateModal() {
    if (!dom.modalRoot) return;
    var d = computeGameDerived();
    var level = d.level;

    // 1) 首次提示确认弹窗
    if (state.hint.confirmOpen && !state.done && d.assistAction === 'hint') {
      dom.modalRoot.innerHTML =
        '<div class="tsp-modal-backdrop">' +
          '<div class="tsp-modal-card">' +
            I.renderCandyCaneStrip(4) +
            '<div class="tsp-modal-icon">!</div>' +
            '<h3 class="tsp-snow-title tsp-modal-title">' + B.HINT_COPY.modalTitle + '</h3>' +
            '<div class="tsp-modal-warning">' + B.HINT_COPY.modalWarning + '</div>' +
            '<p class="tsp-modal-detail">' + (level.exact ? B.HINT_COPY.modalDetailExact : B.HINT_COPY.modalDetailPro) + '</p>' +
            '<div class="tsp-modal-row">' +
              '<button type="button" class="tsp-modal-btn-cancel" data-action="hint-cancel">' + B.HINT_COPY.modalCancel + '</button>' +
              '<button type="button" class="tsp-modal-btn-confirm" data-action="hint-confirm">' + B.HINT_COPY.modalConfirm + '</button>' +
            '</div>' +
          '</div>' +
        '</div>';
      bindStaticActions(dom.modalRoot);
      return;
    }

    // 2) 结算弹窗
    if (state.done && state.settleOpen) {
      var nextLv = state.levelIdx < LEVELS.length - 1 ? LEVELS[state.levelIdx + 1] : null;
      var star3Limit = level.benchmark * level.star3;
      var star2Limit = level.benchmark * level.star2;
      var gapToNextStar = d.stars === 3
        ? ''
        : d.stars === 2
          ? '再缩短 ' + Math.max(1, Math.ceil(d.len - star3Limit)) + ' 即可拿 3★'
          : '再缩短 ' + Math.max(1, Math.ceil(d.len - star2Limit)) + ' 可拿 2★，缩短 ' + Math.max(1, Math.ceil(d.len - star3Limit)) + ' 可拿 3★';

      var settleHeadline = d.stars === 3
        ? '满分圣诞老人 · 准点送达！'
        : d.stars === 2
          ? '称职圣诞老人 · 驯鹿点赞！'
          : '见习圣诞老人 · 雪夜送达';

      var milestoneText = level.id === 6
        ? '前 6 关精确最优全阶段达成 · 后续开启高手雪橇挑战'
        : level.id === 10
          ? '半程达成 · 已点亮 30 户雪夜暖灯'
          : level.id === 20
            ? '百户雪夜通关 · 传奇圣诞老人诞生！'
            : '';

      var starsHtml = '';
      for (var s = 1; s <= 3; s++) {
        var litCls = s <= d.stars ? (state.hint.usedHint ? ' is-lit-dim' : ' is-lit') : '';
        starsHtml += '<span class="tsp-star tsp-star-' + s + litCls + '">★</span>';
      }

      var boxNote = '';
      if (state.hint.usedHint) {
        boxNote = '<div class="tsp-settle-note">' + benchText(level, d.len).replace(/！$/, '') + ' · 独立重玩通关可计成绩</div>';
      } else if (gapToNextStar) {
        boxNote = '<div class="tsp-settle-note">' + gapToNextStar + '</div>';
      } else {
        boxNote = '<div class="tsp-settle-note" style="color:#ffd859;font-weight:700;">已达成最高 3★ 雪橇评价！</div>';
      }

      var bodyHtml = '';
      if (state.hint.usedHint) {
        bodyHtml =
          '<div class="tsp-settle-actions">' +
            '<button type="button" class="tsp-btn-primary" data-action="replay-scored">' + B.HINT_COPY.settleReplayScored + '</button>' +
            '<div class="tsp-settle-sub-row">' +
              '<button type="button" class="tsp-settle-sub-btn" data-action="close-settle">查看棋盘</button>' +
              '<button type="button" class="tsp-settle-sub-btn" data-action="go-levels">选关</button>' +
            '</div>' +
          '</div>';
      } else {
        var pillsHtml = '';
        if (state.newRecord) {
          pillsHtml += '<span class="tsp-pill-gold">刷新个人新纪录</span>';
        } else if (state.bests[level.id]) {
          pillsHtml += '<span class="tsp-pill-muted tsp-tabular">历史最佳 ' + state.bests[level.id].len.toFixed(0) + '</span>';
        }
        if (state.newlyUnlocked.length > 0) {
          pillsHtml += '<span class="tsp-pill-green">已解锁第 ' + state.newlyUnlocked.join('、') + ' 关</span>';
        }

        var primaryBtn = nextLv
          ? '<button type="button" class="tsp-btn-crimson" data-action="next-level">下一关 · 第' + nextLv.id + '关 ' + I.escapeHtml(nextLv.name) + '</button>'
          : '<button type="button" class="tsp-btn-primary" data-action="go-levels">全 20 关达成 · 返回选关</button>';

        var scienceLink = (level.id === 10 || level.id === 20)
          ? '<button type="button" class="tsp-settle-science-btn" data-action="go-science">雪橇跑百户为什么这么难？看路线科普 ›</button>'
          : '';

        bodyHtml =
          (pillsHtml ? '<div class="tsp-settle-pills">' + pillsHtml + '</div>' : '') +
          (milestoneText ? '<div class="tsp-settle-milestone">' + milestoneText + '</div>' : '') +
          '<div class="tsp-settle-actions">' +
            primaryBtn +
            '<button type="button" class="tsp-settle-review-btn" data-action="settle-review">' + d.reviewBtnLabel + '</button>' +
            scienceLink +
            '<div class="tsp-settle-sub-row">' +
              '<button type="button" class="tsp-settle-sub-btn" data-action="replay-free">重玩本关</button>' +
              '<button type="button" class="tsp-settle-sub-btn" data-action="go-levels">选关</button>' +
            '</div>' +
          '</div>';
      }

      dom.modalRoot.innerHTML =
        '<div class="tsp-modal-backdrop">' +
          '<div class="tsp-modal-card">' +
            I.renderCandyCaneStrip(4) +
            '<div class="tsp-settle-header">' + I.renderJingleBellGlyph(16) + '<span>第' + level.id + '关 · ' + I.escapeHtml(level.name) + '</span></div>' +
            (state.hint.usedHint ? '<div class="tsp-settle-badge-wrap"><span class="tsp-settle-badge">' + B.HINT_COPY.settleBadge + '</span></div>' : '') +
            '<div class="tsp-stars-row" style="opacity:' + (state.hint.usedHint ? 0.78 : 1) + ';">' + starsHtml + '</div>' +
            '<h3 class="tsp-snow-title tsp-modal-title">' + (state.hint.usedHint ? B.HINT_COPY.settleHeadline : settleHeadline) + '</h3>' +
            '<div class="tsp-settle-sub' + (state.hint.usedHint ? ' is-hint' : '') + '">' + (state.hint.usedHint ? B.HINT_COPY.settleSubnote : benchText(level, d.len)) + '</div>' +
            '<div class="tsp-settle-box">' +
              '<div class="tsp-settle-compare">' +
                '<div class="tsp-settle-col">' +
                  '<div class="tsp-settle-label">雪橇路程</div>' +
                  '<div class="tsp-settle-val tsp-tabular tsp-gold-text">' + d.len.toFixed(0) + '</div>' +
                '</div>' +
                '<div class="tsp-settle-divider"></div>' +
                '<div class="tsp-settle-col">' +
                  '<div class="tsp-settle-label">' + d.benchName + '</div>' +
                  '<div class="tsp-settle-val tsp-tabular">' + level.benchmark.toFixed(0) + '</div>' +
                '</div>' +
              '</div>' +
              boxNote +
            '</div>' +
            bodyHtml +
          '</div>' +
        '</div>';
      bindStaticActions(dom.modalRoot);
      return;
    }

    dom.modalRoot.innerHTML = '';
  }

  function updateGameUI() {
    if (state.view !== 'game') return;
    applyZoomTransform();
    updateStatsBar();
    updateBoardContents();
    updateFooterBar();
    updateActionBar();
    updateModal();
  }

  function renderCurrentView() {
    if (state.view === 'home') renderHome();
    else if (state.view === 'levels') renderLevels();
    else if (state.view === 'science') renderScience();
    else renderGameScaffold();
  }

  // ---- 游戏核心交互动作 ----
  function finishLevel(fullRoute, usedHintOverride) {
    var level = currentLevel();
    var usedHintRun = typeof usedHintOverride === 'boolean' ? usedHintOverride : state.hint.usedHint;
    state.route = fullRoute;
    state.done = true;
    state.settleOpen = true;
    state.confirmRestart = false;
    state.flashMsg = '';
    state.drag = null;
    vibrateLight();

    if (!B.shouldRecordScore(usedHintRun)) {
      state.newRecord = false;
      state.newlyUnlocked = [];
      updateGameUI();
      return;
    }

    if (level.id === 1 && !state.tutorialDone) {
      markTutorialDone();
    }

    var len = routeLength(level, fullRoute);
    var stars = starsFor(level, len);
    var rounded = Math.round(len * 10) / 10;
    var now = Date.now();
    var oldBest = state.bests[level.id];
    state.newRecord = !oldBest || rounded < oldBest.len - 1e-6;

    var patch = {};
    patch[level.id] = { len: rounded, stars: stars, at: now };
    state.bests = P.mergeBests(state.bests, patch, now);

    var highest = Math.max(level.id, P.highestCompletedLevel(state.bests, P.MAX_LEVEL));
    var nextUnlocked = Math.max(state.unlocked, P.unlockedFor(highest, P.MAX_LEVEL));
    var newly = [];
    for (var u = state.unlocked + 1; u <= nextUnlocked; u++) {
      newly.push(u);
    }
    state.newlyUnlocked = newly;
    state.unlocked = nextUnlocked;

    P.saveProgress({
      bests: state.bests,
      unlocked: state.unlocked,
      tutorialDone: state.tutorialDone
    });
    updateGameUI();
  }

  function handlePick(city) {
    if (state.done || state.hint.confirmOpen || city < 0) return;
    if (state.showBench) {
      showNotice('请先退出路线对比再继续连线');
      return;
    }
    var level = currentLevel();
    var isTutorial = state.levelIdx === 0 && !state.done && !state.tutorialDone;
    var guide = isTutorial ? B.tutorialGuide(state.phase, level.tour, state.route) : -1;
    var startedDirectlyFromIntro = false;

    if (isTutorial) {
      if (state.phase === 'intro') {
        if (city > 0 && city < level.n) {
          startedDirectlyFromIntro = true;
          state.phase = 'free';
          markTutorialDone();
        } else {
          showNotice('任选一个发光礼盒出发');
          return;
        }
      } else if ((state.phase === 'pick1' || state.phase === 'pick2') && city !== guide) {
        showNotice('先点带金色三角发光的礼盒');
        return;
      } else if (state.phase === 'cancel' && city !== state.route[state.route.length - 1]) {
        showNotice('再点雪白光圈住户即可撤回');
        return;
      }
    }

    var res = B.applyPickWithLock(state.route, level.n, city, state.hint.lockedSegments);
    if (res && res.blockedByLock) {
      showNotice(B.HINT_COPY.lockedTapToast);
      return;
    }
    if (!res) {
      if (city === 0 && state.route.length < level.n) {
        var remaining = (level.n - 1) - Math.max(0, state.route.length - 1);
        showNotice('还有 ' + remaining + ' 户未送，送完再回工坊');
      } else if (city > 0 && state.route.indexOf(city) !== -1) {
        var pos = state.route.indexOf(city);
        if (state.hint.lockedSegments > 0 && pos > 0 && pos <= state.hint.lockedSegments) {
          showNotice(B.HINT_COPY.lockedTapToast);
        } else {
          showNotice('已收到礼物，点白圈住户可撤回');
        }
      }
      return;
    }

    state.flashMsg = '';
    state.confirmRestart = false;
    state.hasPickedBefore = true;
    state.hasPickedThisRound = true;
    vibrateLight();

    if (isTutorial && !startedDirectlyFromIntro) {
      if (state.phase === 'pick1') state.phase = 'pick2';
      else if (state.phase === 'pick2') state.phase = 'cancel';
      else if (state.phase === 'cancel') state.phase = 'repick';
      else if (state.phase === 'repick') {
        state.phase = 'free';
        markTutorialDone();
      }
    }

    if (res.done) {
      finishLevel(res.route, state.hint.usedHint);
    } else {
      state.route = res.route;
      updateGameUI();
    }
  }

  function handleUndo() {
    if (state.done || state.showBench) return;
    if (B.canUndoRoute(state.route, state.hint, state.done)) {
      state.route = state.route.slice(0, -1);
      state.confirmRestart = false;
      vibrateLight();
      updateGameUI();
    } else if (state.hint.lockedSegments > 0) {
      showNotice(B.HINT_COPY.lockedUndoToast);
    }
  }

  function handleRestart() {
    if (!state.done && state.route.length >= 10 && !state.confirmRestart) {
      state.confirmRestart = true;
      clearTimer('restart');
      timers.restart = setTimeout(function () {
        state.confirmRestart = false;
        if (state.view === 'game') updateActionBar();
      }, 2500);
      showNotice('已连较多住户，2.5秒内再点确认重开');
      updateActionBar();
      return;
    }
    var wasHint = state.hint.usedHint;
    resetBoard(state.levelIdx === 0 && !state.tutorialDone && !wasHint ? 'intro' : 'free', false);
    updateGameUI();
    if (wasHint) showNotice(B.HINT_COPY.restartedScoredToast);
  }

  function handleHintTap() {
    var level = currentLevel();
    var hasCleared = Boolean(state.bests[level.id]);
    if (B.resolveLevelAssistAction(hasCleared) !== 'hint' || state.done) return;

    var prevLocked = state.hint.lockedSegments;
    var res = B.requestHintAction(state.hint, state.route, level.tour, hasCleared, state.done);
    state.hint = res.hint;

    if (res.outcome === 'already_complete') {
      updateGameUI();
      var completeMsg = B.formatHintFeedback(res, level.n, level.exact, prevLocked);
      if (completeMsg) showNotice(completeMsg);
      return;
    }
    if (res.outcome === 'confirm_opened') {
      updateModal();
      return;
    }
    if (res.revealed) {
      state.drag = null;
      state.confirmRestart = false;
      state.hasPickedBefore = true;
      state.hasPickedThisRound = true;
      vibrateLight();
      if (state.levelIdx === 0 && !state.tutorialDone) state.phase = 'free';
      if (res.done) {
        finishLevel(res.route, true);
      } else {
        state.route = res.route;
        updateGameUI();
        var msg = B.formatHintFeedback(res, level.n, level.exact, prevLocked);
        if (msg) showNotice(msg);
      }
    }
  }

  function handleHintConfirm() {
    var level = currentLevel();
    var hasCleared = Boolean(state.bests[level.id]);
    if (hasCleared || state.done) {
      state.hint = B.cancelHintConfirm(state.hint);
      updateModal();
      return;
    }
    var prevLocked = state.hint.lockedSegments;
    var res = B.revealNextHintSegment(state.hint, level.tour, state.route);
    state.hint = res.hint;
    if (res.outcome === 'already_complete') {
      updateGameUI();
      var completeMsg = B.formatHintFeedback(res, level.n, level.exact, prevLocked);
      if (completeMsg) showNotice(completeMsg);
      return;
    }
    state.drag = null;
    state.confirmRestart = false;
    state.hasPickedBefore = true;
    state.hasPickedThisRound = true;
    vibrateLight();
    if (state.levelIdx === 0 && !state.tutorialDone) state.phase = 'free';
    if (res.done) {
      finishLevel(res.route, true);
    } else {
      state.route = res.route;
      updateGameUI();
      var msg = B.formatHintFeedback(res, level.n, level.exact, prevLocked);
      if (msg) showNotice(msg);
    }
  }

  function handleHintCancel() {
    state.hint = B.cancelHintConfirm(state.hint);
    updateModal();
  }

  function zoomBy(factor) {
    var prevK = state.zoom.k;
    var nextK = Math.min(MAX_ZOOM, Math.max(1, prevK * factor));
    var lcx;
    var lcy;
    if (prevK <= 1.02 && factor > 1) {
      var level = currentLevel();
      var head = state.route[state.route.length - 1];
      lcx = level.points[head][0];
      lcy = level.points[head][1];
    } else {
      lcx = (50 - state.zoom.tx) / prevK;
      lcy = (50 - state.zoom.ty) / prevK;
    }
    state.zoom = {
      k: nextK,
      tx: clampTranslate(50 - lcx * nextK, nextK),
      ty: clampTranslate(50 - lcy * nextK, nextK)
    };
    applyZoomTransform();
  }

  function focusOnHead() {
    var level = currentLevel();
    var head = state.route[state.route.length - 1];
    var hx = level.points[head][0];
    var hy = level.points[head][1];
    var k = state.zoom.k > 1.02 ? state.zoom.k : 2.2;
    state.zoom = {
      k: k,
      tx: clampTranslate(50 - hx * k, k),
      ty: clampTranslate(50 - hy * k, k)
    };
    applyZoomTransform();
  }

  // ---- 棋盘手势：点击连线 / 未缩放拖动吸附 / 缩放后单指拖动平移 / 双指缩放平移 / 滚轮缩放 ----
  function getBoardPoint(clientX, clientY) {
    if (!dom.board) return null;
    var rect = dom.board.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    var px = ((clientX - rect.left) / rect.width) * 100;
    var py = ((clientY - rect.top) / rect.height) * 100;
    return {
      x: (px - state.zoom.tx) / state.zoom.k,
      y: (py - state.zoom.ty) / state.zoom.k,
      px: px,
      py: py,
      rect: rect
    };
  }

  function computeRadii(rect) {
    var w = (rect && rect.width) || 343;
    return {
      tap: Math.min(8, Math.max(3.4, (28 / w * 100) / state.zoom.k)),
      snap: Math.min(10, Math.max(4.5, (38 / w * 100) / state.zoom.k))
    };
  }

  function beginSinglePointer(clientX, clientY, targetEl) {
    var p = getBoardPoint(clientX, clientY);
    if (!p) {
      gesture.mode = 'idle';
      return;
    }
    var nodeEl = targetEl && targetEl.closest ? targetEl.closest('.tsp-node') : null;
    var hitIdx = nodeEl ? parseInt(nodeEl.getAttribute('data-node-index'), 10) : -1;
    gesture.mode = 'single';
    gesture.intent = state.zoom.k > 1.02 ? 'pan' : 'drag';
    gesture.scx = clientX;
    gesture.scy = clientY;
    gesture.sx = p.x;
    gesture.sy = p.y;
    gesture.startTx = state.zoom.tx;
    gesture.startTy = state.zoom.ty;
    gesture.moved = false;
    gesture.lastSnap = -1;
    gesture.targetNodeIdx = isFinite(hitIdx) ? hitIdx : -1;
  }

  function moveSinglePointer(clientX, clientY) {
    if (gesture.mode !== 'single') return;
    var p = getBoardPoint(clientX, clientY);
    if (!p) return;
    if (!gesture.moved && Math.hypot(clientX - gesture.scx, clientY - gesture.scy) > 7) {
      gesture.moved = true;
    }
    if (!gesture.moved) return;

    if (gesture.intent === 'pan') {
      var dxPct = ((clientX - gesture.scx) / p.rect.width) * 100;
      var dyPct = ((clientY - gesture.scy) / p.rect.height) * 100;
      state.zoom.tx = clampTranslate(gesture.startTx + dxPct, state.zoom.k);
      state.zoom.ty = clampTranslate(gesture.startTy + dyPct, state.zoom.k);
      applyZoomTransform();
      return;
    }

    if (!state.done && !state.showBench && !state.hint.confirmOpen) {
      var level = currentLevel();
      var snap = B.snapCandidate(level.points, state.route, p.x, p.y, computeRadii(p.rect).snap);
      var prevSnap = gesture.lastSnap;
      if (snap !== prevSnap) {
        if (snap >= 0) vibrateLight();
        updateSnapNodeClass(prevSnap, snap);
        gesture.lastSnap = snap;
      }
      state.drag = { x: p.x, y: p.y, snap: snap };
      updatePreviewLineVisual();
      if (snap !== prevSnap) {
        updateStatsBar();
      }
    }
  }

  function endSinglePointer(clientX, clientY) {
    if (gesture.mode !== 'single') return;
    var moved = gesture.moved;
    var intent = gesture.intent;
    var prevSnap = gesture.lastSnap;
    var targetNodeIdx = gesture.targetNodeIdx;
    gesture.mode = 'idle';
    gesture.lastSnap = -1;

    if (prevSnap >= 0) updateSnapNodeClass(prevSnap, -1);
    var hadDrag = Boolean(state.drag);
    state.drag = null;
    updatePreviewLineVisual();

    var p = getBoardPoint(clientX, clientY);
    if (!p) {
      if (hadDrag) updateStatsBar();
      return;
    }
    var level = currentLevel();
    if (!moved) {
      var node = B.nearestNode(level.points, p.x, p.y, computeRadii(p.rect).tap);
      if (node < 0 && targetNodeIdx >= 0) node = targetNodeIdx;
      if (node >= 0) {
        handlePick(node);
      } else if (hadDrag) {
        updateStatsBar();
      }
    } else if (intent === 'drag') {
      var snap = B.snapCandidate(level.points, state.route, p.x, p.y, computeRadii(p.rect).snap);
      if (snap >= 0) {
        handlePick(snap);
      } else if (hadDrag) {
        updateStatsBar();
      }
    }
  }

  function bindBoardEvents(boardEl) {
    if (!boardEl) return;

    boardEl.addEventListener('touchstart', function (e) {
      var ts = e.touches;
      if (!ts || ts.length === 0) return;
      if (ts.length >= 2) {
        e.preventDefault();
        if (gesture.lastSnap >= 0) updateSnapNodeClass(gesture.lastSnap, -1);
        state.drag = null;
        updatePreviewLineVisual();
        var a = ts[0];
        var b = ts[1];
        var rect = boardEl.getBoundingClientRect();
        var cx = (a.clientX + b.clientX) / 2;
        var cy = (a.clientY + b.clientY) / 2;
        var px = rect.width ? ((cx - rect.left) / rect.width) * 100 : 50;
        var py = rect.height ? ((cy - rect.top) / rect.height) * 100 : 50;
        gesture.mode = 'pinch';
        gesture.d0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
        gesture.k0 = state.zoom.k;
        gesture.lcx = (px - state.zoom.tx) / state.zoom.k;
        gesture.lcy = (py - state.zoom.ty) / state.zoom.k;
      } else if (ts.length === 1 && gesture.mode !== 'locked') {
        beginSinglePointer(ts[0].clientX, ts[0].clientY, e.target);
      }
    }, { passive: false });

    boardEl.addEventListener('touchmove', function (e) {
      e.preventDefault();
      var ts = e.touches;
      if (!ts || ts.length === 0) return;
      if (gesture.mode === 'pinch' && ts.length >= 2) {
        var a = ts[0];
        var b = ts[1];
        var rect = boardEl.getBoundingClientRect();
        if (!rect || !rect.width || !rect.height) return;
        var cx = (a.clientX + b.clientX) / 2;
        var cy = (a.clientY + b.clientY) / 2;
        var px = ((cx - rect.left) / rect.width) * 100;
        var py = ((cy - rect.top) / rect.height) * 100;
        var distNow = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        var k = Math.min(MAX_ZOOM, Math.max(1, gesture.k0 * (distNow / gesture.d0)));
        state.zoom = {
          k: k,
          tx: clampTranslate(px - gesture.lcx * k, k),
          ty: clampTranslate(py - gesture.lcy * k, k)
        };
        applyZoomTransform();
      } else if (ts.length === 1 && gesture.mode === 'single') {
        moveSinglePointer(ts[0].clientX, ts[0].clientY);
      }
    }, { passive: false });

    function onTouchFinish(e) {
      lastTouchEnd = Date.now();
      var remaining = e.touches ? e.touches.length : 0;
      if (gesture.mode === 'pinch') {
        gesture.mode = remaining > 0 ? 'locked' : 'idle';
        return;
      }
      if (gesture.mode === 'locked') {
        if (remaining === 0) gesture.mode = 'idle';
        return;
      }
      var ct = e.changedTouches && e.changedTouches[0];
      if (ct) {
        endSinglePointer(ct.clientX, ct.clientY);
      } else {
        gesture.mode = 'idle';
      }
    }

    boardEl.addEventListener('touchend', onTouchFinish, { passive: true });
    boardEl.addEventListener('touchcancel', onTouchFinish, { passive: true });

    // 桌面鼠标兼容（触摸后 600ms 内屏蔽模拟鼠标事件）
    function mouseAllowed() {
      return Date.now() - lastTouchEnd > 600;
    }

    boardEl.addEventListener('mousedown', function (e) {
      if (!mouseAllowed() || (typeof e.button === 'number' && e.button !== 0)) return;
      beginSinglePointer(e.clientX, e.clientY, e.target);
    });

    boardEl.addEventListener('mousemove', function (e) {
      if (!mouseAllowed() || gesture.mode !== 'single') return;
      moveSinglePointer(e.clientX, e.clientY);
    });

    boardEl.addEventListener('mouseup', function (e) {
      if (!mouseAllowed() || gesture.mode !== 'single') return;
      endSinglePointer(e.clientX, e.clientY);
    });

    boardEl.addEventListener('mouseleave', function () {
      if (!mouseAllowed() || gesture.mode !== 'single') return;
      if (gesture.lastSnap >= 0) updateSnapNodeClass(gesture.lastSnap, -1);
      gesture.mode = 'idle';
      gesture.lastSnap = -1;
      if (state.drag) {
        state.drag = null;
        updatePreviewLineVisual();
        updateStatsBar();
      }
    });

    // 鼠标滚轮缩放（方便桌面端大关卡预览与验证）
    boardEl.addEventListener('wheel', function (e) {
      e.preventDefault();
      var p = getBoardPoint(e.clientX, e.clientY);
      if (!p) return;
      var factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      var nextK = Math.min(MAX_ZOOM, Math.max(1, state.zoom.k * factor));
      state.zoom = {
        k: nextK,
        tx: clampTranslate(p.px - p.x * nextK, nextK),
        ty: clampTranslate(p.py - p.y * nextK, nextK)
      };
      applyZoomTransform();
    }, { passive: false });
  }

  function handleActionClick(e) {
    var btn = e.currentTarget;
    var action = btn.getAttribute('data-action');
    switch (action) {
      case 'home-start':
        enterLevel(getNextPlayableIdx());
        break;
      case 'go-home':
        navigate('#/');
        break;
      case 'go-levels':
        navigate('#/levels');
        break;
      case 'go-science':
        navigate('#/science');
        break;
      case 'open-level': {
        var idx = parseInt(btn.getAttribute('data-idx'), 10);
        enterLevel(idx);
        break;
      }
      case 'tut-start':
        state.phase = 'pick1';
        updateGameUI();
        break;
      case 'tut-skip':
        state.phase = 'free';
        markTutorialDone();
        updateGameUI();
        break;
      case 'undo-tap':
        handleUndo();
        break;
      case 'restart-tap':
        handleRestart();
        break;
      case 'hint-tap':
        handleHintTap();
        break;
      case 'hint-confirm':
        handleHintConfirm();
        break;
      case 'hint-cancel':
        handleHintCancel();
        break;
      case 'toggle-bench':
        state.showBench = !state.showBench;
        updateGameUI();
        break;
      case 'open-settle':
        state.settleOpen = true;
        updateModal();
        break;
      case 'close-settle':
        state.settleOpen = false;
        updateModal();
        break;
      case 'settle-review':
        state.showBench = true;
        state.settleOpen = false;
        updateGameUI();
        break;
      case 'replay-free':
        resetBoard('free', false);
        updateGameUI();
        break;
      case 'replay-scored':
        resetBoard('free', false);
        updateGameUI();
        showNotice(B.HINT_COPY.restartedScoredToast);
        break;
      case 'next-level':
        enterLevel(state.levelIdx + 1);
        break;
      case 'zoom-in':
        zoomBy(1.35);
        break;
      case 'zoom-out':
        zoomBy(1 / 1.35);
        break;
      case 'zoom-reset':
        state.zoom = { k: 1, tx: 0, ty: 0 };
        applyZoomTransform();
        break;
      case 'zoom-focus':
        focusOnHead();
        break;
      default:
        break;
    }
  }

  function bindStaticActions(root) {
    if (!root) return;
    var els = root.querySelectorAll('[data-action]');
    for (var i = 0; i < els.length; i++) {
      if (els[i].getAttribute('data-bound') === '1') continue;
      els[i].setAttribute('data-bound', '1');
      els[i].addEventListener('click', handleActionClick);
    }
  }

  function init() {
    dom.app = document.getElementById('app');
    var horizon = document.getElementById('horizon-decor');
    if (horizon) horizon.innerHTML = I.renderWinterHorizonDecor();

    global.addEventListener('hashchange', applyRouteFromHash);
    applyRouteFromHash();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
})(typeof window !== 'undefined' ? window : global);
