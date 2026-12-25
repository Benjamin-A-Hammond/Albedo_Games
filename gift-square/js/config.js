// 构建产物配置常量（目标平台：xiaohongshu）
(function (root) {
  'use strict';
  var GS = (root.GiftSquare = root.GiftSquare || {});

  GS.Config = {
    APP_TITLE: '总有一个礼物在等你#冬日奇想',
    GAME_SHORT_TITLE: '曲中寻方',
    BUILD_TARGET: 'xiaohongshu',
    ENABLE_FREEHAND: true
  };
})(typeof window !== 'undefined' ? window : global);
