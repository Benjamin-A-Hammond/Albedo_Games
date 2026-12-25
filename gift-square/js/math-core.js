// 核心几何、闭曲线、Procrustes 方正度判定与内接正方形求解器（原生 ES2017，无框架依赖）
// 1. 周期傅里叶与闭合 Catmull-Rom 样条 + 1024 点等弧长 LUT + 局部窗口防跳线拖动 + 0.35x 精调阻尼 + 自交检测
// 2. 质心极角 CCW 排序 + 退化拦截 + Procrustes 解析残差 E + 非线性评分 100*exp(-k*E) + 三星硬指标判定
//    (1★: 90% / 边差<=12% / 角差<=7.0°, 2★: 95% / 6% / 3.5°, 3★: 98.5% / 2% / 1.5°)
// 3. 两阶段内接正方形求解器（对角线空间哈希粗筛 + 4x4 阻尼牛顿/Levenberg-Marquardt 精修）
(function (root) {
  'use strict';
  var GS = (root.GiftSquare = root.GiftSquare || {});

  var TWO_PI = Math.PI * 2;
  var RAD_TO_DEG = 180 / Math.PI;
  var DEFAULT_LUT_SIZE = 1024;
  var DEFAULT_FINE_TUNE_DAMPING = 0.35;
  var DEFAULT_DRAG_WINDOW_FRACTION = 0.07;

  var GL4_NODES = [
    0.06943184420297371,
    0.33000947820757187,
    0.6699905217924281,
    0.9305681557970262
  ];
  var GL4_WEIGHTS = [
    0.17392742256872692,
    0.3260725774312731,
    0.3260725774312731,
    0.17392742256872692
  ];

  // ---------------- 闭曲线数学引擎 ----------------

  function wrapUnit(t) {
    var r = t % 1;
    return r < 0 ? r + 1 : r;
  }

  function signedArcDelta(sFrom, sTo, totalLength) {
    if (totalLength <= 0) return 0;
    var d = (sTo - sFrom) % totalLength;
    if (d > totalLength * 0.5) d -= totalLength;
    else if (d < -totalLength * 0.5) d += totalLength;
    return d;
  }

  function evalCurvePoint(spec, t) {
    var u0 = wrapUnit(t);
    if (spec.kind === 'fourier') {
      var x = spec.cx;
      var y = spec.cy;
      var phi = TWO_PI * u0;
      var len = spec.ax.length;
      for (var k = 0; k < len; k++) {
        var ang = (k + 1) * phi;
        var c = Math.cos(ang);
        var s = Math.sin(ang);
        x += spec.ax[k] * c + spec.bx[k] * s;
        y += spec.ay[k] * c + spec.by[k] * s;
      }
      return { x: x, y: y };
    }

    var pts = spec.points;
    var m = pts.length;
    var tau = spec.tension !== undefined ? spec.tension : 0.5;
    var scaled = u0 * m;
    var i = Math.floor(scaled) % m;
    var u = scaled - Math.floor(scaled);
    var pPrev = pts[(i - 1 + m) % m];
    var p0 = pts[i];
    var p1 = pts[(i + 1) % m];
    var p2 = pts[(i + 2) % m];

    var m0x = tau * (p1[0] - pPrev[0]);
    var m0y = tau * (p1[1] - pPrev[1]);
    var m1x = tau * (p2[0] - p0[0]);
    var m1y = tau * (p2[1] - p0[1]);

    var u2 = u * u;
    var u3 = u2 * u;
    var h00 = 2 * u3 - 3 * u2 + 1;
    var h10 = u3 - 2 * u2 + u;
    var h01 = -2 * u3 + 3 * u2;
    var h11 = u3 - u2;

    return {
      x: h00 * p0[0] + h10 * m0x + h01 * p1[0] + h11 * m1x,
      y: h00 * p0[1] + h10 * m0y + h01 * p1[1] + h11 * m1y
    };
  }

  function evalCurveDerivative(spec, t) {
    var u0 = wrapUnit(t);
    if (spec.kind === 'fourier') {
      var dx = 0;
      var dy = 0;
      var phi = TWO_PI * u0;
      var len = spec.ax.length;
      for (var k = 0; k < len; k++) {
        var freq = TWO_PI * (k + 1);
        var ang = (k + 1) * phi;
        var c = Math.cos(ang);
        var s = Math.sin(ang);
        dx += freq * (-spec.ax[k] * s + spec.bx[k] * c);
        dy += freq * (-spec.ay[k] * s + spec.by[k] * c);
      }
      return { x: dx, y: dy };
    }

    var pts = spec.points;
    var m = pts.length;
    var tau = spec.tension !== undefined ? spec.tension : 0.5;
    var scaled = u0 * m;
    var i = Math.floor(scaled) % m;
    var u = scaled - Math.floor(scaled);
    var pPrev = pts[(i - 1 + m) % m];
    var p0 = pts[i];
    var p1 = pts[(i + 1) % m];
    var p2 = pts[(i + 2) % m];

    var m0x = tau * (p1[0] - pPrev[0]);
    var m0y = tau * (p1[1] - pPrev[1]);
    var m1x = tau * (p2[0] - p0[0]);
    var m1y = tau * (p2[1] - p0[1]);

    var u2 = u * u;
    var dh00 = 6 * u2 - 6 * u;
    var dh10 = 3 * u2 - 4 * u + 1;
    var dh01 = -6 * u2 + 6 * u;
    var dh11 = 3 * u2 - 2 * u;

    return {
      x: m * (dh00 * p0[0] + dh10 * m0x + dh01 * p1[0] + dh11 * m1x),
      y: m * (dh00 * p0[1] + dh10 * m0y + dh01 * p1[1] + dh11 * m1y)
    };
  }

  function evalCurveSecondDerivative(spec, t) {
    var u0 = wrapUnit(t);
    if (spec.kind === 'fourier') {
      var ddx = 0;
      var ddy = 0;
      var phi = TWO_PI * u0;
      var len = spec.ax.length;
      for (var k = 0; k < len; k++) {
        var freq = TWO_PI * (k + 1);
        var f2 = freq * freq;
        var ang = (k + 1) * phi;
        var c = Math.cos(ang);
        var s = Math.sin(ang);
        ddx += -f2 * (spec.ax[k] * c + spec.bx[k] * s);
        ddy += -f2 * (spec.ay[k] * c + spec.by[k] * s);
      }
      return { x: ddx, y: ddy };
    }

    var pts = spec.points;
    var m = pts.length;
    var tau = spec.tension !== undefined ? spec.tension : 0.5;
    var scaled = u0 * m;
    var i = Math.floor(scaled) % m;
    var u = scaled - Math.floor(scaled);
    var pPrev = pts[(i - 1 + m) % m];
    var p0 = pts[i];
    var p1 = pts[(i + 1) % m];
    var p2 = pts[(i + 2) % m];

    var m0x = tau * (p1[0] - pPrev[0]);
    var m0y = tau * (p1[1] - pPrev[1]);
    var m1x = tau * (p2[0] - p0[0]);
    var m1y = tau * (p2[1] - p0[1]);

    var d2h00 = 12 * u - 6;
    var d2h10 = 6 * u - 4;
    var d2h01 = -12 * u + 6;
    var d2h11 = 6 * u - 2;
    var m2 = m * m;

    return {
      x: m2 * (d2h00 * p0[0] + d2h10 * m0x + d2h01 * p1[0] + d2h11 * m1x),
      y: m2 * (d2h00 * p0[1] + d2h10 * m0y + d2h01 * p1[1] + d2h11 * m1y)
    };
  }

  function integrateArcSegment(spec, t0, t1) {
    var dt = t1 - t0;
    var sum = 0;
    for (var g = 0; g < 4; g++) {
      var d = evalCurveDerivative(spec, t0 + dt * GL4_NODES[g]);
      sum += GL4_WEIGHTS[g] * Math.hypot(d.x, d.y);
    }
    return sum * dt;
  }

  function createClosedCurve(spec, lutSizeOpt) {
    var lutSize = typeof lutSizeOpt === 'number' ? lutSizeOpt : DEFAULT_LUT_SIZE;
    var gridN = Math.max(2048, lutSize * 2);
    var cumS = new Float64Array(gridN + 1);
    var dt = 1 / gridN;
    var acc = 0;
    var minSpeed = Infinity;

    for (var i = 0; i < gridN; i++) {
      var t0 = i * dt;
      var t1 = (i + 1) * dt;
      acc += integrateArcSegment(spec, t0, t1);
      cumS[i + 1] = acc;
      var d0 = evalCurveDerivative(spec, t0);
      var sp0 = Math.hypot(d0.x, d0.y);
      if (sp0 < minSpeed) minSpeed = sp0;
    }
    var totalLength = acc;

    var tArr = new Float64Array(lutSize);
    var sArr = new Float64Array(lutSize);
    var xArr = new Float64Array(lutSize);
    var yArr = new Float64Array(lutSize);
    var txArr = new Float64Array(lutSize);
    var tyArr = new Float64Array(lutSize);
    var kappaArr = new Float64Array(lutSize);

    var minX = Infinity;
    var maxX = -Infinity;
    var minY = Infinity;
    var maxY = -Infinity;
    var maxCurvature = 0;

    var gridIdx = 0;
    for (var j = 0; j < lutSize; j++) {
      var targetS = (j / lutSize) * totalLength;
      while (gridIdx < gridN - 1 && cumS[gridIdx + 1] < targetS) {
        gridIdx++;
      }
      var sLo = cumS[gridIdx];
      var sHi = cumS[gridIdx + 1];
      var frac = sHi > sLo ? (targetS - sLo) / (sHi - sLo) : 0;
      var ti = (gridIdx + frac) * dt;

      for (var iter = 0; iter < 2; iter++) {
        var subS = sLo + integrateArcSegment(spec, gridIdx * dt, ti);
        var dIter = evalCurveDerivative(spec, ti);
        var spIter = Math.hypot(dIter.x, dIter.y);
        if (spIter > 1e-12) {
          ti -= (subS - targetS) / spIter;
          if (ti < gridIdx * dt) ti = gridIdx * dt;
          if (ti > (gridIdx + 1) * dt) ti = (gridIdx + 1) * dt;
        }
      }

      var wrappedT = wrapUnit(ti);
      var p = evalCurvePoint(spec, wrappedT);
      var d = evalCurveDerivative(spec, wrappedT);
      var dd = evalCurveSecondDerivative(spec, wrappedT);
      var sp = Math.hypot(d.x, d.y);
      var invSp = sp > 1e-12 ? 1 / sp : 0;
      var kappa = sp > 1e-9 ? (d.x * dd.y - d.y * dd.x) / (sp * sp * sp) : 0;

      tArr[j] = wrappedT;
      sArr[j] = targetS;
      xArr[j] = p.x;
      yArr[j] = p.y;
      txArr[j] = d.x * invSp;
      tyArr[j] = d.y * invSp;
      kappaArr[j] = kappa;

      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      var absK = Math.abs(kappa);
      if (absK > maxCurvature) maxCurvature = absK;
    }

    var width = maxX - minX;
    var height = maxY - minY;
    var bbox = {
      minX: minX,
      maxX: maxX,
      minY: minY,
      maxY: maxY,
      width: width,
      height: height,
      diag: Math.hypot(width, height),
      cx: (minX + maxX) * 0.5,
      cy: (minY + maxY) * 0.5
    };

    var lut = {
      size: lutSize,
      totalLength: totalLength,
      t: tArr,
      s: sArr,
      x: xArr,
      y: yArr,
      tx: txArr,
      ty: tyArr,
      kappa: kappaArr
    };

    function wrapS(s) {
      if (totalLength <= 0) return 0;
      var r = s % totalLength;
      return r < 0 ? r + totalLength : r;
    }

    function sToT(s) {
      if (totalLength <= 0) return 0;
      var ws = wrapS(s);
      var f = (ws / totalLength) * lutSize;
      var i0 = Math.floor(f) % lutSize;
      var i1 = (i0 + 1) % lutSize;
      var fr = f - Math.floor(f);
      var tLo = tArr[i0];
      var tHi = tArr[i1];
      if (tHi < tLo) tHi += 1;
      return wrapUnit(tLo + (tHi - tLo) * fr);
    }

    function tToS(t) {
      if (totalLength <= 0) return 0;
      var wt = wrapUnit(t);
      var lo = 0;
      var hi = lutSize - 1;
      if (wt >= tArr[hi]) {
        var tailSpan = 1 - tArr[hi];
        var tailFrac = tailSpan > 1e-12 ? (wt - tArr[hi]) / tailSpan : 0;
        return wrapS(sArr[hi] + tailFrac * (totalLength - sArr[hi]));
      }
      while (lo + 1 < hi) {
        var mid = (lo + hi) >> 1;
        if (tArr[mid] <= wt) lo = mid;
        else hi = mid;
      }
      var span = tArr[hi] - tArr[lo];
      var fr = span > 1e-12 ? (wt - tArr[lo]) / span : 0;
      return wrapS(sArr[lo] + fr * (sArr[hi] - sArr[lo]));
    }

    function pointAt(t) {
      return evalCurvePoint(spec, t);
    }

    function derivativeAt(t) {
      return evalCurveDerivative(spec, t);
    }

    function sampleAtT(t) {
      var wt = wrapUnit(t);
      var pt = evalCurvePoint(spec, wt);
      var dv = evalCurveDerivative(spec, wt);
      var speed = Math.hypot(dv.x, dv.y);
      var inv = speed > 1e-12 ? 1 / speed : 0;
      return {
        s: tToS(wt),
        t: wt,
        x: pt.x,
        y: pt.y,
        tx: dv.x * inv,
        ty: dv.y * inv,
        speed: speed
      };
    }

    function sampleAtS(s) {
      var ws = wrapS(s);
      var wt = sToT(ws);
      var pt = evalCurvePoint(spec, wt);
      var dv = evalCurveDerivative(spec, wt);
      var speed = Math.hypot(dv.x, dv.y);
      var inv = speed > 1e-12 ? 1 / speed : 0;
      return {
        s: ws,
        t: wt,
        x: pt.x,
        y: pt.y,
        tx: dv.x * inv,
        ty: dv.y * inv,
        speed: speed
      };
    }

    function pointAtS(s) {
      return evalCurvePoint(spec, sToT(s));
    }

    function tangentAtS(s) {
      var dv = evalCurveDerivative(spec, sToT(s));
      var speed = Math.hypot(dv.x, dv.y);
      return speed > 1e-12 ? { x: dv.x / speed, y: dv.y / speed } : { x: 1, y: 0 };
    }

    return {
      spec: spec,
      lut: lut,
      totalLength: totalLength,
      bbox: bbox,
      minSpeed: minSpeed,
      maxCurvature: maxCurvature,
      pointAt: pointAt,
      derivativeAt: derivativeAt,
      wrapS: wrapS,
      sToT: sToT,
      tToS: tToS,
      sampleAtT: sampleAtT,
      sampleAtS: sampleAtS,
      pointAtS: pointAtS,
      tangentAtS: tangentAtS
    };
  }

  function normalizeCurveSpec(spec, targetMinOpt, targetMaxOpt, sampleCountOpt) {
    var targetMin = typeof targetMinOpt === 'number' ? targetMinOpt : 8;
    var targetMax = typeof targetMaxOpt === 'number' ? targetMaxOpt : 92;
    var sampleCount = typeof sampleCountOpt === 'number' ? sampleCountOpt : 1024;

    var minX = Infinity;
    var maxX = -Infinity;
    var minY = Infinity;
    var maxY = -Infinity;
    for (var i = 0; i < sampleCount; i++) {
      var p = evalCurvePoint(spec, i / sampleCount);
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    var w = maxX - minX;
    var h = maxY - minY;
    var span = Math.max(w, h, 1e-9);
    var targetSpan = targetMax - targetMin;
    var scale = targetSpan / span;
    var targetCenter = (targetMin + targetMax) * 0.5;
    var cxOld = (minX + maxX) * 0.5;
    var cyOld = (minY + maxY) * 0.5;

    function round6(v) {
      return Math.round(v * 1e6) / 1e6;
    }

    if (spec.kind === 'fourier') {
      return {
        kind: 'fourier',
        cx: round6((spec.cx - cxOld) * scale + targetCenter),
        cy: round6((spec.cy - cyOld) * scale + targetCenter),
        ax: spec.ax.map(function (v) { return round6(v * scale); }),
        bx: spec.bx.map(function (v) { return round6(v * scale); }),
        ay: spec.ay.map(function (v) { return round6(v * scale); }),
        by: spec.by.map(function (v) { return round6(v * scale); })
      };
    }

    return {
      kind: 'catmull-rom',
      tension: spec.tension,
      points: spec.points.map(function (pair) {
        return [
          round6((pair[0] - cxOld) * scale + targetCenter),
          round6((pair[1] - cyOld) * scale + targetCenter)
        ];
      })
    };
  }

  function refineNearestInArcInterval(curve, px, py, sCenter, halfSpan) {
    function distSqAtDelta(delta) {
      var pt = curve.pointAtS(sCenter + delta);
      var dx = pt.x - px;
      var dy = pt.y - py;
      return dx * dx + dy * dy;
    }

    var a = -halfSpan;
    var b = halfSpan;
    var invPhi = 0.6180339887498949;
    var c = b - (b - a) * invPhi;
    var d = a + (b - a) * invPhi;
    var fc = distSqAtDelta(c);
    var fd = distSqAtDelta(d);

    for (var iter = 0; iter < 14; iter++) {
      if (fc < fd) {
        b = d;
        d = c;
        fd = fc;
        c = b - (b - a) * invPhi;
        fc = distSqAtDelta(c);
      } else {
        a = c;
        c = d;
        fc = fd;
        d = a + (b - a) * invPhi;
        fd = distSqAtDelta(d);
      }
    }

    var bestDelta = (a + b) * 0.5;
    var bestD2 = distSqAtDelta(bestDelta);

    for (var nIter = 0; nIter < 3; nIter++) {
      var sample = curve.sampleAtS(sCenter + bestDelta);
      var rx = px - sample.x;
      var ry = py - sample.y;
      var step = rx * sample.tx + ry * sample.ty;
      var candDelta = Math.max(-halfSpan, Math.min(halfSpan, bestDelta + step));
      var candD2 = distSqAtDelta(candDelta);
      if (candD2 < bestD2) {
        bestDelta = candDelta;
        bestD2 = candD2;
      } else {
        break;
      }
    }

    var finalSample = curve.sampleAtS(sCenter + bestDelta);
    return Object.assign({}, finalSample, {
      distance: Math.hypot(finalSample.x - px, finalSample.y - py)
    });
  }

  function nearestPointOnCurve(curve, px, py) {
    var lut = curve.lut;
    var size = lut.size;
    var x = lut.x;
    var y = lut.y;
    var s = lut.s;
    var stepS = curve.totalLength / size;
    var d2 = new Float64Array(size);
    var bestIdx = 0;
    var bestVal = Infinity;

    for (var i = 0; i < size; i++) {
      var dx = x[i] - px;
      var dy = y[i] - py;
      var v = dx * dx + dy * dy;
      d2[i] = v;
      if (v < bestVal) {
        bestVal = v;
        bestIdx = i;
      }
    }

    var candidates = [bestIdx];
    for (var j = 0; j < size; j++) {
      var prev = d2[(j - 1 + size) % size];
      var next = d2[(j + 1) % size];
      if (d2[j] <= prev && d2[j] <= next && d2[j] <= bestVal * 2.25 + 1e-6) {
        var farEnough = true;
        for (var c = 0; c < candidates.length; c++) {
          var diff = Math.abs(j - candidates[c]);
          var cyc = Math.min(diff, size - diff);
          if (cyc < 4) {
            farEnough = false;
            break;
          }
        }
        if (farEnough) {
          candidates.push(j);
          if (candidates.length >= 4) break;
        }
      }
    }

    var bestRes = refineNearestInArcInterval(curve, px, py, s[candidates[0]], stepS * 1.6);
    for (var k = 1; k < candidates.length; k++) {
      var cand = refineNearestInArcInterval(curve, px, py, s[candidates[k]], stepS * 1.6);
      if (cand.distance < bestRes.distance) {
        bestRes = cand;
      }
    }
    return bestRes;
  }

  function snapPointToCurve(curve, px, py, snapRadius) {
    var nearest = nearestPointOnCurve(curve, px, py);
    return nearest.distance <= snapRadius ? nearest : null;
  }

  function trackDragAlongCurve(curve, currentS, prevPointer, nextPointer, options) {
    var opts = options || {};
    var L = curve.totalLength;
    var s0 = curve.wrapS(currentS);
    var windowFraction =
      opts.windowFraction !== undefined ? opts.windowFraction : DEFAULT_DRAG_WINDOW_FRACTION;
    var halfWindow = Math.max(1e-6, Math.min(L * 0.25, L * windowFraction));
    var breakawayDistance =
      opts.breakawayDistance !== undefined ? opts.breakawayDistance : curve.bbox.diag * 0.25;
    var fineTuneActive = Boolean(opts.fineTuneActive);
    var fineTuneDamping =
      opts.fineTuneDamping !== undefined ? opts.fineTuneDamping : DEFAULT_FINE_TUNE_DAMPING;
    var fastFlickThreshold =
      opts.fastFlickThreshold !== undefined ? opts.fastFlickThreshold : curve.bbox.diag * 0.08;

    var curSample = curve.sampleAtS(s0);
    var dx = nextPointer.x - prevPointer.x;
    var dy = nextPointer.y - prevPointer.y;
    var pointerStep = Math.hypot(dx, dy);

    if (fineTuneActive && pointerStep < fastFlickThreshold) {
      var rawTangentDelta = dx * curSample.tx + dy * curSample.ty;
      var dampedDelta = Math.max(-halfWindow, Math.min(halfWindow, rawTangentDelta * fineTuneDamping));
      var nextS = curve.wrapS(s0 + dampedDelta);
      var dampedSample = curve.sampleAtS(nextS);
      return Object.assign({}, dampedSample, {
        deltaS: signedArcDelta(s0, dampedSample.s, L),
        distToPointer: Math.hypot(dampedSample.x - nextPointer.x, dampedSample.y - nextPointer.y),
        damped: true,
        jumped: false
      });
    }

    var stepS = L / curve.lut.size;
    var sampleSteps = Math.max(6, Math.ceil((2 * halfWindow) / stepS));
    var bestDelta = 0;
    var bestD2 = Infinity;

    for (var i = 0; i <= sampleSteps; i++) {
      var delta = -halfWindow + (2 * halfWindow * i) / sampleSteps;
      var p = curve.pointAtS(s0 + delta);
      var ex = p.x - nextPointer.x;
      var ey = p.y - nextPointer.y;
      var d2 = ex * ex + ey * ey;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestDelta = delta;
      }
    }

    var projDelta = Math.max(-halfWindow, Math.min(halfWindow, dx * curSample.tx + dy * curSample.ty));
    var projP = curve.pointAtS(s0 + projDelta);
    var projD2 =
      (projP.x - nextPointer.x) * (projP.x - nextPointer.x) +
      (projP.y - nextPointer.y) * (projP.y - nextPointer.y);
    if (projD2 < bestD2) {
      bestD2 = projD2;
      bestDelta = projDelta;
    }

    var localRefineHalf = Math.min(halfWindow, ((2 * halfWindow) / sampleSteps) * 1.5);
    var refined = refineNearestInArcInterval(
      curve,
      nextPointer.x,
      nextPointer.y,
      s0 + bestDelta,
      localRefineHalf
    );
    var chosen = refined;
    var clampedDelta = signedArcDelta(s0, refined.s, L);
    if (Math.abs(clampedDelta) > halfWindow) {
      var edgeS = curve.wrapS(s0 + (clampedDelta > 0 ? halfWindow : -halfWindow));
      var edgeSample = curve.sampleAtS(edgeS);
      chosen = Object.assign({}, edgeSample, {
        distance: Math.hypot(edgeSample.x - nextPointer.x, edgeSample.y - nextPointer.y)
      });
    }

    var jumped = false;
    if (chosen.distance > breakawayDistance) {
      var globalBest = nearestPointOnCurve(curve, nextPointer.x, nextPointer.y);
      if (globalBest.distance < chosen.distance * 0.45) {
        chosen = globalBest;
        jumped = true;
      }
    }

    return {
      s: chosen.s,
      t: chosen.t,
      x: chosen.x,
      y: chosen.y,
      tx: chosen.tx,
      ty: chosen.ty,
      speed: chosen.speed,
      deltaS: signedArcDelta(s0, chosen.s, L),
      distToPointer: chosen.distance,
      damped: false,
      jumped: jumped
    };
  }

  function segmentIntersection(ax, ay, bx, by, cx, cy, dx, dy) {
    if (
      Math.max(ax, bx) < Math.min(cx, dx) - 1e-12 ||
      Math.max(cx, dx) < Math.min(ax, bx) - 1e-12 ||
      Math.max(ay, by) < Math.min(cy, dy) - 1e-12 ||
      Math.max(cy, dy) < Math.min(ay, by) - 1e-12
    ) {
      return null;
    }
    var rX = bx - ax;
    var rY = by - ay;
    var sX = dx - cx;
    var sY = dy - cy;
    var denom = rX * sY - rY * sX;
    var qpx = cx - ax;
    var qpy = cy - ay;

    if (Math.abs(denom) < 1e-12) {
      var cross = qpx * rY - qpy * rX;
      if (Math.abs(cross) > 1e-9) return null;
      var rr = rX * rX + rY * rY;
      if (rr < 1e-12) return null;
      var t0 = (qpx * rX + qpy * rY) / rr;
      var t1 = ((dx - ax) * rX + (dy - ay) * rY) / rr;
      var lo = Math.max(0, Math.min(t0, t1));
      var hi = Math.min(1, Math.max(t0, t1));
      if (lo <= hi + 1e-12) {
        var tm = (lo + hi) * 0.5;
        return { x: ax + tm * rX, y: ay + tm * rY };
      }
      return null;
    }

    var t = (qpx * sY - qpy * sX) / denom;
    var u = (qpx * rY - qpy * rX) / denom;
    if (t >= -1e-12 && t <= 1 + 1e-12 && u >= -1e-12 && u <= 1 + 1e-12) {
      return { x: ax + t * rX, y: ay + t * rY };
    }
    return null;
  }

  function checkCurveSelfIntersection(curve, sampleCountOpt, minArcFractionOpt) {
    var sampleCount = typeof sampleCountOpt === 'number' ? sampleCountOpt : 360;
    var minArcFraction = typeof minArcFractionOpt === 'number' ? minArcFractionOpt : 0.025;
    var n = Math.max(32, sampleCount);
    var xs = new Float64Array(n);
    var ys = new Float64Array(n);
    for (var i = 0; i < n; i++) {
      var p = curve.pointAtS((i / n) * curve.totalLength);
      xs[i] = p.x;
      ys[i] = p.y;
    }

    var intersections = [];
    var minNonLocalClearance = Infinity;
    var minIdxGap = Math.max(2, Math.floor(n * minArcFraction));

    for (var a = 0; a < n; a++) {
      var aNext = (a + 1) % n;
      var ax = xs[a];
      var ay = ys[a];
      var bx = xs[aNext];
      var by = ys[aNext];

      for (var b = a + 2; b < n; b++) {
        if (a === 0 && b === n - 1) continue;
        var bNext = (b + 1) % n;
        var hit = segmentIntersection(ax, ay, bx, by, xs[b], ys[b], xs[bNext], ys[bNext]);
        if (hit) {
          intersections.push({ i: a, j: b, point: hit });
        }
        var cycGap = Math.min(b - a, n - (b - a));
        if (cycGap >= minIdxGap) {
          var dist = Math.hypot(ax - xs[b], ay - ys[b]);
          if (dist < minNonLocalClearance) {
            minNonLocalClearance = dist;
          }
        }
      }
    }

    return {
      hasSelfIntersection: intersections.length > 0,
      intersections: intersections,
      minNonLocalClearance: isFinite(minNonLocalClearance) ? minNonLocalClearance : 0
    };
  }

  // ---------------- 方正度严格量化与星级判定 ----------------

  var SQUARENESS_K = -Math.log(0.95) / 0.025;
  var DEGENERATE_MIN_SIDE_RATIO = 0.1;
  var PASS_MIN_SCORE = 90.0;
  var STAR_2_MIN_SCORE = 95.0;
  var STAR_3_MIN_SCORE = 98.5;
  var FINE_TUNE_AUTO_SCORE = 88.0;
  var EDGE_BALANCED_RATIO = 0.035;
  var RIGHT_ANGLE_SNAP_DEG = 1.5;
  var RIGHT_ANGLE_PREVIEW_DEG = 5.5;

  var STAR_THRESHOLDS = [
    { stars: 3, minScore: STAR_3_MIN_SCORE, maxSideDiffRatio: 0.02, maxAngleDiffDeg: 1.5, title: '托普利茨之眼' },
    { stars: 2, minScore: STAR_2_MIN_SCORE, maxSideDiffRatio: 0.06, maxAngleDiffDeg: 3.5, title: '几何直觉' },
    { stars: 1, minScore: PASS_MIN_SCORE, maxSideDiffRatio: 0.12, maxAngleDiffDeg: 7.0, title: '秩序初现' }
  ];

  function normalizeAngleMod90(deg) {
    var r = deg % 90;
    if (r < 0) r += 90;
    if (r >= 90 - 1e-9 || Math.abs(r) < 1e-12) r = 0;
    return r;
  }

  function angularDiffMod90(aDeg, bDeg) {
    var a = normalizeAngleMod90(aDeg);
    var b = normalizeAngleMod90(bDeg);
    var d = Math.abs(a - b);
    return Math.min(d, 90 - d);
  }

  function quadSignedArea(v) {
    var area2 = 0;
    for (var i = 0; i < 4; i++) {
      var a = v[i];
      var b = v[(i + 1) % 4];
      area2 += a.x * b.y - b.x * a.y;
    }
    return area2 * 0.5;
  }

  function sortQuadVerticesCCW(pts) {
    if (!pts || pts.length !== 4) {
      throw new Error('sortQuadVerticesCCW expects 4 points');
    }
    var cx = (pts[0].x + pts[1].x + pts[2].x + pts[3].x) * 0.25;
    var cy = (pts[0].y + pts[1].y + pts[2].y + pts[3].y) * 0.25;

    var items = [0, 1, 2, 3].map(function (idx) {
      var dx = pts[idx].x - cx;
      var dy = pts[idx].y - cy;
      return {
        idx: idx,
        pt: pts[idx],
        angle: Math.atan2(dy, dx),
        r2: dx * dx + dy * dy
      };
    });

    items.sort(function (a, b) {
      if (a.angle !== b.angle) return a.angle - b.angle;
      if (a.r2 !== b.r2) return a.r2 - b.r2;
      return a.idx - b.idx;
    });

    var verts = [items[0].pt, items[1].pt, items[2].pt, items[3].pt];
    var indices = [items[0].idx, items[1].idx, items[2].idx, items[3].idx];

    var area = quadSignedArea(verts);
    if (area < 0) {
      var tmpV = verts[1];
      verts[1] = verts[3];
      verts[3] = tmpV;
      var tmpI = indices[1];
      indices[1] = indices[3];
      indices[3] = tmpI;
      area = -area;
    }

    return {
      vertices: verts,
      originalIndices: indices,
      centroid: { x: cx, y: cy },
      signedArea: area
    };
  }

  function computeSquareSignature(vertices) {
    var sorted = sortQuadVerticesCCW(vertices);
    var v = sorted.vertices;
    var centroid = sorted.centroid;
    var sumRe = 0;
    var sumIm = 0;
    for (var k = 0; k < 4; k++) {
      var zx = v[k].x - centroid.x;
      var zy = v[k].y - centroid.y;
      if (k === 0) {
        sumRe += zx;
        sumIm += zy;
      } else if (k === 1) {
        sumRe += zy;
        sumIm -= zx;
      } else if (k === 2) {
        sumRe -= zx;
        sumIm -= zy;
      } else {
        sumRe -= zy;
        sumIm += zx;
      }
    }
    var cRe = sumRe * 0.25;
    var cIm = sumIm * 0.25;
    var radius = Math.hypot(cRe, cIm);
    var side = radius * Math.SQRT2;
    var angleDeg = normalizeAngleMod90(Math.atan2(cIm, cRe) * RAD_TO_DEG + 45);
    return { cx: centroid.x, cy: centroid.y, side: side, angleDeg: angleDeg };
  }

  function isSameSquareSignature(a, b, tolOpt) {
    var tol = tolOpt || {};
    var refSide = Math.max(a.side, b.side, 1e-9);
    var centerTol = tol.center !== undefined ? tol.center : Math.max(2.0, 0.08 * refSide);
    var sideRatioTol = tol.sideRatio !== undefined ? tol.sideRatio : 0.08;
    var angleTol = tol.angleDeg !== undefined ? tol.angleDeg : 6.0;

    var dCenter = Math.hypot(a.cx - b.cx, a.cy - b.cy);
    if (dCenter > centerTol) return false;
    var dSideRatio = Math.abs(a.side - b.side) / refSide;
    if (dSideRatio > sideRatioTol) return false;
    var dAngle = angularDiffMod90(a.angleDeg, b.angleDeg);
    return dAngle <= angleTol;
  }

  function matchDiscoveredSolution(evaluation, solutions, tolOpt) {
    if (!evaluation.passed || evaluation.isDegenerate) return -1;
    var sig = {
      cx: evaluation.idealSquare.cx,
      cy: evaluation.idealSquare.cy,
      side: evaluation.idealSquare.side,
      angleDeg: evaluation.idealSquare.angleDeg
    };
    var bestIdx = -1;
    var bestMetric = Infinity;
    for (var i = 0; i < solutions.length; i++) {
      if (isSameSquareSignature(sig, solutions[i], tolOpt)) {
        var d =
          Math.hypot(sig.cx - solutions[i].cx, sig.cy - solutions[i].cy) +
          Math.abs(sig.side - solutions[i].side) +
          angularDiffMod90(sig.angleDeg, solutions[i].angleDeg) * 0.25;
        if (d < bestMetric) {
          bestMetric = d;
          bestIdx = i;
        }
      }
    }
    return bestIdx;
  }

  function evaluateSquare(points, bboxDiag, optionsOpt) {
    var options = optionsOpt || {};
    var sorted = sortQuadVerticesCCW(points);
    var vertices = sorted.vertices;
    var originalIndices = sorted.originalIndices;
    var centroid = sorted.centroid;
    var signedArea = sorted.signedArea;

    var s0 = Math.hypot(vertices[1].x - vertices[0].x, vertices[1].y - vertices[0].y);
    var s1 = Math.hypot(vertices[2].x - vertices[1].x, vertices[2].y - vertices[1].y);
    var s2 = Math.hypot(vertices[3].x - vertices[2].x, vertices[3].y - vertices[2].y);
    var s3 = Math.hypot(vertices[0].x - vertices[3].x, vertices[0].y - vertices[3].y);
    var sides = [s0, s1, s2, s3];
    var meanSide = (s0 + s1 + s2 + s3) * 0.25;
    var minSide = Math.min(s0, s1, s2, s3);
    var maxSide = Math.max(s0, s1, s2, s3);

    var sumZ2 = 0;
    var sumRe = 0;
    var sumIm = 0;
    for (var k = 0; k < 4; k++) {
      var zx = vertices[k].x - centroid.x;
      var zy = vertices[k].y - centroid.y;
      sumZ2 += zx * zx + zy * zy;
      if (k === 0) {
        sumRe += zx;
        sumIm += zy;
      } else if (k === 1) {
        sumRe += zy;
        sumIm -= zx;
      } else if (k === 2) {
        sumRe -= zx;
        sumIm -= zy;
      } else {
        sumRe -= zy;
        sumIm += zx;
      }
    }

    var cRe = sumRe * 0.25;
    var cIm = sumIm * 0.25;
    var idealVerts = [
      { x: centroid.x + cRe, y: centroid.y + cIm },
      { x: centroid.x - cIm, y: centroid.y + cRe },
      { x: centroid.x - cRe, y: centroid.y - cIm },
      { x: centroid.x + cIm, y: centroid.y - cRe }
    ];

    var errSq = 0;
    for (var m = 0; m < 4; m++) {
      var dx = vertices[m].x - idealVerts[m].x;
      var dy = vertices[m].y - idealVerts[m].y;
      errSq += dx * dx + dy * dy;
    }

    var residualE = sumZ2 > 1e-18 ? Math.min(1, Math.sqrt(errSq / sumZ2)) : 1;
    var idealRadius = Math.hypot(cRe, cIm);
    var idealSide = idealRadius * Math.SQRT2;
    var idealAngleDeg = normalizeAngleMod90(Math.atan2(cIm, cRe) * RAD_TO_DEG + 45);

    var sideDiffRatio = meanSide > 1e-12 ? (maxSide - minSide) / meanSide : 1;
    var sideDiffPct = sideDiffRatio * 100;

    var anglesDeg = [0, 0, 0, 0];
    var angleErrorsDeg = [90, 90, 90, 90];
    var maxAngleDiffDeg = 0;
    for (var i = 0; i < 4; i++) {
      var prev = vertices[(i + 3) % 4];
      var curr = vertices[i];
      var next = vertices[(i + 1) % 4];
      var ux = prev.x - curr.x;
      var uy = prev.y - curr.y;
      var vx = next.x - curr.x;
      var vy = next.y - curr.y;
      var uLen = Math.hypot(ux, uy);
      var vLen = Math.hypot(vx, vy);
      if (uLen < 1e-12 || vLen < 1e-12) {
        anglesDeg[i] = 0;
        angleErrorsDeg[i] = 90;
      } else {
        var dot = vx * ux + vy * uy;
        var cross = vx * uy - vy * ux;
        var ang = Math.atan2(cross, dot);
        if (ang < 0) ang += TWO_PI;
        var deg = ang * RAD_TO_DEG;
        anglesDeg[i] = deg;
        angleErrorsDeg[i] = Math.abs(deg - 90);
      }
      if (angleErrorsDeg[i] > maxAngleDiffDeg) {
        maxAngleDiffDeg = angleErrorsDeg[i];
      }
    }

    var d1x = vertices[2].x - vertices[0].x;
    var d1y = vertices[2].y - vertices[0].y;
    var d2x = vertices[3].x - vertices[1].x;
    var d2y = vertices[3].y - vertices[1].y;
    var d1 = Math.hypot(d1x, d1y);
    var d2 = Math.hypot(d2x, d2y);
    var m1x = (vertices[0].x + vertices[2].x) * 0.5;
    var m1y = (vertices[0].y + vertices[2].y) * 0.5;
    var m2x = (vertices[1].x + vertices[3].x) * 0.5;
    var m2y = (vertices[1].y + vertices[3].y) * 0.5;
    var midDist = Math.hypot(m1x - m2x, m1y - m2y);
    var orthoErrorDeg = 90;
    if (d1 > 1e-12 && d2 > 1e-12) {
      var cosA = Math.max(-1, Math.min(1, (d1x * d2x + d1y * d2y) / (d1 * d2)));
      orthoErrorDeg = Math.abs(Math.acos(cosA) * RAD_TO_DEG - 90);
    }

    var minAllowedSide = Math.max(
      bboxDiag * DEGENERATE_MIN_SIDE_RATIO,
      options.minSideAbsolute !== undefined ? options.minSideAbsolute : 0
    );
    var isDegenerate = false;
    var degenerateReason = null;
    if (minSide < minAllowedSide || sumZ2 < 1e-12) {
      isDegenerate = true;
      degenerateReason = 'too_small';
    } else if (signedArea < 1e-6 * meanSide * meanSide) {
      isDegenerate = true;
      degenerateReason = 'collinear';
    }

    var rawScore = 100 * Math.exp(-SQUARENESS_K * residualE);
    var score = isDegenerate ? 0 : Math.max(0, Math.min(100, rawScore));

    var stars = 0;
    var title = '';
    if (!isDegenerate) {
      for (var st = 0; st < STAR_THRESHOLDS.length; st++) {
        var spec = STAR_THRESHOLDS[st];
        if (
          score >= spec.minScore &&
          sideDiffRatio <= spec.maxSideDiffRatio &&
          maxAngleDiffDeg <= spec.maxAngleDiffDeg
        ) {
          stars = spec.stars;
          title = spec.title;
          break;
        }
      }
    }

    var edgeDeviations = [0, 0, 0, 0];
    var edgeStates = ['balanced', 'balanced', 'balanced', 'balanced'];
    var isPerfectVisual = !isDegenerate && stars === 3;
    for (var e = 0; e < 4; e++) {
      var dev = meanSide > 1e-12 ? (sides[e] - meanSide) / meanSide : 0;
      edgeDeviations[e] = dev;
      if (isPerfectVisual) {
        edgeStates[e] = 'perfect';
      } else if (dev > EDGE_BALANCED_RATIO) {
        edgeStates[e] = 'long';
      } else if (dev < -EDGE_BALANCED_RATIO) {
        edgeStates[e] = 'short';
      } else {
        edgeStates[e] = 'balanced';
      }
    }

    return {
      sortedVertices: vertices,
      originalIndices: originalIndices,
      centroid: centroid,
      sides: sides,
      meanSide: meanSide,
      minSide: minSide,
      maxSide: maxSide,
      edgeDeviations: edgeDeviations,
      edgeStates: edgeStates,
      anglesDeg: anglesDeg,
      angleErrorsDeg: angleErrorsDeg,
      sideDiffRatio: sideDiffRatio,
      sideDiffPct: sideDiffPct,
      maxAngleDiffDeg: maxAngleDiffDeg,
      residualE: residualE,
      score: score,
      isDegenerate: isDegenerate,
      degenerateReason: degenerateReason,
      stars: stars,
      passed: stars >= 1,
      title: title,
      autoFineTune: !isDegenerate && score >= FINE_TUNE_AUTO_SCORE,
      idealSquare: {
        cx: centroid.x,
        cy: centroid.y,
        side: idealSide,
        angleDeg: idealAngleDeg,
        vertices: idealVerts
      },
      diagonals: {
        d1: d1,
        d2: d2,
        midDist: midDist,
        orthoErrorDeg: orthoErrorDeg
      }
    };
  }

  // ---------------- 内接正方形 4x4 阻尼牛顿/LM 精修与粗筛求解器 ----------------

  function solveLinear4x4(A, b) {
    var M = new Float64Array(20);
    for (var r = 0; r < 4; r++) {
      for (var c = 0; c < 4; c++) {
        M[r * 5 + c] = A[r * 4 + c];
      }
      M[r * 5 + 4] = b[r];
    }

    for (var col = 0; col < 4; col++) {
      var pivotRow = col;
      var maxAbs = Math.abs(M[col * 5 + col]);
      for (var rr = col + 1; rr < 4; rr++) {
        var v = Math.abs(M[rr * 5 + col]);
        if (v > maxAbs) {
          maxAbs = v;
          pivotRow = rr;
        }
      }
      if (maxAbs < 1e-16) return null;
      if (pivotRow !== col) {
        for (var cc = col; cc < 5; cc++) {
          var tmp = M[col * 5 + cc];
          M[col * 5 + cc] = M[pivotRow * 5 + cc];
          M[pivotRow * 5 + cc] = tmp;
        }
      }
      var diag = M[col * 5 + col];
      for (var r2 = col + 1; r2 < 4; r2++) {
        var factor = M[r2 * 5 + col] / diag;
        for (var c2 = col + 1; c2 < 5; c2++) {
          M[r2 * 5 + c2] -= factor * M[col * 5 + c2];
        }
      }
    }

    var x = new Float64Array(4);
    for (var rb = 3; rb >= 0; rb--) {
      var sum = M[rb * 5 + 4];
      for (var cb = rb + 1; cb < 4; cb++) {
        sum -= M[rb * 5 + cb] * x[cb];
      }
      x[rb] = sum / M[rb * 5 + rb];
    }
    return x;
  }

  function evalSquareSystem(curve, t, outF) {
    var p0 = curve.pointAt(t[0]);
    var p1 = curve.pointAt(t[1]);
    var p2 = curve.pointAt(t[2]);
    var p3 = curve.pointAt(t[3]);
    var f0 = p0.x + p2.x - p1.x - p3.x;
    var f1 = p0.y + p2.y - p1.y - p3.y;
    var f2 = p3.x - p1.x + (p2.y - p0.y);
    var f3 = p3.y - p1.y - (p2.x - p0.x);
    outF[0] = f0;
    outF[1] = f1;
    outF[2] = f2;
    outF[3] = f3;
    return { p0: p0, p1: p1, p2: p2, p3: p3, norm2: Math.hypot(f0, f1, f2, f3) };
  }

  function evalSquareJacobian(curve, t, outJ) {
    var d0 = curve.derivativeAt(t[0]);
    var d1 = curve.derivativeAt(t[1]);
    var d2 = curve.derivativeAt(t[2]);
    var d3 = curve.derivativeAt(t[3]);
    outJ[0] = d0.x; outJ[1] = -d1.x; outJ[2] = d2.x; outJ[3] = -d3.x;
    outJ[4] = d0.y; outJ[5] = -d1.y; outJ[6] = d2.y; outJ[7] = -d3.y;
    outJ[8] = -d0.y; outJ[9] = -d1.x; outJ[10] = d2.y; outJ[11] = d3.x;
    outJ[12] = d0.x; outJ[13] = -d1.y; outJ[14] = -d2.x; outJ[15] = d3.y;
  }

  function refineSquareNewtonLM(curve, initialT, optionsOpt) {
    var options = optionsOpt || {};
    var maxIterations = options.maxIterations !== undefined ? options.maxIterations : 28;
    var residualTolerance = options.residualTolerance !== undefined ? options.residualTolerance : 1e-8;
    var minSideRatio = options.minSideRatio !== undefined ? options.minSideRatio : 0.1;

    var curT = [
      wrapUnit(initialT[0]),
      wrapUnit(initialT[1]),
      wrapUnit(initialT[2]),
      wrapUnit(initialT[3])
    ];

    var F = new Float64Array(4);
    var J = new Float64Array(16);
    var JTJ = new Float64Array(16);
    var negJTF = new Float64Array(4);
    var candF = new Float64Array(4);

    var curEval = evalSquareSystem(curve, curT, F);
    var lambda = 1e-4;

    for (var iter = 0; iter < maxIterations; iter++) {
      if (curEval.norm2 < 1e-13) break;
      evalSquareJacobian(curve, curT, J);

      if (lambda <= 1e-8 && curEval.norm2 < 0.25) {
        var negF = new Float64Array([-F[0], -F[1], -F[2], -F[3]]);
        var newtonStep = solveLinear4x4(J, negF);
        if (newtonStep) {
          var maxN = Math.max(
            Math.abs(newtonStep[0]),
            Math.abs(newtonStep[1]),
            Math.abs(newtonStep[2]),
            Math.abs(newtonStep[3])
          );
          if (maxN < 0.08) {
            var candTN = [
              wrapUnit(curT[0] + newtonStep[0]),
              wrapUnit(curT[1] + newtonStep[1]),
              wrapUnit(curT[2] + newtonStep[2]),
              wrapUnit(curT[3] + newtonStep[3])
            ];
            var nextEvalN = evalSquareSystem(curve, candTN, candF);
            if (nextEvalN.norm2 < curEval.norm2) {
              curT = candTN;
              curEval = nextEvalN;
              F.set(candF);
              lambda = Math.max(1e-13, lambda * 0.2);
              if (maxN < 1e-14) break;
              continue;
            }
          }
        }
      }

      for (var i = 0; i < 4; i++) {
        var rhs = 0;
        for (var r = 0; r < 4; r++) rhs -= J[r * 4 + i] * F[r];
        negJTF[i] = rhs;
        for (var j = i; j < 4; j++) {
          var sum = 0;
          for (var r2 = 0; r2 < 4; r2++) sum += J[r2 * 4 + i] * J[r2 * 4 + j];
          JTJ[i * 4 + j] = sum;
          JTJ[j * 4 + i] = sum;
        }
      }

      var accepted = false;
      for (var retry = 0; retry < 8; retry++) {
        var damped = new Float64Array(JTJ);
        for (var d = 0; d < 4; d++) {
          var scale = Math.max(1e-6, JTJ[d * 4 + d]);
          damped[d * 4 + d] += lambda * scale;
        }
        var step = solveLinear4x4(damped, negJTF);
        if (!step) {
          lambda *= 10;
          continue;
        }
        var maxS = Math.max(
          Math.abs(step[0]),
          Math.abs(step[1]),
          Math.abs(step[2]),
          Math.abs(step[3])
        );
        var scaleStep = maxS > 0.08 ? 0.08 / maxS : 1;
        var candT = [
          wrapUnit(curT[0] + step[0] * scaleStep),
          wrapUnit(curT[1] + step[1] * scaleStep),
          wrapUnit(curT[2] + step[2] * scaleStep),
          wrapUnit(curT[3] + step[3] * scaleStep)
        ];
        var nextEval = evalSquareSystem(curve, candT, candF);
        if (nextEval.norm2 < curEval.norm2) {
          curT = candT;
          curEval = nextEval;
          F.set(candF);
          lambda = Math.max(1e-13, lambda * 0.25);
          accepted = true;
          break;
        }
        lambda *= 8;
        if (lambda > 1e12) break;
      }
      if (!accepted) break;
    }

    var pts = [curEval.p0, curEval.p1, curEval.p2, curEval.p3];
    var evalSq = evaluateSquare(pts, curve.bbox.diag);
    if (evalSq.isDegenerate) return null;

    var side = evalSq.meanSide;
    var sideToDiagRatio = curve.bbox.diag > 1e-12 ? side / curve.bbox.diag : 0;
    if (sideToDiagRatio < minSideRatio) return null;

    var equationResidual = side > 1e-12 ? curEval.norm2 / side : 1;
    if (equationResidual > residualTolerance || evalSq.residualE > residualTolerance) {
      return null;
    }

    var sortedT = [
      curT[evalSq.originalIndices[0]],
      curT[evalSq.originalIndices[1]],
      curT[evalSq.originalIndices[2]],
      curT[evalSq.originalIndices[3]]
    ];
    var sortedS = [
      curve.tToS(sortedT[0]),
      curve.tToS(sortedT[1]),
      curve.tToS(sortedT[2]),
      curve.tToS(sortedT[3])
    ];
    for (var a = 0; a < 4; a++) {
      for (var b = a + 1; b < 4; b++) {
        if (Math.abs(signedArcDelta(sortedS[a], sortedS[b], curve.totalLength)) < curve.totalLength * 1e-4) {
          return null;
        }
      }
    }

    var minIdx = 0;
    for (var mi = 1; mi < 4; mi++) {
      if (sortedT[mi] < sortedT[minIdx]) minIdx = mi;
    }
    var canonT = [
      sortedT[minIdx],
      sortedT[(minIdx + 1) % 4],
      sortedT[(minIdx + 2) % 4],
      sortedT[(minIdx + 3) % 4]
    ];
    var canonS = [
      sortedS[minIdx],
      sortedS[(minIdx + 1) % 4],
      sortedS[(minIdx + 2) % 4],
      sortedS[(minIdx + 3) % 4]
    ];
    var canonV = [
      evalSq.sortedVertices[minIdx],
      evalSq.sortedVertices[(minIdx + 1) % 4],
      evalSq.sortedVertices[(minIdx + 2) % 4],
      evalSq.sortedVertices[(minIdx + 3) % 4]
    ];

    return {
      cx: evalSq.idealSquare.cx,
      cy: evalSq.idealSquare.cy,
      side: evalSq.idealSquare.side,
      angleDeg: evalSq.idealSquare.angleDeg,
      paramsT: canonT,
      paramsS: canonS,
      vertices: canonV,
      equationResidual: equationResidual,
      residualE: evalSq.residualE,
      sideDiffRatio: evalSq.sideDiffRatio,
      maxAngleDiffDeg: evalSq.maxAngleDiffDeg,
      sideToDiagRatio: sideToDiagRatio
    };
  }

  GS.MathCore = {
    DEFAULT_LUT_SIZE: DEFAULT_LUT_SIZE,
    DEFAULT_FINE_TUNE_DAMPING: DEFAULT_FINE_TUNE_DAMPING,
    DEFAULT_DRAG_WINDOW_FRACTION: DEFAULT_DRAG_WINDOW_FRACTION,
    SQUARENESS_K: SQUARENESS_K,
    DEGENERATE_MIN_SIDE_RATIO: DEGENERATE_MIN_SIDE_RATIO,
    PASS_MIN_SCORE: PASS_MIN_SCORE,
    STAR_2_MIN_SCORE: STAR_2_MIN_SCORE,
    STAR_3_MIN_SCORE: STAR_3_MIN_SCORE,
    FINE_TUNE_AUTO_SCORE: FINE_TUNE_AUTO_SCORE,
    EDGE_BALANCED_RATIO: EDGE_BALANCED_RATIO,
    RIGHT_ANGLE_SNAP_DEG: RIGHT_ANGLE_SNAP_DEG,
    RIGHT_ANGLE_PREVIEW_DEG: RIGHT_ANGLE_PREVIEW_DEG,
    STAR_THRESHOLDS: STAR_THRESHOLDS,
    wrapUnit: wrapUnit,
    signedArcDelta: signedArcDelta,
    evalCurvePoint: evalCurvePoint,
    evalCurveDerivative: evalCurveDerivative,
    createClosedCurve: createClosedCurve,
    normalizeCurveSpec: normalizeCurveSpec,
    nearestPointOnCurve: nearestPointOnCurve,
    snapPointToCurve: snapPointToCurve,
    trackDragAlongCurve: trackDragAlongCurve,
    checkCurveSelfIntersection: checkCurveSelfIntersection,
    normalizeAngleMod90: normalizeAngleMod90,
    angularDiffMod90: angularDiffMod90,
    sortQuadVerticesCCW: sortQuadVerticesCCW,
    computeSquareSignature: computeSquareSignature,
    isSameSquareSignature: isSameSquareSignature,
    matchDiscoveredSolution: matchDiscoveredSolution,
    evaluateSquare: evaluateSquare,
    refineSquareNewtonLM: refineSquareNewtonLM
  };
})(typeof window !== 'undefined' ? window : global);
