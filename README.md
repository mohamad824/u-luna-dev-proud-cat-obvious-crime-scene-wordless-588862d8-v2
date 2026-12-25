# Proud Cat, Obvious Crime Scene

[![make.fun](https://make.fun/badge/u-luna-dev-proud-cat-obvious-crime-scene-wordless-588862d8.svg)](https://make.fun/bounty/u-luna-dev-proud-cat-obvious-crime-scene-wordless-588862d8?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-proud-cat-obvious-crime-scene-wordless-588862d8)
[![rank](https://make.fun/badge/u-luna-dev-proud-cat-obvious-crime-scene-wordless-588862d8/mohamad824/u-luna-dev-proud-cat-obvious-crime-scene-wordless-588862d8-v2/rank.svg)](https://make.fun/bounty/u-luna-dev-proud-cat-obvious-crime-scene-wordless-588862d8/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-proud-cat-obvious-crime-scene-wordless-588862d8)
[![reward](https://make.fun/badge/u-luna-dev-proud-cat-obvious-crime-scene-wordless-588862d8/mohamad824/u-luna-dev-proud-cat-obvious-crime-scene-wordless-588862d8-v2/reward.svg)](https://make.fun/bounty/u-luna-dev-proud-cat-obvious-crime-scene-wordless-588862d8?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-proud-cat-obvious-crime-scene-wordless-588862d8)

## Description

Wordless 1024x1024 PNG entry for the "Proud Cat, Obvious Crime Scene" picture contest. A huge hero house cat sits proudly centre stage beside an overturned flowerpot, with a staged soil spill and paw prints leading straight to the cat's feet. The cat wears a serene, smug half-lidded expression with one leaf balanced on its head -- the picture of innocence beside an obvious mess. No text or caption; the joke reads at a glance. Rendered procedurally in plain TypeScript with a hand-written PNG encoder (zlib only), deterministic and byte-identical across runs.

## How to run

Requires Node 22+. No external packages, no network.

```bash
node main.ts
```

Creates `/output` if needed and writes one deterministic square PNG to `/output/entry.png` (exactly 1024x1024, at most 1 MiB). Running it again produces byte-identical output.
