# Arcade engine reuse and lifecycle record

## Pilot

Pocket Earth (`farm`) is the original Arcade pilot built with Three.js. Its
scene, regions, gameplay, presentation, and assets are authored in this
repository. The existing Arcade shell owns launch, pause, return, and close
behavior.

## Reusable engine and license

- Component set: Three.js, used as the WebGL rendering engine
- Source: [three.js repository](https://github.com/mrdoob/three.js),
  [`r180` source](https://github.com/mrdoob/three.js/tree/r180)
- Version: `0.180.0`, pinned by `package-lock.json`
- License: MIT
- Required notice: see [`THIRD-PARTY-NOTICES.md`](../../THIRD-PARTY-NOTICES.md)

The package metadata and license were reviewed before recording Three.js as
the engine for this pilot. The project contains original game code and assets;
it does not import a third-party game starter, levels, or presentation.

## Loading and cleanup

The Arcade loads `./engine` only after a player selects a 3D game. Pocket
Earth's `./farm/farm` module is loaded in the same on-demand `Promise.all`, so
Three.js and the game implementation are absent from the initial workspace
bundle and loaded after opening a 3D game.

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
motion also checks that preference. Workspace load impact is isolated by the
dynamic imports above. A production bundle measurement still needs a local
build.

## Verification checklist

- Run `npm run build`; confirm Three.js and the 3D game code are in on-demand
  chunks rather than the workspace entry chunk.
- Open Pocket Earth and exercise its keyboard, pointer, and touch controls.
- Pause, return to the game list, and close the Arcade. Confirm animation
  stops and input no longer affects the game.
- Enable reduced motion before opening Pocket Earth; confirm it starts paused
  and scene movement is reduced.
