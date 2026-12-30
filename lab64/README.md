# Orbit Catch

A small original N64 homebrew game written in MIPS and assembled with JavaScript. Catch eight falling stars with the paddle to win. Missing one ends the game.

## Build and test

Requires Node.js 18 or later; no packages or SDK to install.

From the repository root:

```sh
node lab64/build-orbit.js
node lab64/test-orbit.js
```

The first command writes `lab64/orbit.z64` (12,288 bytes). The second rebuilds in a temporary directory, compares the ROM byte for byte with the checked-in image, then executes the emitted instructions with a small, restricted MIPS runner and synthetic controller/video responses. It checks a neutral-input miss, an eight-catch win, and left/right paddle bounds without modifying the checked-in ROM.

## Manual playtest (target loader / VRChat)

This image is intended for a **direct-entry loader**, not a conventional N64 cartridge boot. It has no IPL3 boot firmware or computed header checksums. The loader needs to load the payload from ROM offset `0x1000` at `0x80000400` and enter at that address. This includes the star-column data at ROM offset `0x2c00`. The actual target loader has not been verified.

1. Load `orbit.z64` with the intended direct-entry loader and confirm that the playfield, paddle, falling star and eight score slots appear.
2. Leave the controller neutral and confirm the first miss shows the red/pink loss mark.
3. Reset/reload and hold D-pad Left and Right to check smooth movement and the edges.
4. Steer beneath each falling star and confirm the score meter advances once per catch. Catch all eight and confirm the mint-colored win mark.
5. Reset/reload and repeat to confirm a fresh game.

The smoke test does not emulate graphics, real VI timing, SI/Joybus DMA, boot firmware or VRChat. If the image does not start, verify loader compatibility first. If it starts but stalls, check the scanline wait and SI transaction completion. Both terminal outcomes execute a MIPS BREAK instruction; the loader must handle that appropriately.
