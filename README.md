# Pasbean

个人展示网站：从一颗星球，到一个神经元。六个作品按尺寸从大排到小，往下滚动就是放大。中英双语。

*My portfolio: six projects sorted by size, from a planet down to a neuron. Scrolling zooms in. In Chinese and English.*

**https://pasbean61.github.io**

![首屏](og.jpg)

## 改内容 · Editing

没有构建步骤，改完推上来就会更新。No build step: edit, push, done.

| 想改什么 | 去哪里 |
|---|---|
| 文字和链接 | `index.html`，每句话中英文挨着写：`<span lang="zh-CN">…</span><span lang="en">…</span>` |
| 颜色、字号、排版 | `css/site.css` |
| 每一幕的先后和长短 | `js/main.js` 里的 `PARTS` |
| 截图 | `assets/works/` |
| 星球、桌子、句号这些画面 | `js/shaders.js`（WebGL），由 `js/stage.js` 调度 |
| 结尾那个真在学习的小网络 | `js/neuron.js` |

改了中文标题之后，要重新裁一次标题字体（只装了用到的字）：`python3 tools/fonts.py NotoSansSC[wght].ttf`

本地看：在这个文件夹里运行 `python3 -m http.server`，打开 http://localhost:8000 。

## 来源 · Credits

- 城市和街景：[爱丁堡 3D](https://edinburgh-campus-3d.pages.dev)，地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL
- 人体和动作：[Lean Atlas](https://leanatlas.cn)，模型来自 Z-Anatomy 和 BodyParts3D（CC BY-SA）
- 地球夜景：NASA Earth Observatory
- 字体：[Mona Sans](https://github.com/github/mona-sans)、[Noto Sans SC](https://github.com/notofonts/noto-cjk)，SIL Open Font Licence 1.1
