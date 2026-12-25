// 《冬日奇想·曲中寻方》Canvas 2D 雪夜花环渲染引擎（原生 ES2017，Chrome 61 兼容，无框架依赖）
(function (root) {
  'use strict';
  var GS = (root.GiftSquare = root.GiftSquare || {});
  var MC = GS.MathCore;
  var LD = GS.LevelsData;
  var CB = GS.Celebration;

  var TWO_PI = Math.PI * 2;
  var COLOR_BG_EDGE = '#081A14';
  var COLOR_BG_CENTER = '#113628';
  var COLOR_WINE_GLOW_1 = 'rgba(168, 28, 52, 0.28)';
  var COLOR_WINE_GLOW_2 = 'rgba(136, 22, 42, 0.22)';
  var COLOR_GRID_DOT = 'rgba(255, 250, 240, 0.055)';
  var COLOR_GRID_AXIS = 'rgba(253, 230, 168, 0.036)';
  var COLOR_WREATH_HALO = 'rgba(26, 138, 90, 0.28)';
  var COLOR_WREATH_NEEDLE = 'rgba(46, 164, 110, 0.56)';
  var COLOR_CURVE_HALO = 'rgba(255, 248, 224, 0.24)';
  var COLOR_CURVE_CORE = '#FFFDF7';
  var COLOR_LONG_RGB = [255, 90, 95];
  var COLOR_SHORT_RGB = [56, 189, 248];
  var COLOR_BALANCED_RGB = [52, 211, 153];
  var COLOR_GOLD_DEEP = '#F59E0B';
  var COLOR_GOLD_DARK = '#FBBF24';
  var COLOR_GOLD_LIGHT = '#FEF08A';
  var COLOR_GOLD_SNOW = '#FFFBEB';
  var COLOR_CRIMSON = '#DC2646';

  var STATIC_SNOW_FLAKES = [
    { u: 0.08, v: 0.14, r: 5.0, alpha: 0.22, rot: 0.2 },
    { u: 0.16, v: 0.36, r: 3.4, alpha: 0.16, rot: 0.6 },
    { u: 0.10, v: 0.78, r: 4.4, alpha: 0.20, rot: 1.1 },
    { u: 0.25, v: 0.90, r: 3.0, alpha: 0.15, rot: 0.4 },
    { u: 0.86, v: 0.13, r: 5.2, alpha: 0.24, rot: 0.8 },
    { u: 0.92, v: 0.45, r: 3.8, alpha: 0.18, rot: 0.3 },
    { u: 0.88, v: 0.82, r: 4.8, alpha: 0.22, rot: 1.3 },
    { u: 0.68, v: 0.08, r: 3.2, alpha: 0.16, rot: 0.5 },
    { u: 0.36, v: 0.09, r: 2.8, alpha: 0.14, rot: 0.9 },
    { u: 0.73, v: 0.91, r: 3.6, alpha: 0.18, rot: 0.1 }
  ];

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(t) {
    var c = clamp(t, 0, 1);
    return c * c * (3 - 2 * c);
  }

  function easeOutCubic(t) {
    var c = clamp(t, 0, 1);
    var inv = 1 - c;
    return 1 - inv * inv * inv;
  }

  function lerpRgbCss(a, b, t, alphaOpt) {
    var alpha = alphaOpt !== undefined ? alphaOpt : 1;
    var k = clamp(t, 0, 1);
    var r = Math.round(lerp(a[0], b[0], k));
    var g = Math.round(lerp(a[1], b[1], k));
    var bl = Math.round(lerp(a[2], b[2], k));
    return alpha >= 0.999
      ? 'rgb(' + r + ',' + g + ',' + bl + ')'
      : 'rgba(' + r + ',' + g + ',' + bl + ',' + alpha.toFixed(3) + ')';
  }

  function addRoundedRectPath(ctx, x, y, w, h, radius) {
    var r = Math.min(radius, w * 0.5, h * 0.5);
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function computeCurveViewport(width, height, minPaddingOpt, settleClearHeightOpt) {
    var minPadding = typeof minPaddingOpt === 'number' ? minPaddingOpt : 28;
    var settleClearHeight =
      settleClearHeightOpt !== undefined && settleClearHeightOpt !== null
        ? settleClearHeightOpt
        : null;
    if (settleClearHeight !== null && settleClearHeight > 40) {
      var clearH = Math.min(height, settleClearHeight);
      var padX = Math.max(20, width * 0.06);
      var padY = Math.max(12, Math.min(20, clearH * 0.08));
      var availW1 = Math.max(40, width - padX * 2);
      var availH1 = Math.max(40, clearH - padY * 2);
      var scale1 = Math.min(availW1, availH1) / 88;
      return {
        width: width,
        height: height,
        scale: scale1,
        offsetX: width * 0.5 - 50 * scale1,
        offsetY: clearH * 0.5 - 50 * scale1,
        padding: padY
      };
    }
    var pad = Math.max(minPadding, Math.min(width, height) * 0.075);
    var availW = Math.max(40, width - pad * 2);
    var availH = Math.max(40, height - pad * 2);
    var scale = Math.min(availW, availH) / 88;
    return {
      width: width,
      height: height,
      scale: scale,
      offsetX: width * 0.5 - 50 * scale,
      offsetY: height * 0.5 - 50 * scale,
      padding: pad
    };
  }

  function curveToCanvas(vp, pt) {
    return {
      x: vp.offsetX + pt.x * vp.scale,
      y: vp.offsetY + pt.y * vp.scale
    };
  }

  function canvasToCurve(vp, px, py) {
    return {
      x: (px - vp.offsetX) / vp.scale,
      y: (py - vp.offsetY) / vp.scale
    };
  }

  function createOffscreenCanvas(w, h) {
    if (typeof document === 'undefined') return null;
    try {
      var c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    } catch (e) {
      return null;
    }
  }

  function drawSnowflakeCrystal(ctx, x, y, radius, alpha, rotationOpt) {
    var rotation = rotationOpt || 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.strokeStyle = 'rgba(255, 250, 240, ' + clamp(alpha, 0, 1).toFixed(3) + ')';
    ctx.lineWidth = radius >= 4 ? 1.05 : 0.85;
    ctx.lineCap = 'round';
    for (var i = 0; i < 3; i++) {
      var a = (i * Math.PI) / 3;
      var cx = Math.cos(a) * radius;
      var cy = Math.sin(a) * radius;
      ctx.beginPath();
      ctx.moveTo(-cx, -cy);
      ctx.lineTo(cx, cy);
      ctx.stroke();

      if (radius >= 4.4) {
        var bx = Math.cos(a) * (radius * 0.62);
        var by = Math.sin(a) * (radius * 0.62);
        var tx = -Math.sin(a) * (radius * 0.22);
        var ty = Math.cos(a) * (radius * 0.22);
        ctx.beginPath();
        ctx.moveTo(bx + tx, by + ty);
        ctx.lineTo(bx + Math.cos(a) * (radius * 0.2), by + Math.sin(a) * (radius * 0.2));
        ctx.lineTo(bx - tx, by - ty);
        ctx.moveTo(-bx + tx, -by + ty);
        ctx.lineTo(-bx - Math.cos(a) * (radius * 0.2), -by - Math.sin(a) * (radius * 0.2));
        ctx.lineTo(-bx - tx, -by - ty);
        ctx.stroke();
      }
    }
    if (radius >= 3.6) {
      ctx.fillStyle = 'rgba(254, 240, 138, ' + clamp(alpha * 0.72, 0, 1).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, 1.1, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCornerPineSprig(ctx, x, y, angle, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    ctx.strokeStyle = 'rgba(34, 139, 92, 0.56)';
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(26, 5);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(52, 184, 122, 0.44)';
    ctx.lineWidth = 1.15;
    for (var i = 1; i <= 5; i++) {
      var bx = i * 4.6;
      var by = i * 0.9;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx - 3.6, by - 6.0);
      ctx.moveTo(bx, by);
      ctx.lineTo(bx - 1.6, by + 6.4);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(225, 29, 72, 0.82)';
    ctx.beginPath();
    ctx.arc(5.5, 1.5, 2.5, 0, TWO_PI);
    ctx.arc(9.5, 4.0, 2.2, 0, TWO_PI);
    ctx.arc(4.8, 5.4, 2.1, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 251, 242, 0.75)';
    ctx.beginPath();
    ctx.arc(4.8, 0.9, 0.75, 0, TWO_PI);
    ctx.arc(8.9, 3.4, 0.65, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawBackdropAndGrid(ctx, width, height, vp) {
    var cx = width * 0.5;
    var cy = height * 0.5;
    var r = Math.max(width, height) * 0.74;
    var grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    grad.addColorStop(0, COLOR_BG_CENTER);
    grad.addColorStop(0.64, '#0B241B');
    grad.addColorStop(1, COLOR_BG_EDGE);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    var wine1 = ctx.createRadialGradient(
      width * 0.88,
      height * 0.1,
      2,
      width * 0.88,
      height * 0.1,
      Math.max(width, height) * 0.54
    );
    wine1.addColorStop(0, COLOR_WINE_GLOW_1);
    wine1.addColorStop(1, 'rgba(168, 28, 52, 0)');
    ctx.fillStyle = wine1;
    ctx.fillRect(0, 0, width, height);

    var wine2 = ctx.createRadialGradient(
      width * 0.12,
      height * 0.9,
      2,
      width * 0.12,
      height * 0.9,
      Math.max(width, height) * 0.5
    );
    wine2.addColorStop(0, COLOR_WINE_GLOW_2);
    wine2.addColorStop(1, 'rgba(136, 22, 42, 0)');
    ctx.fillStyle = wine2;
    ctx.fillRect(0, 0, width, height);

    var centerPt = curveToCanvas(vp, { x: 50, y: 50 });
    ctx.save();
    ctx.strokeStyle = COLOR_GRID_AXIS;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(centerPt.y) + 0.5);
    ctx.lineTo(width, Math.round(centerPt.y) + 0.5);
    ctx.moveTo(Math.round(centerPt.x) + 0.5, 0);
    ctx.lineTo(Math.round(centerPt.x) + 0.5, height);
    ctx.stroke();

    var step = 22;
    var startX = ((centerPt.x % step) + step) % step;
    var startY = ((centerPt.y % step) + step) % step;
    ctx.fillStyle = COLOR_GRID_DOT;
    for (var y = startY; y < height; y += step) {
      for (var x = startX; x < width; x += step) {
        ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5);
      }
    }

    for (var i = 0; i < STATIC_SNOW_FLAKES.length; i++) {
      var sf = STATIC_SNOW_FLAKES[i];
      drawSnowflakeCrystal(ctx, sf.u * width, sf.v * height, sf.r, sf.alpha, sf.rot);
    }

    var spScale = Math.min(1, Math.max(0.7, Math.min(width, height) / 320));
    drawCornerPineSprig(ctx, 4, 8, 0.34, spScale);
    drawCornerPineSprig(ctx, width - 4, 8, Math.PI - 0.34, spScale);
    ctx.restore();
  }

  function drawClosedCurveStroke(ctx, curve, vp, coreWidthOpt, alphaOpt) {
    var coreWidth = typeof coreWidthOpt === 'number' ? coreWidthOpt : 2.5;
    var alpha = typeof alphaOpt === 'number' ? alphaOpt : 1;
    var lut = curve.lut;
    var size = lut.size;
    var x = lut.x;
    var y = lut.y;
    var stride = size >= 512 ? 2 : 1;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    for (var i = 0; i < size; i += stride) {
      var px = vp.offsetX + x[i] * vp.scale;
      var py = vp.offsetY + y[i] * vp.scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    ctx.strokeStyle = COLOR_WREATH_HALO;
    ctx.lineWidth = coreWidth + 7.6;
    ctx.stroke();

    var needleCount = 56;
    ctx.strokeStyle = COLOR_WREATH_NEEDLE;
    ctx.lineWidth = 1.15;
    for (var k = 0; k < needleCount; k++) {
      var idx = Math.floor((k / needleCount) * size) % size;
      var nxt = (idx + 3) % size;
      var nx0 = vp.offsetX + x[idx] * vp.scale;
      var ny0 = vp.offsetY + y[idx] * vp.scale;
      var tx = x[nxt] - x[idx];
      var ty = y[nxt] - y[idx];
      var tLen = Math.hypot(tx, ty) || 1;
      var ux = tx / tLen;
      var uy = ty / tLen;
      var nx = -uy;
      var ny = ux;
      var side = k % 2 === 0 ? 1 : -1;
      var len = 4.2;
      ctx.beginPath();
      ctx.moveTo(nx0, ny0);
      ctx.lineTo(
        nx0 + (nx * side * 0.84 - ux * 0.52) * len,
        ny0 + (ny * side * 0.84 - uy * 0.52) * len
      );
      ctx.stroke();
    }

    ctx.beginPath();
    for (var m = 0; m < size; m += stride) {
      var mx = vp.offsetX + x[m] * vp.scale;
      var my = vp.offsetY + y[m] * vp.scale;
      if (m === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    }
    ctx.closePath();

    ctx.strokeStyle = COLOR_CURVE_HALO;
    ctx.lineWidth = coreWidth + 2.4;
    ctx.stroke();

    ctx.strokeStyle = COLOR_CURVE_CORE;
    ctx.lineWidth = coreWidth;
    ctx.stroke();

    var bulbColors = ['#FDE68A', '#FB7185', '#6EE7B7', '#E0F2FE'];
    var bulbCount = 24;
    for (var b = 0; b < bulbCount; b++) {
      var bIdx = Math.floor(((b + 0.5) / bulbCount) * size) % size;
      var bNxt = (bIdx + 2) % size;
      var bpx = vp.offsetX + x[bIdx] * vp.scale;
      var bpy = vp.offsetY + y[bIdx] * vp.scale;
      var btx = x[bNxt] - x[bIdx];
      var bty = y[bNxt] - y[bIdx];
      var btLen = Math.hypot(btx, bty) || 1;
      var bnx = -bty / btLen;
      var bny = btx / btLen;
      var bSide = (b % 2 === 0 ? 1 : -1) * 3.8;
      var bx = bpx + bnx * bSide;
      var by = bpy + bny * bSide;
      var col = bulbColors[b % bulbColors.length];

      ctx.fillStyle = col;
      ctx.globalAlpha = alpha * 0.24;
      ctx.beginPath();
      ctx.arc(bx, by, 3.6, 0, TWO_PI);
      ctx.fill();

      ctx.globalAlpha = alpha * 0.78;
      ctx.beginPath();
      ctx.arc(bx, by, 1.65, 0, TWO_PI);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function renderStaticLayer(ctx, width, height, dpr, vp, cacheId, curve, cache) {
    var cacheKey =
      'w:' + cacheId + ':' + Math.round(width) + ':' + Math.round(height) + ':' +
      dpr.toFixed(2) + ':' + vp.scale.toFixed(3) + ':' + vp.offsetY.toFixed(1);
    if (cache.key !== cacheKey) {
      cache.key = cacheKey;
      cache.offscreen = null;
      var backingW = Math.max(1, Math.round(width * dpr));
      var backingH = Math.max(1, Math.round(height * dpr));
      var off = createOffscreenCanvas(backingW, backingH);
      if (off) {
        var offCtx = off.getContext('2d');
        if (offCtx) {
          offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          drawBackdropAndGrid(offCtx, width, height, vp);
          drawClosedCurveStroke(offCtx, curve, vp, 2.5, 1);
          cache.offscreen = off;
        }
      }
    }

    if (cache.offscreen) {
      try {
        ctx.drawImage(cache.offscreen, 0, 0, width, height);
        return;
      } catch (e) {
        cache.offscreen = null;
      }
    }

    drawBackdropAndGrid(ctx, width, height, vp);
    drawClosedCurveStroke(ctx, curve, vp, 2.5, 1);
  }

  function resolveEdgeStroke(ctx, p1, p2, dev, evaluation, locked) {
    if (evaluation.isDegenerate) {
      return 'rgba(154, 181, 166, 0.44)';
    }
    if (locked || evaluation.stars === 3) {
      var grad = ctx.createLinearGradient(p1.x, p1.y, p2.x, p2.y);
      grad.addColorStop(0, COLOR_GOLD_DEEP);
      grad.addColorStop(0.32, COLOR_GOLD_LIGHT);
      grad.addColorStop(0.5, COLOR_GOLD_SNOW);
      grad.addColorStop(0.68, COLOR_GOLD_LIGHT);
      grad.addColorStop(1, COLOR_GOLD_DEEP);
      return grad;
    }
    var absDev = Math.abs(dev);
    if (absDev <= MC.EDGE_BALANCED_RATIO) {
      if (evaluation.stars === 2) {
        var goldBlend = clamp(
          (evaluation.score - MC.STAR_2_MIN_SCORE) / Math.max(0.5, MC.STAR_3_MIN_SCORE - MC.STAR_2_MIN_SCORE),
          0.16,
          0.78
        );
        return lerpRgbCss(COLOR_BALANCED_RGB, [251, 191, 36], goldBlend);
      }
      return lerpRgbCss(COLOR_BALANCED_RGB, COLOR_BALANCED_RGB, 0);
    }
    var intensity = clamp((absDev - MC.EDGE_BALANCED_RATIO) / 0.115, 0, 1);
    if (dev > 0) {
      return lerpRgbCss(COLOR_BALANCED_RGB, COLOR_LONG_RGB, intensity);
    }
    return lerpRgbCss(COLOR_BALANCED_RGB, COLOR_SHORT_RGB, intensity);
  }

  function drawDiagonals(ctx, verts, evaluation, locked) {
    ctx.save();
    var alpha = locked
      ? 0.40
      : evaluation.isDegenerate
        ? 0.14
        : evaluation.passed
          ? 0.34
          : 0.24;
    ctx.strokeStyle = locked
      ? 'rgba(254, 240, 138, ' + alpha + ')'
      : 'rgba(253, 230, 168, ' + alpha + ')';
    ctx.lineWidth = 1.15;
    ctx.setLineDash([4, 4]);

    ctx.beginPath();
    ctx.moveTo(verts[0].x, verts[0].y);
    ctx.lineTo(verts[2].x, verts[2].y);
    ctx.moveTo(verts[1].x, verts[1].y);
    ctx.lineTo(verts[3].x, verts[3].y);
    ctx.stroke();
    ctx.setLineDash([]);

    var m1x = (verts[0].x + verts[2].x) * 0.5;
    var m1y = (verts[0].y + verts[2].y) * 0.5;
    var m2x = (verts[1].x + verts[3].x) * 0.5;
    var m2y = (verts[1].y + verts[3].y) * 0.5;
    var cx = (m1x + m2x) * 0.5;
    var cy = (m1y + m2y) * 0.5;

    if (!evaluation.isDegenerate) {
      ctx.strokeStyle = locked
        ? 'rgba(254, 240, 138, 0.72)'
        : evaluation.passed
          ? 'rgba(52, 211, 153, 0.54)'
          : 'rgba(253, 230, 168, 0.32)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(cx - 4.5, cy);
      ctx.lineTo(cx + 4.5, cy);
      ctx.moveTo(cx, cy - 4.5);
      ctx.lineTo(cx, cy + 4.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawRightAngleMarkers(ctx, verts, evaluation, locked, angleSnapTimes, now) {
    if (evaluation.isDegenerate) return;
    ctx.save();

    for (var i = 0; i < 4; i++) {
      var prev = verts[(i + 3) % 4];
      var curr = verts[i];
      var next = verts[(i + 1) % 4];
      var uDx = prev.x - curr.x;
      var uDy = prev.y - curr.y;
      var vDx = next.x - curr.x;
      var vDy = next.y - curr.y;
      var uLen = Math.hypot(uDx, uDy);
      var vLen = Math.hypot(vDx, vDy);
      if (uLen < 12 || vLen < 12) continue;

      var ux = uDx / uLen;
      var uy = uDy / uLen;
      var vx = vDx / vLen;
      var vy = vDy / vLen;
      var err = evaluation.angleErrorsDeg[i];
      var baseSize = clamp(Math.min(uLen, vLen) * 0.14, 7, 13);

      if (err <= MC.RIGHT_ANGLE_SNAP_DEG || locked) {
        var snapAt = angleSnapTimes[i];
        var springScale = 1;
        if (snapAt > 0 && now >= snapAt && now - snapAt < 140) {
          var p = (now - snapAt) / 140;
          springScale = 1 + 0.24 * Math.sin(p * Math.PI) * (1 - p * 0.5);
        }
        var s = baseSize * springScale;
        var isGold = locked || evaluation.stars === 3;
        ctx.strokeStyle = isGold ? COLOR_GOLD_LIGHT : '#34D399';
        ctx.lineWidth = isGold ? 1.9 : 1.55;
        ctx.lineCap = 'square';
        ctx.lineJoin = 'miter';
        ctx.beginPath();
        ctx.moveTo(curr.x + ux * s, curr.y + uy * s);
        ctx.lineTo(curr.x + (ux + vx) * s, curr.y + (uy + vy) * s);
        ctx.lineTo(curr.x + vx * s, curr.y + vy * s);
        ctx.stroke();
      } else if (err <= MC.RIGHT_ANGLE_PREVIEW_DEG) {
        var t = 1 - (err - MC.RIGHT_ANGLE_SNAP_DEG) / Math.max(0.5, MC.RIGHT_ANGLE_PREVIEW_DEG - MC.RIGHT_ANGLE_SNAP_DEG);
        var sp = baseSize * (0.85 + 0.15 * t);
        ctx.strokeStyle = 'rgba(52, 211, 153, ' + (0.20 + 0.65 * t).toFixed(3) + ')';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(curr.x + ux * sp, curr.y + uy * sp);
        ctx.lineTo(curr.x + (ux + vx) * sp, curr.y + (uy + vy) * sp);
        ctx.lineTo(curr.x + vx * sp, curr.y + vy * sp);
        ctx.stroke();
      } else {
        var a1 = Math.atan2(uy, ux);
        var a2 = Math.atan2(vy, vx);
        var diff = a2 - a1;
        while (diff <= -Math.PI) diff += TWO_PI;
        while (diff > Math.PI) diff -= TWO_PI;
        ctx.strokeStyle = 'rgba(253, 230, 168, 0.20)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(curr.x, curr.y, baseSize * 0.85, a1, a1 + diff, diff < 0);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawQuadEdges(ctx, verts, evaluation, locked, lockElapsedMs, now) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (!evaluation.isDegenerate && (evaluation.passed || locked)) {
      ctx.beginPath();
      ctx.moveTo(verts[0].x, verts[0].y);
      ctx.lineTo(verts[1].x, verts[1].y);
      ctx.lineTo(verts[2].x, verts[2].y);
      ctx.lineTo(verts[3].x, verts[3].y);
      ctx.closePath();
      ctx.fillStyle = locked
        ? 'rgba(251, 191, 36, 0.14)'
        : evaluation.stars === 3
          ? 'rgba(251, 191, 36, 0.095)'
          : 'rgba(52, 211, 153, 0.07)';
      ctx.fill();
    }

    var scoreFrac = evaluation.isDegenerate ? 0 : clamp((evaluation.score - 60) / 40, 0, 1);
    var lineWidth = locked ? 3.3 : lerp(2.1, 2.95, scoreFrac);

    for (var i = 0; i < 4; i++) {
      var p1 = verts[i];
      var p2 = verts[(i + 1) % 4];
      var dev = evaluation.edgeDeviations[i];

      if (!evaluation.isDegenerate && (evaluation.passed || locked)) {
        var breath = locked ? 1 : 0.74 + 0.26 * Math.sin(now * 0.006);
        if (locked || evaluation.stars === 3) {
          ctx.strokeStyle = 'rgba(245, 158, 11, ' + (0.28 * breath).toFixed(3) + ')';
          ctx.lineWidth = lineWidth + 8.6;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
        ctx.strokeStyle =
          locked || evaluation.stars === 3
            ? 'rgba(254, 240, 138, ' + (0.38 * breath).toFixed(3) + ')'
            : 'rgba(52, 211, 153, ' + (0.24 * breath).toFixed(3) + ')';
        ctx.lineWidth = lineWidth + 4.8;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }

      ctx.strokeStyle = resolveEdgeStroke(ctx, p1, p2, dev, evaluation, locked);
      ctx.lineWidth = lineWidth;
      if (evaluation.isDegenerate) {
        ctx.setLineDash([5, 4]);
      } else {
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      if (locked && lockElapsedMs >= 0 && lockElapsedMs <= 380) {
        var p = clamp(lockElapsedMs / 360, 0, 1);
        var mx = (p1.x + p2.x) * 0.5;
        var my = (p1.y + p2.y) * 0.5;
        var a1x = lerp(p1.x, mx, p);
        var a1y = lerp(p1.y, my, p);
        var a2x = lerp(p2.x, mx, p);
        var a2y = lerp(p2.y, my, p);
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(255, 251, 235, ' + (1 - p * 0.62).toFixed(3) + ')';
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(a1x, a1y);
        ctx.moveTo(p2.x, p2.y);
        ctx.lineTo(a2x, a2y);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawSquareRipple(ctx, ideal, vp, elapsedMs, durationMsOpt) {
    var durationMs = typeof durationMsOpt === 'number' ? durationMsOpt : 560;
    if (elapsedMs < 0 || elapsedMs > durationMs + 180) return;
    var center = curveToCanvas(vp, { x: ideal.cx, y: ideal.cy });
    var baseSide = ideal.side * vp.scale;
    var rad = (ideal.angleDeg * Math.PI) / 180;

    var waves = [
      { delay: 0, maxScale: 1.42, lineW: 2.6, alphaPeak: 0.95, rgb: '254, 240, 138' },
      { delay: 120, maxScale: 1.25, lineW: 1.6, alphaPeak: 0.62, rgb: '251, 191, 36' }
    ];

    ctx.save();
    for (var w = 0; w < waves.length; w++) {
      var wave = waves[w];
      var localMs = elapsedMs - wave.delay;
      if (localMs < 0 || localMs > durationMs) continue;
      var t = clamp(localMs / durationMs, 0, 1);
      var ease = 1 - (1 - t) * (1 - t) * (1 - t);
      var scale = lerp(1.0, wave.maxScale, ease);
      var alpha = wave.alphaPeak * (1 - t) * (1 - t * 0.32);
      var half = baseSide * scale * 0.5;

      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.rotate(rad);
      ctx.strokeStyle = 'rgba(' + wave.rgb + ', ' + alpha.toFixed(3) + ')';
      ctx.lineWidth = wave.lineW * (1 - t * 0.42);
      ctx.strokeRect(-half, -half, half * 2, half * 2);
      ctx.restore();
    }

    var sparkT = clamp(elapsedMs / 640, 0, 1);
    if (sparkT < 1) {
      var sparkAlpha = (1 - sparkT) * 0.92;
      for (var k = 0; k < 8; k++) {
        var ang = rad + (k * Math.PI) / 4;
        var dist = baseSide * (0.56 + 0.36 * sparkT);
        var sx = center.x + Math.cos(ang) * dist;
        var sy = center.y + Math.sin(ang) * dist;
        ctx.fillStyle =
          k % 2 === 0
            ? 'rgba(254, 240, 138, ' + sparkAlpha.toFixed(3) + ')'
            : 'rgba(255, 251, 242, ' + sparkAlpha.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(sx, sy, 2.2 * (1 - sparkT * 0.5), 0, TWO_PI);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawFestiveBellAnchor(ctx, x, y, scale, opts) {
    ctx.save();
    ctx.translate(x, y);

    if (opts.isDragging && opts.fineTuneDamped && !opts.locked) {
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.72)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, 16.5, 0, TWO_PI);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (opts.isDragging && !opts.locked) {
      ctx.strokeStyle = COLOR_GOLD_LIGHT;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -12.5);
      ctx.lineTo(0, -17);
      ctx.moveTo(0, 12.5);
      ctx.lineTo(0, 17);
      ctx.moveTo(-12.5, 0);
      ctx.lineTo(-17, 0);
      ctx.moveTo(12.5, 0);
      ctx.lineTo(17, 0);
      ctx.stroke();
    }

    ctx.scale(scale, scale);

    ctx.fillStyle = opts.locked
      ? 'rgba(251, 191, 36, 0.34)'
      : opts.isDragging
        ? 'rgba(185, 28, 52, 0.34)'
        : 'rgba(8, 25, 20, 0.88)';
    ctx.beginPath();
    ctx.arc(0, 0, opts.locked ? 11.8 : 10.0, 0, TWO_PI);
    ctx.fill();

    if (opts.locked) {
      ctx.strokeStyle = 'rgba(255, 251, 235, 0.92)';
      ctx.lineWidth = 1.35;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -13.2);
      ctx.lineTo(0, 13.2);
      ctx.moveTo(-13.2, 0);
      ctx.lineTo(13.2, 0);
      ctx.stroke();
    }

    ctx.strokeStyle = COLOR_GOLD_LIGHT;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -7.4, 2.1, 0, TWO_PI);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-4.9, -1.2);
    ctx.arc(0, -1.2, 4.9, Math.PI, 0, false);
    ctx.lineTo(6.8, 4.5);
    ctx.lineTo(-6.8, 4.5);
    ctx.closePath();
    ctx.fillStyle =
      opts.locked || opts.stars === 3 || opts.isDragging ? COLOR_GOLD_LIGHT : COLOR_GOLD_DARK;
    ctx.fill();
    ctx.strokeStyle = COLOR_GOLD_SNOW;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.strokeStyle = COLOR_CRIMSON;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-5.1, 2.4);
    ctx.lineTo(5.1, 2.4);
    ctx.stroke();

    ctx.fillStyle = COLOR_CRIMSON;
    ctx.beginPath();
    ctx.arc(-2.7, -5.3, 1.85, 0, TWO_PI);
    ctx.arc(2.7, -5.3, 1.85, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = COLOR_GOLD_SNOW;
    ctx.beginPath();
    ctx.arc(0, 6.0, 1.75, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle =
      opts.locked || opts.stars === 3
        ? '#FFFBEB'
        : opts.passed
          ? '#34D399'
          : '#FFFDF7';
    ctx.beginPath();
    ctx.arc(0, 0, opts.isDragging ? 2.3 : 1.9, 0, TWO_PI);
    ctx.fill();

    ctx.restore();
  }

  function drawAnchors(
    ctx,
    anchorsCanvas,
    dragIndex,
    fineTuneDamped,
    evaluation,
    locked,
    lockElapsedMs,
    invalidTapFlashTime,
    now
  ) {
    ctx.save();
    var flashProgress =
      invalidTapFlashTime !== null && now >= invalidTapFlashTime && now - invalidTapFlashTime < 300
        ? (now - invalidTapFlashTime) / 300
        : null;

    for (var i = 0; i < anchorsCanvas.length; i++) {
      var p = anchorsCanvas[i];
      var isDragging = !locked && i === dragIndex;

      if (flashProgress !== null) {
        var fr = lerp(11, 23, flashProgress);
        var fa = (1 - flashProgress) * 0.78;
        ctx.strokeStyle = 'rgba(254, 240, 138, ' + fa.toFixed(3) + ')';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.arc(p.x, p.y, fr, 0, TWO_PI);
        ctx.stroke();
      }

      var lockPop =
        locked && lockElapsedMs < 260 ? 1 + 0.18 * Math.sin((lockElapsedMs / 260) * Math.PI) : 1;
      var baseScale = isDragging ? 1.16 : 1.0;
      drawFestiveBellAnchor(ctx, p.x, p.y, baseScale * lockPop, {
        isDragging: isDragging,
        fineTuneDamped: fineTuneDamped,
        locked: locked,
        passed: Boolean(evaluation && evaluation.passed),
        stars: evaluation ? evaluation.stars : 0
      });
    }
    ctx.restore();
  }

  function drawPartialStarTrack(ctx, anchorsCanvas) {
    if (anchorsCanvas.length < 2) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 230, 168, 0.34)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(anchorsCanvas[0].x, anchorsCanvas[0].y);
    for (var i = 1; i < anchorsCanvas.length; i++) {
      ctx.lineTo(anchorsCanvas[i].x, anchorsCanvas[i].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawGhostResidue(ctx, ghost, vp, now) {
    var elapsed = now - ghost.startTime;
    if (elapsed < 0 || elapsed >= ghost.durationMs) return;
    var alpha = 0.36 * (1 - smoothstep(elapsed / ghost.durationMs));
    if (alpha <= 0.01) return;

    var pts = ghost.vertices.map(function (v) { return curveToCanvas(vp, v); });
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 191, 36, ' + alpha.toFixed(3) + ')';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    for (var i = 0; i < 4; i++) {
      ctx.fillStyle = 'rgba(254, 240, 138, ' + (alpha * 1.15).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, 3, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCenterGiftSilhouette(ctx, centerX, centerY, squareSidePx, alphaOpt) {
    var alpha = typeof alphaOpt === 'number' ? alphaOpt : 0.22;
    var boxSide = clamp(squareSidePx * 0.52, 24, 68);
    var half = boxSide * 0.5;
    var rw = clamp(boxSide * 0.19, 4.5, 11);
    var lidH = clamp(boxSide * 0.2, 5, 12);
    var lidW = boxSide * 1.08;

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.globalAlpha = clamp(alpha, 0.08, 0.36);

    ctx.fillStyle = 'rgba(254, 240, 138, 0.48)';
    ctx.fillRect(-half, -half, boxSide, boxSide);
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.9)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-half, -half, boxSide, boxSide);

    ctx.fillStyle = 'rgba(244, 63, 94, 0.75)';
    ctx.fillRect(-half, -rw * 0.5, boxSide, rw);
    ctx.fillRect(-rw * 0.5, -half, rw, boxSide);

    var lidY = -half - lidH * 0.15;
    ctx.fillStyle = 'rgba(254, 240, 138, 0.62)';
    ctx.fillRect(-lidW * 0.5, lidY, lidW, lidH);
    ctx.fillStyle = 'rgba(244, 63, 94, 0.75)';
    ctx.fillRect(-rw * 0.5, lidY, rw, lidH);

    var bowR = clamp(boxSide * 0.17, 4.5, 11);
    ctx.fillStyle = 'rgba(244, 63, 94, 0.82)';
    ctx.beginPath();
    ctx.arc(-bowR * 0.78, lidY - bowR * 0.36, bowR * 0.62, 0, TWO_PI);
    ctx.arc(bowR * 0.78, lidY - bowR * 0.36, bowR * 0.62, 0, TWO_PI);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, lidY - bowR * 0.12, bowR * 0.34, 0, TWO_PI);
    ctx.fill();

    ctx.restore();
  }

  function drawPresetThreeBellLandingPreview(ctx, anchorsCanvas, gapCanvasPt) {
    if (anchorsCanvas.length !== 3) return;
    var pTL = anchorsCanvas[0];
    var pTR = anchorsCanvas[1];
    var pBR = anchorsCanvas[2];
    var pBL = gapCanvasPt;
    var centerX = (pTL.x + pTR.x + pBR.x + pBL.x) * 0.25;
    var centerY = (pTL.y + pTR.y + pBR.y + pBL.y) * 0.25;
    var sidePx = Math.hypot(pTR.x - pTL.x, pTR.y - pTL.y);

    drawCenterGiftSilhouette(ctx, centerX, centerY, sidePx, 0.22);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = 'rgba(253, 230, 168, 0.58)';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(pTL.x, pTL.y);
    ctx.lineTo(pBL.x, pBL.y);
    ctx.lineTo(pBR.x, pBR.y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(52, 211, 153, 0.28)';
    ctx.lineWidth = 7.0;
    ctx.beginPath();
    ctx.moveTo(pTL.x, pTL.y);
    ctx.lineTo(pTR.x, pTR.y);
    ctx.lineTo(pBR.x, pBR.y);
    ctx.stroke();

    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(pTL.x, pTL.y);
    ctx.lineTo(pTR.x, pTR.y);
    ctx.lineTo(pBR.x, pBR.y);
    ctx.stroke();

    var uDx = pTL.x - pTR.x;
    var uDy = pTL.y - pTR.y;
    var vDx = pBR.x - pTR.x;
    var vDy = pBR.y - pTR.y;
    var uLen = Math.hypot(uDx, uDy) || 1;
    var vLen = Math.hypot(vDx, vDy) || 1;
    var ux = uDx / uLen;
    var uy = uDy / uLen;
    var vx = vDx / vLen;
    var vy = vDy / vLen;
    var s = clamp(Math.min(uLen, vLen) * 0.14, 8, 13);
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(pTR.x + ux * s, pTR.y + uy * s);
    ctx.lineTo(pTR.x + (ux + vx) * s, pTR.y + (uy + vy) * s);
    ctx.lineTo(pTR.x + vx * s, pTR.y + vy * s);
    ctx.stroke();
    ctx.restore();
  }

  function drawContractingGuide(ctx, targetCanvasPt, vpWidth, vpHeight, compact, sample, tone) {
    if (sample.phase === 'off') return;
    var rgb = tone === 'crimson' ? '255, 90, 95' : '251, 191, 36';
    var coreRgb = tone === 'crimson' ? '255, 228, 230' : '255, 251, 235';

    ctx.save();
    ctx.setLineDash([3.5, 3]);
    ctx.strokeStyle = 'rgba(' + rgb + ', ' + (sample.phase === 'static' ? '0.68' : '0.54') + ')';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(targetCanvasPt.x, targetCanvasPt.y, compact ? 9.5 : 11, 0, TWO_PI);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(' + coreRgb + ', ' + (sample.fingerPressed ? '1.0' : '0.86') + ')';
    ctx.beginPath();
    ctx.arc(targetCanvasPt.x, targetCanvasPt.y, sample.fingerPressed ? 3.4 : 2.6, 0, TWO_PI);
    ctx.fill();

    if (sample.ringVisible && sample.ringAlpha > 0.02) {
      ctx.strokeStyle = 'rgba(' + rgb + ', ' + sample.ringAlpha.toFixed(3) + ')';
      ctx.lineWidth = sample.ringLineWidth;
      ctx.beginPath();
      ctx.arc(targetCanvasPt.x, targetCanvasPt.y, sample.ringRadiusPx, 0, TWO_PI);
      ctx.stroke();
    }

    if (sample.fingerVisible && sample.fingerAlpha > 0.04) {
      var vec = CB.resolveGhostFingerVector(targetCanvasPt, vpWidth, vpHeight, compact);
      var tipX = targetCanvasPt.x + vec.offsetX * (1 - sample.fingerApproach);
      var tipY = targetCanvasPt.y + vec.offsetY * (1 - sample.fingerApproach);
      var pressScale = sample.fingerPressed ? 0.9 : 1.0;
      var fingerAngle = vec.sideSign > 0 ? -0.52 : 0.52;

      ctx.save();
      ctx.globalAlpha = sample.fingerAlpha;
      ctx.translate(tipX, tipY);
      ctx.scale(pressScale, pressScale);

      if (sample.fingerPressed) {
        ctx.fillStyle = 'rgba(' + rgb + ', 0.34)';
        ctx.beginPath();
        ctx.arc(0, 0, 7.2, 0, TWO_PI);
        ctx.fill();
      }

      ctx.rotate(fingerAngle);
      var len = compact ? 13 : 16;
      var r = compact ? 3.2 : 3.8;
      ctx.fillStyle = 'rgba(255, 251, 242, 0.94)';
      ctx.strokeStyle = 'rgba(8, 26, 20, 0.85)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(0, r * 0.8, r, Math.PI, 0, false);
      ctx.lineTo(r, len);
      ctx.arc(0, len, r * 1.15, 0, Math.PI, false);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(' + rgb + ', 0.72)';
      ctx.beginPath();
      ctx.arc(0, r * 0.9, r * 0.45, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawOutwardFeedbackRipple(ctx, centerPt, progress01, tone) {
    if (progress01 < 0 || progress01 > 1) return;
    var ease = easeOutCubic(progress01);
    var r = lerp(11, tone === 'hint' ? 29 : 25, ease);
    var a = (1 - progress01) * (tone === 'hint' ? 0.92 : 0.78);
    var rgb = tone === 'hint' ? '254, 240, 138' : '52, 211, 153';
    ctx.save();
    ctx.strokeStyle = 'rgba(' + rgb + ', ' + a.toFixed(3) + ')';
    ctx.lineWidth = lerp(2.4, 1.0, progress01);
    ctx.beginPath();
    ctx.arc(centerPt.x, centerPt.y, r, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
  }

  function drawTutorialOverlay(ctx, curve, vp, tutorial, anchorsCanvas, isDragging, now) {
    if (isDragging || tutorial.guideStopped) return;
    ctx.save();

    var crookedIdx =
      tutorial.crookedAnchorIndex !== undefined && tutorial.crookedAnchorIndex !== null
        ? tutorial.crookedAnchorIndex
        : null;
    if (crookedIdx !== null && crookedIdx >= 0 && crookedIdx < anchorsCanvas.length) {
      if (tutorial.dragArcFromT !== null && tutorial.dragArcToT !== null) {
        var sFrom = curve.tToS(tutorial.dragArcFromT);
        var sTo = curve.tToS(tutorial.dragArcToT);
        var deltaS = MC.signedArcDelta(sFrom, sTo, curve.totalLength);

        if (Math.abs(deltaS) >= 2.0) {
          var steps = 28;
          var arcPts = [];
          var center = curveToCanvas(vp, { x: 50, y: 50 });
          for (var i = 0; i <= steps; i++) {
            var frac = i / steps;
            var spt = curve.sampleAtS(sFrom + deltaS * frac);
            var pt = curveToCanvas(vp, spt);
            var rx = pt.x - center.x;
            var ry = pt.y - center.y;
            var rLen = Math.hypot(rx, ry) || 1;
            arcPts.push({ x: pt.x + (rx / rLen) * 18, y: pt.y + (ry / rLen) * 18 });
          }

          ctx.strokeStyle = 'rgba(255, 90, 95, 0.78)';
          ctx.lineWidth = 2.0;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          for (var j = 0; j < arcPts.length; j++) {
            if (j === 0) ctx.moveTo(arcPts[j].x, arcPts[j].y);
            else ctx.lineTo(arcPts[j].x, arcPts[j].y);
          }
          ctx.stroke();
          ctx.setLineDash([]);

          var tip = arcPts[arcPts.length - 1];
          var prev = arcPts[arcPts.length - 2];
          var ang = Math.atan2(tip.y - prev.y, tip.x - prev.x);
          var headLen = 8;
          ctx.strokeStyle = '#FECDD3';
          ctx.lineWidth = 2.0;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tip.x - headLen * Math.cos(ang - 0.55), tip.y - headLen * Math.sin(ang - 0.55));
          ctx.lineTo(tip.x, tip.y);
          ctx.lineTo(tip.x - headLen * Math.cos(ang + 0.55), tip.y - headLen * Math.sin(ang + 0.55));
          ctx.stroke();
        }
      }

      var crookedPt = anchorsCanvas[crookedIdx];
      var radiiC = CB.clampContractingRingRadii(crookedPt, vp.width, vp.height, false);
      var sampleC = CB.sampleGuidePulseFrame({
        now: now,
        startAt: tutorial.guideStartAt || 0,
        stopped: Boolean(tutorial.guideStopped),
        wakeStartAt: tutorial.guideWakeStartAt !== undefined ? tutorial.guideWakeStartAt : null,
        wakeUntil: tutorial.guideWakeUntil !== undefined ? tutorial.guideWakeUntil : null,
        radii: radiiC
      });
      drawContractingGuide(ctx, crookedPt, vp.width, vp.height, false, sampleC, 'crimson');
      ctx.restore();
      return;
    }

    if (tutorial.targetPt) {
      var tp = curveToCanvas(vp, tutorial.targetPt);
      var radiiG = CB.clampContractingRingRadii(tp, vp.width, vp.height, false);
      var sampleG = CB.sampleGuidePulseFrame({
        now: now,
        startAt: tutorial.guideStartAt || 0,
        stopped: Boolean(tutorial.guideStopped),
        wakeStartAt: tutorial.guideWakeStartAt !== undefined ? tutorial.guideWakeStartAt : null,
        wakeUntil: tutorial.guideWakeUntil !== undefined ? tutorial.guideWakeUntil : null,
        radii: radiiG
      });
      drawContractingGuide(ctx, tp, vp.width, vp.height, false, sampleG, 'gold');
    }

    ctx.restore();
  }

  function drawOpticalMagnifier(ctx, state, vp, anchorsCanvas, sortedCanvasVerts) {
    var drag = state.drag;
    if (!drag || !drag.magnifierVisible || state.locked) return;
    var anchorCanvas = anchorsCanvas[drag.anchorIndex];
    if (!anchorCanvas) return;

    var lensR = 48;
    var margin = 12;
    var lx = clamp(drag.pointerX, lensR + margin, vp.width - lensR - margin);
    var ly = drag.pointerY - 72;
    if (ly < lensR + margin) {
      ly = clamp(drag.pointerY + 76, lensR + margin, vp.height - lensR - margin);
      if (drag.pointerX < vp.width * 0.5) {
        lx = clamp(drag.pointerX + 56, lensR + margin, vp.width - lensR - margin);
      } else {
        lx = clamp(drag.pointerX - 56, lensR + margin, vp.width - lensR - margin);
      }
    }

    var zoom = 2.0;
    ctx.save();
    ctx.fillStyle = 'rgba(4, 14, 10, 0.76)';
    ctx.beginPath();
    ctx.arc(lx, ly + 2, lensR + 4, 0, TWO_PI);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(lx, ly, lensR, 0, TWO_PI);
    ctx.clip();

    ctx.fillStyle = '#071711';
    ctx.fillRect(lx - lensR, ly - lensR, lensR * 2, lensR * 2);

    ctx.save();
    ctx.translate(lx, ly);
    ctx.scale(zoom, zoom);
    ctx.translate(-anchorCanvas.x, -anchorCanvas.y);

    var step = 16;
    var gx0 = Math.floor((anchorCanvas.x - lensR / zoom) / step) * step;
    var gy0 = Math.floor((anchorCanvas.y - lensR / zoom) / step) * step;
    ctx.fillStyle = 'rgba(255, 250, 240, 0.1)';
    for (var gy = gy0; gy <= anchorCanvas.y + lensR / zoom + step; gy += step) {
      for (var gx = gx0; gx <= anchorCanvas.x + lensR / zoom + step; gx += step) {
        ctx.fillRect(gx - 0.5, gy - 0.5, 1, 1);
      }
    }

    drawClosedCurveStroke(ctx, state.curve, vp, 2.0, 0.96);

    if (sortedCanvasVerts && state.evaluation) {
      drawDiagonals(ctx, sortedCanvasVerts, state.evaluation, false);
      drawQuadEdges(ctx, sortedCanvasVerts, state.evaluation, false, 0, state.now);
      drawRightAngleMarkers(ctx, sortedCanvasVerts, state.evaluation, false, state.angleSnapTimes, state.now);
    } else if (anchorsCanvas.length >= 2) {
      drawPartialStarTrack(ctx, anchorsCanvas);
    }

    ctx.fillStyle = state.evaluation && state.evaluation.stars === 3 ? COLOR_GOLD_LIGHT : '#34D399';
    ctx.beginPath();
    ctx.arc(anchorCanvas.x, anchorCanvas.y, 2.8, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(253, 230, 168, 0.30)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lx - lensR, ly);
    ctx.lineTo(lx - 9, ly);
    ctx.moveTo(lx + 9, ly);
    ctx.lineTo(lx + lensR, ly);
    ctx.moveTo(lx, ly - lensR);
    ctx.lineTo(lx, ly - 9);
    ctx.moveTo(lx, ly + 9);
    ctx.lineTo(lx, ly + lensR);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(lx, ly, 7, 0, TWO_PI);
    ctx.stroke();

    var vig = ctx.createRadialGradient(lx, ly, lensR * 0.55, lx, ly, lensR);
    vig.addColorStop(0, 'rgba(8, 26, 20, 0)');
    vig.addColorStop(1, 'rgba(4, 14, 10, 0.50)');
    ctx.fillStyle = vig;
    ctx.fillRect(lx - lensR, ly - lensR, lensR * 2, lensR * 2);
    ctx.restore();

    ctx.strokeStyle = drag.fineTuneDamped ? COLOR_GOLD_LIGHT : 'rgba(251, 191, 36, 0.88)';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.arc(lx, ly, lensR, 0, TWO_PI);
    ctx.stroke();

    ctx.fillStyle = COLOR_CRIMSON;
    ctx.beginPath();
    ctx.arc(lx - 3, ly - lensR, 2.6, 0, TWO_PI);
    ctx.arc(lx + 3, ly - lensR, 2.6, 0, TWO_PI);
    ctx.fill();

    var pillW = drag.fineTuneDamped ? 64 : 38;
    var pillH = 16;
    var pillX = lx - pillW * 0.5;
    var pillY = ly + lensR - 7;
    ctx.fillStyle = '#0D261D';
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.76)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    addRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FEF08A';
    ctx.font = '600 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(drag.fineTuneDamped ? '2.0× 精调' : '2.0×', lx, pillY + pillH * 0.5 + 0.5);
    ctx.restore();
  }

  function drawLandingGiftBox(ctx, targetSquare, giftAngleDeg, vp, sample, now) {
    if (sample.boxBodyProgress <= 0.005) return;
    var center = curveToCanvas(vp, { x: targetSquare.cx, y: targetSquare.cy });
    var sidePx = Math.max(22, targetSquare.side * vp.scale);
    var half = sidePx * 0.5;
    var rad = (giftAngleDeg * Math.PI) / 180;

    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate(rad);

    var bodyScale = lerp(0.88, 1.0, sample.boxBodyProgress);
    ctx.save();
    ctx.scale(bodyScale, bodyScale);
    ctx.globalAlpha = sample.boxBodyProgress;

    var glowR = sidePx * 0.96;
    var glowGrad = ctx.createRadialGradient(0, 0, half * 0.55, 0, 0, glowR);
    glowGrad.addColorStop(0, 'rgba(254, 240, 138, 0.36)');
    glowGrad.addColorStop(0.55, 'rgba(251, 191, 36, 0.18)');
    glowGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
    ctx.fillRect(-half - 7, -half - 7, sidePx + 14, sidePx + 14);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.28)';
    ctx.fillRect(-half - 3.5, -half - 3.5, sidePx + 7, sidePx + 7);
    ctx.fillStyle = 'rgba(4, 14, 10, 0.38)';
    ctx.fillRect(-half + 2.5, -half + 3.5, sidePx, sidePx);

    var bodyGrad = ctx.createLinearGradient(-half, -half, half, half);
    bodyGrad.addColorStop(0, '#FEF08A');
    bodyGrad.addColorStop(0.34, '#FACC15');
    bodyGrad.addColorStop(0.72, '#EAB308');
    bodyGrad.addColorStop(1, '#CA8A04');
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(-half, -half, sidePx, sidePx);

    ctx.fillStyle = 'rgba(255, 253, 235, 0.28)';
    ctx.beginPath();
    ctx.moveTo(-half, -half);
    ctx.lineTo(half * 0.38, -half);
    ctx.lineTo(-half, half * 0.38);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(161, 98, 7, 0.18)';
    ctx.fillRect(-half, half - sidePx * 0.1, sidePx, sidePx * 0.1);

    ctx.strokeStyle = COLOR_GOLD_SNOW;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(-half, -half, sidePx, sidePx);

    var rw = clamp(sidePx * 0.2, 6.5, 28);
    if (sample.ribbonProgress > 0.01) {
      var span = sidePx * sample.ribbonProgress;
      var halfSpan = span * 0.5;

      ctx.fillStyle = 'rgba(120, 53, 15, 0.22)';
      ctx.fillRect(-halfSpan, -rw * 0.5 + 1.4, span, rw);
      ctx.fillRect(-rw * 0.5 + 1.4, -halfSpan, rw, span);

      var hGrad = ctx.createLinearGradient(0, -rw * 0.5, 0, rw * 0.5);
      hGrad.addColorStop(0, '#991B1B');
      hGrad.addColorStop(0.22, '#DC2626');
      hGrad.addColorStop(0.5, '#F43F5E');
      hGrad.addColorStop(0.78, '#DC2626');
      hGrad.addColorStop(1, '#991B1B');
      ctx.fillStyle = hGrad;
      ctx.fillRect(-halfSpan, -rw * 0.5, span, rw);

      var vGrad = ctx.createLinearGradient(-rw * 0.5, 0, rw * 0.5, 0);
      vGrad.addColorStop(0, '#991B1B');
      vGrad.addColorStop(0.22, '#DC2626');
      vGrad.addColorStop(0.5, '#F43F5E');
      vGrad.addColorStop(0.78, '#DC2626');
      vGrad.addColorStop(1, '#991B1B');
      ctx.fillStyle = vGrad;
      ctx.fillRect(-rw * 0.5, -halfSpan, rw, span);

      var sheenW = Math.max(1.4, rw * 0.16);
      ctx.fillStyle = 'rgba(255, 228, 230, 0.28)';
      ctx.fillRect(-halfSpan, -sheenW * 0.5, span, sheenW);
      ctx.fillRect(-sheenW * 0.5, -halfSpan, sheenW, span);

      ctx.strokeStyle = 'rgba(254, 205, 211, 0.45)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(-rw * 0.5, -halfSpan);
      ctx.lineTo(-rw * 0.5, -rw * 0.5);
      ctx.moveTo(rw * 0.5, -halfSpan);
      ctx.lineTo(rw * 0.5, -rw * 0.5);
      ctx.moveTo(-rw * 0.5, rw * 0.5);
      ctx.lineTo(-rw * 0.5, halfSpan);
      ctx.moveTo(rw * 0.5, rw * 0.5);
      ctx.lineTo(rw * 0.5, halfSpan);
      ctx.moveTo(-halfSpan, -rw * 0.5);
      ctx.lineTo(-rw * 0.5, -rw * 0.5);
      ctx.moveTo(-halfSpan, rw * 0.5);
      ctx.lineTo(-rw * 0.5, rw * 0.5);
      ctx.moveTo(rw * 0.5, -rw * 0.5);
      ctx.lineTo(halfSpan, -rw * 0.5);
      ctx.moveTo(rw * 0.5, rw * 0.5);
      ctx.lineTo(halfSpan, rw * 0.5);
      ctx.stroke();
    }

    if (sample.lidProgress > 0.01) {
      var lidW = sidePx * 1.08;
      var lidH = clamp(sidePx * 0.22, 7.5, 32);
      var dropOffset = -sidePx * 0.14 * (1 - sample.lidProgress);
      var lidY = -half - lidH * 0.14 + dropOffset;

      ctx.save();
      ctx.globalAlpha = sample.boxBodyProgress * sample.lidProgress;

      ctx.fillStyle = 'rgba(113, 63, 18, 0.44)';
      ctx.fillRect(-half, lidY + lidH, sidePx, Math.max(2.6, lidH * 0.24));

      var lidGrad = ctx.createLinearGradient(-lidW * 0.5, lidY, lidW * 0.5, lidY + lidH);
      lidGrad.addColorStop(0, '#FEF9C3');
      lidGrad.addColorStop(0.45, '#FDE047');
      lidGrad.addColorStop(1, '#EAB308');
      ctx.fillStyle = lidGrad;
      ctx.fillRect(-lidW * 0.5, lidY, lidW, lidH);

      ctx.strokeStyle = COLOR_GOLD_SNOW;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-lidW * 0.5, lidY, lidW, lidH);

      var lidRibbonGrad = ctx.createLinearGradient(-rw * 0.5, lidY, rw * 0.5, lidY);
      lidRibbonGrad.addColorStop(0, '#991B1B');
      lidRibbonGrad.addColorStop(0.24, '#DC2626');
      lidRibbonGrad.addColorStop(0.5, '#F43F5E');
      lidRibbonGrad.addColorStop(0.76, '#DC2626');
      lidRibbonGrad.addColorStop(1, '#991B1B');
      ctx.fillStyle = lidRibbonGrad;
      ctx.fillRect(-rw * 0.5, lidY - 0.6, rw, lidH + 1.2);

      var lidSheenW = Math.max(1.4, rw * 0.16);
      ctx.fillStyle = 'rgba(255, 228, 230, 0.28)';
      ctx.fillRect(-lidSheenW * 0.5, lidY - 0.6, lidSheenW, lidH + 1.2);

      if (sample.bowProgress > 0.01) {
        var bowR = clamp(sidePx * 0.215, 8.5, 30);
        ctx.save();
        ctx.translate(0, lidY);
        ctx.scale(sample.bowProgress, sample.bowProgress);

        ctx.fillStyle = 'rgba(113, 63, 18, 0.34)';
        ctx.beginPath();
        ctx.arc(0, 1.5, bowR * 0.42, 0, TWO_PI);
        ctx.fill();

        var dirs = [-1, 1];
        for (var di = 0; di < dirs.length; di++) {
          var dir = dirs[di];
          ctx.beginPath();
          ctx.moveTo(dir * bowR * 0.08, -bowR * 0.04);
          ctx.lineTo(dir * bowR * 0.94, bowR * 0.54);
          ctx.lineTo(dir * bowR * 0.70, bowR * 0.72);
          ctx.lineTo(dir * bowR * 0.02, bowR * 0.16);
          ctx.closePath();
          ctx.fillStyle = '#DC2626';
          ctx.fill();
          ctx.strokeStyle = '#991B1B';
          ctx.lineWidth = 1.0;
          ctx.stroke();
        }

        for (var wi = 0; wi < dirs.length; wi++) {
          var wdir = dirs[wi];
          ctx.save();
          ctx.translate(wdir * bowR * 0.86, -bowR * 0.48);
          ctx.rotate(wdir * 0.3);
          ctx.scale(1.38, 0.78);

          var wingGrad = ctx.createRadialGradient(
            wdir * bowR * 0.16,
            -bowR * 0.26,
            bowR * 0.08,
            0,
            0,
            bowR * 0.85
          );
          wingGrad.addColorStop(0, '#FB7185');
          wingGrad.addColorStop(0.45, '#EF4444');
          wingGrad.addColorStop(0.82, '#DC2626');
          wingGrad.addColorStop(1, '#991B1B');
          ctx.fillStyle = wingGrad;
          ctx.strokeStyle = '#FECDD3';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(0, 0, bowR * 0.78, 0, TWO_PI);
          ctx.fill();
          ctx.stroke();

          ctx.save();
          ctx.translate(-wdir * bowR * 0.24, bowR * 0.14);
          ctx.rotate(-wdir * 0.12);
          ctx.scale(1.15, 0.44);
          ctx.fillStyle = 'rgba(127, 29, 29, 0.76)';
          ctx.beginPath();
          ctx.arc(0, 0, bowR * 0.34, 0, TWO_PI);
          ctx.fill();
          ctx.restore();

          ctx.save();
          ctx.translate(wdir * bowR * 0.16, -bowR * 0.34);
          ctx.scale(1.22, 0.52);
          ctx.fillStyle = 'rgba(255, 241, 242, 0.34)';
          ctx.beginPath();
          ctx.arc(0, 0, bowR * 0.24, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
          ctx.restore();
        }

        ctx.save();
        ctx.translate(0, -bowR * 0.12);
        ctx.scale(1.15, 0.92);
        var knotR = Math.max(3.8, bowR * 0.36);
        var knotGrad = ctx.createRadialGradient(-knotR * 0.25, -knotR * 0.28, knotR * 0.1, 0, 0, knotR);
        knotGrad.addColorStop(0, '#FB7185');
        knotGrad.addColorStop(0.5, '#E11D48');
        knotGrad.addColorStop(1, '#991B1B');
        ctx.fillStyle = knotGrad;
        ctx.strokeStyle = '#FECDD3';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(0, 0, knotR, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 241, 242, 0.55)';
        ctx.beginPath();
        ctx.arc(-knotR * 0.26, -knotR * 0.28, knotR * 0.22, 0, TWO_PI);
        ctx.fill();
        ctx.restore();

        ctx.restore();
      }
      ctx.restore();
    }

    ctx.restore();

    if (sample.sparkleProgress > 0.01) {
      var sp = sample.sparkleProgress;
      var twinkle = 0.68 + 0.32 * Math.sin(now * 0.008);
      var fade = sample.finished ? 0.58 * twinkle : Math.sin(sp * Math.PI) * 0.94 + 0.28 * sp;
      for (var k = 0; k < 10; k++) {
        var ang = (k * TWO_PI) / 10 + 0.22;
        var radialBoost = 1.24 + (k % 3) * 0.14 + 0.28 * sp;
        var px = Math.cos(ang) * half * radialBoost;
        var py = Math.sin(ang) * half * radialBoost - sp * 4.5;
        if (k % 2 === 0) {
          drawSnowflakeCrystal(
            ctx,
            px,
            py,
            clamp(sidePx * 0.062, 3.0, 6.2),
            clamp(fade * 0.78, 0, 0.88),
            ang + sp * 1.1
          );
        } else {
          var sr = clamp(sidePx * 0.055, 2.5, 5.4);
          var alpha = clamp(fade * (0.7 + 0.3 * Math.sin(now * 0.01 + k)), 0, 0.95);
          ctx.strokeStyle = 'rgba(254, 240, 138, ' + alpha.toFixed(3) + ')';
          ctx.lineWidth = 1.3;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px - sr, py);
          ctx.lineTo(px + sr, py);
          ctx.moveTo(px, py - sr);
          ctx.lineTo(px, py + sr);
          ctx.stroke();

          ctx.fillStyle = 'rgba(255, 251, 235, ' + alpha.toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(px, py, 1.35, 0, TWO_PI);
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }

  function drawGameStageFrame(ctx, width, height, dpr, state, staticCache) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var vp = computeCurveViewport(width, height, 28, state.settleClearHeight);

    renderStaticLayer(ctx, width, height, dpr, vp, state.cacheId, state.curve, staticCache);

    var lockElapsedMs =
      state.locked && state.lockStartTime !== null ? Math.max(0, state.now - state.lockStartTime) : 0;

    var celebSample =
      state.locked && state.celebrationPlan
        ? CB.sampleCelebrationFrame(
            state.celebrationPlan,
            state.curve,
            lockElapsedMs,
            Boolean(state.celebrationSkipped)
          )
        : null;

    if (state.locked) {
      var dimT = state.celebrationSkipped ? 1 : smoothstep(lockElapsedMs / 260);
      ctx.fillStyle = 'rgba(8, 24, 18, ' + (0.56 * dimT).toFixed(3) + ')';
      ctx.fillRect(0, 0, width, height);
    }

    if (state.ghost && !state.locked) {
      drawGhostResidue(ctx, state.ghost, vp, state.now);
    }

    var anchorsCanvas = celebSample
      ? celebSample.bellPoints.map(function (pt) { return curveToCanvas(vp, pt); })
      : state.anchorsS.map(function (s) { return curveToCanvas(vp, state.curve.pointAtS(s)); });
    var sortedCanvasVerts = null;

    if ((celebSample || state.anchorsS.length === 4) && state.evaluation) {
      var sv = celebSample ? celebSample.quadVertices : state.evaluation.sortedVertices;
      sortedCanvasVerts = [
        curveToCanvas(vp, sv[0]),
        curveToCanvas(vp, sv[1]),
        curveToCanvas(vp, sv[2]),
        curveToCanvas(vp, sv[3])
      ];
      if (state.locked && state.celebrationPlan && celebSample) {
        if (celebSample.snapProgress < 1 && !state.celebrationSkipped) {
          ctx.save();
          ctx.strokeStyle = 'rgba(254, 240, 138, 0.42)';
          ctx.lineWidth = 2.0;
          ctx.setLineDash([3, 3]);
          for (var i = 0; i < 4; i++) {
            var pFrom = curveToCanvas(vp, state.celebrationPlan.fromPoints[i]);
            var pCur = anchorsCanvas[i];
            ctx.beginPath();
            ctx.moveTo(pFrom.x, pFrom.y);
            ctx.lineTo(pCur.x, pCur.y);
            ctx.stroke();
          }
          ctx.setLineDash([]);
          ctx.restore();
        }

        var bandStartMs = state.celebrationPlan.durationMs * 0.24;
        var rippleElapsed = celebSample.elapsedMs - bandStartMs;
        if (rippleElapsed >= 0 && !state.celebrationSkipped) {
          drawSquareRipple(ctx, state.celebrationPlan.targetSquare, vp, rippleElapsed, 560);
        }
        if (celebSample.boxBodyProgress < 0.85) {
          ctx.save();
          ctx.globalAlpha = clamp(1 - celebSample.boxBodyProgress, 0, 1);
          drawDiagonals(ctx, sortedCanvasVerts, state.evaluation, true);
          ctx.restore();
        }
        drawQuadEdges(
          ctx,
          sortedCanvasVerts,
          state.evaluation,
          true,
          Math.max(0, rippleElapsed),
          state.now
        );
        drawRightAngleMarkers(
          ctx,
          sortedCanvasVerts,
          state.evaluation,
          true,
          state.angleSnapTimes,
          state.now
        );
        drawLandingGiftBox(
          ctx,
          state.celebrationPlan.targetSquare,
          state.celebrationPlan.giftAngleDeg,
          vp,
          celebSample,
          state.now
        );
      } else {
        if (state.locked) {
          drawSquareRipple(ctx, state.evaluation.idealSquare, vp, lockElapsedMs, 560);
        }
        drawDiagonals(ctx, sortedCanvasVerts, state.evaluation, state.locked);
        drawQuadEdges(ctx, sortedCanvasVerts, state.evaluation, state.locked, lockElapsedMs, state.now);
        drawRightAngleMarkers(
          ctx,
          sortedCanvasVerts,
          state.evaluation,
          state.locked,
          state.angleSnapTimes,
          state.now
        );
      }
    } else if (
      !state.locked &&
      state.tutorial &&
      state.tutorial.isPresetThreeBell &&
      state.tutorial.targetPt &&
      anchorsCanvas.length === 3
    ) {
      drawPresetThreeBellLandingPreview(ctx, anchorsCanvas, curveToCanvas(vp, state.tutorial.targetPt));
    } else {
      drawPartialStarTrack(ctx, anchorsCanvas);
    }

    if (state.outwardRipple && !state.locked) {
      var ripT = (state.now - state.outwardRipple.startTime) / Math.max(1, state.outwardRipple.durationMs);
      if (ripT >= 0 && ripT <= 1) {
        drawOutwardFeedbackRipple(
          ctx,
          curveToCanvas(vp, state.outwardRipple.curvePt),
          ripT,
          state.outwardRipple.tone
        );
      }
    }

    drawAnchors(
      ctx,
      anchorsCanvas,
      state.drag ? state.drag.anchorIndex : -1,
      Boolean(state.drag && state.drag.fineTuneDamped),
      state.evaluation,
      state.locked,
      lockElapsedMs,
      state.invalidTapFlashTime,
      state.now
    );

    if (state.tutorial && !state.locked) {
      drawTutorialOverlay(
        ctx,
        state.curve,
        vp,
        state.tutorial,
        anchorsCanvas,
        state.drag !== null,
        state.now
      );
    }

    drawOpticalMagnifier(ctx, state, vp, anchorsCanvas, sortedCanvasVerts);
    return vp;
  }

  function needsNextGameFrame(state) {
    if (state.drag !== null) return true;
    if (state.locked && state.lockStartTime !== null) {
      if (state.celebrationSkipped) return false;
      var totalDur = state.celebrationPlan ? state.celebrationPlan.durationMs + 180 : 900;
      if (state.now - state.lockStartTime < totalDur) return true;
    }
    if (
      state.outwardRipple !== null &&
      state.outwardRipple !== undefined &&
      state.now - state.outwardRipple.startTime < state.outwardRipple.durationMs
    ) {
      return true;
    }
    if (state.tutorial !== null && !state.locked && !state.tutorial.guideStopped) {
      var sample = CB.sampleGuidePulseFrame({
        now: state.now,
        startAt: state.tutorial.guideStartAt || 0,
        stopped: Boolean(state.tutorial.guideStopped),
        wakeStartAt: state.tutorial.guideWakeStartAt !== undefined ? state.tutorial.guideWakeStartAt : null,
        wakeUntil: state.tutorial.guideWakeUntil !== undefined ? state.tutorial.guideWakeUntil : null,
        radii: { startRadiusPx: 32, endRadiusPx: 11.5 }
      });
      if (sample.needsNextFrame) return true;
    }
    if (state.invalidTapFlashTime !== null && state.now - state.invalidTapFlashTime < 320) {
      return true;
    }
    if (state.ghost !== null && state.now - state.ghost.startTime < state.ghost.durationMs) {
      return true;
    }
    for (var i = 0; i < 4; i++) {
      if (state.angleSnapTimes[i] > 0 && state.now - state.angleSnapTimes[i] < 160) {
        return true;
      }
    }
    if (!state.locked && state.evaluation && state.evaluation.passed) {
      return true;
    }
    return false;
  }

  // ---------------- 首页主视觉动画 ----------------

  var cachedHomeHero = null;

  function getHomeHeroContext() {
    if (cachedHomeHero) return cachedHomeHero;
    var level = LD.getLevelById(6) || LD.LEVELS[0];
    var curve = MC.createClosedCurve(level.curve, 512);
    var solutionParamsS = [];
    var solutionSignatures = [];
    for (var i = 0; i < level.solutions.length; i++) {
      var sol = level.solutions[i];
      solutionParamsS.push([
        curve.tToS(sol.paramsT[0]),
        curve.tToS(sol.paramsT[1]),
        curve.tToS(sol.paramsT[2]),
        curve.tToS(sol.paramsT[3])
      ]);
      solutionSignatures.push({
        cx: sol.cx,
        cy: sol.cy,
        side: sol.side,
        angleDeg: sol.angleDeg
      });
    }
    cachedHomeHero = {
      curve: curve,
      solutionParamsS: solutionParamsS,
      solutionSignatures: solutionSignatures
    };
    return cachedHomeHero;
  }

  function drawHeroWinterHorizon(ctx, width, height, elapsedMs) {
    ctx.save();
    var groundY = height - 4;

    ctx.fillStyle = 'rgba(255, 250, 240, 0.08)';
    ctx.beginPath();
    ctx.moveTo(0, height);
    var snowHillSteps = 16;
    for (var i = 0; i <= snowHillSteps; i++) {
      var u = i / snowHillSteps;
      var hx = width * u;
      var hy = groundY - 7 - Math.sin(u * Math.PI * 1.65) * 4.5 - Math.cos(u * Math.PI * 0.8) * 1.5;
      ctx.lineTo(hx, hy);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    var trees = [
      { x: width * 0.08, h: 20, w: 12 },
      { x: width * 0.16, h: 14, w: 9 },
      { x: width * 0.84, h: 15, w: 9 },
      { x: width * 0.92, h: 22, w: 13 }
    ];
    for (var ti = 0; ti < trees.length; ti++) {
      var t = trees[ti];
      ctx.fillStyle = 'rgba(18, 84, 56, 0.72)';
      ctx.beginPath();
      ctx.moveTo(t.x, groundY - t.h);
      ctx.lineTo(t.x - t.w * 0.5, groundY - 2);
      ctx.lineTo(t.x + t.w * 0.5, groundY - 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(254, 240, 138, 0.8)';
      ctx.beginPath();
      ctx.arc(t.x, groundY - t.h - 1, 1.3, 0, TWO_PI);
      ctx.fill();
    }

    var rx = width * 0.75;
    var ry = groundY - 9 + Math.sin(elapsedMs * 0.002) * 0.8;
    ctx.fillStyle = 'rgba(251, 191, 36, 0.52)';
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.68)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(rx, ry, 3.2, 0, TWO_PI);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(rx - 4, ry + 1);
    ctx.lineTo(rx - 10, ry + 2);
    ctx.lineTo(rx - 12, ry + 7);
    ctx.moveTo(rx - 3, ry + 2);
    ctx.lineTo(rx - 2, ry + 7);
    ctx.moveTo(rx + 1, ry - 3);
    ctx.lineTo(rx + 4, ry - 8);
    ctx.moveTo(rx + 2.5, ry - 5.5);
    ctx.lineTo(rx + 6, ry - 6.5);
    ctx.stroke();
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.arc(rx + 3.2, ry - 0.5, 1.1, 0, TWO_PI);
    ctx.fill();

    var sec = elapsedMs * 0.001;
    var falling = [
      { u: 0.14, v: 0.1, s: 0.045, r: 3.2 },
      { u: 0.32, v: 0.4, s: 0.036, r: 2.6 },
      { u: 0.66, v: 0.2, s: 0.042, r: 3.4 },
      { u: 0.82, v: 0.6, s: 0.038, r: 2.8 },
      { u: 0.48, v: 0.8, s: 0.032, r: 2.4 }
    ];
    for (var fi = 0; fi < falling.length; fi++) {
      var f = falling[fi];
      var fy = ((f.v + sec * f.s) % 1) * height;
      var fx = f.u * width + Math.sin(sec * 0.9 + fi * 2.1) * 5;
      drawSnowflakeCrystal(ctx, fx, fy, f.r, 0.28, sec * 0.4 + fi);
    }
    ctx.restore();
  }

  function drawHomeHeroFrame(ctx, width, height, dpr, elapsedMs, staticCache) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var hero = getHomeHeroContext();
    var vp = computeCurveViewport(width, height, 20, null);

    renderStaticLayer(ctx, width, height, dpr, vp, 'home-hero', hero.curve, staticCache);
    drawHeroWinterHorizon(ctx, width, height, elapsedMs);

    var cycleMs = 4600;
    var wanderDurationMs = 2850;
    var solCount = Math.max(1, hero.solutionParamsS.length);
    var cycleIndex = Math.floor(elapsedMs / cycleMs);
    var localMs = elapsedMs % cycleMs;

    var prevSolIdx = (cycleIndex + solCount - 1) % solCount;
    var targetSolIdx = cycleIndex % solCount;
    var prevS = hero.solutionParamsS[prevSolIdx];
    var targetS = hero.solutionParamsS[targetSolIdx];
    var targetSig = hero.solutionSignatures[targetSolIdx];
    var L = hero.curve.totalLength;

    var isLockedPhase = false;
    var rippleMs = -1;
    var currentPtsCurve = [];

    if (localMs < wanderDurationMs) {
      var u = localMs / wanderDurationMs;
      var moveT = smoothstep(u);
      var wanderAmp = Math.sin(u * Math.PI) * 0.095 * L;
      var phaseAngle = elapsedMs * 0.0024;
      var driftDirs = [1, -0.82, 0.94, -1.08];
      for (var i = 0; i < 4; i++) {
        var baseS = prevS[i] + MC.signedArcDelta(prevS[i], targetS[i], L) * moveT;
        var wave = Math.sin(phaseAngle + i * 1.45) * 0.55 + 0.45 * driftDirs[i];
        var s = hero.curve.wrapS(baseS + wanderAmp * wave);
        currentPtsCurve.push(hero.curve.pointAtS(s));
      }
    } else {
      isLockedPhase = true;
      rippleMs = localMs - wanderDurationMs;
      for (var j = 0; j < 4; j++) {
        currentPtsCurve.push(hero.curve.pointAtS(targetS[j]));
      }
    }

    var evaluation = MC.evaluateSquare(currentPtsCurve, hero.curve.bbox.diag);
    var sortedVerts = [
      curveToCanvas(vp, evaluation.sortedVertices[0]),
      curveToCanvas(vp, evaluation.sortedVertices[1]),
      curveToCanvas(vp, evaluation.sortedVertices[2]),
      curveToCanvas(vp, evaluation.sortedVertices[3])
    ];

    if (isLockedPhase) {
      var dimT = smoothstep(clamp(rippleMs / 240, 0, 1));
      var fadeBack = rippleMs > 1250 ? 1 - smoothstep((rippleMs - 1250) / 450) : 1;
      ctx.fillStyle = 'rgba(8, 24, 18, ' + (0.42 * dimT * fadeBack).toFixed(3) + ')';
      ctx.fillRect(0, 0, width, height);
      drawSquareRipple(ctx, targetSig, vp, rippleMs, 640);
    }

    drawDiagonals(ctx, sortedVerts, evaluation, isLockedPhase);
    drawQuadEdges(ctx, sortedVerts, evaluation, isLockedPhase, isLockedPhase ? rippleMs : 0, elapsedMs);
    drawRightAngleMarkers(ctx, sortedVerts, evaluation, isLockedPhase, [0, 0, 0, 0], elapsedMs);

    ctx.save();
    for (var k = 0; k < 4; k++) {
      var p = sortedVerts[k];
      drawFestiveBellAnchor(ctx, p.x, p.y, isLockedPhase ? 0.96 : 0.88, {
        isDragging: false,
        fineTuneDamped: false,
        locked: isLockedPhase,
        passed: evaluation.passed,
        stars: evaluation.stars
      });
    }
    ctx.restore();
  }

  // ---------------- 科普页四卡几何示意图 ----------------

  var scienceCurveCache = {};

  function getScienceCurve(levelId) {
    if (!scienceCurveCache[levelId]) {
      var lv = LD.getLevelById(levelId) || LD.LEVELS[0];
      scienceCurveCache[levelId] = {
        level: lv,
        curve: MC.createClosedCurve(lv.curve, 384)
      };
    }
    return scienceCurveCache[levelId];
  }

  function drawScienceDiagramFrame(ctx, width, height, dpr, cardIndex, elapsedMs) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var vp = computeCurveViewport(width, height, 18, null);
    drawBackdropAndGrid(ctx, width, height, vp);

    var levelId = cardIndex === 0 ? 6 : cardIndex === 2 ? 2 : 3;
    var entry = getScienceCurve(levelId);
    var curve = entry.curve;
    var sol = entry.level.solutions[0];

    drawClosedCurveStroke(ctx, curve, vp, 2.2, 0.94);
    if (!sol) return;

    var pts = sol.paramsT.map(function (t) { return curveToCanvas(vp, curve.pointAt(t)); });
    var pulse = 0.5 + 0.5 * Math.sin(elapsedMs * 0.004);

    if (cardIndex === 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(251, 191, 36, 0.13)';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.lineTo(pts[3].x, pts[3].y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
      ctx.lineWidth = 7.2;
      ctx.stroke();
      ctx.strokeStyle = COLOR_GOLD_LIGHT;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      var ev = MC.evaluateSquare(
        sol.paramsT.map(function (t) { return curve.pointAt(t); }),
        curve.bbox.diag
      );
      drawRightAngleMarkers(ctx, pts, ev, true, [0, 0, 0, 0], elapsedMs);
      for (var i = 0; i < 4; i++) {
        drawFestiveBellAnchor(ctx, pts[i].x, pts[i].y, 0.8, {
          isDragging: false,
          fineTuneDamped: false,
          locked: true,
          passed: true,
          stars: 3
        });
      }
      ctx.restore();
      return;
    }

    if (cardIndex === 2) {
      var mx = (pts[0].x + pts[2].x) * 0.5;
      var my = (pts[0].y + pts[2].y) * 0.5;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(254, 240, 138, ' + (0.36 + 0.30 * pulse).toFixed(3) + ')';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.lineTo(pts[3].x, pts[3].y);
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.stroke();

      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[3].x, pts[3].y);
      ctx.stroke();

      var u1x = pts[2].x - pts[0].x;
      var u1y = pts[2].y - pts[0].y;
      var l1 = Math.hypot(u1x, u1y) || 1;
      var u2x = pts[3].x - pts[1].x;
      var u2y = pts[3].y - pts[1].y;
      var l2 = Math.hypot(u2x, u2y) || 1;
      var sz = 10;
      var ax = (u1x / l1) * sz;
      var ay = (u1y / l1) * sz;
      var bx = (u2x / l2) * sz;
      var by = (u2y / l2) * sz;
      ctx.strokeStyle = COLOR_GOLD_LIGHT;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(mx + ax, my + ay);
      ctx.lineTo(mx + ax + bx, my + ay + by);
      ctx.lineTo(mx + bx, my + by);
      ctx.stroke();

      ctx.fillStyle = '#FFFBF2';
      ctx.beginPath();
      ctx.arc(mx, my, 3.6, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.font = '700 11px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('M · 90°', mx + 12, my - 10);

      for (var k = 0; k < 4; k++) {
        ctx.fillStyle = k % 2 === 0 ? '#34D399' : '#FBBF24';
        ctx.beginPath();
        ctx.arc(pts[k].x, pts[k].y, 4.4, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    var tracerS = ((elapsedMs * 0.00018) % 1) * curve.totalLength;
    var tracerPt = curveToCanvas(vp, curve.pointAtS(tracerS));
    ctx.save();
    ctx.fillStyle = 'rgba(251, 191, 36, ' + (0.10 + 0.08 * pulse).toFixed(3) + ')';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(254, 240, 138, ' + (0.68 + 0.30 * pulse).toFixed(3) + ')';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.fillStyle = 'rgba(251, 113, 133, 0.32)';
    ctx.beginPath();
    ctx.arc(tracerPt.x, tracerPt.y, 11, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(tracerPt.x, tracerPt.y, 4.5, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  // ---------------- 首次通关弹窗：下一关曲线静态/柔入展示 ----------------

  var NEXT_CURVE_REVEAL_MS = 550;
  var nextCurveCache = {};

  function drawNextLevelCurvePreviewFrame(ctx, width, height, dpr, nextLevelId, elapsedMs) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!nextCurveCache[nextLevelId]) {
      var lv = LD.getLevelById(nextLevelId) || LD.LEVELS[1] || LD.LEVELS[0];
      nextCurveCache[nextLevelId] = MC.createClosedCurve(lv.curve, 384);
    }
    var curve = nextCurveCache[nextLevelId];
    var finished = elapsedMs >= NEXT_CURVE_REVEAL_MS;
    var revealProgress = finished ? 1 : easeOutCubic(elapsedMs / NEXT_CURVE_REVEAL_MS);

    var bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#0E3024');
    bg.addColorStop(0.58, '#092018');
    bg.addColorStop(1, '#2D101B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    var topSafe = Math.min(34, height * 0.26);
    var botSafe = Math.min(12, height * 0.1);
    var padX = Math.max(16, width * 0.08);
    var availW = Math.max(36, width - padX * 2);
    var availH = Math.max(32, height - topSafe - botSafe);
    var curveW = Math.max(curve.bbox.width, 40);
    var curveH = Math.max(curve.bbox.height, 40);
    var baseScale = Math.min(availW / (curveW + 8), availH / (curveH + 8));
    var animScale = baseScale * lerp(0.94, 1.0, revealProgress);
    var centerX = width * 0.5;
    var centerY = topSafe + availH * 0.5;
    var vp = {
      width: width,
      height: height,
      scale: animScale,
      offsetX: centerX - curve.bbox.cx * animScale,
      offsetY: centerY - curve.bbox.cy * animScale,
      padding: botSafe
    };

    drawClosedCurveStroke(ctx, curve, vp, 2.1, lerp(0.28, 1.0, revealProgress));
    return { finished: finished, revealProgress: revealProgress };
  }

  GS.Renderer = {
    computeCurveViewport: computeCurveViewport,
    curveToCanvas: curveToCanvas,
    canvasToCurve: canvasToCurve,
    drawBackdropAndGrid: drawBackdropAndGrid,
    drawClosedCurveStroke: drawClosedCurveStroke,
    drawSnowflakeCrystal: drawSnowflakeCrystal,
    drawFestiveBellAnchor: drawFestiveBellAnchor,
    drawLandingGiftBox: drawLandingGiftBox,
    drawGameStageFrame: drawGameStageFrame,
    needsNextGameFrame: needsNextGameFrame,
    drawHomeHeroFrame: drawHomeHeroFrame,
    drawScienceDiagramFrame: drawScienceDiagramFrame,
    drawNextLevelCurvePreviewFrame: drawNextLevelCurvePreviewFrame
  };
})(typeof window !== 'undefined' ? window : global);
