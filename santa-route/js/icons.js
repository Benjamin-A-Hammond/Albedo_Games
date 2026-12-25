(function (global) {
  'use strict';

  var ns = global.SantaRoute || (global.SantaRoute = {});

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderWinterElderEmblem(size) {
    var s = size || 40;
    var r = Math.round(s * 0.28);
    var eye = Math.max(2, s * 0.06);
    var bell = Math.round(s * 0.3);
    return (
      '<div style="position:relative;width:' + s + 'px;height:' + s + 'px;border-radius:' + r + 'px;' +
      'background:linear-gradient(145deg,#df2638 0%,#8f101e 100%);' +
      'border:1px solid rgba(255,224,138,0.82);box-shadow:0 4px 16px rgba(223,38,56,0.48);flex-shrink:0;">' +
        '<div style="position:absolute;left:' + (s * 0.26) + 'px;top:' + (s * 0.11) + 'px;width:' + (s * 0.44) + 'px;height:' + (s * 0.3) + 'px;background:#ff3b4e;border-radius:12px 12px 2px 2px;"></div>' +
        '<div style="position:absolute;right:' + (s * 0.14) + 'px;top:' + (s * 0.09) + 'px;width:' + (s * 0.16) + 'px;height:' + (s * 0.16) + 'px;border-radius:999px;background:#ffffff;"></div>' +
        '<div style="position:absolute;left:' + (s * 0.2) + 'px;top:' + (s * 0.33) + 'px;width:' + (s * 0.56) + 'px;height:' + (s * 0.12) + 'px;border-radius:999px;background:#fffdf8;"></div>' +
        '<div style="position:absolute;left:' + (s * 0.3) + 'px;top:' + (s * 0.42) + 'px;width:' + (s * 0.36) + 'px;height:' + (s * 0.26) + 'px;border-radius:8px;background:#ffd7ba;"></div>' +
        '<div style="position:absolute;left:' + (s * 0.39) + 'px;top:' + (s * 0.51) + 'px;width:' + eye + 'px;height:' + eye + 'px;border-radius:999px;background:#2e1114;"></div>' +
        '<div style="position:absolute;left:' + (s * 0.53) + 'px;top:' + (s * 0.51) + 'px;width:' + eye + 'px;height:' + eye + 'px;border-radius:999px;background:#2e1114;"></div>' +
        '<div style="position:absolute;left:' + (s * 0.24) + 'px;top:' + (s * 0.59) + 'px;width:' + (s * 0.48) + 'px;height:' + (s * 0.29) + 'px;background:#ffffff;border-radius:4px 4px 12px 12px;"></div>' +
        '<div style="position:absolute;right:-3px;bottom:-3px;width:' + bell + 'px;height:' + bell + 'px;border-radius:999px;background:#ffd859;border:2px solid #4b0d18;box-shadow:0 0 8px rgba(255,216,89,0.72);"></div>' +
      '</div>'
    );
  }

  function renderJingleBellGlyph(size) {
    var s = size || 14;
    var rimH = Math.max(2, s * 0.14);
    return (
      '<div style="position:relative;width:' + s + 'px;height:' + s + 'px;flex-shrink:0;">' +
        '<div style="position:absolute;left:' + (s * 0.34) + 'px;top:0;width:' + (s * 0.32) + 'px;height:' + (s * 0.22) + 'px;border-radius:999px;background:#e63244;"></div>' +
        '<div style="position:absolute;left:' + (s * 0.16) + 'px;top:' + (s * 0.16) + 'px;width:' + (s * 0.68) + 'px;height:' + (s * 0.64) + 'px;border-radius:999px 999px 3px 3px;background:linear-gradient(145deg,#ffeb99 0%,#f0ad1c 100%);"></div>' +
        '<div style="position:absolute;left:' + (s * 0.08) + 'px;top:' + (s * 0.7) + 'px;width:' + (s * 0.84) + 'px;height:' + rimH + 'px;border-radius:999px;background:#ffd859;"></div>' +
        '<div style="position:absolute;left:' + (s * 0.39) + 'px;top:' + (s * 0.82) + 'px;width:' + (s * 0.22) + 'px;height:' + (s * 0.2) + 'px;border-radius:999px;background:#ffe68c;"></div>' +
      '</div>'
    );
  }

  function renderBackChevron(size, color) {
    var s = size || 7;
    var c = color || '#ffffff';
    return (
      '<span style="display:inline-block;width:' + s + 'px;height:' + s + 'px;border-left:2px solid ' + c + ';border-bottom:2px solid ' + c + ';transform:rotate(45deg);margin-right:4px;margin-left:1px;flex-shrink:0;"></span>'
    );
  }

  function renderCandyCaneStrip(height, extraStyle) {
    var h = height || 4;
    var st = extraStyle ? ';' + extraStyle : '';
    return '<div class="tsp-candy-strip" style="height:' + h + 'px' + st + '"></div>';
  }

  function renderPineTreeDecor(size, opacity) {
    var s = size || 28;
    var op = typeof opacity === 'number' ? opacity : 0.3;
    return (
      '<div style="position:relative;width:' + s + 'px;height:' + Math.round(s * 1.15) + 'px;opacity:' + op + ';pointer-events:none;">' +
        '<div style="position:absolute;left:' + (s * 0.42) + 'px;top:0;width:' + (s * 0.16) + 'px;height:' + (s * 0.16) + 'px;border-radius:999px;background:#ffd859;"></div>' +
        '<div style="position:absolute;left:' + (s * 0.26) + 'px;top:' + (s * 0.16) + 'px;width:' + (s * 0.48) + 'px;height:' + (s * 0.48) + 'px;background:#2ba866;border-radius:2px;transform:rotate(45deg);"></div>' +
        '<div style="position:absolute;left:' + (s * 0.32) + 'px;top:' + (s * 0.18) + 'px;width:' + (s * 0.36) + 'px;height:' + (s * 0.14) + 'px;background:#eefaf4;border-radius:999px;"></div>' +
        '<div style="position:absolute;left:' + (s * 0.16) + 'px;top:' + (s * 0.44) + 'px;width:' + (s * 0.68) + 'px;height:' + (s * 0.56) + 'px;background:#197546;border-radius:2px;transform:rotate(45deg);"></div>' +
        '<div style="position:absolute;left:' + (s * 0.41) + 'px;top:' + (s * 0.92) + 'px;width:' + (s * 0.18) + 'px;height:' + (s * 0.22) + 'px;background:#7a4526;border-radius:1px;"></div>' +
      '</div>'
    );
  }

  function renderSnowflakeDecor(size, opacity) {
    var s = size || 12;
    var op = typeof opacity === 'number' ? opacity : 0.3;
    var barW = Math.max(1.5, s * 0.16);
    var left = (s - barW) / 2;
    function bar(deg) {
      return '<div style="position:absolute;left:' + left + 'px;top:0;width:' + barW + 'px;height:' + s + 'px;border-radius:999px;background:#ffffff;transform:rotate(' + deg + 'deg);"></div>';
    }
    return (
      '<div style="position:relative;width:' + s + 'px;height:' + s + 'px;opacity:' + op + ';pointer-events:none;">' +
        bar(0) + bar(60) + bar(-60) +
      '</div>'
    );
  }

  function renderWinterHorizonDecor() {
    var trees = [
      { pos: 'left:4%', size: 28, op: 0.22 },
      { pos: 'left:14%', size: 22, op: 0.16 },
      { pos: 'left:28%', size: 18, op: 0.12 },
      { pos: 'right:26%', size: 20, op: 0.13 },
      { pos: 'right:13%', size: 24, op: 0.17 },
      { pos: 'right:3%', size: 30, op: 0.22 }
    ];
    var html = '';
    for (var i = 0; i < trees.length; i++) {
      html += '<div style="position:absolute;bottom:-4px;' + trees[i].pos + ';">' + renderPineTreeDecor(trees[i].size, trees[i].op) + '</div>';
    }
    return html;
  }

  function renderLockGlyph(size, color) {
    var s = size || 14;
    var c = color || 'rgba(235,216,198,0.52)';
    var w = Math.round(s * 0.78);
    var h = Math.round(s * 0.56);
    var shackle = Math.round(s * 0.46);
    return (
      '<div style="position:relative;width:' + s + 'px;height:' + s + 'px;flex-shrink:0;">' +
        '<div style="position:absolute;left:' + ((s - shackle) / 2) + 'px;top:' + Math.round(s * 0.08) + 'px;width:' + shackle + 'px;height:' + Math.round(s * 0.44) + 'px;border-radius:999px 999px 0 0;border:1.5px solid ' + c + ';border-bottom-width:0;"></div>' +
        '<div style="position:absolute;left:' + ((s - w) / 2) + 'px;top:' + Math.round(s * 0.42) + 'px;width:' + w + 'px;height:' + h + 'px;border-radius:2px;background:' + c + ';"></div>' +
      '</div>'
    );
  }

  function renderSleighBeacon() {
    return (
      '<div style="position:relative;width:34px;height:26px;margin-left:-17px;margin-top:-13px;display:flex;align-items:center;justify-content:center;">' +
        '<div class="tsp-ring-guide" style="position:absolute;inset:-3px;border-radius:999px;border:2px solid rgba(255,216,89,0.78);"></div>' +
        '<div style="position:relative;width:30px;height:22px;border-radius:999px;background:linear-gradient(145deg,#f03846 0%,#9e1222 100%);border:2px solid #ffeb99;box-shadow:0 0 16px rgba(255,216,89,0.92);">' +
          '<div style="position:absolute;left:4px;top:6px;width:10px;height:6px;border-radius:2px;background:#fff6e6;"></div>' +
          '<div style="position:absolute;left:6px;top:4px;width:5px;height:4px;border-radius:1px;background:#ffd859;"></div>' +
          '<div style="position:absolute;left:3px;top:13px;width:14px;height:2px;border-radius:999px;background:#ffd859;"></div>' +
          '<div style="position:absolute;left:14px;top:9px;width:4px;height:1.5px;background:#ffeb99;"></div>' +
          '<div style="position:absolute;left:17px;top:7px;width:6px;height:5px;border-radius:999px;background:#e8a454;"></div>' +
          '<div style="position:absolute;left:22px;top:9px;width:2.5px;height:2.5px;border-radius:999px;background:#ff3b4e;"></div>' +
          '<div style="position:absolute;left:18px;top:3px;width:2px;height:5px;background:#ffd859;transform:rotate(-16deg);"></div>' +
          '<div style="position:absolute;left:20px;top:3px;width:2px;height:5px;background:#ffd859;transform:rotate(18deg);"></div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderIconArt(depot, box, simple) {
    if (depot) {
      var roof = box * 0.54;
      var starSize = Math.max(4, box * 0.2);
      return (
        '<div style="position:relative;width:' + box + 'px;height:' + box + 'px;">' +
          '<div style="position:absolute;left:' + ((box - roof) / 2) + 'px;top:' + (box * 0.1) + 'px;width:' + roof + 'px;height:' + roof + 'px;background:#fffdf8;transform:rotate(45deg);border-radius:2px;"></div>' +
          '<div style="position:absolute;left:' + (box * 0.14) + 'px;top:' + (box * 0.42) + 'px;width:' + (box * 0.72) + 'px;height:' + (box * 0.44) + 'px;background:#fff5e4;border-radius:2px;"></div>' +
          '<div style="position:absolute;left:' + (box * 0.08) + 'px;top:' + (box * 0.39) + 'px;width:' + (box * 0.84) + 'px;height:' + Math.max(2, box * 0.11) + 'px;background:#177547;border-radius:2px;"></div>' +
          '<div style="position:absolute;left:' + (box * 0.34) + 'px;top:' + (box * 0.55) + 'px;width:' + (box * 0.32) + 'px;height:' + (box * 0.31) + 'px;background:#ffb82e;border-radius:4px 4px 0 0;"></div>' +
          '<div style="position:absolute;left:' + ((box - starSize) / 2) + 'px;top:' + (box * 0.01) + 'px;width:' + starSize + 'px;height:' + starSize + 'px;background:#ffd859;border-radius:1px;transform:rotate(45deg);"></div>' +
          '<div style="position:absolute;left:' + (box * 0.08) + 'px;top:' + (box * 0.89) + 'px;width:' + (box * 0.84) + 'px;height:' + Math.max(2, box * 0.1) + 'px;background:#ffd859;border-radius:999px;"></div>' +
        '</div>'
      );
    }

    var bowTop = Math.max(2, box * 0.14);
    var bodyTop = simple ? 0 : bowTop;
    var bodyH = box - bodyTop;
    var bowHtml = '';
    if (!simple) {
      bowHtml =
        '<div style="position:absolute;left:' + (box * 0.24) + 'px;top:0;width:' + (box * 0.24) + 'px;height:' + Math.max(3, box * 0.2) + 'px;border-radius:999px;background:#ffd859;transform:rotate(-18deg);"></div>' +
        '<div style="position:absolute;left:' + (box * 0.52) + 'px;top:0;width:' + (box * 0.24) + 'px;height:' + Math.max(3, box * 0.2) + 'px;border-radius:999px;background:#ffd859;transform:rotate(18deg);"></div>';
    }
    var hRibbon = !simple
      ? '<div style="position:absolute;left:0;top:' + (bodyH * 0.42) + 'px;width:' + box + 'px;height:' + Math.max(2, bodyH * 0.18) + 'px;background:#ffd859;"></div>'
      : '';
    return (
      '<div style="position:relative;width:' + box + 'px;height:' + box + 'px;">' +
        bowHtml +
        '<div style="position:absolute;left:0;top:' + bodyTop + 'px;width:' + box + 'px;height:' + bodyH + 'px;background:linear-gradient(155deg,#ff4252 0%,#c4162a 100%);border-radius:' + (simple ? 2 : 3) + 'px;overflow:hidden;">' +
          '<div style="position:absolute;left:0;top:0;width:' + box + 'px;height:' + Math.max(1.5, bodyH * 0.18) + 'px;background:rgba(255,250,240,0.36);"></div>' +
          '<div style="position:absolute;left:' + (box * 0.4) + 'px;top:0;width:' + Math.max(2, box * 0.2) + 'px;height:' + bodyH + 'px;background:#ffd859;"></div>' +
          hRibbon +
        '</div>' +
      '</div>'
    );
  }

  function renderNodeIcon(p) {
    var s = p.size;
    var box = Math.round(s * (p.depot ? 0.68 : 0.6));
    var isGuide = p.state === 'guide';
    var isSnap = p.state === 'snap';
    var isHot = isGuide || isSnap;
    var isHead = p.state === 'head';
    var isSelectable = p.state === 'selectable';
    var isSubtle = p.state === 'selectable-subtle';
    var isDone = p.state === 'done';
    var isMidgameDone = isDone && !p.levelDone;
    var isLocked = Boolean(p.locked && !p.depot && !p.levelDone && !p.reviewing);
    var isLockedHead = isLocked && isHead;

    var bg = p.depot
      ? 'linear-gradient(145deg,#ef3340 0%,#a81222 100%)'
      : isHot
        ? 'linear-gradient(145deg,#248458 0%,#0f472e 100%)'
        : isLockedHead
          ? 'linear-gradient(145deg,#257a52 0%,#11472c 100%)'
          : isHead
            ? 'linear-gradient(145deg,#24965f 0%,#105c37 100%)'
            : isSelectable
              ? 'linear-gradient(145deg,#1d6b4b 0%,#0d3c2a 100%)'
              : isMidgameDone
                ? 'linear-gradient(145deg,#103d29 0%,#072217 100%)'
                : isDone
                  ? 'linear-gradient(145deg,#1f8a55 0%,#105734 100%)'
                  : 'linear-gradient(145deg,#16523b 0%,#0b3022 100%)';

    var border = isHot
      ? '#ffd859'
      : isLockedHead
        ? '#ffd859'
        : isHead
          ? '#ffffff'
          : isSelectable
            ? '#ffe484'
            : isSubtle
              ? 'rgba(255,232,168,0.74)'
              : p.depot
                ? (isMidgameDone ? 'rgba(255,216,138,0.56)' : '#ffe38a')
                : isLocked
                  ? 'rgba(255,216,89,0.72)'
                  : isMidgameDone
                    ? 'rgba(112,200,154,0.44)'
                    : isDone
                      ? (p.reviewing ? 'rgba(148,216,178,0.55)' : '#ffd859')
                      : '#e2f7ee';

    var shadow = isHot
      ? '0 0 20px rgba(255,216,89,0.94),0 0 7px rgba(255,252,224,0.82)'
      : isLockedHead
        ? '0 0 14px rgba(255,216,89,0.82)'
        : isHead
          ? '0 0 15px rgba(255,255,255,0.78)'
          : isSelectable
            ? '0 0 13px rgba(255,224,128,0.68)'
            : isSubtle
              ? '0 0 5px rgba(255,224,132,0.32)'
              : p.depot
                ? (isMidgameDone ? '0 0 10px rgba(239,51,64,0.4)' : '0 0 18px rgba(239,51,64,0.64)')
                : isLocked
                  ? '0 0 8px rgba(255,216,89,0.34)'
                  : isMidgameDone
                    ? 'none'
                    : isDone
                      ? '0 0 8px rgba(255,216,89,0.34)'
                      : '0 2px 6px rgba(4,14,10,0.55)';

    var borderWidth = isHot
      ? 3
      : isHead
        ? 2.5
        : isSelectable
          ? (p.dense ? 2 : 2.5)
          : p.dense && !p.depot
            ? 1.5
            : isMidgameDone
              ? 1.5
              : 2;

    var coreClass = isGuide
      ? 'tsp-node-core tsp-core-guide'
      : isSelectable
        ? 'tsp-node-core tsp-core-selectable'
        : 'tsp-node-core';

    var staticScale = isSnap
      ? (p.dense ? 1.48 : 1.38)
      : isHead
        ? (p.dense ? 1.28 : 1.14)
        : isMidgameDone && !p.depot
          ? 0.92
          : 1;

    var coreOpacity = isMidgameDone ? (p.depot ? 0.78 : 0.64) : 1;
    var coreTransform = !isGuide && !isSelectable ? 'transform:scale(' + staticScale + ');' : '';
    var zIndex = isHot ? 9 : isHead ? 8 : p.depot ? 6 : isSelectable ? 5 : isMidgameDone ? 3 : 4;
    var showCheckBadge = !p.depot && isMidgameDone && p.order === 0 && !p.reviewing;

    var ringHtml = '';
    if (isHot) {
      ringHtml = '<div class="tsp-ring-guide" style="position:absolute;left:-6px;top:-6px;width:' + (s + 12) + 'px;height:' + (s + 12) + 'px;border-radius:999px;border:2.5px solid rgba(255,224,96,0.96);box-shadow:0 0 12px rgba(255,216,89,0.62);pointer-events:none;"></div>';
    } else if (isSelectable) {
      ringHtml = '<div class="tsp-ring-selectable" style="position:absolute;left:-5px;top:-5px;width:' + (s + 10) + 'px;height:' + (s + 10) + 'px;border-radius:999px;border:2px solid rgba(255,232,146,0.88);pointer-events:none;"></div>';
    } else if (isHead) {
      ringHtml = '<div class="tsp-ring-head" style="position:absolute;left:-5px;top:-5px;width:' + (s + 10) + 'px;height:' + (s + 10) + 'px;border-radius:999px;border:2px solid ' + (isLockedHead ? 'rgba(255,216,89,0.92)' : 'rgba(255,255,255,0.86)') + ';pointer-events:none;"></div>';
    }

    var artOpacity = !p.depot && isMidgameDone && !isLocked ? 0.5 : !p.depot && isDone ? 0.82 : 1;

    var badgeHtml = '';
    if (p.order > 0) {
      badgeHtml =
        '<div style="position:absolute;right:-4px;top:-4px;min-width:14px;height:14px;border-radius:999px;' +
        'background:' + (isHead && !isLockedHead ? '#ffffff' : '#ffd859') + ';border:1px solid #5c1610;' +
        'display:flex;align-items:center;justify-content:center;padding:0 2px;pointer-events:none;">' +
          '<span style="color:#3b0d11;font-size:9px;font-weight:800;line-height:12px;">' + p.order + '</span>' +
        '</div>';
    } else if (showCheckBadge && !isLocked) {
      badgeHtml =
        '<div style="position:absolute;right:-3px;top:-3px;width:10px;height:10px;border-radius:999px;' +
        'background:#1e8a55;border:1px solid #8af2be;display:flex;align-items:center;justify-content:center;pointer-events:none;">' +
          '<div style="width:5px;height:3px;border-left:1.5px solid #ffffff;border-bottom:1.5px solid #ffffff;transform:rotate(-45deg);margin-top:-1px;"></div>' +
        '</div>';
    }

    var lockHtml = '';
    if (isLocked) {
      lockHtml =
        '<div style="position:absolute;right:-4px;bottom:-4px;width:13px;height:13px;border-radius:999px;' +
        'background:#6e1420;border:1px solid #ffd859;display:flex;align-items:center;justify-content:center;pointer-events:none;">' +
          '<div style="position:relative;width:7px;height:8px;">' +
            '<div style="position:absolute;left:1.5px;top:0;width:4px;height:4px;border-radius:999px 999px 0 0;border:1.2px solid #ffe680;border-bottom-width:0;"></div>' +
            '<div style="position:absolute;left:0.5px;top:3.5px;width:6px;height:4.5px;border-radius:1px;background:#ffd859;"></div>' +
          '</div>' +
        '</div>';
    }

    var guideHtml = '';
    if (isGuide) {
      guideHtml =
        '<div class="tsp-guide-arrow" style="position:absolute;left:50%;top:-22px;margin-left:-8px;width:16px;display:flex;justify-content:center;pointer-events:none;">' +
          '<span style="color:#ffd859;font-size:13px;font-weight:800;line-height:14px;">▼</span>' +
        '</div>';
    }

    var idxAttr = typeof p.index === 'number' ? ' data-node-index="' + p.index + '"' : '';
    return (
      '<div class="tsp-node"' + idxAttr + ' style="left:' + p.x + '%;top:' + p.y + '%;width:' + s + 'px;height:' + s + 'px;margin-left:' + (-s / 2) + 'px;margin-top:' + (-s / 2) + 'px;z-index:' + zIndex + ';">' +
        ringHtml +
        '<div class="' + coreClass + '" style="width:' + s + 'px;height:' + s + 'px;background:' + bg + ';border:' + borderWidth + 'px solid ' + border + ';box-shadow:' + shadow + ';opacity:' + coreOpacity + ';' + coreTransform + '">' +
          '<div style="opacity:' + artOpacity + ';display:flex;">' + renderIconArt(p.depot, box, p.simple) + '</div>' +
        '</div>' +
        badgeHtml +
        lockHtml +
        guideHtml +
      '</div>'
    );
  }

  function renderFingerHandArt(highlightGold) {
    var border = '1.5px solid #3a1216';
    var skin = '#fffdf8';
    var rippleBorder = highlightGold ? '#ffd859' : '#ffe899';
    var rippleShadow = highlightGold ? '0 0 10px rgba(255,216,89,0.9)' : '0 0 8px rgba(255,232,153,0.7)';
    return (
      '<div style="position:relative;width:34px;height:38px;pointer-events:none;">' +
        '<div class="tsp-finger-ripple" style="position:absolute;left:4.5px;top:-4px;width:16px;height:16px;border-radius:999px;border:2px solid ' + rippleBorder + ';box-shadow:' + rippleShadow + ';pointer-events:none;"></div>' +
        '<div style="position:absolute;left:24.5px;top:14.5px;width:5.5px;height:8.5px;border-radius:3px;background:#f5efe6;border:' + border + ';pointer-events:none;"></div>' +
        '<div style="position:absolute;left:19.5px;top:12.5px;width:6px;height:9.5px;border-radius:3.5px;background:#faf5ed;border:' + border + ';pointer-events:none;"></div>' +
        '<div style="position:absolute;left:14.5px;top:11px;width:6px;height:10px;border-radius:3.5px;background:' + skin + ';border:' + border + ';pointer-events:none;"></div>' +
        '<div style="position:absolute;left:9px;top:2px;width:7px;height:18px;border-radius:4px;background:' + skin + ';border:' + border + ';box-shadow:0 2px 6px rgba(0,0,0,0.35);pointer-events:none;"></div>' +
        '<div style="position:absolute;left:2.5px;top:15.5px;width:7px;height:10.5px;border-radius:4px;background:' + skin + ';border:' + border + ';transform:rotate(-28deg);pointer-events:none;"></div>' +
        '<div style="position:absolute;left:6.5px;top:15px;width:22px;height:14px;border-radius:7px;background:' + skin + ';border:' + border + ';box-shadow:0 4px 10px rgba(0,0,0,0.56);pointer-events:none;"></div>' +
        '<div style="position:absolute;left:10.5px;top:13.5px;width:4px;height:7px;background:' + skin + ';pointer-events:none;"></div>' +
        '<div style="position:absolute;left:6.5px;top:18px;width:4.5px;height:5px;background:' + skin + ';pointer-events:none;"></div>' +
        '<div style="position:absolute;left:11px;top:4.5px;width:3px;height:3.5px;border-radius:2px;background:#ffd5be;pointer-events:none;"></div>' +
        '<div style="position:absolute;left:8.5px;top:27px;width:17px;height:6px;border-radius:3px;background:linear-gradient(90deg,#e63244 0%,#b81529 100%);border:1.2px solid #ffd859;box-shadow:0 2px 6px rgba(0,0,0,0.4);pointer-events:none;"></div>' +
      '</div>'
    );
  }

  ns.icons = {
    escapeHtml: escapeHtml,
    renderWinterElderEmblem: renderWinterElderEmblem,
    renderJingleBellGlyph: renderJingleBellGlyph,
    renderBackChevron: renderBackChevron,
    renderCandyCaneStrip: renderCandyCaneStrip,
    renderPineTreeDecor: renderPineTreeDecor,
    renderSnowflakeDecor: renderSnowflakeDecor,
    renderWinterHorizonDecor: renderWinterHorizonDecor,
    renderLockGlyph: renderLockGlyph,
    renderSleighBeacon: renderSleighBeacon,
    renderNodeIcon: renderNodeIcon,
    renderFingerHandArt: renderFingerHandArt
  };
})(typeof window !== 'undefined' ? window : global);
