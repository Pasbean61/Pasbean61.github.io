# Zhance Xu

My portfolio: six things I've made, sorted by size, from a planet down to a neuron. Scrolling zooms in. In English and Chinese, with music.

**https://pasbean61.github.io**

![The opening view](og.jpg)

## Editing

No build step: change a file, push, and the site updates.

| To change | Look in |
|---|---|
| Words and links | `index.html` |
| The Chinese version | `js/zh.js`: every English sentence with its translation. After changing a headline there, run `tools/fonts.py` |
| Colours, type, layout | `css/site.css` |
| The order and length of each scene | `PARTS` in `js/main.js` |
| Screenshots | `assets/works/` |
| The films: the drive, and MultiSight being opened | `assets/film/`: wide for computers, tall for phones, each in three codings. `js/clip.js` plays them |
| The music | `assets/music/`: one piece in eight layers. `SCENES` in `js/music.js` says which of them each scene plays, and how loud |
| The planet, the towns, the full stop | `js/shaders.js` (WebGL), drawn by `js/stage.js` |
| The flight over Edinburgh | `assets/city/`: eight pictures along one camera path, each with a map of distances (`-z`), so the camera can really move through them |
| The body and its exercises | `js/body.js`, bundled from `tools/body/` |
| The small network at the end, which really trains | `js/neuron.js` |

After changing `tools/body/body.js`, bundle it again:

```bash
npm i three@0.160 esbuild
npx esbuild tools/body/body.js --bundle --minify --format=esm --outfile=js/body.js
```

To look at it locally, run `python3 -m http.server` in this folder and open http://localhost:8000. Add `?lang=zh` or `?lang=en` to the address to open it in one language.

## How the films and the music were made

- **The drive** is rendered in Blender from the dusk scene of the Edinburgh in 3D model. `tools/film/build.py` puts the car into a copy of the model, `film.py` wets the road, lights it and renders, and `shots.py` holds the five shots.
- **MultiSight** is the app's own interface with the sample conversation from [its repository](https://github.com/Pasbean61/multisight), filmed on a drawn Mac desktop. The answers are AI simulations, not anyone's own words.
- **The music** is 32 bars in D major at 120 beats a minute. `tools/music/compose.py` holds the score and writes the eight layers; it needs the two sample libraries below and `synth.c`, compiled to `lib/libsynth.so`.

## Credits

- The planet: ported from [Skill Orbit](https://skill-orbit.pages.dev)
- The city: [Edinburgh in 3D](https://edinburgh-campus-3d.pages.dev). Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL
- The car: [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) by Eric Chadwick and Darmstadt Graphics Group, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), repainted, without its logos
- The body and its exercises: [Lean Atlas](https://leanatlas.cn). The model is adapted from [Z-Anatomy](https://www.z-anatomy.com) (CC BY-SA 4.0) and BodyParts3D, © The Database Center for Life Science (CC BY 4.0). The adapted model, `assets/body/`, is shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- The sounds: [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) (CC0) and the Salamander Grand Piano by Alexander Holm ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/))
- [three.js](https://threejs.org) (MIT) and the [Draco](https://google.github.io/draco/) decoder (Apache 2.0) draw the body
- Typefaces: [Mona Sans](https://github.com/github/mona-sans) and [Noto Sans SC](https://github.com/notofonts/noto-cjk), SIL Open Font Licence 1.1
