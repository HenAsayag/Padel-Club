# Character assets — Padel Club

Source: [Kenney Blocky Characters 2.0](https://kenney.nl/assets/blocky-characters), downloaded on September 15, 2026. CC0 license; an original copy is in `LICENSE-Kenney.txt`.

- `character-b.glb` and `character-c.glb`: original models with animations.
- `Textures`: the source textures, needed to open the GLB files in 3D software.
- `characters.json`: geometry, textures and clips converted for embedding in the game file.
- `padel-android/src/clubhouse.js` fits the character parts to the existing joints, including cuts at the elbows and knees. Padel strokes are still driven by the game's contact system; head animations for reactions come from the package. The running, warm-up and stroke previews are adapted in code.

In the **Players** menu, choose Rio, Alex or Club pro (the previous character) and preview the warm-up, run, stroke and celebration live. The choice is saved on the device.

To build, run:

```sh
node padel-android/scripts/build-experience.cjs
node padel-android/scripts/build-assets.cjs
```

Nothing needs to be downloaded again. `import-characters.cjs` is for re-importing from the package folder extracted to `.tmp/kenney-characters`.

The models are arcade-style, not photorealistic. Rio and Alex are in-game display names.
