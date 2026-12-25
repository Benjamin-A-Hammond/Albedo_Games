// 小红书版专用：自绘轨迹模式（纯本地闭合曲线绘制 + 自交检测重画提示 + 本地正方形判定与礼盒动画）
// 严格不上传、不生成分享码、不提供文本输入、无昵称头像设置。构建 B站版时本文件不打包也不加载。
(function (root) {
  'use strict';
  var GS = (root.GiftSquare = root.GiftSquare || {});
  var MC = GS.MathCore;
  var CB = GS.Celebration;
  var RN = GS.Renderer;
  var DL = GS.DragLogic;
  var ST = GS.Storage;

  var ENTRY_LABEL = '自绘轨迹';
  var ENTRY_SUB = '手绘不打结的闭合花环 · 本地寻方判定';

  function scoreToBarPct(score) {
    if (score <= 0) return 0;
    if (score <= 80) return (score / 80) * 30;
    if (score <= 90) return 30 + ((score - 80) / 10) * 22;
    if (score <= 95) return 52 + ((score - 90) / 5) * 22;
    if (score <= 98.5) return 74 + ((score - 95) / 3.5) * 16;
    return Math.min(100, 90 + ((score - 98.5) / 1.5) * 10);
  }

  /** 将手绘折线等弧长重采样为闭合控制点并轻度拉普拉斯平滑 */
  function buildClosedSpecFromStroke(rawPoints) {
    if (!rawPoints || rawPoints.length < 10) return null;

    var minX = Infinity;
    var maxX = -Infinity;
    var minY = Infinity;
    var maxY = -Infinity;
    for (var i = 0; i < rawPoints.length; i++) {
      var p = rawPoints[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    if (maxX - minX < 42 || maxY - minY < 42) return null;

    // 闭环：若末尾离起点较远，直接用线段平滑连回起点参与等弧长重采样
    var closed = rawPoints.slice();
    var first = closed[0];
    var last = closed[closed.length - 1];
    if (Math.hypot(last.x - first.x, last.y - first.y) > 2) {
      closed.push({ x: first.x, y: first.y });
    }

    var cum = [0];
    var total = 0;
    for (var j = 1; j < closed.length; j++) {
      total += Math.hypot(closed[j].x - closed[j - 1].x, closed[j].y - closed[j - 1].y);
      cum.push(total);
    }
    if (total < 140) return null;

    var count = 28;
    var sampled = [];
    var seg = 0;
    for (var k = 0; k < count; k++) {
      var target = (k / count) * total;
      while (seg < cum.length - 2 && cum[seg + 1] < target) {
        seg++;
      }
      var segLen = cum[seg + 1] - cum[seg];
      var frac = segLen > 1e-6 ? (target - cum[seg]) / segLen : 0;
      sampled.push([
        closed[seg].x + (closed[seg + 1].x - closed[seg].x) * frac,
        closed[seg].y + (closed[seg + 1].y - closed[seg].y) * frac
      ]);
    }

    // 2 轮周期拉普拉斯轻平滑，滤除手指微抖同时保留形状特征
    var pts = sampled;
    for (var pass = 0; pass < 2; pass++) {
      var nextPts = [];
      for (var m = 0; m < pts.length; m++) {
        var prev = pts[(m - 1 + pts.length) % pts.length];
        var curr = pts[m];
        var next = pts[(m + 1) % pts.length];
        nextPts.push([
          prev[0] * 0.22 + curr[0] * 0.56 + next[0] * 0.22,
          prev[1] * 0.22 + curr[1] * 0.56 + next[1] * 0.22
        ]);
      }
      pts = nextPts;
    }

    var rawSpec = {
      kind: 'catmull-rom',
      points: pts,
      tension: 0.5
    };
    return MC.normalizeCurveSpec(rawSpec, 10, 90, 512);
  }

  function mount(containerEl, helpers) {
    var TICK_90 = scoreToBarPct(90.0);
    var TICK_95 = scoreToBarPct(95.0);
    var TICK_985 = scoreToBarPct(98.5);

    containerEl.innerHTML =
      '<div class="game-shell">' +
        '<div class="hud-top">' +
          '<div class="top-bar">' +
            '<button type="button" class="pill-nav" data-act="back">‹ 首页</button>' +
            '<div class="hud-level-meta">' +
              '<span class="hud-level-code">自绘轨迹</span>' +
              '<span class="hud-damp-tag" data-el="damp" style="display:none">0.35×</span>' +
            '</div>' +
            '<button type="button" class="pill-nav" data-act="redraw" data-el="redrawTop" style="display:none">重画</button>' +
            '<button type="button" class="icon-circle" data-act="science" data-el="sciBtn"><span class="ico ico-help">?</span></button>' +
          '</div>' +
          '<div class="hud-metrics-row">' +
            '<div class="hud-score-wrap">' +
              '<span class="hud-score iq-tabular" data-el="score">一笔画花环</span>' +
              '<span class="hud-stars-live" data-el="stars"></span>' +
            '</div>' +
            '<span class="hud-detail iq-tabular" data-el="detail">仅本地绘制与判定</span>' +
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
          '<div class="notice-layer" data-el="noticeLayer"></div>' +
          '<button type="button" class="skip-pill" data-act="skip" data-el="skipBtn" style="display:none">轻点跳过动画</button>' +
          '<div class="dismissed-bar" data-el="dismissedBar" style="display:none">' +
            '<button type="button" class="mini-btn pine" data-act="reopenSettle">查看结算</button>' +
            '<div class="dismissed-bar-right">' +
              '<button type="button" class="mini-btn mint" data-act="fineTuneCurve">微调本环</button>' +
              '<button type="button" class="mini-btn gold" data-act="resetDraw">重画新环</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="action-bar" data-el="actionBar"></div>' +
        '<div class="settle-overlay" data-el="settleOverlay" style="display:none"></div>' +
      '</div>';

    var elCanvas = containerEl.querySelector('[data-el="canvas"]');
    var elStageWrap = containerEl.querySelector('[data-el="stageWrap"]');
    var elScore = containerEl.querySelector('[data-el="score"]');
    var elStars = containerEl.querySelector('[data-el="stars"]');
    var elDetail = containerEl.querySelector('[data-el="detail"]');
    var elDamp = containerEl.querySelector('[data-el="damp"]');
    var elBarFill = containerEl.querySelector('[data-el="barFill"]');
    var elTick90 = containerEl.querySelector('[data-el="tick90"]');
    var elTick95 = containerEl.querySelector('[data-el="tick95"]');
    var elTick985 = containerEl.querySelector('[data-el="tick985"]');
    var elNotice = containerEl.querySelector('[data-el="noticeLayer"]');
    var elSkipBtn = containerEl.querySelector('[data-el="skipBtn"]');
    var elDismissedBar = containerEl.querySelector('[data-el="dismissedBar"]');
    var elActionBar = containerEl.querySelector('[data-el="actionBar"]');
    var elSettle = containerEl.querySelector('[data-el="settleOverlay"]');
    var elRedrawTop = containerEl.querySelector('[data-el="redrawTop"]');
    var elSciBtn = containerEl.querySelector('[data-el="sciBtn"]');

    var ctx = elCanvas.getContext('2d');
    var dpr = Math.min(2, root.devicePixelRatio || 1);
    var stageW = 320;
    var stageH = 400;
    var destroyed = false;
    var rafId = null;
    var magnifierTimer = null;
    var settleTimer = null;
    var flashTimer = null;
    var activeTouchId = null;
    var lastTouchEnd = 0;

    // 视图状态：'draw' | 'self_intersect' | 'play'
    var phase = 'draw';
    var isDrawing = false;
    var rawStroke = [];
    var invalidCurve = null;
    var invalidCrossings = [];
    var drawnCurve = null;
    var curveSeq = 1;
    var staticCache = { key: '', offscreen: null };

    var sim = {
      anchorsS: [],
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
      manualFineTune: false,
      manualLockMode: false,
      sessionBestQuad: null,
      undoStack: []
    };
    var gesture = DL.createIdleDragSession();
    var flashMsg = '';
    var flashTone = 'normal';
    var settleOpen = false;
    var settleDismissed = false;
    var lastSummary = null;

    function clearTimers() {
      if (magnifierTimer !== null) {
        clearTimeout(magnifierTimer);
        magnifierTimer = null;
      }
      if (settleTimer !== null) {
        clearTimeout(settleTimer);
        settleTimer = null;
      }
      if (flashTimer !== null) {
        clearTimeout(flashTimer);
        flashTimer = null;
      }
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function showFlash(msg, warn) {
      flashMsg = msg;
      flashTone = warn ? 'warn' : 'normal';
      updateNotices();
      if (flashTimer !== null) clearTimeout(flashTimer);
      if (!msg) return;
      flashTimer = setTimeout(function () {
        flashTimer = null;
        flashMsg = '';
        updateNotices();
      }, 2400);
    }

    function syncCanvasSize() {
      var rect = elStageWrap.getBoundingClientRect();
      stageW = Math.max(120, Math.round(rect.width));
      stageH = Math.max(160, Math.round(rect.height));
      dpr = Math.min(2, root.devicePixelRatio || 1);
      elCanvas.width = Math.round(stageW * dpr);
      elCanvas.height = Math.round(stageH * dpr);
      staticCache = { key: '', offscreen: null };
    }

    function updateNotices() {
      var html = '';
      if (phase === 'draw') {
        html +=
          '<div class="tutorial-banner iq-notice-in">' +
            '<div class="tutorial-main">一笔画出<span class="tutorial-highlight">不打结</span>的闭合花环</div>' +
            '<div class="tutorial-sub">松手后自动闭合并进入寻方判定，无自交即可挂 4 枚金铃</div>' +
          '</div>';
      } else if (phase === 'self_intersect') {
        html +=
          '<div class="tutorial-banner warn iq-notice-in">' +
            '<div class="tutorial-main">曲线存在自交，请重画不打结的闭合花环</div>' +
            '<div class="tutorial-sub">红圈标出了线条交叉处，轻触画布或点下方「重画」重新绘制</div>' +
          '</div>';
      }
      if (flashMsg && !sim.locked) {
        html +=
          '<div class="pill-notice iq-notice-in' + (flashTone === 'warn' ? ' warn' : '') + '">' +
            flashMsg +
          '</div>';
      }
      elNotice.innerHTML = html;
    }

    function updateHudAndBar() {
      elRedrawTop.style.display = phase === 'play' ? 'inline-flex' : 'none';
      elSciBtn.style.display = phase === 'play' ? 'none' : 'inline-flex';
      elSkipBtn.style.display = phase === 'play' && sim.locked && !settleOpen && !settleDismissed ? 'block' : 'none';
      elDismissedBar.style.display = phase === 'play' && sim.locked && settleDismissed && lastSummary ? 'flex' : 'none';

      if (phase !== 'play') {
        elDamp.style.display = 'none';
        elScore.textContent = phase === 'self_intersect' ? '曲线自交' : '自由绘环';
        elScore.style.color = phase === 'self_intersect' ? '#FF5A5F' : '#FFFBF2';
        elStars.textContent = '';
        elDetail.textContent =
          phase === 'self_intersect' ? '请重画不交叉的闭合曲线' : '一笔勾勒任意简单闭曲线';
        elDetail.className = 'hud-detail' + (phase === 'self_intersect' ? ' warn' : '');
        elBarFill.style.width = '0%';
        elTick90.style.color = 'rgba(154, 181, 166, 0.74)';
        elTick95.style.color = 'rgba(154, 181, 166, 0.74)';
        elTick985.style.color = 'rgba(251, 191, 36, 0.72)';

        elActionBar.innerHTML =
          '<button type="button" class="center-lock-btn' + (phase === 'self_intersect' ? ' ready' : '') + '" data-act="resetDraw">' +
            (phase === 'self_intersect' ? '重画闭合花环' : '在上方画布按住拖动，一笔画闭合花环') +
          '</button>';
        return;
      }

      var ev = sim.evaluation;
      var count = sim.anchorsS.length;
      var isDeg = Boolean(ev && ev.isDegenerate);
      var score = ev && !isDeg ? ev.score : 0;
      var stars = ev && !isDeg ? ev.stars : 0;
      var passed = Boolean(ev && !isDeg && ev.passed);
      var autoFine = Boolean(ev && !isDeg && ev.autoFineTune);
      var fineEngaged = (sim.manualFineTune || autoFine) && !sim.locked;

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
      if (count < 4) {
        elScore.textContent = count + '/4 铃';
      } else if (isDeg) {
        elScore.textContent = '间距过小';
      } else {
        elScore.textContent = score.toFixed(2) + '%';
      }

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
              : 'linear-gradient(90deg, #38BDF8 0%, #9AB5A6 100%)';

      elTick90.style.color = stars >= 1 ? '#34D399' : 'rgba(154, 181, 166, 0.72)';
      elTick95.style.color = stars >= 2 ? '#34D399' : 'rgba(154, 181, 166, 0.72)';
      elTick985.style.color = stars >= 3 ? '#FEF08A' : 'rgba(251, 191, 36, 0.72)';

      var canUndo = sim.undoStack.length > 0 && !sim.locked;
      var canClear = count > 0 && !sim.locked;
      var canLock = count === 4 && passed && !isDeg && !sim.locked;

      var centerHtml;
      if (sim.manualLockMode) {
        centerHtml =
          '<button type="button" class="center-lock-btn' + (canLock ? ' ready iq-gold-breath' : '') + '" data-act="manualLock">' +
            (canLock ? '<span class="ico ico-bell"></span>' : '') +
            '<span>' + (sim.locked ? '已点亮正方形' : '点亮正方形') + '</span>' +
          '</button>';
      } else {
        var statusTxt = sim.locked
          ? '冬夜礼盒已开启'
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
    }

    function renderSettleModal() {
      if (!settleOpen || !lastSummary) {
        elSettle.style.display = 'none';
        elSettle.innerHTML = '';
        return;
      }
      var s = lastSummary;
      var starsHtml = '';
      for (var i = 1; i <= 3; i++) {
        starsHtml +=
          '<span class="settle-star iq-star-' + i + (i <= s.stars ? ' lit' : '') + '">★</span>';
      }
      elSettle.style.display = 'flex';
      elSettle.innerHTML =
        '<div class="settle-card iq-modal-in">' +
          '<div class="settle-top">' +
            '<div class="settle-stars-row">' +
              '<span class="ico ico-gift"><span class="g-bow-l"></span><span class="g-bow-r"></span><span class="g-lid"></span><span class="g-box"></span><span class="g-rh"></span><span class="g-rv"></span></span>' +
              starsHtml +
              '<span class="settle-award-title">' + s.title + '</span>' +
            '</div>' +
            '<button type="button" class="close-btn" data-act="closeSettle">×</button>' +
          '</div>' +
          '<div class="settle-remark">' + s.remark + '</div>' +
          '<div class="settle-score-row">' +
            '<span class="settle-score iq-tabular">' + s.score.toFixed(2) + '%</span>' +
            '<span class="settle-level-name">自绘闭合花环 · 本地判定</span>' +
          '</div>' +
          '<div class="settle-metrics-bar iq-tabular">' +
            '<span>边差 ' + s.sideDiffPct.toFixed(2) + '%</span>' +
            '<span class="settle-sep">|</span>' +
            '<span>角差 ' + s.maxAngleDiffDeg.toFixed(2) + '°</span>' +
            '<span class="settle-sep">|</span>' +
            '<span>Procrustes 拟合</span>' +
          '</div>' +
          '<div class="settle-actions">' +
            '<button type="button" class="btn-settle-primary" data-act="resetDraw">重画新花环</button>' +
            '<div class="settle-actions-row">' +
              '<button type="button" class="btn-settle-mint" data-act="fineTuneCurve">微调本环</button>' +
              '<button type="button" class="btn-settle-secondary" data-act="goLevels">返回选关</button>' +
            '</div>' +
          '</div>' +
        '</div>';
    }

    function drawDrawPhaseFrame() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var vp = RN.computeCurveViewport(stageW, stageH, 28, null);
      RN.drawBackdropAndGrid(ctx, stageW, stageH, vp);

      if (phase === 'self_intersect' && invalidCurve) {
        RN.drawClosedCurveStroke(ctx, invalidCurve, vp, 2.2, 0.55);
        ctx.save();
        for (var k = 0; k < invalidCrossings.length && k < 6; k++) {
          var cp = RN.curveToCanvas(vp, invalidCrossings[k].point);
          ctx.fillStyle = 'rgba(255, 90, 95, 0.28)';
          ctx.beginPath();
          ctx.arc(cp.x, cp.y, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FF5A5F';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(cp.x, cp.y, 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(cp.x - 4, cp.y - 4);
          ctx.lineTo(cp.x + 4, cp.y + 4);
          ctx.moveTo(cp.x + 4, cp.y - 4);
          ctx.lineTo(cp.x - 4, cp.y + 4);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (rawStroke.length >= 2) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(26, 138, 90, 0.40)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(rawStroke[0].x, rawStroke[0].y);
        for (var i = 1; i < rawStroke.length; i++) {
          ctx.lineTo(rawStroke[i].x, rawStroke[i].y);
        }
        ctx.stroke();

        ctx.strokeStyle = '#FFFDF7';
        ctx.lineWidth = 2.8;
        ctx.stroke();

        // 起点金点与终点接近提示
        var startPt = rawStroke[0];
        var endPt = rawStroke[rawStroke.length - 1];
        var nearClose = rawStroke.length > 10 && Math.hypot(endPt.x - startPt.x, endPt.y - startPt.y) < 34;

        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = nearClose ? 'rgba(52, 211, 153, 0.85)' : 'rgba(254, 240, 138, 0.42)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(endPt.x, endPt.y);
        ctx.lineTo(startPt.x, startPt.y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = nearClose ? '#34D399' : '#FBBF24';
        ctx.beginPath();
        ctx.arc(startPt.x, startPt.y, nearClose ? 7.5 : 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFBEB';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      } else if (phase === 'draw') {
        // 中央淡虚线参考环，引导画幅大小
        var cx = stageW * 0.5;
        var cy = stageH * 0.5;
        var r = Math.min(stageW, stageH) * 0.30;
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.22)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    function renderFrame() {
      rafId = null;
      if (destroyed) return;
      if (phase !== 'play' || !drawnCurve) {
        drawDrawPhaseFrame();
        return;
      }

      var now = Date.now();
      if (sim.ghost && now - sim.ghost.startTime >= sim.ghost.durationMs) {
        sim.ghost = null;
      }
      if (sim.outwardRipple && now - sim.outwardRipple.startTime >= sim.outwardRipple.durationMs) {
        sim.outwardRipple = null;
      }

      var renderState = {
        cacheId: 'freehand-' + curveSeq,
        curve: drawnCurve,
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
        tutorial: null,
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
      sim.settleClearHeight = Math.max(168, Math.min(stageH * 0.58, stageH - 224));
      staticCache = { key: '', offscreen: null };
      settleOpen = true;
      updateHudAndBar();
      renderSettleModal();
      kickRender();
    }

    function triggerUnbox(evalRes) {
      if (sim.locked || evalRes.isDegenerate || !evalRes.passed || !drawnCurve) return;
      if (magnifierTimer !== null) {
        clearTimeout(magnifierTimer);
        magnifierTimer = null;
      }
      gesture = DL.createIdleDragSession();
      activeTouchId = null;

      var now = Date.now();
      var plan = CB.buildCelebrationPlan({
        curve: drawnCurve,
        currentAnchorsS: sim.anchorsS,
        evaluation: evalRes,
        candidates: [],
        hasContinuousFamily: false,
        allowRealtimeRefine: true,
        durationMs: CB.LANDING_CELEBRATION_DURATION_MS
      });

      sim.locked = true;
      sim.lockStartTime = now;
      sim.celebrationPlan = plan;
      sim.celebrationSkipped = false;
      sim.drag = null;
      settleDismissed = false;
      ST.vibrateLight();

      var earnedStars = evalRes.stars >= 3 ? 3 : evalRes.stars === 2 ? 2 : 1;
      var award = CB.getWinterStarAward(earnedStars);
      lastSummary = {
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

    function recomputeEval(triggerHaptic, allowAutoUnbox) {
      if (!drawnCurve) return;
      var now = Date.now();
      if (sim.anchorsS.length < 4) {
        sim.evaluation = null;
        sim.prevAnglesSnapped = [false, false, false, false];
        sim.angleSnapTimes = [0, 0, 0, 0];
        updateHudAndBar();
        return;
      }

      var vp = RN.computeCurveViewport(stageW, stageH, 28, sim.settleClearHeight);
      var minSideAbsolute = vp.scale > 0 ? 36 / vp.scale : 0;
      var pts = sim.anchorsS.map(function (s) { return drawnCurve.pointAtS(s); });
      var evalRes = MC.evaluateSquare(pts, drawnCurve.bbox.diag, { minSideAbsolute: minSideAbsolute });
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

      if (!evalRes.isDegenerate && (!sim.sessionBestQuad || evalRes.score > sim.sessionBestQuad.score)) {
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

      updateHudAndBar();
      if (allowAutoUnbox && !sim.manualLockMode && !sim.locked && !evalRes.isDegenerate && evalRes.passed) {
        triggerUnbox(evalRes);
      }
    }

    function resetToDraw() {
      clearTimers();
      phase = 'draw';
      isDrawing = false;
      rawStroke = [];
      invalidCurve = null;
      invalidCrossings = [];
      drawnCurve = null;
      settleOpen = false;
      settleDismissed = false;
      lastSummary = null;
      sim.anchorsS = [];
      sim.evaluation = null;
      sim.drag = null;
      sim.locked = false;
      sim.lockStartTime = null;
      sim.celebrationPlan = null;
      sim.celebrationSkipped = false;
      sim.settleClearHeight = null;
      sim.manualFineTune = false;
      sim.manualLockMode = false;
      sim.sessionBestQuad = null;
      sim.undoStack = [];
      gesture = DL.createIdleDragSession();
      flashMsg = '';
      renderSettleModal();
      updateNotices();
      updateHudAndBar();
      kickRender();
    }

    function finishStroke() {
      isDrawing = false;
      var spec = buildClosedSpecFromStroke(rawStroke);
      if (!spec) {
        rawStroke = [];
        showFlash('花环太小啦，请画大一点的一笔闭合曲线', true);
        kickRender();
        return;
      }

      var curve = MC.createClosedCurve(spec, 512);
      var check = MC.checkCurveSelfIntersection(curve, 320, 0.03);
      if (check.hasSelfIntersection) {
        phase = 'self_intersect';
        invalidCurve = curve;
        invalidCrossings = check.intersections;
        rawStroke = [];
        ST.vibrateLight();
        updateNotices();
        updateHudAndBar();
        kickRender();
        return;
      }

      // 合法简单闭曲线 -> 进入游玩寻方阶段
      phase = 'play';
      drawnCurve = curve;
      curveSeq += 1;
      invalidCurve = null;
      invalidCrossings = [];
      rawStroke = [];
      staticCache = { key: '', offscreen: null };
      sim.anchorsS = [];
      sim.evaluation = null;
      sim.locked = false;
      sim.manualLockMode = false;
      sim.undoStack = [];
      sim.sessionBestQuad = null;
      ST.vibrateLight();
      updateNotices();
      updateHudAndBar();
      showFlash('花环已生成！挂 4 枚金铃寻找内接正方形', false);
      kickRender();
    }

    function pushUndo(snap) {
      sim.undoStack.push(snap.slice());
      if (sim.undoStack.length > 30) sim.undoStack.shift();
    }

    // ---------------- 画布交互监听 ----------------

    function onPointerStart(ev, isMouse) {
      if (isMouse && Date.now() - lastTouchEnd < 600) return;
      if (!isMouse) ev.preventDefault();

      if (phase === 'draw' || phase === 'self_intersect') {
        var ptD = DL.extractCanvasLocalPoint(ev, elCanvas, null);
        if (!ptD) return;
        if (!isMouse && ptD.touchId !== null) activeTouchId = ptD.touchId;
        phase = 'draw';
        invalidCurve = null;
        invalidCrossings = [];
        isDrawing = true;
        rawStroke = [{ x: ptD.x, y: ptD.y }];
        flashMsg = '';
        updateNotices();
        updateHudAndBar();
        kickRender();
        return;
      }

      if (sim.locked && !settleOpen) {
        openSettleNow(true);
        return;
      }
      if (sim.locked || settleOpen || !drawnCurve) return;
      if (!isMouse && activeTouchId !== null) return;

      var localPt = DL.extractCanvasLocalPoint(ev, elCanvas, null);
      if (!localPt) return;
      if (!isMouse && localPt.touchId !== null) activeTouchId = localPt.touchId;

      var vp = RN.computeCurveViewport(stageW, stageH, 28, sim.settleClearHeight);
      var fineActive = sim.manualFineTune || Boolean(sim.evaluation && sim.evaluation.autoFineTune);
      var started = DL.beginAnchorPointer({
        anchorsS: sim.anchorsS,
        curve: drawnCurve,
        vp: vp,
        localPt: localPt,
        now: Date.now(),
        dragAllowed: true,
        fineTuneActive: fineActive
      });

      gesture = started.session;
      sim.drag = started.dragVisual;

      if (started.shouldArmMagnifier) {
        var hitIdx = started.hitAnchorIndex;
        if (magnifierTimer !== null) clearTimeout(magnifierTimer);
        magnifierTimer = setTimeout(function () {
          magnifierTimer = null;
          if ((gesture.mode === 'pending_anchor' || gesture.mode === 'dragging_anchor') && gesture.anchorIndex === hitIdx && sim.drag) {
            var act = DL.activateAnchorMagnifier(gesture, sim.drag);
            gesture = act.session;
            sim.drag = act.dragVisual;
            kickRender();
          }
        }, DL.LANDING_MAGNIFIER_DELAY_MS);
      }

      if (started.hitAnchorIndex >= 0) kickRender();
    }

    function onPointerMove(ev, isMouse) {
      if (isMouse && Date.now() - lastTouchEnd < 600) return;
      if (!isMouse) ev.preventDefault();

      if (phase === 'draw' && isDrawing) {
        var ptD = DL.extractCanvasLocalPoint(ev, elCanvas, isMouse ? null : activeTouchId);
        if (!ptD) return;
        var prev = rawStroke[rawStroke.length - 1];
        if (!prev || Math.hypot(ptD.x - prev.x, ptD.y - prev.y) >= 4) {
          rawStroke.push({ x: ptD.x, y: ptD.y });
          kickRender();
        }
        return;
      }

      if (phase !== 'play' || sim.locked || settleOpen || !drawnCurve) return;
      if (gesture.mode === 'idle') return;
      if (isMouse && typeof ev.buttons === 'number' && ev.buttons === 0) {
        onPointerEnd(ev, true);
        return;
      }

      var localPt = DL.extractCanvasLocalPoint(ev, elCanvas, isMouse ? null : activeTouchId);
      if (!localPt) return;

      var vp = RN.computeCurveViewport(stageW, stageH, 28, sim.settleClearHeight);
      var moved = DL.moveAnchorPointer({
        session: gesture,
        anchorsS: sim.anchorsS,
        dragVisual: sim.drag,
        curve: drawnCurve,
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
        recomputeEval(true, true);
        kickRender();
      } else if (moved.dragVisual) {
        sim.drag = moved.dragVisual;
        kickRender();
      }
    }

    function onPointerEnd(ev, isMouse) {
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

      var releasedId = activeTouchId;
      activeTouchId = null;

      if (phase === 'draw' && isDrawing) {
        finishStroke();
        return;
      }

      if (magnifierTimer !== null) {
        clearTimeout(magnifierTimer);
        magnifierTimer = null;
      }
      if (gesture.mode === 'idle') return;
      var prevG = gesture;
      gesture = DL.createIdleDragSession();
      sim.drag = null;
      if (sim.locked || settleOpen || !drawnCurve) {
        kickRender();
        return;
      }

      var now = Date.now();
      var vp = RN.computeCurveViewport(stageW, stageH, 28, sim.settleClearHeight);
      var endPt = DL.extractCanvasLocalPoint(ev, elCanvas, isMouse ? null : releasedId);
      var res = DL.endAnchorPointer({
        session: prevG,
        anchorsS: sim.anchorsS,
        curve: drawnCurve,
        vp: vp,
        endPt: endPt,
        now: now,
        cancelAllowed: true
      });

      if (res.kind === 'removed_anchor') {
        if (res.undoSnapshot) pushUndo(res.undoSnapshot);
        sim.anchorsS = res.nextAnchorsS;
        ST.vibrateLight();
        recomputeEval(false, false);
      } else if (res.kind === 'moved_anchor') {
        if (res.undoSnapshot) pushUndo(res.undoSnapshot);
        recomputeEval(false, true);
      } else if (res.kind === 'full_four_flash') {
        sim.invalidTapFlashTime = now;
        showFlash('已挂满 4 枚金铃 · 按住任一铃铛沿线拖动，轻点可摘下', false);
      } else if (res.kind === 'placed_anchor') {
        if (res.undoSnapshot) pushUndo(res.undoSnapshot);
        sim.anchorsS = res.nextAnchorsS;
        var placedS = res.nextAnchorsS[res.nextAnchorsS.length - 1];
        sim.outwardRipple = {
          curvePt: drawnCurve.pointAtS(placedS),
          startTime: now,
          durationMs: CB.OUTWARD_RIPPLE_DURATION_MS,
          tone: 'place'
        };
        ST.vibrateLight();
        recomputeEval(true, true);
      }
      kickRender();
    }

    function onClickDelegate(ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
      if (!btn) return;
      var act = btn.getAttribute('data-act');
      if (act === 'back') {
        helpers.navigate('#/');
      } else if (act === 'goLevels') {
        helpers.navigate('#/levels');
      } else if (act === 'science') {
        helpers.navigate('#/science');
      } else if (act === 'redraw' || act === 'resetDraw') {
        resetToDraw();
      } else if (act === 'skip') {
        openSettleNow(true);
      } else if (act === 'closeSettle') {
        settleOpen = false;
        settleDismissed = true;
        sim.settleClearHeight = null;
        staticCache = { key: '', offscreen: null };
        renderSettleModal();
        updateHudAndBar();
        kickRender();
      } else if (act === 'reopenSettle') {
        settleDismissed = false;
        openSettleNow(false);
      } else if (act === 'fineTuneCurve') {
        sim.manualLockMode = true;
        sim.locked = false;
        sim.lockStartTime = null;
        sim.celebrationPlan = null;
        sim.celebrationSkipped = false;
        sim.settleClearHeight = null;
        staticCache = { key: '', offscreen: null };
        settleOpen = false;
        settleDismissed = false;
        renderSettleModal();
        recomputeEval(false, false);
        showFlash('已切至手动点亮：调正后点「点亮正方形」', false);
        kickRender();
      } else if (act === 'undo') {
        if (sim.locked || sim.undoStack.length === 0) return;
        sim.anchorsS = sim.undoStack.pop();
        ST.vibrateLight();
        recomputeEval(false, false);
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
        ST.vibrateLight();
        recomputeEval(false, false);
        kickRender();
      } else if (act === 'fineTune') {
        if (sim.locked) return;
        sim.manualFineTune = !sim.manualFineTune;
        ST.vibrateLight();
        showFlash(sim.manualFineTune ? '精调锁已开启 · 0.35× 慢速微调' : '已切换自动精调模式', false);
        updateHudAndBar();
      } else if (act === 'manualLock') {
        if (sim.locked) return;
        if (sim.anchorsS.length < 4 || !sim.evaluation || !sim.evaluation.passed || sim.evaluation.isDegenerate) {
          showFlash(ST.getManualLockFeedback(sim.anchorsS.length, sim.evaluation), true);
          return;
        }
        triggerUnbox(sim.evaluation);
      }
    }

    var onTouchStart = function (e) { onPointerStart(e, false); };
    var onTouchMove = function (e) { onPointerMove(e, false); };
    var onTouchEnd = function (e) { onPointerEnd(e, false); };
    var onMouseDown = function (e) { onPointerStart(e, true); };
    var onMouseMove = function (e) { onPointerMove(e, true); };
    var onMouseUp = function (e) { onPointerEnd(e, true); };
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
    containerEl.addEventListener('click', onClickDelegate);
    root.addEventListener('resize', onResize);

    syncCanvasSize();
    updateNotices();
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
      containerEl.removeEventListener('click', onClickDelegate);
      root.removeEventListener('resize', onResize);
    };
  }

  GS.Freehand = {
    ENTRY_LABEL: ENTRY_LABEL,
    ENTRY_SUB: ENTRY_SUB,
    buildClosedSpecFromStroke: buildClosedSpecFromStroke,
    mount: mount
  };
})(typeof window !== 'undefined' ? window : global);
