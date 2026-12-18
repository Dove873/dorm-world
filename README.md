# 寝室世界 2.0

**制作者** Dove　·　**取景地点** T3宿舍楼周边

在校园里自由探索，去球场投篮、扣篮或和人机打网球。也可以进入游戏模式，躲开死神，找出 232 的密钥。

## 开始游戏

下载 [单文件游戏](public/index.html) 后用电脑版 Edge 或 Chrome 打开。当前版本支持单人游玩。[联机规划](MULTIPLAYER.md) 记录后续开发方向。

| 操作 | 按键 |
| --- | --- |
| 移动、转向 | WASD、鼠标 |
| 加速、下蹲、跳跃 | 按住 CapsLock、按住 Shift、空格 |
| 互动、捡球、捡球拍 | E |
| 投篮 | 按住左键蓄力，松开出手 |
| 扣篮 | 篮下起跳后按左键，按住挂筐，松手落地 |
| 网球发球和回击 | 面向球网，点击左键 |
| 暂停 | Esc |

## 构建

编辑 src/index.html 后，在仓库根目录执行 `node build.cjs`。生成的 public/index.html 包含运行所需资源。部署时只发布 public 目录。Three.js 的许可声明见 [THREE-LICENSE.txt](src/THREE-LICENSE.txt)。
