# Homepage films

`films.cjs` holds the script for every film in the homepage's desktop section: what the pointer and keys do, and for how many frames. Recording it again gives the same performance with the current Design Studio.

You need Node, Google Chrome and the `design` repository checked out beside this one.

```sh
cd films
npm install
npm run record                  # every film listed in index.html
npm run record -- switch files  # only these
```

The films show the dark theme. To go back to light, change `theme` at the top of `films.cjs`; the Appearance film (`look`) switches themes itself, so swap its two `style` steps too.

Each film is recorded large (1920 × 1200) and small (1080 × 810, for phones). If a take fails, nothing in `assets/films` changes. A take fails when the Studio renames or removes something its script uses, so update that step in `films.cjs`.

Watch the new films before you push. A script can still finish when the Studio's layout has moved and the pointer lands on the wrong thing. `out/` has a still from each step.
