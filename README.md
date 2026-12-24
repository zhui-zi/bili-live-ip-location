# Bilibili Live Streamer IP Location Userscript

A self-contained Tampermonkey / Violentmonkey / ScriptCat userscript that displays each streamer's public IP location (`IP属地`) across Bilibili Live pages.

## Supported Pages

Matches all `live.bilibili.com` pages, including:
- **Area / tag pages**: `/p/eden/area-tags*`, `/area/*`, `/lol*`, `/show/*`
- **All live streams page**: `/all*`
- **Live homepage**: `/`
- **Live room pages**: `/<room_id>` and `/blanc/<room_id>` (including themed activity rooms using embedded iframes, both live and offline states)

## Features

- **Zero external dependencies**: Includes a built-in MD5 signer and Bilibili TV OAuth token helper (no external `@require` CDN dependencies).
- **Viewport-based lazy loading**: Uses `IntersectionObserver` on listing pages to query only visible cards.
- **Rate-limit protection**: Concurrency cap (3), dispatch spacing (150 ms), in-flight deduplication, and exponential backoff on `-412` / `-509` / `-799`.
- **Passive UID harvesting**: Intercepts live list API responses and inspects Vue component props to obtain streamer UIDs without extra room-lookup calls.
- **Persistent LRU cache**: Caches resolved IP locations locally via `GM_setValue` (12 h TTL for resolved locations, 2 h TTL for empty results, up to 2,000 entries).
- **Light & dark theme support**: Adapts automatically to Bilibili Live's light and dark themes.
- **Configurable card placement**: Toggle between cover bottom-left overlay and inline badge next to the streamer's nickname via the userscript menu.

## Installation

1. Install [Tampermonkey](https://www.tampermonkey.net/) (or Violentmonkey / ScriptCat) in your browser.
2. **One-click install**: Open [bili-live-ip-location.user.js (Raw)](https://raw.githubusercontent.com/zhui-zi/bili-live-ip-location/main/bili-live-ip-location.user.js) and confirm installation in your userscript manager.
   - Alternatively, copy [bili-live-ip-location.user.js](./bili-live-ip-location.user.js) into a new script manually.

## First-Time Setup (Access Key)

Bilibili's web live APIs do not expose a user's `IP属地`; only the mobile App Space API (`https://app.bilibili.com/x/v2/space`) returns `space_tag` / `space_tag_bottom` location tags when authenticated with an `access_key`.

1. Visit any `live.bilibili.com` page.
2. Click **扫码获取** on the bottom-right prompt banner (or open the Tampermonkey menu -> **扫码获取 Access Key**).
3. Scan the locally rendered QR code with the **Bilibili mobile App** and confirm login.
   - All requests use `anonymous: true` and never send your browser's `SESSDATA` cookie, so your web login session will never be logged out.
   - If Tampermonkey prompts for cross-origin access to `passport.bilibili.com` or `app.bilibili.com`, click **Always allow domain**.
   - You can also enter an existing `access_key` manually via **手动设置 Access Key**.

## Menu Commands

- **扫码获取 Access Key**: Opens an isolated QR login modal (independent device token; does not touch web cookies or log out your browser session).
- **手动设置 Access Key**: Paste an existing `access_key` manually.
- **清除 Access Key**: Removes the stored `access_key`.
- **清除 IP 属地缓存**: Clears the local UID-to-location cache and re-fetches the current page.
- **切换卡片显示位置**: Switches listing card badges between cover bottom-left overlay and inline next to the nickname.

## License

[MITNC-1.0](./LICENSE)
