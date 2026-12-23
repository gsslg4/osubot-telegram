# osubot-telegram

Telegram bot for osu! — profiles, recent plays, top scores, map leaderboards, pp math and replay rendering, across Bancho and private servers.

A fork of [Airkek/osubot-telegram](https://github.com/Airkek/osubot-telegram), which in turn started as a port of OctoDumb's [osubot-old](https://github.com/OctoDumb/osubot-old).

**Bot:** [@osureplaybot](https://t.me/osureplaybot) · **Branches:** `master` & `morasooma`

## What this fork adds

- **Morasooma.** The private osu!lazer server [morasooma.net](https://morasooma.net) runs a g0v0-server, so it speaks osu! API v2 and sits next to the others on the `m` prefix — profiles, top and recent scores, compare, leaderboards, replays, its own linked nickname and its own mode. Supports `/web-auth/login` with `Origin`/`Referer` headers and `Set-Cookie` token extraction.
- **MD3 Expressive cards.** Every card — profile, score, top scores, leaderboard, beatmap and pp — is rendered with [satori](https://github.com/vercel/satori) + `resvg` in a Material 3 Expressive visual language:
  - Dynamic color (`SchemeTonalSpot` via `@material/material-color-utilities`) extracted automatically from the profile banner/avatar or beatmap cover.
  - Hero banner headers, segmented bento tiles, wavy SVG progress & difficulty bars, scalloped cookie grade badges, and multi-weight `Nunito` typography with full Cyrillic support.
- **Inline mode 2.0.** Works in any chat:
  - `@osureplaybot [m|s] [nickname]` — profile card with quick-switch buttons for recent & top scores.
  - `@osureplaybot r [m|s] [nickname]` — recent score card with beatmap link.
  - `@osureplaybot t [m|s] [nickname]` — top 5 scores card.
  - Empty query without a linked account offers a native "Link osu! account" button (`start_parameter: onboarding`).
- **Native Telegram UX.**
  - Automatic localized `/` command menu via `setMyCommands` (EN & RU), including `/muser`, `/mrecent`, `/mtop` for Morasooma.
  - Live `typing` chat action while fetching APIs, calculating pp, and rendering cards.
  - In-place `◀️ 1 / 10 ▶️` pagination on `recent` (`s r` / `m r`) via `editMessageMedia` + direct beatmap URL button.
  - Forum supergroup topic support (`message_thread_id`).

## Servers

| Prefix | Server | | Prefix | Server |
| --- | --- | --- | --- | --- |
| `s` | Bancho | | `a` | Akatsuki |
| `m` | **Morasooma** | | `ax` | Akatsuki!Relax |
| `mx` | **Morasooma!Relax** (osu!std) | | `ap` | Akatsuki!AutoPilot |
| `g` | Gatari | | `bl` | BeatLeader |
| `r` | Ripple | | `ss` | ScoreSaber |
| `rx` | Ripple!Relax | | | |

### Telegram forum topics

By default, the bot replies in every topic. Group administrators can disable replies in a specific topic without affecting other topics—for example, to keep a topic focused on discussion while still using the bot elsewhere in the group.

Use `/topicbot deny` in a topic to disable replies there, or `/topicbot allow` to restore them. Add a topic ID to either command to change a different topic. `/topicbot list` shows the current topic and topics where replies are disabled. The General topic is recognized as topic ID `1` when Telegram marks the message as a topic message but omits its thread ID. Only Telegram group administrators can change these settings.

Commands go as `<prefix> <command>`: `user`, `top`, `recent`, `compare`, `leaderboard`, `chat`, `find`, `nick`, `mode`. So `m u innerbloom` is a Morasooma profile, `m t` your own top scores there. `osu help` lists the rest.

## Running it

Docker Compose brings up the bot, the osu! performance server, PostgreSQL and a local Telegram Bot API server. Full setup — Compose file, `.env.example` and the comments in it — is in the [upstream README](https://github.com/Airkek/osubot-telegram#run-with-docker-compose).

To build from source instead of the published image, point the bot service at the checkout:

```yaml
osubot:
  build:
    context: ../osubot-src
    dockerfile: bot/Dockerfile
  image: osubot-telegram:morasooma
```

### Extra settings

| Variable | Purpose |
| --- | --- |
| `MORA_USERNAME`, `MORA_PASSWORD` | Morasooma account to sign in with. Morasooma issues no OAuth client credentials and score endpoints are gated, so an account is the only way in. Without these the bot stays anonymous and serves profiles only. |
| `MORA_API_BASE` | Morasooma host. Defaults to `https://morasooma.net`. |
| `MORA_CLIENT_ID`, `MORA_CLIENT_SECRET` | OAuth client credentials, if they are ever issued. |
| `INLINE_CARD_BASE_URL` | Where the Bot API server fetches rendered inline cards, e.g. `http://osubot:3000`. Without it inline results degrade to text. |

Inline mode also has to be enabled for the bot in [@BotFather](https://t.me/BotFather) with `/setinline`.

For Morasooma!Relax (`mx` / `ьч`), create an OAuth application in [Morasooma settings](https://morasooma.net/settings#oauth) and configure `MORASOOMA_CLIENT_ID` and `MORASOOMA_CLIENT_SECRET`.

## License

GPL-3.0-only, same as upstream. The files under `bot/assets/` are **not** covered by that grant — see [NOTICE](NOTICE); they include osu!-specific material belonging to ppy Pty Ltd.
