# Arcade engine reuse and lifecycle record

## Pilot

Pocket Earth (`farm`) is the original Arcade pilot built with Three.js. Its
gameplay and presentation are authored in this repository. Its Earth and sky
textures come from Solar System Scope under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), and its land map uses
Natural Earth public domain data. The asset sources and attribution are
recorded in [`public/arcade/earth/credits.txt`](../../public/arcade/earth/credits.txt).
The existing Arcade shell owns launch, pause, return, and close behavior.

## Reusable engine and license

- Component set: Three.js, used as the WebGL rendering engine
- Source: [three.js repository](https://github.com/mrdoob/three.js),
  [`r180` source](https://github.com/mrdoob/three.js/tree/r180)
- Version: `0.180.0`, pinned by `package-lock.json`
- License: MIT
- Required notice: see [`THIRD-PARTY-NOTICES.md`](../../THIRD-PARTY-NOTICES.md)

The package metadata and license were reviewed before recording Three.js as
the engine for this pilot. The game code and level logic are original to this
repository; the external textures and data sources are attributed above.

## Loading and cleanup

After a player selects a 3D game, the Arcade dynamically imports `./engine`. For Pocket Earth, it also dynamically imports `./farm/farm`. Dynamic imports defer module execution until the corresponding game is selected. However, the service worker precaches emitted JavaScript assets, including game chunks, before game selection, so downloading those chunks is not necessarily deferred. The Arcade statically imports the `garden` data and `FarmPanel`, so those parts are included with the Arcade module and are not deferred until Pocket Earth is selected.

The game engine starts a requestAnimationFrame loop and registers keyboard,
pointer, WebGL context, and resize observer handlers on the active canvas. Its
`dispose()` cancels the pending frame, disconnects the observer, removes each
registered listener, closes audio, disposes scene resources, and releases the
WebGL context. The Arcade component calls `dispose()` when the game unmounts;
returning to the game list and closing the dialog unmount it. Pausing cancels
the animation frame and resuming starts it again.

Keyboard and pointer input are handled on the focused game canvas; the game
also provides button controls in its HUD for touch users. The engine reads the
reduced-motion preference and pauses on launch when it is enabled; game scene
motion also checks that preference.The dynamic imports defer execution of the renderer and Three.js until the corresponding game is selected. However, the service worker precaches emitted JavaScript assets, including game chunks, before game selection, so their downloads are not necessarily deferred. The statically imported garden data and panel remain in the Arcade module. A production bundle measurement still needs a local build.

## Verification checklist

- Run `npm run build`; confirm `./engine` and `./farm/farm` are emitted as
  on-demand chunks, while `garden` and `FarmPanel` remain in the Arcade chunk.
- Open Pocket Earth and exercise its keyboard, pointer, and touch controls.
- Pause, return to the game list, and close the Arcade. Confirm animation
  stops and input no longer affects the game.
- Enable reduced motion before opening Pocket Earth; confirm it starts paused
  and scene movement is reduced.
