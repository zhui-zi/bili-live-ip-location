// ==UserScript==
// @name         B站直播主播 IP 属地显示
// @namespace    https://github.com/zhui-zi/bili-live-ip-location
// @version      1.1.0
// @description  在哔哩哔哩直播分区页、全部直播页、直播首页及直播间页面显示主播的 IP 属地
// @author       zhui-zi
// @homepageURL  https://github.com/zhui-zi/bili-live-ip-location
// @supportURL   https://github.com/zhui-zi/bili-live-ip-location/issues
// @downloadURL  https://raw.githubusercontent.com/zhui-zi/bili-live-ip-location/main/bili-live-ip-location.user.js
// @updateURL    https://raw.githubusercontent.com/zhui-zi/bili-live-ip-location/main/bili-live-ip-location.user.js
// @match        https://live.bilibili.com/*
// @match        http://live.bilibili.com/*
// @icon         https://www.bilibili.com/favicon.ico
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @connect      app.bilibili.com
// @connect      passport.bilibili.com
// @connect      api.live.bilibili.com
// @run-at       document-start
// @license      LicenseRef-MITNC-1.0
// ==/UserScript==

(() => {
  'use strict';

  const PAGE_WINDOW = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

  // Bilibili Android App API constants (public client parameters)
  const APP_KEY = '1d8b6e7d45233436';
  const APP_SEC = '560c52ccd288fed045859ed18bffd973';
  const LOGIN_APP_KEY = '783bbb7264451d82';
  const LOGIN_APP_SEC = '2653583c8873dea268ab9386918b1d65';
  const APP_BUILD = '6720300';
  const APP_UA =
    'Mozilla/5.0 BiliDroid/6.72.0 (bbcallen@gmail.com) os/android model/XQ-CT72 mobi_app/android build/6720300 channel/bilih5 innerVer/6720310 osVer/12 network/2';

  // Storage keys and tuning limits
  const STORAGE_KEYS = {
    ACCESS_KEY: 'bili_live_ip_access_key',
    CACHE: 'bili_live_ip_cache_v1',
    CARD_POSITION: 'bili_live_ip_card_position', // 'cover' | 'inline'
    BANNER_DISMISSED: 'bili_live_ip_banner_dismissed',
  };

  const CACHE_TTL_FOUND_MS = 12 * 60 * 60 * 1000; // 12 hours
  const CACHE_TTL_EMPTY_MS = 2 * 60 * 60 * 1000; // 2 hours
  const CACHE_MAX_ENTRIES = 2000;

  const MAX_CONCURRENCY = 3;
  const MIN_DISPATCH_INTERVAL_MS = 150;
  const REQUEST_TIMEOUT_MS = 12000;

  const BADGE_CLASS = 'bili-live-ip-badge';
  const ROOM_BADGE_ATTR = 'data-bili-live-ip-room-badge';
  const CARD_BADGE_ATTR = 'data-bili-live-ip-card-badge';

  const LOG_PREFIX = '[B站直播IP属地]';

  // ---------------------------------------------------------------------------
  // Pure JS MD5 (UTF-8 via TextEncoder)
  // ---------------------------------------------------------------------------
  const utf8Encoder = new TextEncoder();

  function md5(input) {
    const bytes = utf8Encoder.encode(input);
    const bitLen = bytes.length * 8;
    const wordCount = (((bytes.length + 8) >>> 6) + 1) << 4;
    const words = new Int32Array(wordCount);

    for (let i = 0; i < bytes.length; i += 1) {
      words[i >> 2] |= bytes[i] << ((i & 3) * 8);
    }
    words[bytes.length >> 2] |= 0x80 << ((bytes.length & 3) * 8);
    words[wordCount - 2] = bitLen & 0xffffffff;
    words[wordCount - 1] = Math.floor(bitLen / 0x100000000);

    const add = (x, y) => (x + y) | 0;
    const rol = (num, cnt) => (num << cnt) | (num >>> (32 - cnt));
    const cmn = (q, a, b, x, s, t) => add(rol(add(add(a, q), add(x, t)), s), b);
    const ff = (a, b, c, d, x, s, t) => cmn((b & c) | (~b & d), a, b, x, s, t);
    const gg = (a, b, c, d, x, s, t) => cmn((b & d) | (c & ~d), a, b, x, s, t);
    const hh = (a, b, c, d, x, s, t) => cmn(b ^ c ^ d, a, b, x, s, t);
    const ii = (a, b, c, d, x, s, t) => cmn(c ^ (b | ~d), a, b, x, s, t);

    let a = 1732584193;
    let b = -271733879;
    let c = -1732584194;
    let d = 271733878;

    for (let i = 0; i < words.length; i += 16) {
      const oa = a;
      const ob = b;
      const oc = c;
      const od = d;

      a = ff(a, b, c, d, words[i + 0], 7, -680876936);
      d = ff(d, a, b, c, words[i + 1], 12, -389564586);
      c = ff(c, d, a, b, words[i + 2], 17, 606105819);
      b = ff(b, c, d, a, words[i + 3], 22, -1044525330);
      a = ff(a, b, c, d, words[i + 4], 7, -176418897);
      d = ff(d, a, b, c, words[i + 5], 12, 1200080426);
      c = ff(c, d, a, b, words[i + 6], 17, -1473231341);
      b = ff(b, c, d, a, words[i + 7], 22, -45705983);
      a = ff(a, b, c, d, words[i + 8], 7, 1770035416);
      d = ff(d, a, b, c, words[i + 9], 12, -1958414417);
      c = ff(c, d, a, b, words[i + 10], 17, -42063);
      b = ff(b, c, d, a, words[i + 11], 22, -1990404162);
      a = ff(a, b, c, d, words[i + 12], 7, 1804603682);
      d = ff(d, a, b, c, words[i + 13], 12, -40341101);
      c = ff(c, d, a, b, words[i + 14], 17, -1502002290);
      b = ff(b, c, d, a, words[i + 15], 22, 1236535329);

      a = gg(a, b, c, d, words[i + 1], 5, -165796510);
      d = gg(d, a, b, c, words[i + 6], 9, -1069501632);
      c = gg(c, d, a, b, words[i + 11], 14, 643717713);
      b = gg(b, c, d, a, words[i + 0], 20, -373897302);
      a = gg(a, b, c, d, words[i + 5], 5, -701558691);
      d = gg(d, a, b, c, words[i + 10], 9, 38016083);
      c = gg(c, d, a, b, words[i + 15], 14, -660478335);
      b = gg(b, c, d, a, words[i + 4], 20, -405537848);
      a = gg(a, b, c, d, words[i + 9], 5, 568446438);
      d = gg(d, a, b, c, words[i + 14], 9, -1019803690);
      c = gg(c, d, a, b, words[i + 3], 14, -187363961);
      b = gg(b, c, d, a, words[i + 8], 20, 1163531501);
      a = gg(a, b, c, d, words[i + 13], 5, -1444681467);
      d = gg(d, a, b, c, words[i + 2], 9, -51403784);
      c = gg(c, d, a, b, words[i + 7], 14, 1735328473);
      b = gg(b, c, d, a, words[i + 12], 20, -1926607734);

      a = hh(a, b, c, d, words[i + 5], 4, -378558);
      d = hh(d, a, b, c, words[i + 8], 11, -2022574463);
      c = hh(c, d, a, b, words[i + 11], 16, 1839030562);
      b = hh(b, c, d, a, words[i + 14], 23, -35309556);
      a = hh(a, b, c, d, words[i + 1], 4, -1530992060);
      d = hh(d, a, b, c, words[i + 4], 11, 1272893353);
      c = hh(c, d, a, b, words[i + 7], 16, -155497632);
      b = hh(b, c, d, a, words[i + 10], 23, -1094730640);
      a = hh(a, b, c, d, words[i + 13], 4, 681279174);
      d = hh(d, a, b, c, words[i + 0], 11, -358537222);
      c = hh(c, d, a, b, words[i + 3], 16, -722521979);
      b = hh(b, c, d, a, words[i + 6], 23, 76029189);
      a = hh(a, b, c, d, words[i + 9], 4, -640364487);
      d = hh(d, a, b, c, words[i + 12], 11, -421815835);
      c = hh(c, d, a, b, words[i + 15], 16, 530742520);
      b = hh(b, c, d, a, words[i + 2], 23, -995338651);

      a = ii(a, b, c, d, words[i + 0], 6, -198630844);
      d = ii(d, a, b, c, words[i + 7], 10, 1126891415);
      c = ii(c, d, a, b, words[i + 14], 15, -1416354905);
      b = ii(b, c, d, a, words[i + 5], 21, -57434055);
      a = ii(a, b, c, d, words[i + 12], 6, 1700485571);
      d = ii(d, a, b, c, words[i + 3], 10, -1894986606);
      c = ii(c, d, a, b, words[i + 10], 15, -1051523);
      b = ii(b, c, d, a, words[i + 1], 21, -2054922799);
      a = ii(a, b, c, d, words[i + 8], 6, 1873313359);
      d = ii(d, a, b, c, words[i + 15], 10, -30611744);
      c = ii(c, d, a, b, words[i + 6], 15, -1560198380);
      b = ii(b, c, d, a, words[i + 13], 21, 1309151649);
      a = ii(a, b, c, d, words[i + 4], 6, -145523070);
      d = ii(d, a, b, c, words[i + 11], 10, -1120210379);
      c = ii(c, d, a, b, words[i + 2], 15, 718787259);
      b = ii(b, c, d, a, words[i + 9], 21, -343485551);

      a = add(a, oa);
      b = add(b, ob);
      c = add(c, oc);
      d = add(d, od);
    }

    const hex = (n) => {
      let out = '';
      for (let i = 0; i < 4; i += 1) {
        out += ((n >>> (i * 8)) & 0xff).toString(16).padStart(2, '0');
      }
      return out;
    };
    return hex(a) + hex(b) + hex(c) + hex(d);
  }

  // ---------------------------------------------------------------------------
  // Passive Network Interceptor (captures roomid -> uid before DOM mounts)
  // ---------------------------------------------------------------------------
  const roomToUidMap = new Map();

  function harvestRoomUidPairs(node, depth = 0) {
    if (!node || typeof node !== 'object' || depth > 7) return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i += 1) {
        harvestRoomUidPairs(node[i], depth + 1);
      }
      return;
    }

    const uid = node.uid ?? node.anchor_id ?? node.anchorId;
    const roomId = node.roomid ?? node.room_id ?? node.roomId;
    if (uid && roomId) {
      const uidStr = String(uid);
      const roomStr = String(roomId);
      if (/^\d+$/.test(uidStr) && /^\d+$/.test(roomStr)) {
        roomToUidMap.set(roomStr, uidStr);
      }
    }
    if (node.short_id && uid && Number(node.short_id) > 0) {
      roomToUidMap.set(String(node.short_id), String(uid));
    }

    const keys = Object.keys(node);
    for (let i = 0; i < keys.length; i += 1) {
      const val = node[keys[i]];
      if (val && typeof val === 'object') {
        harvestRoomUidPairs(val, depth + 1);
      }
    }
  }

  function isLiveApiUrl(url) {
    return typeof url === 'string' && url.includes('api.live.bilibili.com');
  }

  function installNetworkHooks() {
    try {
      const origFetch = PAGE_WINDOW.fetch;
      if (typeof origFetch === 'function') {
        PAGE_WINDOW.fetch = function hookedFetch(input, init) {
          const url = typeof input === 'string' ? input : input?.url || '';
          const promise = origFetch.call(this, input, init);
          if (isLiveApiUrl(url)) {
            promise
              .then((res) => {
                if (!res || !res.ok) return;
                res
                  .clone()
                  .json()
                  .then((json) => harvestRoomUidPairs(json))
                  .catch(() => {});
              })
              .catch(() => {});
          }
          return promise;
        };
      }
    } catch {
      // Ignore environments with non-writable fetch
    }

    try {
      const xhrProto = PAGE_WINDOW.XMLHttpRequest?.prototype;
      if (xhrProto && typeof xhrProto.open === 'function') {
        const origOpen = xhrProto.open;
        const origSend = xhrProto.send;

        xhrProto.open = function hookedOpen(method, url, ...rest) {
          this.__biliIpUrl = typeof url === 'string' ? url : String(url || '');
          return origOpen.call(this, method, url, ...rest);
        };

        xhrProto.send = function hookedSend(...args) {
          if (isLiveApiUrl(this.__biliIpUrl)) {
            this.addEventListener('load', () => {
              try {
                if (this.responseType === 'json' && this.response) {
                  harvestRoomUidPairs(this.response);
                } else if (!this.responseType || this.responseType === 'text') {
                  if (this.responseText) {
                    harvestRoomUidPairs(JSON.parse(this.responseText));
                  }
                }
              } catch {
                // Ignore non-JSON payloads
              }
            });
          }
          return origSend.apply(this, args);
        };
      }
    } catch {
      // Ignore environments with locked XMLHttpRequest prototype
    }
  }

  installNetworkHooks();

  // ---------------------------------------------------------------------------
  // GM_xmlhttpRequest Promise Wrapper & Signing Helpers
  // ---------------------------------------------------------------------------
  function gmRequest({ method = 'GET', url, data, headers = {}, anonymous = false }) {
    return new Promise((resolve, reject) => {
      try {
        GM_xmlhttpRequest({
          method,
          url,
          data,
          headers,
          anonymous,
          timeout: REQUEST_TIMEOUT_MS,
          responseType: 'json',
          onload(res) {
            let body = res.response;
            if (!body && res.responseText) {
              try {
                body = JSON.parse(res.responseText);
              } catch {
                body = null;
              }
            }
            resolve({ status: res.status, body, raw: res.responseText });
          },
          onerror(err) {
            reject(new Error(`网络请求失败 (${url})，请检查是否已允许篡改猴跨域访问`, { cause: err }));
          },
          onabort() {
            reject(new Error('请求被取消或拒绝，请在篡改猴弹窗中允许访问 B 站域名'));
          },
          ontimeout() {
            reject(new Error(`请求超时 (${url})`));
          },
        });
      } catch (err) {
        reject(new Error(`调用 GM_xmlhttpRequest 失败: ${err.message}`, { cause: err }));
      }
    });
  }

  function generateBuvid() {
    const hash = md5(`${Date.now()}-${Math.random()}`).toUpperCase();
    return `XX${hash[2]}${hash[12]}${hash[22]}${hash}`;
  }

  function signAppQuery(paramsObj, secretKey = APP_SEC) {
    const entries = Object.entries({
      ...paramsObj,
      ts: String(Math.floor(Date.now() / 1000)),
    }).toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

    const searchParams = new URLSearchParams();
    for (const [k, v] of entries) {
      searchParams.set(k, String(v));
    }
    const queryStr = searchParams.toString();
    const sign = md5(queryStr + secretKey);
    searchParams.set('sign', sign);
    return searchParams.toString();
  }

  // ---------------------------------------------------------------------------
  // Pure JS QR Code Encoder (ISO/IEC 18004, Byte Mode, EC Level M, v1-v10)
  // Renders auth QR locally on <canvas> without sending auth_code to any 3P API
  // ---------------------------------------------------------------------------
  const QR_GF_EXP = new Uint8Array(512);
  const QR_GF_LOG = new Uint8Array(256);
  (() => {
    let x = 1;
    for (let i = 0; i < 255; i += 1) {
      QR_GF_EXP[i] = x;
      QR_GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i += 1) {
      QR_GF_EXP[i] = QR_GF_EXP[i - 255];
    }
  })();

  // EC Level M specs for versions 1..10: [ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data, alignCoords]
  const QR_VER_M = [
    null,
    [10, 1, 16, 0, 0, []],
    [16, 1, 28, 0, 0, [6, 18]],
    [26, 1, 44, 0, 0, [6, 22]],
    [18, 2, 32, 0, 0, [6, 26]],
    [24, 2, 43, 0, 0, [6, 30]],
    [16, 4, 27, 0, 0, [6, 34]],
    [18, 4, 31, 0, 0, [6, 22, 38]],
    [22, 2, 38, 2, 39, [6, 24, 42]],
    [22, 3, 36, 2, 37, [6, 26, 46]],
    [26, 4, 43, 1, 44, [6, 28, 50]],
  ];

  function qrGfMul(a, b) {
    return a === 0 || b === 0 ? 0 : QR_GF_EXP[QR_GF_LOG[a] + QR_GF_LOG[b]];
  }

  function qrRsComputeEc(data, ecLen) {
    let gen = [1];
    for (let i = 0; i < ecLen; i += 1) {
      const next = new Array(gen.length + 1).fill(0);
      const factor = QR_GF_EXP[i];
      for (let j = 0; j < gen.length; j += 1) {
        next[j] ^= gen[j];
        next[j + 1] ^= qrGfMul(gen[j], factor);
      }
      gen = next;
    }
    const rem = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i += 1) {
      const factor = data[i] ^ rem[0];
      rem.copyWithin(0, 1);
      rem[ecLen - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < ecLen; j += 1) {
          rem[j] ^= qrGfMul(gen[j + 1], factor);
        }
      }
    }
    return rem;
  }

  function qrBchFormat(mask) {
    // EC Level M = 00
    const data = (0b00 << 3) | mask;
    let rem = data << 10;
    for (let i = 14; i >= 10; i -= 1) {
      if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function qrBchVersion(ver) {
    let rem = ver << 12;
    for (let i = 17; i >= 12; i -= 1) {
      if ((rem >>> i) & 1) rem ^= 0x1f25 << (i - 12);
    }
    return (ver << 12) | rem;
  }

  function generateQrMatrix(text) {
    const bytes = utf8Encoder.encode(text);
    let ver = 0;
    for (let v = 1; v <= 10; v += 1) {
      const [, g1b, g1d, g2b, g2d] = QR_VER_M[v];
      const totalDataBytes = g1b * g1d + g2b * g2d;
      const headerBits = 4 + (v <= 9 ? 8 : 16);
      if (Math.ceil((headerBits + bytes.length * 8) / 8) <= totalDataBytes) {
        ver = v;
        break;
      }
    }
    if (!ver) throw new Error('QR payload too long');

    const [ecLen, g1b, g1d, g2b, g2d, align] = QR_VER_M[ver];
    const totalDataBytes = g1b * g1d + g2b * g2d;

    // Encode byte-mode bitstream
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i -= 1) bits.push((val >>> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode indicator
    pushBits(bytes.length, ver <= 9 ? 8 : 16);
    for (const b of bytes) pushBits(b, 8);
    const totalBits = totalDataBytes * 8;
    pushBits(0, Math.min(4, totalBits - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCodewords = new Uint8Array(totalDataBytes);
    let idx = 0;
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j += 1) byte = (byte << 1) | bits[i + j];
      dataCodewords[idx++] = byte;
    }
    const padBytes = [0xec, 0x11];
    let padIdx = 0;
    while (idx < totalDataBytes) {
      dataCodewords[idx++] = padBytes[padIdx++ & 1];
    }

    // Split into blocks & compute Reed-Solomon EC
    const blocks = [];
    let offset = 0;
    for (let i = 0; i < g1b; i += 1) {
      const d = dataCodewords.slice(offset, offset + g1d);
      offset += g1d;
      blocks.push({ data: d, ec: qrRsComputeEc(d, ecLen) });
    }
    for (let i = 0; i < g2b; i += 1) {
      const d = dataCodewords.slice(offset, offset + g2d);
      offset += g2d;
      blocks.push({ data: d, ec: qrRsComputeEc(d, ecLen) });
    }

    // Interleave data and EC codewords
    const finalBytes = [];
    const maxDataLen = Math.max(g1d, g2d);
    for (let i = 0; i < maxDataLen; i += 1) {
      for (const blk of blocks) {
        if (i < blk.data.length) finalBytes.push(blk.data[i]);
      }
    }
    for (let i = 0; i < ecLen; i += 1) {
      for (const blk of blocks) finalBytes.push(blk.ec[i]);
    }

    // Build matrix with function modules
    const size = ver * 4 + 17;
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));
    const base = Array.from({ length: size }, () => new Uint8Array(size));

    const setFunc = (r, c, dark) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      isFunc[r][c] = 1;
      base[r][c] = dark ? 1 : 0;
    };

    const drawFinder = (tr, tc) => {
      for (let dr = -1; dr <= 7; dr += 1) {
        for (let dc = -1; dc <= 7; dc += 1) {
          const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
          const dark = dist !== 2 && dist !== 4;
          setFunc(tr + dr, tc + dc, dark);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment patterns
    for (const r of align) {
      for (const c of align) {
        if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) {
          continue;
        }
        for (let dr = -2; dr <= 2; dr += 1) {
          for (let dc = -2; dc <= 2; dc += 1) {
            setFunc(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i += 1) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // Reserve format info areas & dark module
    for (let i = 0; i <= 8; i += 1) {
      if (!isFunc[8][i]) setFunc(8, i, false);
      if (!isFunc[i][8]) setFunc(i, 8, false);
    }
    for (let i = size - 8; i < size; i += 1) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
    setFunc(size - 8, 8, true);

    // Version info for versions >= 7
    if (ver >= 7) {
      const vBits = qrBchVersion(ver);
      for (let i = 0; i < 18; i += 1) {
        const bit = Boolean((vBits >>> i) & 1);
        const a = Math.floor(i / 3);
        const b = size - 11 + (i % 3);
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    // Place data bits in zigzag order
    let bitIndex = 0;
    const totalCodewordBits = finalBytes.length * 8;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      const upward = ((right + 1) & 2) === 0;
      for (let vert = 0; vert < size; vert += 1) {
        const r = upward ? size - 1 - vert : vert;
        for (let j = 0; j < 2; j += 1) {
          const c = right - j;
          if (isFunc[r][c]) continue;
          let dark = 0;
          if (bitIndex < totalCodewordBits) {
            dark = (finalBytes[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1;
          }
          base[r][c] = dark;
          bitIndex += 1;
        }
      }
    }

    const applyMask = (mask) => {
      const mat = base.map((row) => Uint8Array.from(row));
      for (let r = 0; r < size; r += 1) {
        for (let c = 0; c < size; c += 1) {
          if (isFunc[r][c]) continue;
          let invert = false;
          switch (mask) {
            case 0: invert = (r + c) % 2 === 0; break;
            case 1: invert = r % 2 === 0; break;
            case 2: invert = c % 3 === 0; break;
            case 3: invert = (r + c) % 3 === 0; break;
            case 4: invert = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; break;
            case 5: invert = ((r * c) % 2) + ((r * c) % 3) === 0; break;
            case 6: invert = (((r * c) % 2) + ((r * c) % 3)) % 2 === 0; break;
            case 7: invert = (((r + c) % 2) + ((r * c) % 3)) % 2 === 0; break;
          }
          if (invert) mat[r][c] ^= 1;
        }
      }

      // Write format info bits
      const fmt = qrBchFormat(mask);
      for (let i = 0; i <= 5; i += 1) mat[8][i] = (fmt >>> (14 - i)) & 1;
      mat[8][7] = (fmt >>> 8) & 1;
      mat[8][8] = (fmt >>> 7) & 1;
      mat[7][8] = (fmt >>> 6) & 1;
      for (let i = 0; i <= 5; i += 1) mat[5 - i][8] = (fmt >>> (5 - i)) & 1;

      for (let i = 0; i <= 7; i += 1) mat[8][size - 1 - i] = (fmt >>> i) & 1;
      for (let i = 0; i <= 6; i += 1) mat[size - 7 + i][8] = (fmt >>> (14 - i)) & 1;
      mat[size - 8][8] = 1;
      return mat;
    };

    const penaltyScore = (mat) => {
      let score = 0;
      let darkCount = 0;
      for (let r = 0; r < size; r += 1) {
        let rowRun = 1;
        let colRun = 1;
        for (let c = 0; c < size; c += 1) {
          darkCount += mat[r][c];
          if (c > 0) {
            if (mat[r][c] === mat[r][c - 1]) rowRun += 1;
            else {
              if (rowRun >= 5) score += 3 + (rowRun - 5);
              rowRun = 1;
            }
            if (mat[c][r] === mat[c - 1][r]) colRun += 1;
            else {
              if (colRun >= 5) score += 3 + (colRun - 5);
              colRun = 1;
            }
          }
          if (
            r < size - 1 &&
            c < size - 1 &&
            mat[r][c] === mat[r][c + 1] &&
            mat[r][c] === mat[r + 1][c] &&
            mat[r][c] === mat[r + 1][c + 1]
          ) {
            score += 3;
          }
        }
        if (rowRun >= 5) score += 3 + (rowRun - 5);
        if (colRun >= 5) score += 3 + (colRun - 5);
      }
      const k = Math.floor(Math.abs(darkCount * 20 - size * size * 10) / (size * size));
      score += k * 10;
      return score;
    };

    let bestMat = null;
    let bestScore = Infinity;
    for (let mask = 0; mask < 8; mask += 1) {
      const mat = applyMask(mask);
      const s = penaltyScore(mat);
      if (s < bestScore) {
        bestScore = s;
        bestMat = mat;
      }
    }
    return bestMat;
  }

  function renderQrToCanvas(canvas, text, targetPx = 220) {
    const matrix = generateQrMatrix(text);
    const quietZone = 4;
    const modules = matrix.length + quietZone * 2;
    const scale = Math.max(2, Math.floor(targetPx / modules));
    const dim = modules * scale;
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = '#000000';
    for (let r = 0; r < matrix.length; r += 1) {
      for (let c = 0; c < matrix.length; c += 1) {
        if (matrix[r][c]) {
          ctx.fillRect((c + quietZone) * scale, (r + quietZone) * scale, scale, scale);
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Access Key Storage & Isolated QR Login (never sends browser SESSDATA cookie)
  // ---------------------------------------------------------------------------
  let cachedAccessKey = GM_getValue(STORAGE_KEYS.ACCESS_KEY, '');

  function getAccessKey() {
    return cachedAccessKey;
  }

  function setAccessKey(token) {
    cachedAccessKey = (token || '').trim();
    if (cachedAccessKey) {
      GM_setValue(STORAGE_KEYS.ACCESS_KEY, cachedAccessKey);
    } else {
      GM_deleteValue(STORAGE_KEYS.ACCESS_KEY);
    }
  }

  async function requestLoginQrCode() {
    const buvid = generateBuvid();
    const headers = {
      'Content-Type': 'application/x-www-form-urlencoded; charset=utf-8',
      'User-Agent': APP_UA,
      buvid,
    };
    const baseLoginParams = {
      appkey: LOGIN_APP_KEY,
      build: APP_BUILD,
      c_locale: 'zh-Hans_CN',
      channel: 'website',
      local_id: buvid,
      mobi_app: 'android',
      platform: 'android',
      s_locale: 'zh-Hans_CN',
    };

    const res = await gmRequest({
      method: 'POST',
      url: 'https://passport.bilibili.com/x/passport-tv-login/qrcode/auth_code',
      data: signAppQuery(baseLoginParams, LOGIN_APP_SEC),
      headers,
      anonymous: true,
    });
    const authCode = res.body?.data?.auth_code;
    const qrUrl = res.body?.data?.url;
    if (res.status !== 200 || res.body?.code !== 0 || !authCode || !qrUrl) {
      throw new Error(`申请二维码失败 (code=${res.body?.code ?? res.status})`);
    }
    return { authCode, qrUrl, headers, baseLoginParams };
  }

  async function pollLoginQrCode({ authCode, headers, baseLoginParams }) {
    const res = await gmRequest({
      method: 'POST',
      url: 'https://passport.bilibili.com/x/passport-tv-login/qrcode/poll',
      data: signAppQuery({ ...baseLoginParams, auth_code: authCode }, LOGIN_APP_SEC),
      headers,
      anonymous: true,
    });
    return {
      status: res.status,
      code: res.body?.code,
      message: res.body?.message || '',
      accessToken: res.body?.data?.access_token || '',
    };
  }

  // ---------------------------------------------------------------------------
  // Persistent IP Location Cache (TTL + LRU cap + debounced writes)
  // ---------------------------------------------------------------------------
  const ipCache = new Map();
  let saveCacheTimer = null;

  function loadCache() {
    try {
      const raw = GM_getValue(STORAGE_KEYS.CACHE, null);
      if (!raw || typeof raw !== 'object') return;
      const now = Date.now();
      for (const [uid, entry] of Object.entries(raw)) {
        if (!entry || typeof entry !== 'object') continue;
        const ttl = entry.loc ? CACHE_TTL_FOUND_MS : CACHE_TTL_EMPTY_MS;
        if (now - entry.ts < ttl) {
          ipCache.set(uid, entry);
        }
      }
    } catch {
      // Ignore corrupted cache
    }
  }

  function scheduleCacheSave() {
    if (saveCacheTimer !== null) return;
    saveCacheTimer = setTimeout(() => {
      saveCacheTimer = null;
      try {
        while (ipCache.size > CACHE_MAX_ENTRIES) {
          const oldestKey = ipCache.keys().next().value;
          ipCache.delete(oldestKey);
        }
        GM_setValue(STORAGE_KEYS.CACHE, Object.fromEntries(ipCache));
      } catch {
        // Ignore storage quota errors
      }
    }, 2000);
  }

  function getCachedLocation(uid) {
    const entry = ipCache.get(uid);
    if (!entry) return undefined;
    const ttl = entry.loc ? CACHE_TTL_FOUND_MS : CACHE_TTL_EMPTY_MS;
    if (Date.now() - entry.ts >= ttl) {
      ipCache.delete(uid);
      return undefined;
    }
    // Refresh insertion order for LRU eviction
    ipCache.delete(uid);
    ipCache.set(uid, entry);
    return entry.loc;
  }

  function setCachedLocation(uid, loc) {
    ipCache.delete(uid);
    ipCache.set(uid, { loc: loc || null, ts: Date.now() });
    scheduleCacheSave();
  }

  function clearLocationCache() {
    ipCache.clear();
    GM_deleteValue(STORAGE_KEYS.CACHE);
  }

  loadCache();

  // ---------------------------------------------------------------------------
  // Rate-Limited Priority Request Queue & Bilibili API Clients
  // ---------------------------------------------------------------------------
  const inFlightIpRequests = new Map();
  const inFlightRoomLookups = new Map();
  const requestQueue = [];
  let activeCount = 0;
  let lastDispatchTs = 0;
  let backoffUntilTs = 0;
  let consecutiveRateLimits = 0;
  let tokenInvalidNotified = false;

  function enqueueTask(taskFn, highPriority = false) {
    return new Promise((resolve, reject) => {
      const item = { taskFn, resolve, reject };
      if (highPriority) {
        requestQueue.unshift(item);
      } else {
        requestQueue.push(item);
      }
      pumpQueue();
    });
  }

  function pumpQueue() {
    if (activeCount >= MAX_CONCURRENCY || requestQueue.length === 0) return;

    const now = Date.now();
    const earliest = Math.max(backoffUntilTs, lastDispatchTs + MIN_DISPATCH_INTERVAL_MS);
    if (now < earliest) {
      setTimeout(pumpQueue, earliest - now + 10);
      return;
    }

    const item = requestQueue.shift();
    if (!item) return;

    activeCount += 1;
    lastDispatchTs = Date.now();

    Promise.resolve()
      .then(() => item.taskFn())
      .then(item.resolve, item.reject)
      .finally(() => {
        activeCount -= 1;
        pumpQueue();
      });

    if (activeCount < MAX_CONCURRENCY && requestQueue.length > 0) {
      setTimeout(pumpQueue, MIN_DISPATCH_INTERVAL_MS);
    }
  }

  function formatCompactLocation(rawLocation) {
    if (!rawLocation) return '';
    return rawLocation.replace(/^IP属地[：:\s]*/i, '').trim() || rawLocation;
  }

  function formatFullLocation(rawLocation) {
    if (!rawLocation) return '';
    const compact = formatCompactLocation(rawLocation);
    return `IP属地：${compact}`;
  }

  function extractLocationFromSpaceResponse(spaceResponse) {
    const card = spaceResponse?.data?.card;
    if (!card || typeof card !== 'object') return null;

    const tags = [
      ...(Array.isArray(card.space_tag) ? card.space_tag : []),
      ...(Array.isArray(card.space_tag_bottom) ? card.space_tag_bottom : []),
    ];

    for (const tag of tags) {
      if (tag && tag.type === 'location' && typeof tag.title === 'string' && tag.title.trim()) {
        return tag.title.trim();
      }
    }
    return null;
  }

  async function fetchIpLocationByUid(uid, { highPriority = false } = {}) {
    const uidStr = String(uid || '').trim();
    if (!/^\d+$/.test(uidStr)) return null;

    const cached = getCachedLocation(uidStr);
    if (cached !== undefined) return cached;

    const accessKey = getAccessKey();
    if (!accessKey) return null;

    if (inFlightIpRequests.has(uidStr)) {
      return inFlightIpRequests.get(uidStr);
    }

    const promise = enqueueTask(async () => {
      const query = signAppQuery({
        access_key: accessKey,
        appkey: APP_KEY,
        build: APP_BUILD,
        mobi_app: 'android',
        platform: 'android',
        vmid: uidStr,
      });

      const res = await gmRequest({
        method: 'GET',
        url: `https://app.bilibili.com/x/v2/space?${query}`,
        headers: { 'User-Agent': APP_UA },
        anonymous: true,
      });

      const code = res.body?.code;

      // Handle rate limiting with exponential backoff
      if (res.status === 412 || code === -412 || code === -509 || code === -799) {
        consecutiveRateLimits += 1;
        const delayMs = Math.min(30000, 3000 * 2 ** (consecutiveRateLimits - 1));
        backoffUntilTs = Date.now() + delayMs;
        console.warn(`${LOG_PREFIX} 触发限流 (code=${code ?? res.status})，暂停 ${delayMs}ms`);
        return null;
      }

      consecutiveRateLimits = 0;

      // Handle expired/invalid access_key
      if (code === -101 || code === -2) {
        if (!tokenInvalidNotified) {
          tokenInvalidNotified = true;
          console.warn(`${LOG_PREFIX} Access Key 已失效 (code=${code})，请重新获取`);
          showSetupBanner('Access Key 已过期，请重新获取以继续显示 IP 属地', { force: true });
        }
        return null;
      }

      if (code !== 0) {
        console.warn(`${LOG_PREFIX} 查询 uid=${uidStr} 失败:`, res.body?.message || code);
        return null;
      }

      const loc = extractLocationFromSpaceResponse(res.body);
      setCachedLocation(uidStr, loc);
      return loc;
    }, highPriority)
      .catch((err) => {
        console.warn(`${LOG_PREFIX} 查询 uid=${uidStr} 异常:`, err);
        return null;
      })
      .finally(() => {
        inFlightIpRequests.delete(uidStr);
      });

    inFlightIpRequests.set(uidStr, promise);
    return promise;
  }

  async function resolveUidByRoomId(roomId, { highPriority = false } = {}) {
    const roomStr = String(roomId || '').trim();
    if (!/^\d+$/.test(roomStr)) return null;

    if (roomToUidMap.has(roomStr)) {
      return roomToUidMap.get(roomStr);
    }

    if (inFlightRoomLookups.has(roomStr)) {
      return inFlightRoomLookups.get(roomStr);
    }

    const promise = enqueueTask(async () => {
      const res = await gmRequest({
        method: 'GET',
        url: `https://api.live.bilibili.com/room/v1/Room/get_info?room_id=${encodeURIComponent(roomStr)}`,
        headers: { Referer: 'https://live.bilibili.com/' },
        anonymous: true,
      });

      const uid = res.body?.data?.uid;
      if (res.body?.code === 0 && uid) {
        const uidStr = String(uid);
        roomToUidMap.set(roomStr, uidStr);
        if (res.body.data.room_id) {
          roomToUidMap.set(String(res.body.data.room_id), uidStr);
        }
        if (res.body.data.short_id) {
          roomToUidMap.set(String(res.body.data.short_id), uidStr);
        }
        return uidStr;
      }
      return null;
    }, highPriority)
      .catch(() => null)
      .finally(() => {
        inFlightRoomLookups.delete(roomStr);
      });

    inFlightRoomLookups.set(roomStr, promise);
    return promise;
  }

  // ---------------------------------------------------------------------------
  // Styling (Light & Dark theme compatible)
  // ---------------------------------------------------------------------------
  function injectStyles() {
    GM_addStyle(`
      .${BADGE_CLASS} {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
        line-height: 1.2;
        white-space: nowrap;
        user-select: text;
        box-sizing: border-box;
        transition: opacity 0.18s ease, background-color 0.18s ease;
      }

      /* Live room header badge */
      .${BADGE_CLASS}--room {
        font-size: 12px;
        font-weight: 500;
        padding: 2px 8px;
        margin-left: 8px;
        border-radius: 999px;
        color: #61666d;
        background: rgba(97, 102, 109, 0.12);
        border: 1px solid rgba(97, 102, 109, 0.18);
        vertical-align: middle;
        flex-shrink: 0;
      }

      html[lab-style*="dark"] .${BADGE_CLASS}--room,
      body.dark .${BADGE_CLASS}--room,
      [data-theme="dark"] .${BADGE_CLASS}--room {
        color: #e3e5e7;
        background: rgba(255, 255, 255, 0.14);
        border-color: rgba(255, 255, 255, 0.22);
      }

      /* Listing card overlay badge (bottom-left of cover) */
      .${BADGE_CLASS}--cover {
        position: absolute;
        left: 6px;
        bottom: 6px;
        z-index: 6;
        font-size: 11px;
        font-weight: 500;
        padding: 2px 6px;
        border-radius: 4px;
        color: #fff;
        background: rgba(0, 0, 0, 0.62);
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        pointer-events: none;
        max-width: 65%;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      /* Listing card inline badge (beside nickname) */
      .${BADGE_CLASS}--inline {
        font-size: 11px;
        font-weight: 500;
        padding: 1px 5px;
        margin-left: 5px;
        border-radius: 4px;
        color: #61666d;
        background: rgba(97, 102, 109, 0.1);
        flex-shrink: 0;
      }

      html[lab-style*="dark"] .${BADGE_CLASS}--inline,
      body.dark .${BADGE_CLASS}--inline,
      [data-theme="dark"] .${BADGE_CLASS}--inline {
        color: #c9ccd0;
        background: rgba(255, 255, 255, 0.12);
      }

      .${BADGE_CLASS}--loading {
        opacity: 0.65;
      }

      /* Non-intrusive setup banner */
      #bili-live-ip-setup-banner {
        position: fixed;
        right: 20px;
        bottom: 20px;
        z-index: 999999;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 14px;
        border-radius: 10px;
        background: rgba(24, 25, 28, 0.92);
        color: #ffffff;
        font-size: 13px;
        font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
        box-shadow: 0 6px 24px rgba(0, 0, 0, 0.28);
        border: 1px solid rgba(255, 255, 255, 0.12);
        backdrop-filter: blur(8px);
      }

      #bili-live-ip-setup-banner button {
        border: none;
        border-radius: 6px;
        padding: 5px 10px;
        font-size: 12px;
        cursor: pointer;
        font-weight: 500;
        transition: opacity 0.15s ease;
      }

      #bili-live-ip-setup-banner button:hover {
        opacity: 0.88;
      }

      #bili-live-ip-setup-banner .bili-ip-btn-primary {
        background: #fb7299;
        color: #ffffff;
      }

      #bili-live-ip-setup-banner .bili-ip-btn-close {
        background: transparent;
        color: #a1a6ad;
        padding: 4px 6px;
        font-size: 15px;
        line-height: 1;
      }

      /* Native <dialog> QR login modal */
      #bili-live-ip-qr-dialog {
        padding: 0;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 14px;
        background: #1f2126;
        color: #f1f2f3;
        box-shadow: 0 18px 48px rgba(0, 0, 0, 0.48);
        max-width: 340px;
        width: calc(100vw - 32px);
        font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
      }

      #bili-live-ip-qr-dialog:modal {
        overscroll-behavior: contain;
      }

      #bili-live-ip-qr-dialog::backdrop {
        background: rgba(0, 0, 0, 0.56);
        backdrop-filter: blur(3px);
        overflow: hidden;
        overscroll-behavior: contain;
      }

      #bili-live-ip-qr-dialog .bili-ip-qr-body {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
        padding: 20px 22px 18px;
        text-align: center;
      }

      #bili-live-ip-qr-dialog h1 {
        margin: 0;
        font-size: 16px;
        font-weight: 600;
        color: #ffffff;
      }

      #bili-live-ip-qr-dialog .bili-ip-qr-sub {
        margin: 0;
        font-size: 12px;
        color: #a8adb5;
        line-height: 1.5;
      }

      #bili-live-ip-qr-dialog .bili-ip-qr-frame {
        padding: 10px;
        border-radius: 10px;
        background: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        min-width: 220px;
        min-height: 220px;
      }

      #bili-live-ip-qr-dialog .bili-ip-qr-status {
        margin: 0;
        font-size: 13px;
        color: #fb7299;
        min-height: 20px;
      }

      #bili-live-ip-qr-dialog .bili-ip-qr-actions {
        display: flex;
        gap: 10px;
        justify-content: center;
        margin-top: 4px;
      }

      #bili-live-ip-qr-dialog button {
        border: none;
        border-radius: 7px;
        padding: 7px 14px;
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
      }

      #bili-live-ip-qr-dialog .bili-ip-qr-refresh {
        background: #fb7299;
        color: #ffffff;
      }

      #bili-live-ip-qr-dialog .bili-ip-qr-cancel {
        background: rgba(255, 255, 255, 0.12);
        color: #e3e5e7;
      }
    `);
  }

  // ---------------------------------------------------------------------------
  // Setup Banner & Native <dialog> QR Login Modal
  // ---------------------------------------------------------------------------
  let bannerElement = null;
  let qrDialogElement = null;
  let qrPollTimer = null;

  function removeSetupBanner() {
    if (bannerElement && bannerElement.isConnected) {
      bannerElement.remove();
    }
    bannerElement = null;
  }

  function stopQrPolling() {
    if (qrPollTimer !== null) {
      clearInterval(qrPollTimer);
      qrPollTimer = null;
    }
  }

  function openQrLoginDialog() {
    if (!document.body) return;

    stopQrPolling();
    if (qrDialogElement && qrDialogElement.isConnected) {
      if (qrDialogElement.open) qrDialogElement.close();
      qrDialogElement.remove();
    }

    const dialog = document.createElement('dialog');
    dialog.id = 'bili-live-ip-qr-dialog';
    dialog.setAttribute('closedby', 'any');
    dialog.setAttribute('aria-labelledby', 'bili-live-ip-qr-title');

    const body = document.createElement('div');
    body.className = 'bili-ip-qr-body';

    const title = document.createElement('h1');
    title.id = 'bili-live-ip-qr-title';
    title.textContent = '扫码获取 Access Key';

    const subtitle = document.createElement('p');
    subtitle.className = 'bili-ip-qr-sub';
    subtitle.textContent =
      '请使用手机「哔哩哔哩 App」扫码授权。全程采用独立设备令牌，不触碰浏览器 Cookie，不会导致网页账号退出登录。';

    const frame = document.createElement('div');
    frame.className = 'bili-ip-qr-frame';

    const canvas = document.createElement('canvas');
    frame.appendChild(canvas);

    const statusText = document.createElement('p');
    statusText.className = 'bili-ip-qr-status';
    statusText.textContent = '正在申请登录二维码...';

    const actions = document.createElement('form');
    actions.method = 'dialog';
    actions.className = 'bili-ip-qr-actions';

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'bili-ip-qr-refresh';
    refreshBtn.textContent = '刷新二维码';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'submit';
    closeBtn.value = 'cancel';
    closeBtn.className = 'bili-ip-qr-cancel';
    closeBtn.autofocus = true;
    closeBtn.textContent = '关闭';

    actions.replaceChildren(refreshBtn, closeBtn);
    body.replaceChildren(title, subtitle, frame, statusText, actions);
    dialog.appendChild(body);
    document.body.appendChild(dialog);
    qrDialogElement = dialog;

    // Fallback light-dismiss for browsers without native <dialog closedby="any">
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (e) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutside(e);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e)) dialog.close();
      });
    }

    dialog.addEventListener('close', () => {
      stopQrPolling();
      dialog.returnValue = '';
      dialog.remove();
      if (qrDialogElement === dialog) qrDialogElement = null;
    });

    let activeSession = 0;

    async function startQrFlow() {
      const sessionId = ++activeSession;
      stopQrPolling();
      refreshBtn.disabled = true;
      statusText.textContent = '正在申请登录二维码...';

      try {
        const qrData = await requestLoginQrCode();
        if (sessionId !== activeSession || !dialog.open) return;

        renderQrToCanvas(canvas, qrData.qrUrl, 220);
        statusText.textContent = '请使用手机 B 站 App 扫描二维码';
        refreshBtn.disabled = false;

        let polling = false;
        qrPollTimer = setInterval(async () => {
          if (polling || sessionId !== activeSession || !dialog.open) return;
          polling = true;
          try {
            const result = await pollLoginQrCode(qrData);
            if (sessionId !== activeSession || !dialog.open) return;

            if (result.code === 0 && result.accessToken) {
              stopQrPolling();
              setAccessKey(result.accessToken);
              tokenInvalidNotified = false;
              statusText.textContent = '✅ 授权成功！正在加载主播 IP 属地...';
              removeSetupBanner();
              refreshCurrentPage();
              setTimeout(() => {
                if (dialog.open) dialog.close('success');
              }, 800);
            } else if (result.code === 86090) {
              statusText.textContent = '📱 已扫码，请在手机上点击「确认登录」';
            } else if (result.code === 86038) {
              stopQrPolling();
              statusText.textContent = '⏰ 二维码已过期，请点击「刷新二维码」';
            } else if (result.code !== 86039) {
              statusText.textContent = `状态异常 (code=${result.code ?? result.status})`;
            }
          } catch (err) {
            console.warn(`${LOG_PREFIX} 轮询扫码状态异常:`, err);
          } finally {
            polling = false;
          }
        }, 2500);
      } catch (err) {
        if (sessionId !== activeSession || !dialog.open) return;
        console.error(`${LOG_PREFIX} 申请二维码失败:`, err);
        statusText.textContent = `❌ ${err.message}`;
        refreshBtn.disabled = false;
      }
    }

    refreshBtn.addEventListener('click', startQrFlow);

    dialog.showModal();
    startQrFlow();
  }

  function showSetupBanner(
    message = '需要扫码获取 Access Key 才能显示主播 IP 属地',
    { force = false } = {}
  ) {
    // Show only in top-level window to avoid duplicate banners inside themed room iframes
    if (window.top !== window) return;
    if (sessionStorage.getItem(STORAGE_KEYS.BANNER_DISMISSED) === '1' && !force && !tokenInvalidNotified) {
      return;
    }
    if (!document.body) return;

    // Avoid recreating the banner on DOM mutations while it is already mounted
    if (bannerElement && bannerElement.isConnected) {
      if (!force) return;
      removeSetupBanner();
    }

    const banner = document.createElement('div');
    banner.id = 'bili-live-ip-setup-banner';

    const label = document.createElement('span');
    label.textContent = `📍 ${message}`;

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'bili-ip-btn-primary';
    actionBtn.textContent = '扫码获取';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'bili-ip-btn-close';
    closeBtn.title = '本次会话不再提示';
    closeBtn.textContent = '×';

    actionBtn.addEventListener('click', () => {
      openQrLoginDialog();
    });

    closeBtn.addEventListener('click', () => {
      sessionStorage.setItem(STORAGE_KEYS.BANNER_DISMISSED, '1');
      removeSetupBanner();
    });

    banner.replaceChildren(label, actionBtn, closeBtn);
    document.body.appendChild(banner);
    bannerElement = banner;
  }

  // ---------------------------------------------------------------------------
  // Page Route & Room ID Helpers
  // ---------------------------------------------------------------------------
  function getRoomIdFromPath(pathname = window.location.pathname) {
    const match = pathname.match(/^\/(?:blanc\/)?(\d+)(?:\/|$)/);
    return match ? match[1] : null;
  }

  function extractRoomIdFromHref(href) {
    if (!href) return null;
    try {
      const parsed = new URL(href, window.location.origin);
      if (parsed.hostname !== 'live.bilibili.com') return null;
      return getRoomIdFromPath(parsed.pathname);
    } catch {
      return null;
    }
  }

  function getRoomAnchorUidFromGlobals() {
    const neptune = PAGE_WINDOW.__NEPTUNE_IS_MY_WAIFU__;
    const uid =
      neptune?.roomInfoRes?.data?.room_info?.uid ??
      neptune?.roomInitRes?.data?.uid ??
      PAGE_WINDOW.BilibiliLive?.UID ??
      null;
    if (uid && /^\d+$/.test(String(uid))) {
      return String(uid);
    }
    return null;
  }

  function extractUidFromCardElement(cardEl) {
    // 1. Vue 2 component on live-region (/p/eden/area-tags, /all, /area/*, /lol, /show/*)
    const vue2Candidates = [cardEl?.__vue__, cardEl?.parentElement?.__vue__];
    for (const vm of vue2Candidates) {
      if (!vm) continue;
      const uid =
        vm.anchorId ??
        vm.uid ??
        vm.$props?.anchorId ??
        vm.$attrs?.anchorId ??
        vm.roomCardInfo?.uid;
      if (uid && /^\d+$/.test(String(uid))) {
        return String(uid);
      }
    }

    // 2. Vue 3 component on live.bilibili.com homepage (.room-card-ctnr)
    const v3 = cardEl?.__vueParentComponent || cardEl?.parentElement?.__vueParentComponent;
    if (v3) {
      const uid =
        v3.props?.roomCardInfo?.anchorUid ??
        v3.props?.roomCardInfo?.uid ??
        v3.props?.anchorId ??
        v3.ctx?.anchorUid ??
        v3.ctx?.roomCardInfo?.anchorUid ??
        v3.ctx?.roomCardInfo?.uid ??
        v3.setupState?.anchorUid;
      if (uid && /^\d+$/.test(String(uid))) {
        return String(uid);
      }
    }

    // 3. Space link inside card (if any)
    const spaceLink = cardEl.querySelector?.('a[href*="space.bilibili.com/"]');
    if (spaceLink) {
      const m = spaceLink.href.match(/space\.bilibili\.com\/(\d+)/);
      if (m) return m[1];
    }

    return null;
  }

  function extractRoomIdFromCardElement(cardEl) {
    if (cardEl.tagName === 'A' && cardEl.href) {
      const id = extractRoomIdFromHref(cardEl.href);
      if (id) return id;
    }

    const nestedLink = cardEl.querySelector?.('a[href*="live.bilibili.com/"], a[href^="/"]');
    if (nestedLink?.href) {
      const id = extractRoomIdFromHref(nestedLink.href);
      if (id) return id;
    }

    const vm = cardEl?.__vue__ || cardEl?.parentElement?.__vue__;
    const vueRoomId = vm?.roomId ?? vm?.$props?.roomId ?? vm?.$attrs?.roomId;
    if (vueRoomId && /^\d+$/.test(String(vueRoomId))) {
      return String(vueRoomId);
    }

    const v3 = cardEl?.__vueParentComponent || cardEl?.parentElement?.__vueParentComponent;
    const v3RoomId =
      v3?.props?.roomCardInfo?.roomId ??
      v3?.props?.roomCardInfo?.roomid ??
      v3?.ctx?.roomId;
    if (v3RoomId && /^\d+$/.test(String(v3RoomId))) {
      return String(v3RoomId);
    }

    return null;
  }

  // ---------------------------------------------------------------------------
  // Live Room Page Handler
  // ---------------------------------------------------------------------------
  let currentRoomUid = null;
  let roomBadgeRenderToken = 0;

  function findRoomHeaderAnchorTarget() {
    const header = document.querySelector('#head-info-vm');
    if (!header) return null;

    // 2026 live room header (layout v2 - live)
    const liveUsername = header.querySelector('.live-profile .anchor-username');
    if (liveUsername) return { target: liveUsername, mode: 'after' };

    // 2026 live room header (layout v2 - offline / closedown)
    const offlineUsername = header.querySelector('.closedown-profile .initiator-name');
    if (offlineUsername) return { target: offlineUsername, mode: 'after' };

    // Legacy / themed live room header fallback
    const legacyUsername = header.querySelector('.room-owner-username');
    if (legacyUsername) return { target: legacyUsername, mode: 'after' };

    const upperLeft = header.querySelector('.rows-ctnr .upper-row .left-ctnr');
    if (upperLeft) return { target: upperLeft, mode: 'append' };

    const spaceAnchor = header.querySelector('a[href*="space.bilibili.com/"]');
    if (spaceAnchor) return { target: spaceAnchor, mode: 'after' };

    return null;
  }

  function renderRoomBadge(text, { loading = false, tooltip = '' } = {}) {
    const header = document.querySelector('#head-info-vm');
    if (!header) return false;

    const mount = findRoomHeaderAnchorTarget();
    if (!mount) return false;

    let badge = header.querySelector(`[${ROOM_BADGE_ATTR}]`);
    if (!badge) {
      badge = document.createElement('span');
      badge.setAttribute(ROOM_BADGE_ATTR, '1');
      if (mount.mode === 'after') {
        mount.target.insertAdjacentElement('afterend', badge);
      } else {
        mount.target.appendChild(badge);
      }
    } else if (mount.mode === 'after' && badge.previousElementSibling !== mount.target) {
      mount.target.insertAdjacentElement('afterend', badge);
    }

    badge.className = `${BADGE_CLASS} ${BADGE_CLASS}--room${loading ? ` ${BADGE_CLASS}--loading` : ''}`;
    badge.title = tooltip || text;
    badge.replaceChildren(text);
    return true;
  }

  function removeRoomBadge() {
    const badge = document.querySelector(`#head-info-vm [${ROOM_BADGE_ATTR}]`);
    if (badge) badge.remove();
  }

  async function processLiveRoomPage() {
    const roomId = getRoomIdFromPath();
    if (!roomId) return;

    if (!getAccessKey()) {
      showSetupBanner();
      return;
    }

    const token = ++roomBadgeRenderToken;
    const uid = getRoomAnchorUidFromGlobals() || (await resolveUidByRoomId(roomId, { highPriority: true }));
    if (token !== roomBadgeRenderToken || !uid) return;

    currentRoomUid = uid;
    const cached = getCachedLocation(uid);
    if (cached !== undefined) {
      if (cached) {
        renderRoomBadge(`📍 ${formatFullLocation(cached)}`, { tooltip: formatFullLocation(cached) });
      } else {
        removeRoomBadge();
      }
      return;
    }

    renderRoomBadge('📍 IP属地查询中...', { loading: true });
    const location = await fetchIpLocationByUid(uid, { highPriority: true });
    if (token !== roomBadgeRenderToken) return;

    if (location) {
      renderRoomBadge(`📍 ${formatFullLocation(location)}`, { tooltip: formatFullLocation(location) });
    } else {
      removeRoomBadge();
    }
  }

  function ensureRoomBadgeMounted() {
    if (!currentRoomUid || !getAccessKey()) return;
    const cached = getCachedLocation(currentRoomUid);
    if (cached) {
      renderRoomBadge(`📍 ${formatFullLocation(cached)}`, { tooltip: formatFullLocation(cached) });
    }
  }

  // ---------------------------------------------------------------------------
  // Listing Cards Handler (Area Tags / All / Area / LOL / Home / Recommendations)
  // ---------------------------------------------------------------------------
  const CARD_SELECTORS = [
    'a[class*="Item_card-item_"]', // live-region SPA (/p/eden/area-tags, /all, /area/*, /lol)
    'a.room-card-ctnr', // live.bilibili.com homepage
    '.room-card-wrapper > a[href]', // generic room card wrapper
  ].join(', ');

  let cardPositionMode = GM_getValue(STORAGE_KEYS.CARD_POSITION, 'cover'); // 'cover' | 'inline'
  const observedCards = new WeakSet();

  const cardIntersectionObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const cardEl = entry.target;
        cardIntersectionObserver.unobserve(cardEl);
        hydrateCardIpBadge(cardEl);
      }
    },
    { rootMargin: '220px 0px' }
  );

  function findCardBadgeMount(cardEl) {
    if (cardPositionMode === 'inline') {
      const nick =
        cardEl.querySelector('[class*="Item_nickName_"]') ||
        cardEl.querySelector('.room-anchor > span') ||
        cardEl.querySelector('.room-card-info .uname') ||
        cardEl.querySelector('[class*="nickName"]');
      if (nick) {
        return { container: nick, mode: 'after', variant: 'inline' };
      }
    }

    // Default: bottom-left overlay on the cover image container
    const cover =
      cardEl.querySelector('[class*="Item_cover-wrap_"]') ||
      cardEl.querySelector('.cover-wrapper') ||
      cardEl.querySelector('.cover-ctnr') ||
      cardEl.querySelector('[class*="cover-wrap"]');
    if (cover) {
      const computedPos = window.getComputedStyle(cover).position;
      if (computedPos === 'static') {
        cover.style.position = 'relative';
      }
      return { container: cover, mode: 'append', variant: 'cover' };
    }

    // Fallback to inline beside nickname
    const nickFallback = cardEl.querySelector('[class*="Item_nickName_"]');
    if (nickFallback) {
      return { container: nickFallback, mode: 'after', variant: 'inline' };
    }

    return null;
  }

  function renderCardBadge(cardEl, rawLocation) {
    const existing = cardEl.querySelector(`[${CARD_BADGE_ATTR}]`);
    if (!rawLocation) {
      if (existing) existing.remove();
      return;
    }

    const mount = findCardBadgeMount(cardEl);
    if (!mount) return;

    const badge = existing || document.createElement('span');
    badge.setAttribute(CARD_BADGE_ATTR, '1');
    badge.className = `${BADGE_CLASS} ${BADGE_CLASS}--${mount.variant}`;
    badge.title = formatFullLocation(rawLocation);
    badge.replaceChildren(`📍 ${formatCompactLocation(rawLocation)}`);

    if (!existing || !badge.isConnected) {
      if (mount.mode === 'after') {
        mount.container.insertAdjacentElement('afterend', badge);
      } else {
        mount.container.appendChild(badge);
      }
    }
  }

  function getCardIdentity(cardEl) {
    const uid = extractUidFromCardElement(cardEl);
    const roomId = extractRoomIdFromCardElement(cardEl);
    return {
      uid,
      roomId,
      key: uid ? `u:${uid}` : roomId ? `r:${roomId}` : '',
    };
  }

  async function hydrateCardIpBadge(cardEl) {
    if (!cardEl.isConnected || !getAccessKey()) return;

    const { uid: directUid, roomId, key } = getCardIdentity(cardEl);
    if (!key) return;

    cardEl.dataset.biliIpKey = key;

    let uid = directUid;
    if (!uid && roomId) {
      uid = roomToUidMap.get(roomId) || (await resolveUidByRoomId(roomId));
    }
    if (!uid || !cardEl.isConnected || cardEl.dataset.biliIpKey !== key) return;

    const location = await fetchIpLocationByUid(uid, { highPriority: false });
    if (!cardEl.isConnected || cardEl.dataset.biliIpKey !== key) return;

    renderCardBadge(cardEl, location);
  }

  function scanListingCards(root = document) {
    if (!getAccessKey()) return;
    const cards = root.querySelectorAll(CARD_SELECTORS);
    for (const cardEl of cards) {
      const { key } = getCardIdentity(cardEl);
      if (!key) continue;

      const prevKey = cardEl.dataset.biliIpKey;
      if (prevKey && prevKey !== key) {
        // Vue reused this DOM element for a different streamer
        const oldBadge = cardEl.querySelector(`[${CARD_BADGE_ATTR}]`);
        if (oldBadge) oldBadge.remove();
        cardEl.dataset.biliIpKey = key;
        cardIntersectionObserver.observe(cardEl);
        continue;
      }

      if (!observedCards.has(cardEl)) {
        observedCards.add(cardEl);
        cardEl.dataset.biliIpKey = key;
        cardIntersectionObserver.observe(cardEl);
      } else if (prevKey === key && !cardEl.querySelector(`[${CARD_BADGE_ATTR}]`)) {
        // Re-check if location is already cached (e.g., after token acquisition)
        const { uid } = getCardIdentity(cardEl);
        if (uid) {
          const cached = getCachedLocation(uid);
          if (cached) renderCardBadge(cardEl, cached);
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Lifecycle, MutationObserver & SPA Navigation Coordination
  // ---------------------------------------------------------------------------
  let scanScheduled = false;
  let lastHref = window.location.href;

  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    requestAnimationFrame(() => {
      scanScheduled = false;
      if (!getAccessKey()) {
        if (!bannerElement || !bannerElement.isConnected) {
          showSetupBanner();
        }
        return;
      }
      if (getRoomIdFromPath()) {
        if (!document.querySelector(`#head-info-vm [${ROOM_BADGE_ATTR}]`)) {
          if (currentRoomUid) {
            ensureRoomBadgeMounted();
          } else {
            processLiveRoomPage();
          }
        }
      }
      scanListingCards(document);
    });
  }

  function refreshCurrentPage() {
    // Clear existing card keys so cards re-hydrate cleanly
    for (const badge of document.querySelectorAll(`[${CARD_BADGE_ATTR}]`)) {
      badge.remove();
    }
    for (const cardEl of document.querySelectorAll(CARD_SELECTORS)) {
      delete cardEl.dataset.biliIpKey;
      cardIntersectionObserver.observe(cardEl);
    }

    currentRoomUid = null;
    if (getRoomIdFromPath()) {
      processLiveRoomPage();
    }
    scanListingCards(document);
  }

  function handleUrlChange() {
    if (window.location.href === lastHref) return;
    lastHref = window.location.href;
    currentRoomUid = null;
    removeRoomBadge();
    setTimeout(() => {
      if (getRoomIdFromPath()) {
        processLiveRoomPage();
      }
      scanListingCards(document);
    }, 250);
  }

  function installHistoryHooks() {
    const origPushState = history.pushState;
    const origReplaceState = history.replaceState;

    history.pushState = function hookedPushState(...args) {
      const result = origPushState.apply(this, args);
      handleUrlChange();
      return result;
    };

    history.replaceState = function hookedReplaceState(...args) {
      const result = origReplaceState.apply(this, args);
      handleUrlChange();
      return result;
    };

    window.addEventListener('popstate', handleUrlChange);
  }

  // ---------------------------------------------------------------------------
  // Tampermonkey Menu Commands
  // ---------------------------------------------------------------------------
  function registerMenuCommands() {
    const hasKey = Boolean(getAccessKey());

    GM_registerMenuCommand(
      `${hasKey ? '✅ 已配置' : '🔑 未配置'} — 扫码获取 Access Key（不掉网页登录）`,
      () => {
        openQrLoginDialog();
      }
    );

    GM_registerMenuCommand('✏️ 手动设置 Access Key', () => {
      const current = getAccessKey();
      const masked = current ? `${current.slice(0, 4)}****${current.slice(-4)}` : '未设置';
      const input = window.prompt(`请输入 B 站移动端 Access Key（当前：${masked}）：`, '');
      if (input === null) return;
      const trimmed = input.trim();
      if (!trimmed) {
        alert('输入为空，未修改。');
        return;
      }
      setAccessKey(trimmed);
      tokenInvalidNotified = false;
      removeSetupBanner();
      refreshCurrentPage();
    });

    GM_registerMenuCommand('🗑️ 清除 Access Key', () => {
      setAccessKey('');
      alert('已清除 Access Key。');
    });

    GM_registerMenuCommand('🧹 清除 IP 属地缓存', () => {
      clearLocationCache();
      refreshCurrentPage();
      alert('已清除本地 IP 属地缓存并重新查询。');
    });

    GM_registerMenuCommand(
      `🏷️ 切换卡片显示位置（当前：${cardPositionMode === 'cover' ? '封面左下角' : '昵称旁'}）`,
      () => {
        cardPositionMode = cardPositionMode === 'cover' ? 'inline' : 'cover';
        GM_setValue(STORAGE_KEYS.CARD_POSITION, cardPositionMode);
        refreshCurrentPage();
        alert(
          `卡片 IP 属地位置已切换为：${cardPositionMode === 'cover' ? '封面左下角' : '昵称旁'}`
        );
      }
    );
  }

  // ---------------------------------------------------------------------------
  // Bootstrap
  // ---------------------------------------------------------------------------
  function isOwnElement(node) {
    if (!(node instanceof Element)) return false;
    return (
      node.id === 'bili-live-ip-setup-banner' ||
      node.id === 'bili-live-ip-qr-dialog' ||
      node.classList.contains(BADGE_CLASS) ||
      Boolean(node.closest('#bili-live-ip-setup-banner, #bili-live-ip-qr-dialog'))
    );
  }

  function installAccessKeySyncListener() {
    if (typeof GM_addValueChangeListener !== 'function') return;
    GM_addValueChangeListener(STORAGE_KEYS.ACCESS_KEY, (_name, _oldVal, newVal) => {
      cachedAccessKey = (newVal || '').trim();
      tokenInvalidNotified = false;
      if (cachedAccessKey) {
        removeSetupBanner();
        refreshCurrentPage();
      }
    });
  }

  function init() {
    injectStyles();
    registerMenuCommands();
    installHistoryHooks();
    installAccessKeySyncListener();

    if (!getAccessKey()) {
      showSetupBanner();
    } else if (getRoomIdFromPath()) {
      processLiveRoomPage();
    }

    scanListingCards(document);

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (isOwnElement(m.target)) continue;
        if (m.type === 'childList' && m.addedNodes.length > 0) {
          let hasExternalNode = false;
          for (const node of m.addedNodes) {
            if (!isOwnElement(node)) {
              hasExternalNode = true;
              break;
            }
          }
          if (hasExternalNode) {
            scheduleScan();
            return;
          }
        }
        if (m.type === 'attributes' && m.attributeName === 'href') {
          scheduleScan();
          return;
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['href'],
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
