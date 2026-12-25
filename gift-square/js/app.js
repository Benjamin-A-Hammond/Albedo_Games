// 《总有一个礼物在等你#冬日奇想》主应用入口与 hash 路由控制器（原生 ES2017，Chrome 61 兼容，零框架依赖）
(function (root) {
  'use strict';
  var GS = (root.GiftSquare = root.GiftSquare || {});
  var CONFIG = GS.Config || { ENABLE_FREEHAND: false };
  var LD = GS.LevelsData;
  var MC = GS.MathCore;
  var CB = GS.Celebration;
  var RN = GS.Renderer;
  var DL = GS.DragLogic;
  var ST = GS.Storage;

  var appEl = null;
  var currentUnmount = null;
  var lastNonScienceHash = '#/';
  var progress = ST.loadProgress();

  function hasExtraMode() {
    return Boolean(CONFIG.ENABLE_FREEHAND && GS.Freehand && typeof GS.Freehand.mount === 'function');
  }

  function formatLevelCode(id) {
    return id < 10 ? '0' + id : String(id);
  }

  function scoreToBarPct(score) {
    if (score <= 0) return 0;
    if (score <= 80) return (score / 80) * 30;
    if (score <= 90) return 30 + ((score - 80) / 10) * 22;
    if (score <= 95) return 52 + ((score - 90) / 5) * 22;
    if (score <= 98.5) return 74 + ((score - 95) / 3.5) * 16;
    return Math.min(100, 90 + ((score - 98.5) / 1.5) * 10);
  }

  function syncViewportHeight() {
    if (typeof document === 'undefined' || !document.documentElement) return;
    document.documentElement.style.setProperty('--app-h', root.innerHeight + 'px');
  }

  function navigate(hash) {
    var target = hash && hash.charAt(0) === '#' ? hash : '#/';
    if (root.location.hash === target) {
      renderCurrentRoute();
    } else {
      root.location.hash = target;
    }
  }

  function parseRoute() {
    var raw = root.location.hash || '#/';
    var cleaned = raw.replace(/^#/, '');
    if (!cleaned || cleaned === '/') return { view: 'home' };
    if (cleaned === '/levels') return { view: 'levels' };
    if (cleaned === '/science') return { view: 'science' };
    if (cleaned === '/draw' && hasExtraMode()) return { view: 'draw' };
    var playMatch = /^\/play\/(\d+)$/.exec(cleaned);
    if (playMatch) {
      var id = Number(playMatch[1]);
      return { view: 'play', levelId: id };
    }
    return { view: 'home' };
  }

  function elderIconHtml(large) {
    return (
      '<span class="ico ico-elder' + (large ? ' lg' : '') + '">' +
        '<span class="hat"></span><span class="brim"></span>' +
        '<span class="face"></span><span class="beard"></span><span class="collar"></span>' +
      '</span>'
    );
  }

  function pineIconHtml() {
    return (
      '<span class="ico ico-pine">' +
        '<span class="t1"></span><span class="t2"></span><span class="t3"></span><span class="trunk"></span>' +
      '</span>'
    );
  }

  function giftIconHtml() {
    return (
      '<span class="ico ico-gift">' +
        '<span class="g-bow-l"></span><span class="g-bow-r"></span>' +
        '<span class="g-lid"></span><span class="g-box"></span>' +
        '<span class="g-rh"></span><span class="g-rv"></span>' +
      '</span>'
    );
  }

  // ====================================================================
  // 视图 1：极简首页
  // ====================================================================

  function mountHomeView(container) {
    appEl.className = 'app-shell';
    var completedCount = ST.getCompletedLevelIds(progress).length;
    var totalStars = ST.getTotalStars(progress);
    var nextLevelId = ST.getNextPlayableLevelId(progress);
    var primaryLabel = ST.getHomePrimaryActionLabel(completedCount, nextLevelId);

    var winW = Math.min(480, root.innerWidth || 375);
    var winH = root.innerHeight || 667;
    var heroSize = Math.round(Math.max(204, Math.min(288, winW - 56, winH * 0.37)));

    var extraBtnHtml = hasExtraMode()
      ? '<button type="button" class="btn-pill-sub" data-act="extra">' +
          '<span class="ico ico-spark"></span>' +
          '<span>' + GS.Freehand.ENTRY_LABEL + '</span>' +
        '</button>'
      : '';

    var progressLineHtml =
      completedCount > 0
        ? '<div class="home-progress-line iq-tabular">已点亮 ' +
            completedCount + '/' + LD.TOTAL_LEVELS + ' · ★ ' + totalStars + '/' + (LD.TOTAL_LEVELS * 3) +
          '</div>'
        : '';

    container.innerHTML =
      '<div class="view-home">' +
        '<div class="top-bar">' +
          '<div class="top-group">' +
            '<span class="ico ico-brand"></span>' +
            '<span class="brand-label">冬日奇想</span>' +
          '</div>' +
          '<div class="top-group">' +
            '<button type="button" class="icon-circle wine" data-act="science" aria-label="冬夜寻方物语">' +
              elderIconHtml(false) +
            '</button>' +
            '<button type="button" class="icon-circle" data-act="science" aria-label="百年猜想科普">' +
              '<span class="ico ico-help">?</span>' +
            '</button>' +
          '</div>' +
        '</div>' +
        '<div class="home-title-wrap">' +
          '<div class="home-title-row">' +
            '<span class="home-title-text">曲中寻</span>' +
            '<span class="home-title-box">方</span>' +
          '</div>' +
          '<div class="home-subtitle">在雪夜花环上挂 4 枚铃铛，点亮金色正方形</div>' +
        '</div>' +
        '<div class="home-hero-frame" style="width:' + heroSize + 'px;height:' + heroSize + 'px">' +
          '<canvas class="home-hero-canvas" data-el="heroCanvas"></canvas>' +
        '</div>' +
        '<div class="home-actions">' +
          '<button type="button" class="btn-gold iq-tabular" data-act="start">' + primaryLabel + '</button>' +
          '<button type="button" class="btn-pine" data-act="levels">' + pineIconHtml() + '<span>选关</span></button>' +
          extraBtnHtml +
        '</div>' +
        progressLineHtml +
      '</div>';

    var canvas = container.querySelector('[data-el="heroCanvas"]');
    var ctx = canvas.getContext('2d');
    var dpr = Math.min(2, root.devicePixelRatio || 1);
    canvas.width = Math.round(heroSize * dpr);
    canvas.height = Math.round(heroSize * dpr);

    var staticCache = { key: '', offscreen: null };
    var elapsedMs = 0;
    var lastTs = null;
    var rafId = null;
    var alive = true;

    function tick(ts) {
      if (!alive) return;
      if (lastTs !== null) {
        elapsedMs += Math.min(50, Math.max(0, ts - lastTs));
      }
      lastTs = ts;
      RN.drawHomeHeroFrame(ctx, heroSize, heroSize, dpr, elapsedMs, staticCache);
      rafId = requestAnimationFrame(tick);
    }

    RN.drawHomeHeroFrame(ctx, heroSize, heroSize, dpr, 0, staticCache);
    rafId = requestAnimationFrame(tick);

    function onClick(ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
      if (!btn) return;
      var act = btn.getAttribute('data-act');
      if (act === 'start') {
        navigate('#/play/' + nextLevelId);
      } else if (act === 'levels') {
        navigate('#/levels');
      } else if (act === 'science') {
        lastNonScienceHash = '#/';
        navigate('#/science');
      } else if (act === 'extra' && hasExtraMode()) {
        navigate('#/draw');
      }
    }

    container.addEventListener('click', onClick);

    return function unmount() {
      alive = false;
      if (rafId !== null) cancelAnimationFrame(rafId);
      container.removeEventListener('click', onClick);
    };
  }

  // ====================================================================
  // 视图 2：选关页（5 章 30 关数字矩阵，过 k 关解锁 k+1 与 k+2 关）
  // ====================================================================

  function mountLevelsView(container) {
    appEl.className = 'app-shell';
    var unlockedSet = ST.getUnlockedLevelIdSet(progress);
    var completedCount = ST.getCompletedLevelIds(progress).length;
    var totalStars = ST.getTotalStars(progress);
    var nextPlayableId = ST.getNextPlayableLevelId(progress);

    var extraBannerHtml = hasExtraMode()
      ? '<button type="button" class="levels-extra-banner" data-act="extra">' +
          '<div class="levels-extra-left">' +
            '<span class="levels-extra-title">' + GS.Freehand.ENTRY_LABEL + '</span>' +
            '<span class="levels-extra-sub">' + GS.Freehand.ENTRY_SUB + '</span>' +
          '</div>' +
          '<span class="levels-extra-arrow">去体验 ›</span>' +
        '</button>'
      : '';

    var chaptersHtml = '';
    for (var c = 0; c < LD.CHAPTERS.length; c++) {
      var chap = LD.CHAPTERS[c];
      var wChap = CB.WINTER_CHAPTER_COPY[chap.chapter] || { roman: chap.roman, title: chap.title };
      var tilesHtml = '';
      for (var i = 0; i < LD.LEVELS.length; i++) {
        var lv = LD.LEVELS[i];
        if (lv.chapter !== chap.chapter) continue;
        var isUnlocked = unlockedSet.has(lv.id);
        var best = progress.bests[lv.id] || null;
        var stars = best ? best.stars : 0;
        var isCleared = Boolean(best);
        var isPerfect = stars === 3;
        var isNext = isUnlocked && lv.id === nextPlayableId && !isCleared;

        var cls = 'level-tile';
        if (!isUnlocked) cls += ' locked';
        else if (isPerfect) cls += ' perfect';
        else if (isCleared) cls += ' cleared';
        else if (isNext) cls += ' next-playable';

        var dotsHtml = '';
        for (var d = 1; d <= 3; d++) {
          dotsHtml += '<span class="star-dot' + (isUnlocked && d <= stars ? ' lit' : '') + '"></span>';
        }

        tilesHtml +=
          '<button type="button" class="' + cls + '"' +
            (isUnlocked ? ' data-level="' + lv.id + '"' : ' disabled') + '>' +
            (isNext ? '<span class="level-tile-ring iq-pulse-ring"></span>' : '') +
            (!isUnlocked ? '<span class="level-tile-lock"><span class="ico ico-lock"></span></span>' : '') +
            '<span class="level-num iq-tabular">' + lv.id + '</span>' +
            '<span class="star-dots">' + dotsHtml + '</span>' +
          '</button>';
      }

      chaptersHtml +=
        '<div class="chapter-block">' +
          '<div class="chapter-divider">' +
            '<span class="chapter-name">' + wChap.roman + ' · ' + wChap.title + '</span>' +
            '<span class="chapter-line"></span>' +
          '</div>' +
          '<div class="level-grid">' + tilesHtml + '</div>' +
        '</div>';
    }

    container.innerHTML =
      '<div class="view-scroll">' +
        '<div class="top-bar">' +
          '<button type="button" class="pill-nav" data-act="home">‹ 首页</button>' +
          '<div class="top-group">' +
            '<span class="star-badge iq-tabular">★ ' + totalStars + '/' + (LD.TOTAL_LEVELS * 3) + '</span>' +
            '<button type="button" class="icon-circle" data-act="science" aria-label="科普">' +
              '<span class="ico ico-help">?</span>' +
            '</button>' +
          '</div>' +
        '</div>' +
        '<div class="levels-header-row">' +
          '<div class="levels-title-group">' +
            pineIconHtml() +
            '<span class="levels-title">雪夜选关</span>' +
          '</div>' +
          '<span class="levels-meta iq-tabular">已点亮 ' + completedCount + '/' + LD.TOTAL_LEVELS + ' · 过关开后两关</span>' +
        '</div>' +
        extraBannerHtml +
        '<div class="chapters-wrap">' + chaptersHtml + '</div>' +
      '</div>';

    function onClick(ev) {
      var lvBtn = ev.target && ev.target.closest ? ev.target.closest('[data-level]') : null;
      if (lvBtn) {
        var id = Number(lvBtn.getAttribute('data-level'));
        if (unlockedSet.has(id)) navigate('#/play/' + id);
        return;
      }
      var actBtn = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
      if (!actBtn) return;
      var act = actBtn.getAttribute('data-act');
      if (act === 'home') navigate('#/');
      else if (act === 'science') {
        lastNonScienceHash = '#/levels';
        navigate('#/science');
      } else if (act === 'extra' && hasExtraMode()) {
        navigate('#/draw');
      }
    }

    container.addEventListener('click', onClick);
    return function unmount() {
      container.removeEventListener('click', onClick);
    };
  }

  // ====================================================================
  // 视图 3：主线 30 关沉浸游戏页
  // ====================================================================

  function mountGameView(container, requestedLevelId) {
    appEl.className = 'app-shell one-screen';
    var unlockedSet = ST.getUnlockedLevelIdSet(progress);
    var safeId = unlockedSet.has(requestedLevelId)
      ? requestedLevelId
      : ST.getNextPlayableLevelId(progress);
    var level = LD.getLevelById(safeId) || LD.LEVELS[0];
    var curve = MC.createClosedCurve(level.curve);
    var initialTut = CB.createInitialTutorialStep(level.id);
    var presetAnchors = CB.createLevel1PresetAnchorsS(initialTut, curve);
    var manualLockMode = ST.isLevelManualLock(progress, level.id);

    var TICK_90 = scoreToBarPct(90.0);
    var TICK_95 = scoreToBarPct(95.0);
    var TICK_985 = scoreToBarPct(98.5);
    var bestRec = progress.bests[level.id] || null;

    container.innerHTML =
      '<div class="game-shell">' +
        '<div class="hud-top">' +
          '<div class="top-bar">' +
            '<button type="button" class="pill-nav" data-act="levels">‹ 选关</button>' +
            '<div class="hud-level-meta">' +
              '<span class="hud-level-code iq-tabular">第 ' + formatLevelCode(level.id) + ' 关</span>' +
              '<span class="hud-best-stars iq-tabular" data-el="bestStars">' + (bestRec ? '★'.repeat(bestRec.stars) : '') + '</span>' +
              '<span class="hud-damp-tag iq-tabular" data-el="damp" style="display:none">0.35×</span>' +
            '</div>' +
            '<button type="button" class="icon-circle" data-act="science" aria-label="科普">' +
              '<span class="ico ico-help">?</span>' +
            '</button>' +
          '</div>' +
          '<div class="hud-metrics-row">' +
            '<div class="hud-score-wrap">' +
              '<span class="hud-score iq-tabular" data-el="score">' + presetAnchors.length + '/4 铃</span>' +
              '<span class="hud-stars-live" data-el="stars"></span>' +
            '</div>' +
            '<span class="hud-detail iq-tabular" data-el="detail">轻点花环挂上金铃铛</span>' +
          '</div>' +
          '<div class="bar-wrap">' +
            '<div class="bar-track">' +
              '<div class="bar-fill" data-el="barFill" style="width:0%"></div>' +
              '<div class="bar-tick" style="left:' + TICK_90.toFixed(2) + '%"></div>' +
              '<div class="bar-tick" style="left:' + TICK_95.toFixed(2) + '%"></div>' +
              '<div class="bar-tick gold" style="left:' + TICK_985.toFixed(2) + '%"></div>' +
            '</div>' +
            '<div class="bar-labels">' +
              '<span class="bar-label iq-tabular" data-el="tick90" style="left:' + TICK_90.toFixed(2) + '%">90</span>' +
              '<span class="bar-label iq-tabular" data-el="tick95" style="left:' + TICK_95.toFixed(2) + '%">95</span>' +
              '<span class="bar-label iq-tabular" data-el="tick985" style="left:' + TICK_985.toFixed(2) + '%">98.5</span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="stage-wrap" data-el="stageWrap">' +
          '<canvas class="stage-canvas" data-el="canvas"></canvas>' +
          '<div class="gap-bubble" data-el="gapBubble" style="display:none">' + CB.GAP_BUBBLE_TEXT + '</div>' +
          '<div class="notice-layer" data-el="noticeLayer"></div>' +
          '<button type="button" class="skip-pill" data-act="skip" data-el="skipBtn" style="display:none">轻点跳过动画</button>' +
          '<div class="dismissed-bar" data-el="dismissedBar" style="display:none">' +
            '<button type="button" class="mini-btn pine" data-act="reopenSettle">查看结算</button>' +
            '<div class="dismissed-bar-right">' +
              '<button type="button" class="mini-btn mint" data-act="fineTuneLevel">微调本关</button>' +
              (level.id < LD.TOTAL_LEVELS
                ? '<button type="button" class="mini-btn gold" data-act="nextLevel">下一关</button>'
                : '') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="action-bar" data-el="actionBar"></div>' +
        '<div class="settle-overlay" data-el="settleOverlay" style="display:none"></div>' +
      '</div>';

    var elStageWrap = container.querySelector('[data-el="stageWrap"]');
    var elCanvas = container.querySelector('[data-el="canvas"]');
    var elGapBubble = container.querySelector('[data-el="gapBubble"]');
    var elNotice = container.querySelector('[data-el="noticeLayer"]');
    var elSkipBtn = container.querySelector('[data-el="skipBtn"]');
    var elDismissedBar = container.querySelector('[data-el="dismissedBar"]');
    var elScore = container.querySelector('[data-el="score"]');
    var elStars = container.querySelector('[data-el="stars"]');
    var elBestStars = container.querySelector('[data-el="bestStars"]');
    var elDetail = container.querySelector('[data-el="detail"]');
    var elDamp = container.querySelector('[data-el="damp"]');
    var elBarFill = container.querySelector('[data-el="barFill"]');
    var elTick90 = container.querySelector('[data-el="tick90"]');
    var elTick95 = container.querySelector('[data-el="tick95"]');
    var elTick985 = container.querySelector('[data-el="tick985"]');
    var elActionBar = container.querySelector('[data-el="actionBar"]');
    var elSettle = container.querySelector('[data-el="settleOverlay"]');

    var ctx = elCanvas.getContext('2d');
    var dpr = Math.min(2, root.devicePixelRatio || 1);
    var stageW = 320;
    var stageH = 400;
    var destroyed = false;
    var rafId = null;
    var previewRafId = null;
    var magnifierTimer = null;
    var settleTimer = null;
    var flashTimer = null;
    var stallInterval = null;
    var activeTouchId = null;
    var lastTouchEnd = 0;
    var staticCache = { key: '', offscreen: null };

    var sim = {
      anchorsS: presetAnchors.slice(),
      evaluation: null,
      drag: null,
      locked: false,
      lockStartTime: null,
      celebrationPlan: null,
      celebrationSkipped: false,
      settleClearHeight: null,
      angleSnapTimes: [0, 0, 0, 0],
      prevAnglesSnapped: [false, false, false, false],
      invalidTapFlashTime: null,
      outwardRipple: null,
      ghost: null,
      tutorialStep: initialTut,
      guideStartAt: Date.now(),
      guideStopped: initialTut === 'done',
      guideWakeStartAt: null,
      guideWakeUntil: null,
      crookedAnchorIndex: null,
      level2HintDismissed: false,
      manualFineTune: false,
      sessionBestQuad: null,
      sessionBestScore: 0,
      levelStartAt: Date.now(),
      undoStack: []
    };

    var gesture = DL.createIdleDragSession();
    var settleOpen = false;
    var settleDismissed = false;
    var clearOutcome = null;
    var lockedSummary = null;
    var flashMsg = '';
    var stallHint = '';

    function cancelPreviewLoop() {
      if (previewRafId !== null) {
        cancelAnimationFrame(previewRafId);
        previewRafId = null;
      }
    }

    function clearTimers() {
      if (magnifierTimer !== null) { clearTimeout(magnifierTimer); magnifierTimer = null; }
      if (settleTimer !== null) { clearTimeout(settleTimer); settleTimer = null; }
      if (flashTimer !== null) { clearTimeout(flashTimer); flashTimer = null; }
      if (stallInterval !== null) { clearInterval(stallInterval); stallInterval = null; }
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      cancelPreviewLoop();
    }

    function showFlash(msg) {
      flashMsg = msg;
      updateNotices();
      if (flashTimer !== null) clearTimeout(flashTimer);
      if (!msg) return;
      flashTimer = setTimeout(function () {
        flashTimer = null;
        flashMsg = '';
        updateNotices();
      }, 2200);
    }

    function syncCanvasSize() {
      var rect = elStageWrap.getBoundingClientRect();
      stageW = Math.max(120, Math.round(rect.width));
      stageH = Math.max(160, Math.round(rect.height));
      dpr = Math.min(2, root.devicePixelRatio || 1);
      elCanvas.width = Math.round(stageW * dpr);
      elCanvas.height = Math.round(stageH * dpr);
      staticCache = { key: '', offscreen: null };
      updateGapBubble();
    }

    function updateGapBubble() {
      var showBubble =
        !sim.locked &&
        !sim.guideStopped &&
        sim.tutorialStep === 'place_4_gap' &&
        sim.anchorsS.length === 3;
      if (!showBubble) {
        elGapBubble.style.display = 'none';
        return;
      }
      var vp = RN.computeCurveViewport(stageW, stageH, 28, null);
      var gapCanvas = RN.curveToCanvas(vp, curve.pointAt(CB.LEVEL1_GAP_TARGET_T));
      var pos = CB.computeSafeBubbleAnchor(gapCanvas, stageW, stageH, 108, 26);
      elGapBubble.style.left = Math.round(pos.leftPx) + 'px';
      elGapBubble.style.top = Math.round(pos.topPx) + 'px';
      elGapBubble.style.display = 'block';
    }

    function updateNotices() {
      var html = '';
      var fourthT = sim.anchorsS.length === 4 ? curve.sToT(sim.anchorsS[3]) : undefined;
      var prompt = CB.getTutorialPrompt(sim.tutorialStep, fourthT);

      if (prompt && !sim.locked) {
        var mainHtml = prompt.highlight
          ? prompt.prefix + '<span class="tutorial-highlight">' + prompt.highlight + '</span>' + prompt.suffix
          : prompt.prefix;
        html +=
          '<div class="tutorial-banner iq-notice-in' + (prompt.tone === 'warn' ? ' warn' : '') + '">' +
            '<div class="tutorial-main">' + mainHtml + '</div>' +
            '<div class="tutorial-sub">' + prompt.instruction + '</div>' +
          '</div>';
      }

      var isDeg = Boolean(sim.evaluation && sim.evaluation.isDegenerate);
      if (!prompt && isDeg && !sim.locked) {
        html += '<div class="pill-notice warn iq-notice-in">铃铛间距过小，再拉开一点</div>';
      }
      if (flashMsg && !sim.locked) {
        html += '<div class="pill-notice iq-notice-in">' + flashMsg + '</div>';
      }
      if (!prompt && !flashMsg && !isDeg && stallHint && !sim.locked) {
        html += '<div class="stall-card iq-notice-in">' + stallHint + '</div>';
      }
      elNotice.innerHTML = html;
    }

    function updateHudAndBar() {
      var ev = sim.evaluation;
      var count = sim.anchorsS.length;
      var isDeg = Boolean(ev && ev.isDegenerate);
      var score = ev && !isDeg ? ev.score : 0;
      var stars = ev && !isDeg ? ev.stars : 0;
      var passed = Boolean(ev && !isDeg && ev.passed);
      var autoFine = Boolean(ev && !isDeg && ev.autoFineTune);
      var fineEngaged = (sim.manualFineTune || autoFine) && !sim.locked;

      var latestBest = progress.bests[level.id] || null;
      elBestStars.textContent = latestBest ? '★'.repeat(latestBest.stars) : '';

      elDamp.style.display = fineEngaged ? 'inline-block' : 'none';
      elDamp.className = 'hud-damp-tag iq-tabular' + (sim.manualFineTune ? ' manual' : '');

      var scoreColor = isDeg
        ? '#FF5A5F'
        : sim.locked || stars === 3
          ? '#FEF08A'
          : passed
            ? '#34D399'
            : score >= 82
              ? '#7DD3FC'
              : '#FFFBF2';

      elScore.style.color = scoreColor;
      if (count < 4) elScore.textContent = count + '/4 铃';
      else if (isDeg) elScore.textContent = '间距过小';
      else elScore.textContent = score.toFixed(2) + '%';

      elStars.textContent = count === 4 && !isDeg && stars > 0 ? '★'.repeat(stars) : '';
      elStars.style.color = stars === 3 ? '#FEF08A' : '#34D399';

      if (count === 4 && !isDeg) {
        elDetail.textContent =
          '边差 ' + ev.sideDiffPct.toFixed(1) + '% · 角差 ' + ev.maxAngleDiffDeg.toFixed(1) + '°';
        elDetail.className = 'hud-detail iq-tabular';
      } else if (isDeg) {
        elDetail.textContent = '铃铛间距过小，再拉开一点';
        elDetail.className = 'hud-detail warn';
      } else {
        elDetail.textContent = count === 0 ? '轻点花环挂上金铃铛' : '还差 ' + (4 - count) + ' 枚金铃铛';
        elDetail.className = 'hud-detail';
      }

      var barPct = count === 4 && !isDeg ? scoreToBarPct(score) : 0;
      elBarFill.style.width = barPct.toFixed(2) + '%';
      elBarFill.style.background =
        sim.locked || stars === 3
          ? 'linear-gradient(90deg, #34D399 0%, #F59E0B 66%, #FEF08A 100%)'
          : stars === 2
            ? 'linear-gradient(90deg, #34D399 0%, #FCD34D 100%)'
            : passed
              ? 'linear-gradient(90deg, #38BDF8 0%, #34D399 100%)'
              : score >= 82
                ? 'linear-gradient(90deg, #38BDF8 0%, #6EE7B7 100%)'
                : 'linear-gradient(90deg, #38BDF8 0%, #9AB5A6 100%)';

      elTick90.style.color = stars >= 1 ? '#34D399' : 'rgba(154, 181, 166, 0.72)';
      elTick95.style.color = stars >= 2 ? '#34D399' : 'rgba(154, 181, 166, 0.72)';
      elTick985.style.color = stars >= 3 ? '#FEF08A' : 'rgba(251, 191, 36, 0.72)';

      elSkipBtn.style.display = sim.locked && !settleOpen && !settleDismissed ? 'block' : 'none';
      elDismissedBar.style.display = sim.locked && settleDismissed && lockedSummary ? 'flex' : 'none';

      var canUndo = sim.undoStack.length > 0 && !sim.locked;
      var canClear = count > 0 && !sim.locked;
      var canLock = count === 4 && passed && !isDeg && !sim.locked;

      var centerHtml;
      if (manualLockMode) {
        centerHtml =
          '<button type="button" class="center-lock-btn' + (canLock ? ' ready iq-gold-breath' : '') + '" data-act="manualLock">' +
            (canLock ? '<span class="ico ico-bell"></span>' : '') +
            '<span>' + (sim.locked ? '已点亮正方形' : '点亮正方形') + '</span>' +
          '</button>';
      } else {
        var statusTxt = sim.locked
          ? '冬夜礼盒已开启'
          : sim.tutorialStep === 'place_4_gap'
            ? '点缺口挂第4铃 · 自动开盒'
            : count < 4
              ? '挂满 4 铃 (' + count + '/4) · 达 90% 自动开盒'
              : isDeg
                ? '铃铛间距过小 · 再拉开一点'
                : score.toFixed(1) + '% · 拖调达 90% 自动开盒';
        centerHtml = '<div class="center-status-pill iq-tabular">' + statusTxt + '</div>';
      }

      var fineCls = sim.manualFineTune
        ? ' active-manual'
        : autoFine
          ? ' active-auto'
          : '';

      elActionBar.innerHTML =
        '<button type="button" class="tool-btn' + (canUndo ? '' : ' disabled') + '" data-act="undo">' +
          '<span class="ico ico-undo"></span><span class="tool-label">撤回</span>' +
        '</button>' +
        '<button type="button" class="tool-btn' + (canClear ? '' : ' disabled') + '" data-act="clear">' +
          '<span class="ico ico-clear"></span><span class="tool-label">清空</span>' +
        '</button>' +
        centerHtml +
        '<button type="button" class="tool-btn' + fineCls + '" data-act="fineTune">' +
          '<span class="ico ico-fine"></span><span class="tool-label">精调</span>' +
        '</button>';

      updateGapBubble();
      updateNotices();
    }

    function renderSettleModal() {
      cancelPreviewLoop();
      if (!settleOpen || !clearOutcome || !lockedSummary) {
        elSettle.style.display = 'none';
        elSettle.innerHTML = '';
        return;
      }

      var hasNext = level.id < LD.TOTAL_LEVELS;
      var nextMeta = hasNext ? LD.getLevelById(level.id + 1) : null;
      var showPreview = Boolean(clearOutcome.isFirstClear && hasNext && nextMeta);
      var displayName = CB.getWinterLevelDisplayName(level.id, level.name);

      elSettle.className = 'settle-overlay' + (showPreview ? ' with-preview' : '');
      elSettle.style.display = 'flex';

      var starsHtml = '';
      for (var i = 1; i <= 3; i++) {
        starsHtml +=
          '<span class="settle-star iq-star-' + i + (i <= lockedSummary.stars ? ' lit' : '') + '">★</span>';
      }

      var previewHtml = '';
      if (showPreview && nextMeta) {
        var nextName = CB.getWinterLevelDisplayName(nextMeta.id, nextMeta.name);
        previewHtml =
          '<div class="next-preview-box" data-act="nextLevel">' +
            '<canvas class="next-preview-canvas" data-el="previewCanvas"></canvas>' +
            '<div class="next-preview-header">' +
              '<span class="next-preview-tag iq-tabular">下一关 · 第 ' + formatLevelCode(nextMeta.id) + ' 关 · ' + nextName + '</span>' +
              '<span class="next-preview-go">前往挑战 →</span>' +
            '</div>' +
          '</div>';
      }

      var badgesHtml = '';
      if (clearOutcome.isNewSolution && clearOutcome.totalSolutions > 1) {
        badgesHtml +=
          '<span class="settle-badge mint">点亮第 ' +
            clearOutcome.discoveredCount + '/' + clearOutcome.totalSolutions + ' 处隐藏金方</span>';
      }
      if (clearOutcome.newlyUnlockedIds.length > 0) {
        badgesHtml +=
          '<span class="settle-badge gold iq-tabular">新解锁第 ' +
            clearOutcome.newlyUnlockedIds.join('、') + ' 关</span>';
      }

      var primaryCtaHtml = hasNext
        ? '<button type="button" class="btn-settle-primary" data-act="nextLevel">下一关</button>'
        : '<button type="button" class="btn-settle-primary" data-act="levels">全 30 关点亮 · 关卡选择</button>';

      elSettle.innerHTML =
        '<div class="settle-card iq-modal-in">' +
          '<div class="settle-top">' +
            '<div class="settle-stars-row">' +
              giftIconHtml() +
              starsHtml +
              '<span class="settle-award-title">' + lockedSummary.title + '</span>' +
            '</div>' +
            '<div class="settle-top-right">' +
              (clearOutcome.isNewBest ? '<span class="new-best-pill">NEW BEST</span>' : '') +
              '<button type="button" class="close-btn" data-act="closeSettle">×</button>' +
            '</div>' +
          '</div>' +
          '<div class="settle-remark">' + lockedSummary.remark + '</div>' +
          '<div class="settle-score-row">' +
            '<span class="settle-score iq-tabular">' + lockedSummary.score.toFixed(2) + '%</span>' +
            '<span class="settle-level-name iq-tabular">第 ' + formatLevelCode(level.id) + ' 关 · ' + displayName + '</span>' +
          '</div>' +
          previewHtml +
          '<div class="settle-metrics-bar iq-tabular">' +
            '<span>边差 ' + lockedSummary.sideDiffPct.toFixed(2) + '%</span>' +
            '<span class="settle-sep">|</span>' +
            '<span>角差 ' + lockedSummary.maxAngleDiffDeg.toFixed(2) + '°</span>' +
            '<span class="settle-sep">|</span>' +
            '<span style="color:' + (clearOutcome.isNewSolution && clearOutcome.totalSolutions > 1 ? '#34D399' : '#DCE8E0') + '">已发现解 ' + clearOutcome.discoveredCount + '/' + clearOutcome.totalSolutions + '</span>' +
          '</div>' +
          (badgesHtml ? '<div class="settle-badges">' + badgesHtml + '</div>' : '') +
          '<div class="settle-actions">' +
            primaryCtaHtml +
            '<div class="settle-actions-row">' +
              '<button type="button" class="btn-settle-secondary" data-act="levels">关卡选择</button>' +
              '<button type="button" class="btn-settle-mint" data-act="fineTuneLevel">微调本关</button>' +
            '</div>' +
          '</div>' +
        '</div>';

      if (showPreview && nextMeta) {
        var pvCanvas = elSettle.querySelector('[data-el="previewCanvas"]');
        if (pvCanvas) {
          var pvRect = pvCanvas.getBoundingClientRect();
          var pvW = Math.max(180, Math.round(pvRect.width));
          var pvH = Math.max(96, Math.round(pvRect.height));
          var pvDpr = Math.min(2, root.devicePixelRatio || 1);
          pvCanvas.width = Math.round(pvW * pvDpr);
          pvCanvas.height = Math.round(pvH * pvDpr);
          var pvCtx = pvCanvas.getContext('2d');
          var startAt = Date.now();
          var nextId = nextMeta.id;
          var tickPreview = function () {
            if (destroyed || !settleOpen) return;
            var res = RN.drawNextLevelCurvePreviewFrame(pvCtx, pvW, pvH, pvDpr, nextId, Date.now() - startAt);
            if (!res.finished) {
              previewRafId = requestAnimationFrame(tickPreview);
            } else {
              previewRafId = null;
            }
          };
          tickPreview();
        }
      }
    }

    function buildTutorialOverlay() {
      if (sim.tutorialStep === 'done' || sim.locked) return null;
      var fourthT = sim.anchorsS.length === 4 ? curve.sToT(sim.anchorsS[3]) : undefined;
      var prompt = CB.getTutorialPrompt(sim.tutorialStep, fourthT);
      if (!prompt) return null;
      return {
        targetPt: prompt.targetT !== null ? curve.pointAt(prompt.targetT) : null,
        dragArcFromT: prompt.dragArcFromT,
        dragArcToT: prompt.dragArcToT,
        isPresetThreeBell: sim.tutorialStep === 'place_4_gap' && sim.anchorsS.length === 3,
        crookedAnchorIndex: sim.tutorialStep === 'crooked_fix' ? sim.crookedAnchorIndex : null,
        guideStartAt: sim.guideStartAt,
        guideStopped: sim.guideStopped,
        guideWakeStartAt: sim.guideWakeStartAt,
        guideWakeUntil: sim.guideWakeUntil
      };
    }

    function renderFrame() {
      rafId = null;
      if (destroyed) return;
      var now = Date.now();
      if (sim.ghost && now - sim.ghost.startTime >= sim.ghost.durationMs) sim.ghost = null;
      if (sim.outwardRipple && now - sim.outwardRipple.startTime >= sim.outwardRipple.durationMs) {
        sim.outwardRipple = null;
      }

      var renderState = {
        cacheId: 'lv-' + level.id,
        curve: curve,
        anchorsS: sim.anchorsS,
        evaluation: sim.evaluation,
        drag: sim.drag,
        locked: sim.locked,
        lockStartTime: sim.lockStartTime,
        celebrationPlan: sim.celebrationPlan,
        celebrationSkipped: sim.celebrationSkipped,
        settleClearHeight: sim.settleClearHeight,
        angleSnapTimes: sim.angleSnapTimes,
        invalidTapFlashTime: sim.invalidTapFlashTime,
        outwardRipple: sim.outwardRipple,
        ghost: sim.ghost,
        tutorial: buildTutorialOverlay(),
        now: now
      };

      RN.drawGameStageFrame(ctx, stageW, stageH, dpr, renderState, staticCache);
      if (RN.needsNextGameFrame(renderState)) {
        rafId = requestAnimationFrame(renderFrame);
      }
    }

    function kickRender() {
      if (destroyed) return;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      renderFrame();
    }

    function openSettleNow(skipped) {
      if (settleTimer !== null) {
        clearTimeout(settleTimer);
        settleTimer = null;
      }
      if (!sim.locked || settleOpen || settleDismissed) return;
      if (skipped) sim.celebrationSkipped = true;
      var hasNext = level.id < LD.TOTAL_LEVELS;
      sim.settleClearHeight =
        clearOutcome && clearOutcome.isFirstClear && hasNext
          ? null
          : Math.max(176, Math.min(stageH * 0.62, stageH - 236));
      staticCache = { key: '', offscreen: null };
      settleOpen = true;
      updateHudAndBar();
      renderSettleModal();
      kickRender();
    }

    function triggerUnbox(evalRes) {
      if (sim.locked || evalRes.isDegenerate || !evalRes.passed) return;
      if (magnifierTimer !== null) {
        clearTimeout(magnifierTimer);
        magnifierTimer = null;
      }
      gesture = DL.createIdleDragSession();
      activeTouchId = null;

      var now = Date.now();
      var plan = CB.buildCelebrationPlan({
        curve: curve,
        currentAnchorsS: sim.anchorsS,
        evaluation: evalRes,
        candidates: level.solutions,
        hasContinuousFamily: level.hasContinuousFamily,
        allowRealtimeRefine: false,
        durationMs: CB.LANDING_CELEBRATION_DURATION_MS
      });

      sim.locked = true;
      sim.lockStartTime = now;
      sim.celebrationPlan = plan;
      sim.celebrationSkipped = false;
      sim.drag = null;
      sim.guideStopped = true;
      sim.guideWakeUntil = null;
      sim.crookedAnchorIndex = null;
      sim.tutorialStep = 'done';
      settleDismissed = false;
      ST.vibrateLight();

      var elapsedMs = Math.max(100, now - sim.levelStartAt);
      var outcome = ST.recordLevelClear(progress, level, evalRes, elapsedMs, now);
      progress = outcome.nextProgress;
      ST.saveProgress(progress);
      manualLockMode = ST.isLevelManualLock(progress, level.id);

      var earnedStars = evalRes.stars >= 3 ? 3 : evalRes.stars === 2 ? 2 : 1;
      var award = CB.getWinterStarAward(earnedStars);
      clearOutcome = outcome;
      lockedSummary = {
        score: evalRes.score,
        stars: earnedStars,
        title: award.title,
        remark: award.remark,
        sideDiffPct: evalRes.sideDiffPct,
        maxAngleDiffDeg: evalRes.maxAngleDiffDeg
      };

      updateHudAndBar();
      kickRender();

      if (settleTimer !== null) clearTimeout(settleTimer);
      settleTimer = setTimeout(function () {
        settleTimer = null;
        openSettleNow(false);
      }, plan.durationMs + CB.CELEBRATION_POST_HOLD_MS);
    }

    function recomputeEvaluation(triggerHaptic, allowAutoUnbox) {
      var now = Date.now();
      if (sim.anchorsS.length < 4) {
        sim.evaluation = null;
        sim.prevAnglesSnapped = [false, false, false, false];
        sim.angleSnapTimes = [0, 0, 0, 0];
        sim.tutorialStep = CB.syncTutorialStepOnEvaluation(sim.tutorialStep, sim.anchorsS.length, null);
        updateHudAndBar();
        return;
      }

      var vp = RN.computeCurveViewport(stageW, stageH, 28, sim.settleClearHeight);
      var minSideAbsolute = vp.scale > 0 ? 36 / vp.scale : 0;
      var pts = sim.anchorsS.map(function (s) { return curve.pointAtS(s); });
      var evalRes = MC.evaluateSquare(pts, curve.bbox.diag, { minSideAbsolute: minSideAbsolute });
      sim.evaluation = evalRes;

      var snappedAny = false;
      for (var i = 0; i < 4; i++) {
        var isSnappedNow = !evalRes.isDegenerate && evalRes.angleErrorsDeg[i] <= MC.RIGHT_ANGLE_SNAP_DEG;
        if (isSnappedNow && !sim.prevAnglesSnapped[i]) {
          sim.angleSnapTimes[i] = now;
          snappedAny = true;
        }
        sim.prevAnglesSnapped[i] = isSnappedNow;
      }
      if (snappedAny && triggerHaptic) ST.vibrateLight();

      if (!evalRes.isDegenerate && evalRes.score > sim.sessionBestScore) {
        sim.sessionBestScore = evalRes.score;
        sim.sessionBestQuad = {
          vertices: [
            { x: evalRes.sortedVertices[0].x, y: evalRes.sortedVertices[0].y },
            { x: evalRes.sortedVertices[1].x, y: evalRes.sortedVertices[1].y },
            { x: evalRes.sortedVertices[2].x, y: evalRes.sortedVertices[2].y },
            { x: evalRes.sortedVertices[3].x, y: evalRes.sortedVertices[3].y }
          ],
          score: evalRes.score
        };
      }

      if (level.id === 2 && sim.anchorsS.length === 4) {
        sim.level2HintDismissed = true;
        stallHint = '';
      }

      var prevTut = sim.tutorialStep;
      var nextTut = CB.syncTutorialStepOnEvaluation(prevTut, 4, evalRes);
      if (nextTut !== prevTut) {
        sim.tutorialStep = nextTut;
        if (prevTut === 'place_4_gap' && nextTut === 'crooked_fix') {
          sim.crookedAnchorIndex = 3;
          sim.guideStartAt = now;
          sim.guideStopped = false;
          sim.guideWakeStartAt = now;
          sim.guideWakeUntil = now + CB.GUIDE_WAKE_DURATION_MS;
        } else if (nextTut === 'done') {
          sim.crookedAnchorIndex = null;
          sim.guideStopped = true;
          sim.guideWakeUntil = null;
        }
      }

      updateHudAndBar();

      if (allowAutoUnbox && !manualLockMode && !sim.locked && !evalRes.isDegenerate && evalRes.passed) {
        triggerUnbox(evalRes);
      }
    }

    function pushUndo(snap) {
      sim.undoStack.push(snap.slice());
      if (sim.undoStack.length > 30) sim.undoStack.shift();
    }

    // ---------------- 手势绑定 ----------------

    function handlePointerStart(ev, isMouse) {
      if (isMouse && Date.now() - lastTouchEnd < 600) return;
      if (!isMouse) ev.preventDefault();

      if (sim.locked && !settleOpen && !settleDismissed) {
        openSettleNow(true);
        return;
      }
      if (sim.locked || settleOpen) return;
      if (!isMouse && activeTouchId !== null) return;

      var localPt = DL.extractCanvasLocalPoint(ev, elCanvas, null);
      if (!localPt) return;
      if (!isMouse && localPt.touchId !== null) activeTouchId = localPt.touchId;

      var vp = RN.computeCurveViewport(stageW, stageH, 28, sim.settleClearHeight);
      var fineTuneActive = sim.manualFineTune || Boolean(sim.evaluation && sim.evaluation.autoFineTune);
      var started = DL.beginAnchorPointer({
        anchorsS: sim.anchorsS,
        curve: curve,
        vp: vp,
        localPt: localPt,
        now: Date.now(),
        dragAllowed: true,
        fineTuneActive: fineTuneActive
      });

      gesture = started.session;
      sim.drag = started.dragVisual;

      if (started.hitAnchorIndex >= 0) {
        sim.guideStopped = true;
        sim.guideWakeUntil = null;
        updateGapBubble();
      }

      if (started.shouldArmMagnifier) {
        var hitIdx = started.hitAnchorIndex;
        if (magnifierTimer !== null) clearTimeout(magnifierTimer);
        magnifierTimer = setTimeout(function () {
          magnifierTimer = null;
          if (
            (gesture.mode === 'pending_anchor' || gesture.mode === 'dragging_anchor') &&
            gesture.anchorIndex === hitIdx &&
            sim.drag
          ) {
            var act = DL.activateAnchorMagnifier(gesture, sim.drag);
            gesture = act.session;
            sim.drag = act.dragVisual;
            kickRender();
          }
        }, DL.LANDING_MAGNIFIER_DELAY_MS);
      }

      if (started.hitAnchorIndex >= 0) kickRender();
    }

    function handlePointerMove(ev, isMouse) {
      if (sim.locked || settleOpen) return;
      if (isMouse && Date.now() - lastTouchEnd < 600) return;
      if (gesture.mode === 'idle') return;
      if (!isMouse) ev.preventDefault();
      if (isMouse && typeof ev.buttons === 'number' && ev.buttons === 0) {
        handlePointerEnd(ev, true);
        return;
      }

      var localPt = DL.extractCanvasLocalPoint(ev, elCanvas, isMouse ? null : activeTouchId);
      if (!localPt) return;

      var vp = RN.computeCurveViewport(stageW, stageH, 28, sim.settleClearHeight);
      var moved = DL.moveAnchorPointer({
        session: gesture,
        anchorsS: sim.anchorsS,
        dragVisual: sim.drag,
        curve: curve,
        vp: vp,
        localPt: localPt,
        now: Date.now(),
        dragAllowed: true,
        manualFineTune: sim.manualFineTune,
        autoFineTune: Boolean(sim.evaluation && sim.evaluation.autoFineTune)
      });

      gesture = moved.session;
      if (moved.anchorMoved) {
        sim.anchorsS = moved.nextAnchorsS;
        sim.drag = moved.dragVisual;
        recomputeEvaluation(true, true);
        kickRender();
      } else if (moved.dragVisual) {
        sim.drag = moved.dragVisual;
        kickRender();
      }
    }

    function handlePointerEnd(ev, isMouse) {
      if (!isMouse) {
        if (activeTouchId !== null && ev.touches && ev.touches.length > 0) {
          for (var i = 0; i < ev.touches.length; i++) {
            if (ev.touches[i].identifier === activeTouchId) return;
          }
        }
        lastTouchEnd = Date.now();
      } else if (Date.now() - lastTouchEnd < 600) {
        return;
      }

      if (magnifierTimer !== null) {
        clearTimeout(magnifierTimer);
        magnifierTimer = null;
      }
      if (gesture.mode === 'idle') return;

      var releasedId = activeTouchId;
      activeTouchId = null;
      var prevG = gesture;
      gesture = DL.createIdleDragSession();
      sim.drag = null;

      if (sim.locked || settleOpen) {
        kickRender();
        return;
      }

      var now = Date.now();
      var vp = RN.computeCurveViewport(stageW, stageH, 28, sim.settleClearHeight);
      var endPt = DL.extractCanvasLocalPoint(ev, elCanvas, isMouse ? null : releasedId);
      var cancelAllowed = sim.tutorialStep !== 'crooked_fix';

      var res = DL.endAnchorPointer({
        session: prevG,
        anchorsS: sim.anchorsS,
        curve: curve,
        vp: vp,
        endPt: endPt,
        now: now,
        cancelAllowed: cancelAllowed
      });

      if (res.kind === 'cancel_blocked') {
        showFlash('按住绯红圈金铃沿花环拖向左下角即可调正');
      } else if (res.kind === 'removed_anchor') {
        if (res.undoSnapshot) pushUndo(res.undoSnapshot);
        sim.anchorsS = res.nextAnchorsS;
        sim.guideStopped = true;
        ST.vibrateLight();
        recomputeEvaluation(false, false);
      } else if (res.kind === 'moved_anchor') {
        if (res.undoSnapshot) pushUndo(res.undoSnapshot);
        recomputeEvaluation(false, true);
      } else if (res.kind === 'full_four_flash') {
        sim.invalidTapFlashTime = now;
        showFlash('已挂满 4 枚金铃铛 · 按住任一铃铛可单独拖动，轻点可摘下');
      } else if (res.kind === 'missed_curve') {
        if (sim.tutorialStep === 'place_4_gap' && sim.anchorsS.length === 3) {
          sim.guideStopped = false;
          sim.guideWakeStartAt = now;
          sim.guideWakeUntil = now + CB.GUIDE_WAKE_DURATION_MS;
          updateGapBubble();
          showFlash('轻点左下缺口挂第 4 铃');
        }
      } else if (res.kind === 'placed_anchor') {
        if (res.undoSnapshot) pushUndo(res.undoSnapshot);
        sim.anchorsS = res.nextAnchorsS;
        var placedS = res.nextAnchorsS[res.nextAnchorsS.length - 1];
        sim.outwardRipple = {
          curvePt: curve.pointAtS(placedS),
          startTime: now,
          durationMs: CB.OUTWARD_RIPPLE_DURATION_MS,
          tone: 'place'
        };
        sim.guideStopped = true;
        ST.vibrateLight();
        recomputeEvaluation(true, true);
      }
      kickRender();
    }

    function handleFineTuneThisLevel() {
      progress = ST.enableLevelManualLock(progress, level.id);
      ST.saveProgress(progress);
      manualLockMode = true;
      if (settleTimer !== null) { clearTimeout(settleTimer); settleTimer = null; }
      cancelPreviewLoop();
      sim.locked = false;
      sim.lockStartTime = null;
      sim.celebrationPlan = null;
      sim.celebrationSkipped = false;
      sim.settleClearHeight = null;
      sim.guideStopped = true;
      sim.crookedAnchorIndex = null;
      staticCache = { key: '', offscreen: null };
      settleOpen = false;
      settleDismissed = false;
      ST.vibrateLight();
      renderSettleModal();
      recomputeEvaluation(false, false);
      showFlash('已切至手动点亮：拖调满意后点「点亮正方形」');
      kickRender();
    }

    function onClickDelegate(ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
      if (!btn) return;
      var act = btn.getAttribute('data-act');
      if (act === 'levels') {
        navigate('#/levels');
      } else if (act === 'science') {
        lastNonScienceHash = '#/play/' + level.id;
        navigate('#/science');
      } else if (act === 'skip') {
        openSettleNow(true);
      } else if (act === 'closeSettle') {
        cancelPreviewLoop();
        sim.settleClearHeight = null;
        staticCache = { key: '', offscreen: null };
        settleOpen = false;
        settleDismissed = true;
        renderSettleModal();
        updateHudAndBar();
        kickRender();
      } else if (act === 'reopenSettle') {
        settleDismissed = false;
        openSettleNow(false);
      } else if (act === 'fineTuneLevel') {
        handleFineTuneThisLevel();
      } else if (act === 'nextLevel') {
        if (level.id < LD.TOTAL_LEVELS) navigate('#/play/' + (level.id + 1));
      } else if (act === 'undo') {
        if (sim.locked || sim.undoStack.length === 0) return;
        sim.anchorsS = sim.undoStack.pop();
        ST.vibrateLight();
        recomputeEvaluation(false, false);
        kickRender();
      } else if (act === 'clear') {
        if (sim.locked || sim.anchorsS.length === 0) return;
        pushUndo(sim.anchorsS);
        if (sim.sessionBestQuad && sim.sessionBestQuad.score >= 40) {
          sim.ghost = {
            vertices: sim.sessionBestQuad.vertices,
            score: sim.sessionBestQuad.score,
            startTime: Date.now(),
            durationMs: 3000
          };
        }
        sim.anchorsS = [];
        sim.tutorialStep = 'done';
        sim.guideStopped = true;
        sim.crookedAnchorIndex = null;
        ST.vibrateLight();
        recomputeEvaluation(false, false);
        kickRender();
      } else if (act === 'fineTune') {
        if (sim.locked) return;
        sim.manualFineTune = !sim.manualFineTune;
        ST.vibrateLight();
        showFlash(sim.manualFineTune ? '精调锁已开启 · 0.35× 慢速微调' : '已切换自动精调模式');
        updateHudAndBar();
      } else if (act === 'manualLock') {
        if (sim.locked) return;
        if (sim.anchorsS.length < 4 || !sim.evaluation || !sim.evaluation.passed || sim.evaluation.isDegenerate) {
          showFlash(ST.getManualLockFeedback(sim.anchorsS.length, sim.evaluation));
          return;
        }
        triggerUnbox(sim.evaluation);
      }
    }

    stallInterval = setInterval(function () {
      if (destroyed || sim.locked) return;
      var hint = CB.resolveStallHint({
        levelId: level.id,
        tutorialStep: sim.tutorialStep,
        cleared: sim.locked,
        elapsedMs: Math.max(0, Date.now() - sim.levelStartAt),
        anchorCount: sim.anchorsS.length,
        level2HintDismissed: sim.level2HintDismissed,
        sessionBestScore: sim.sessionBestScore,
        levelHintIdea: level.hintIdea
      });
      if (hint !== stallHint) {
        stallHint = hint;
        updateNotices();
      }
    }, 1000);

    var onTouchStart = function (e) { handlePointerStart(e, false); };
    var onTouchMove = function (e) { handlePointerMove(e, false); };
    var onTouchEnd = function (e) { handlePointerEnd(e, false); };
    var onMouseDown = function (e) { handlePointerStart(e, true); };
    var onMouseMove = function (e) { handlePointerMove(e, true); };
    var onMouseUp = function (e) { handlePointerEnd(e, true); };
    var onResize = function () {
      syncCanvasSize();
      kickRender();
    };

    elCanvas.addEventListener('touchstart', onTouchStart, { passive: false });
    elCanvas.addEventListener('touchmove', onTouchMove, { passive: false });
    elCanvas.addEventListener('touchend', onTouchEnd, { passive: false });
    elCanvas.addEventListener('touchcancel', onTouchEnd, { passive: false });
    elCanvas.addEventListener('mousedown', onMouseDown);
    root.addEventListener('mousemove', onMouseMove);
    root.addEventListener('mouseup', onMouseUp);
    container.addEventListener('click', onClickDelegate);
    root.addEventListener('resize', onResize);

    syncCanvasSize();
    updateHudAndBar();
    kickRender();

    return function unmount() {
      destroyed = true;
      clearTimers();
      elCanvas.removeEventListener('touchstart', onTouchStart);
      elCanvas.removeEventListener('touchmove', onTouchMove);
      elCanvas.removeEventListener('touchend', onTouchEnd);
      elCanvas.removeEventListener('touchcancel', onTouchEnd);
      elCanvas.removeEventListener('mousedown', onMouseDown);
      root.removeEventListener('mousemove', onMouseMove);
      root.removeEventListener('mouseup', onMouseUp);
      container.removeEventListener('click', onClickDelegate);
      root.removeEventListener('resize', onResize);
    };
  }

  // ====================================================================
  // 视图 4：冬夜寻方物语（内接正方形百年猜想科普四卡）
  // ====================================================================

  var SCIENCE_CARDS = [
    {
      index: '01',
      tag: '1911 · 雪夜启程',
      title: '每圈冬夜花环上，都藏着正方形吗？',
      body: '1911 年德国数学家 Otto Toeplitz 提出：任意画一圈连续不打结的闭合花环（Jordan 闭曲线），上面是否总能找到 4 个点恰好围成正方形？这一猜想不依赖任何对称性。',
      visualKind: 'canvas',
      caption: '任意简单闭曲线（Jordan 曲线）与冬夜金铃内接正方形示意'
    },
    {
      index: '02',
      tag: '1913 — 至今 · 百年星路',
      title: '百余年雪夜攻坚，一般情形至今未解',
      body: '1913 年 Emch 证得凸闭曲线成立，1929 年 Schnirelmann 攻克光滑曲线；1977 年 Vaughan 借助莫比乌斯带证得任意闭曲线必含内接矩形；2020 年 Greene 与 Lobb 证明光滑曲线存在任意长宽比内接矩形。一般连续闭曲线的正方形情形至今仍是著名未解难题。',
      visualKind: 'timeline',
      caption: '托普利茨内接正方形问题的百年里程碑'
    },
    {
      index: '03',
      tag: '几何秘钥 · 对角星弦',
      title: '点亮金方 = 找两条等长垂直、共中点的弦',
      body: '与其盲目试挂四枚铃铛，不如借助对角线思考：正方形的两条对角线必然等长、互相垂直且中点重合。花环内的金色虚线正是星弦，调平四边时就在用直觉解出这组几何约束。',
      visualKind: 'canvas',
      caption: '两条等长星弦于 M 点 90° 平分相交，四枚铃铛即点亮正方形'
    },
    {
      index: '04',
      tag: '轮到你了 · 寻方启程',
      title: '在 30 关奇想花环中，亲手点亮金色正方形',
      body: '数学家仍在追寻一般连续闭曲线的终极证明。现在轮到你在 30 关形态各异的冬夜花环中，凭借几何直觉挂铃点亮每一处隐藏的金色正方形与冬日礼盒。',
      visualKind: 'canvas',
      caption: '30 关冬夜花环 · 挂 4 枚金铃点亮金色正方形'
    }
  ];

  var TIMELINE_MILESTONES = [
    { year: '1911', author: 'Otto Toeplitz', result: '提出内接正方形猜想：任意简单闭曲线是否都含内接正方形', solved: true },
    { year: '1913', author: 'Arnold Emch', result: '证明所有凸闭曲线必含内接正方形', solved: true },
    { year: '1929', author: 'Lev Schnirelmann', result: '证明足够光滑的闭曲线必存在内接正方形', solved: true },
    { year: '1977', author: 'Herbert Vaughan', result: '巧用莫比乌斯带证明任意连续闭曲线必含内接矩形', solved: true },
    { year: '2020', author: 'Greene & Lobb', result: '证明光滑闭曲线上存在任意长宽比的内接矩形', solved: true },
    { year: '至今', author: '一般连续曲线', result: '任意不自交连续闭曲线的正方形情形仍未彻底解决', solved: false }
  ];

  function mountScienceView(container) {
    appEl.className = 'app-shell';
    var cardIdx = 0;
    var rafId = null;
    var elapsedMs = 0;
    var lastTs = null;
    var swipeStartX = null;
    var alive = true;

    function stopAnim() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTs = null;
    }

    function render() {
      stopAnim();
      var card = SCIENCE_CARDS[cardIdx];
      var nextLevelId = ST.getNextPlayableLevelId(progress);

      var tabsHtml = '';
      for (var t = 0; t < SCIENCE_CARDS.length; t++) {
        tabsHtml +=
          '<button type="button" class="science-tab iq-tabular' + (t === cardIdx ? ' active' : '') + '" data-tab="' + t + '">' +
            SCIENCE_CARDS[t].index +
          '</button>';
      }

      var visualHtml = '';
      if (card.visualKind === 'canvas') {
        visualHtml =
          '<div class="science-canvas-box">' +
            '<canvas class="science-canvas" data-el="sciCanvas"></canvas>' +
          '</div>';
      } else {
        var itemsHtml = '';
        for (var m = 0; m < TIMELINE_MILESTONES.length; m++) {
          var ms = TIMELINE_MILESTONES[m];
          itemsHtml +=
            '<div class="timeline-item">' +
              '<div class="timeline-rail">' +
                '<span class="timeline-dot' + (ms.solved ? '' : ' open') + '"></span>' +
                (m < TIMELINE_MILESTONES.length - 1 ? '<span class="timeline-line"></span>' : '') +
              '</div>' +
              '<div class="timeline-content">' +
                '<div class="timeline-head">' +
                  '<span class="timeline-year iq-tabular' + (ms.solved ? '' : ' open') + '">' + ms.year + '</span>' +
                  '<span class="timeline-author">' + ms.author + '</span>' +
                '</div>' +
                '<div class="timeline-desc">' + ms.result + '</div>' +
              '</div>' +
            '</div>';
        }
        visualHtml = '<div class="timeline-box">' + itemsHtml + '</div>';
      }

      var nextBtnHtml =
        cardIdx < SCIENCE_CARDS.length - 1
          ? '<button type="button" class="btn-settle-secondary" style="border-color:rgba(251,191,36,0.72);color:#FEF08A;background-color:rgba(185,28,52,0.3)" data-act="nextCard">下一张 ›</button>'
          : '<button type="button" class="btn-settle-primary" data-act="goPlay">开始寻方</button>';

      container.innerHTML =
        '<div class="view-scroll" data-el="sciWrap">' +
          '<div class="top-bar">' +
            '<button type="button" class="pill-nav" data-act="back">‹ 返回</button>' +
            '<span class="hud-level-code">冬夜寻方物语</span>' +
            '<span class="levels-meta iq-tabular">' + (cardIdx + 1) + ' / ' + SCIENCE_CARDS.length + '</span>' +
          '</div>' +
          '<div class="science-intro">' +
            elderIconHtml(true) +
            '<div>' +
              '<div class="science-intro-title">雪夜里的百年猜想</div>' +
              '<div class="science-intro-sub">Toeplitz 内接正方形问题 · 1911 — 至今</div>' +
            '</div>' +
          '</div>' +
          '<div class="science-tabs">' + tabsHtml + '</div>' +
          '<div class="science-card">' +
            '<div class="science-tag">' + card.tag + '</div>' +
            '<div class="science-card-title">' + card.title + '</div>' +
            visualHtml +
            '<div class="science-caption">' + card.caption + '</div>' +
            '<div class="science-body">' + card.body + '</div>' +
            '<div class="science-pager">' +
              '<button type="button" class="btn-settle-secondary" data-act="prevCard">上一张</button>' +
              nextBtnHtml +
            '</div>' +
          '</div>' +
          '<div class="science-footer-cta">' +
            '<button type="button" class="btn-gold" data-act="goPlay">继续冬夜寻方 · 挑战第 ' + nextLevelId + ' 关</button>' +
          '</div>' +
        '</div>';

      if (card.visualKind === 'canvas') {
        var scCanvas = container.querySelector('[data-el="sciCanvas"]');
        if (scCanvas) {
          var rect = scCanvas.getBoundingClientRect();
          var w = Math.max(200, Math.round(rect.width));
          var h = Math.max(150, Math.round(rect.height));
          var dpr = Math.min(2, root.devicePixelRatio || 1);
          scCanvas.width = Math.round(w * dpr);
          scCanvas.height = Math.round(h * dpr);
          var scCtx = scCanvas.getContext('2d');
          var activeIdx = cardIdx;

          var tick = function (ts) {
            if (!alive) return;
            if (lastTs !== null) {
              elapsedMs += Math.min(50, Math.max(0, ts - lastTs));
            }
            lastTs = ts;
            RN.drawScienceDiagramFrame(scCtx, w, h, dpr, activeIdx, elapsedMs);
            rafId = requestAnimationFrame(tick);
          };
          RN.drawScienceDiagramFrame(scCtx, w, h, dpr, activeIdx, elapsedMs);
          rafId = requestAnimationFrame(tick);
        }
      }
    }

    function onClick(ev) {
      var tabBtn = ev.target && ev.target.closest ? ev.target.closest('[data-tab]') : null;
      if (tabBtn) {
        var idx = Number(tabBtn.getAttribute('data-tab'));
        if (idx >= 0 && idx < SCIENCE_CARDS.length && idx !== cardIdx) {
          cardIdx = idx;
          render();
        }
        return;
      }
      var actBtn = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
      if (!actBtn) return;
      var act = actBtn.getAttribute('data-act');
      if (act === 'back') {
        navigate(lastNonScienceHash || '#/');
      } else if (act === 'prevCard') {
        cardIdx = (cardIdx + SCIENCE_CARDS.length - 1) % SCIENCE_CARDS.length;
        render();
      } else if (act === 'nextCard') {
        cardIdx = (cardIdx + 1) % SCIENCE_CARDS.length;
        render();
      } else if (act === 'goPlay') {
        navigate('#/play/' + ST.getNextPlayableLevelId(progress));
      }
    }

    function onTouchStart(ev) {
      if (ev.touches && ev.touches[0]) {
        swipeStartX = ev.touches[0].clientX;
      }
    }

    function onTouchEnd(ev) {
      if (swipeStartX === null) return;
      var startX = swipeStartX;
      swipeStartX = null;
      var t = ev.changedTouches && ev.changedTouches[0];
      if (!t) return;
      var dx = t.clientX - startX;
      if (dx <= -48 && cardIdx < SCIENCE_CARDS.length - 1) {
        cardIdx += 1;
        render();
      } else if (dx >= 48 && cardIdx > 0) {
        cardIdx -= 1;
        render();
      }
    }

    container.addEventListener('click', onClick);
    container.addEventListener('touchstart', onTouchStart, { passive: true });
    container.addEventListener('touchend', onTouchEnd, { passive: true });
    render();

    return function unmount() {
      alive = false;
      stopAnim();
      container.removeEventListener('click', onClick);
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchend', onTouchEnd);
    };
  }

  // ====================================================================
  // 路由分发与启动
  // ====================================================================

  function renderCurrentRoute() {
    if (!appEl) return;
    if (typeof currentUnmount === 'function') {
      currentUnmount();
      currentUnmount = null;
    }
    progress = ST.loadProgress();
    var route = parseRoute();

    if (route.view === 'levels') {
      currentUnmount = mountLevelsView(appEl);
    } else if (route.view === 'play') {
      currentUnmount = mountGameView(appEl, route.levelId);
    } else if (route.view === 'science') {
      currentUnmount = mountScienceView(appEl);
    } else if (route.view === 'draw' && hasExtraMode()) {
      appEl.className = 'app-shell one-screen';
      currentUnmount = GS.Freehand.mount(appEl, {
        navigate: navigate
      });
    } else {
      currentUnmount = mountHomeView(appEl);
    }
  }

  function bootstrap() {
    appEl = document.getElementById('app');
    if (!appEl) return;
    syncViewportHeight();
    root.addEventListener('resize', syncViewportHeight);
    root.addEventListener('orientationchange', syncViewportHeight);
    root.addEventListener('hashchange', renderCurrentRoute);
    renderCurrentRoute();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bootstrap);
    } else {
      bootstrap();
    }
  }
})(typeof window !== 'undefined' ? window : global);
