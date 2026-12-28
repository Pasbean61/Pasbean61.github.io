# Pasbean

My portfolio: six things I've made, sorted by size, from a planet down to a neuron. Scrolling zooms in.

**https://pasbean61.github.io**

![The opening view](og.jpg)

## Editing

No build step: change a file, push, and the site updates.

| To change | Look in |
|---|---|
| Words and links | `index.html` |
| Colours, type, layout | `css/site.css` |
| The order and length of each scene | `PARTS` in `js/main.js` |
| Screenshots | `assets/works/` |
| The planet, the towns, the table, the full stop | `js/shaders.js` (WebGL), drawn by `js/stage.js` |
| The flight over Edinburgh | `assets/city/`: 21 pictures along one camera path, each with a map of distances (`-z`), so the camera can really move through them. In the last five the person is a separate cut-out (`-p`), placed by `WHO` in `js/stage.js` |
| The body and its exercises | `js/body.js`, bundled from `tools/body/` |
| The small network at the end, which really trains | `js/neuron.js` |

After changing `tools/body/body.js`, bundle it again:

```bash
npm i three@0.160 esbuild
npx esbuild tools/body/body.js --bundle --minify --format=esm --outfile=js/body.js
```

To look at it locally, run `python3 -m http.server` in this folder and open http://localhost:8000.

## Credits

- The planet: ported from [Skill Orbit](https://skill-orbit.pages.dev)
- The city: [Edinburgh in 3D](https://edinburgh-campus-3d.pages.dev). Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL
- The body and its exercises: [Lean Atlas](https://leanatlas.cn). The model is adapted from [Z-Anatomy](https://www.z-anatomy.com) (CC BY-SA 4.0) and BodyParts3D, © The Database Center for Life Science (CC BY 4.0). The adapted model, `assets/body/`, is shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- [three.js](https://threejs.org) (MIT) and the [Draco](https://google.github.io/draco/) decoder (Apache 2.0) draw the body
- Typeface: [Mona Sans](https://github.com/github/mona-sans), SIL Open Font Licence 1.1
