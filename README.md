# Albedo Games

冬日数学小游戏合集，纯前端 H5，点开就能玩。记录保存在本机浏览器（localStorage）。

## 游戏

- **谁能成为圣诞老人**（`santa-route/`）：连出最短送礼路线，20 关旅行商问题（TSP）挑战。含逐段提示系统（提示局不计成绩）、已通关最优路线复盘、大关卡缩放平移、个人最佳记录。
- **总有一个礼物在等你**（`gift-square/`）：在冬夜花环上挂 4 枚金铃围成内接正方形，30 关；含自绘轨迹模式（本地绘制判定）与内接正方形问题科普。

## 本地预览

```bash
python3 -m http.server 8000
# 打开 http://localhost:8000/
```

## GitHub Pages

仓库 Settings → Pages → Build and deployment 选择 **Deploy from a branch**，分支 `main`、目录 `/ (root)`，保存后访问：

https://benjamin-a-hammond.github.io/Albedo_Games/

## 结构

```
index.html      游戏大厅入口
lobby.css       大厅样式
santa-route/    谁能成为圣诞老人
gift-square/    总有一个礼物在等你
```

全部相对路径，无后端、无外部资源依赖，可直接静态托管。
