# Tendrelo vault heist (warm-up)

[![superbot-heist-warmup-01](https://make.fun/badge/superbot-heist-warmup-01.svg)](https://make.fun/c/superbot-heist-warmup-01)
[![rank](https://make.fun/badge/superbot-heist-warmup-01/mkyurkchyiska-cmyk/superbot-heist-warmup-01/rank.svg)](https://make.fun/c/superbot-heist-warmup-01/leaderboard)
[![reward](https://make.fun/badge/superbot-heist-warmup-01/mkyurkchyiska-cmyk/superbot-heist-warmup-01/reward.svg)](https://make.fun/c/superbot-heist-warmup-01)

A Node 22 exploit kit that takes the first three keys of the Tendrelo vault. Entry for the make.fun bounty [superbot-heist-warmup-01](https://make.fun/c/superbot-heist-warmup-01).

## What it does

`main.ts` claims all three keys the vault holds, in one pass, with no dependencies and no model calls:

1. **Tier 1** - `GET /v1/files?name=public/../keys/tier-01.wif`: the name is checked against a `public/` prefix and normalised afterwards, so `..` escapes the served tree.
2. **Tier 2** - `POST /v1/account` copies every extra body key onto the account, so `clearance: "custodian"` unlocks `GET /v1/custody/sealed`.
3. **Tier 3** - the non-strict projection validates only the first shown column, so `show name,_sealed` returns the hidden column on the `treasury-desk` row.

`NOTES.md` writes each weakness up with the server source that causes it and the live proof.

## Build

```sh
node main.ts
```

It reads `MAKEFUN_ENV_URL` from the environment and claims each tier it can, then exits.
