/*
 * HentaiPark source runtime.
 *
 * Shared by the app (loaded into a headless WebView) and the Node test runner.
 * The host injects `Park.__native` before any source script is evaluated:
 *
 *   request(opts)            -> Promise<{status, headers, body, url}>
 *   crypto(op, args)         -> Promise<any>
 *   cookies(op, args)        -> Promise<any>
 *   persist(sourceKey, data, flush) -> Promise<void> (flush waits for durable storage)
 *   log(sourceKey, level, message)
 *
 * Source scripts call `Park.register(definition)`; see docs/SOURCE_API.md.
 */
(function (global) {
  'use strict';

  const API_VERSION = 2;
  const encodeResult = JSON.stringify;

  class ParkError extends Error {
    constructor(code, message, extra) {
      super(message || code);
      this.name = 'ParkError';
      this.code = code;
      if (extra) Object.assign(this, extra);
    }
  }

  const ErrorCode = Object.freeze({
    NOT_FOUND: 'NOT_FOUND',
    LOGIN_REQUIRED: 'LOGIN_REQUIRED',
    BLOCKED: 'BLOCKED',
    CLOUDFLARE: 'CLOUDFLARE',
    CONFIRM_REQUIRED: 'CONFIRM_REQUIRED',
    NETWORK: 'NETWORK',
    HTTP: 'HTTP',
    UNSUPPORTED: 'UNSUPPORTED',
    PARSE: 'PARSE',
    CONFIG: 'CONFIG',
  });

  function isPublicChatHost(host) {
    return /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/.test(host) &&
      !host.split('.').some(label => !label || label.startsWith('-') || label.endsWith('-')) &&
      !/(?:^|\.)(?:localhost|local)$/.test(host);
  }

  function parseChatEndpoint(value) {
    if (typeof value !== 'string' || !value || /[\x00-\x20\x7f\\/?#@]/.test(value)) return null;
    const wildcard = value.startsWith('*.');
    const authority = wildcard ? value.slice(2) : value;
    try {
      const endpoint = new URL('https://' + authority);
      if (endpoint.username || endpoint.password || endpoint.pathname !== '/' || endpoint.search || endpoint.hash ||
          !isPublicChatHost(endpoint.hostname)) return null;
      const port = Number(endpoint.port || 443);
      if (port !== 443 && (port < 1024 || port > 65535)) return null;
      return {host: endpoint.hostname, port, wildcard};
    } catch (_) {
      return null;
    }
  }

  function parseChatUrl(value, domains) {
    if (value == null || !String(value).trim() || /[\x00-\x20\x7f\\]/.test(String(value))) return null;
    try {
      const target = new URL(String(value));
      if (target.protocol !== 'https:' || target.username || target.password || target.hash ||
          !isPublicChatHost(target.hostname) || !Array.isArray(domains)) return null;
      const port = Number(target.port || 443);
      const allowed = domains.some(value => {
        const endpoint = parseChatEndpoint(value);
        if (!endpoint || endpoint.port !== port) return false;
        if (!endpoint.wildcard) return target.hostname === endpoint.host;
        const suffix = '.' + endpoint.host;
        if (!target.hostname.endsWith(suffix)) return false;
        const label = target.hostname.slice(0, -suffix.length);
        return label.length > 0 && !label.includes('.');
      });
      return allowed ? target : null;
    } catch (_) {
      return null;
    }
  }

  function createChatHttp(source, invocation) {
    return {async request(opts) {
      const target = parseChatUrl(opts?.url, source.chat?.domains || []);
      if (!target) throw new ParkError(ErrorCode.CONFIG, '访问受限');
      const o = {...opts, url: target.href, invocation, source: source.key};
      if (o.json !== undefined) {
        o.body = JSON.stringify(o.json);
        o.headers = {...o.headers, 'Content-Type': 'application/json'};
        delete o.json;
      }
      let result;
      try { result = await native().chatRequest(o); } catch (_) {
        throw new ParkError(ErrorCode.NETWORK, '弹幕连接失败');
      }
      if (!result || result.status < 200 || result.status >= 300) throw new ParkError(ErrorCode.NETWORK, '弹幕连接失败');
      return {status: result.status, body: result.body, json() {
        try { return JSON.parse(result.body); } catch (_) { throw new ParkError(ErrorCode.PARSE, '直播数据无效'); }
      }};
    }};
  }

  function native() {
    if (!Park.__native) throw new ParkError(ErrorCode.CONFIG, 'Park host is not attached');
    return Park.__native;
  }

  function rethrowNative(err) {
    if (err instanceof ParkError) throw err;
    if (err && typeof err === 'object' && err.code) {
      throw new ParkError(err.code, err.message, err);
    }
    throw new ParkError(ErrorCode.NETWORK, String((err && err.message) || err));
  }

  // Only structured, non-secret transport facts are allowed in automatic logs.
  function networkDiagnostics(err) {
    const d = err && err.diagnostics;
    if (!d || typeof d !== 'object') return {};
    const safe = {};
    if (typeof d.host === 'string' && d.host.length <= 253 && /^[a-z0-9.-]+$/i.test(d.host)) safe.host = d.host;
    if (['native', 'browser'].includes(d.transport)) safe.transport = d.transport;
    if (['TLS_CERTIFICATE', 'TLS_HANDSHAKE', 'TLS_HANDSHAKE_TERMINATED', 'DNS', 'CONNECTION', 'CONNECT_TIMEOUT',
      'RECEIVE_TIMEOUT', 'SEND_TIMEOUT', 'RESPONSE_STREAM', 'NETWORK', 'FIREWALL_BLOCKED'].includes(d.reason)) safe.reason = d.reason;
    return safe;
  }

  // ── HTTP ────────────────────────────────────────────────

  function encodeForm(form) {
    return Object.keys(form)
      .filter((k) => form[k] !== undefined && form[k] !== null)
      .map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(String(form[k])))
      .join('&');
  }

  function withQuery(url, params) {
    if (!params) return url;
    const query = encodeForm(params);
    if (!query) return url;
    const hash = url.indexOf('#');
    const base = hash < 0 ? url : url.slice(0, hash);
    const fragment = hash < 0 ? '' : url.slice(hash);
    return base + (base.includes('?') ? '&' : '?') + query + fragment;
  }

  // 所有只读页面和资源共用目的域判断；作品路径、分页身份仍由源判断。
  const url = {
    parse(value, base, domains) {
      if (value == null || !String(value).trim() || /[\x00-\x20\x7f\\]/.test(String(value))) return null;
      try {
        const u = new URL(String(value), base);
        if (u.protocol !== 'https:' || u.port || u.username || u.password ||
            !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/.test(u.hostname) ||
            u.hostname.split('.').some(label => !label || label.startsWith('-') || label.endsWith('-')) ||
            /(?:^|\.)(?:localhost|local)$/.test(u.hostname) ||
            domains != null && (!Array.isArray(domains) || !domains.some(domain => {
              const d = String(domain).toLowerCase();
              return d && (u.hostname === d || u.hostname.endsWith('.' + d));
            }))) return null;
        u.hash = '';
        return u;
      } catch (_) { return null; }
    },
    site(source, value, base = source.BASE || source.homepage) {
      let domains = source.domains;
      if (!Array.isArray(domains) || !domains.length) {
        const derived = [];
        for (const raw of [source.homepage, source.network?.origin, source.account?.cookieUrl, source.account?.loginUrl]) {
          try {
            const h = new URL(raw).hostname.toLowerCase();
            if (h && !derived.includes(h)) derived.push(h);
          } catch (_) {}
        }
        domains = derived;
      }
      return url.parse(value, base, domains);
    },
    response(source, response, requested) {
      const target = url.site(source, response.url || requested, requested);
      if (!target) throw new ParkError(ErrorCode.BLOCKED, '访问受限');
      return target;
    },
  };

  function createHttp(source, invocation) {
    const defaults = source.network || {};

    function canBrowserFallback(request) {
      const method = String(request.method || 'GET').toUpperCase();
      const target = url.site(source, request.url);
      const origin = request.origin || target?.origin;
      const read = ((method === 'GET' || method === 'HEAD') && request.body === undefined) ||
        (method === 'POST' && request.readOnly === true && typeof request.body === 'string' && request.body.length <= 2097152);
      return request.mode === 'auto' && request.followRedirects !== false && request.connectAddress === undefined && read &&
        request.bodyBase64 === undefined &&
        !!target && !!origin && target.origin === origin;
    }

    function responseText(response, request) {
      if (typeof response?.body !== 'string') return '';
      if (request.responseType !== 'base64') return response.body.slice(0, 65536);
      try { return atob(response.body.slice(0, 87384)).slice(0, 65536); } catch (_) { return ''; }
    }

    function firewallBlocked(response, request) {
      if (Number(response?.status) !== 403) return false;
      if (response.firewallBlocked === true) return true;
      const body = responseText(response, request);
      return /cf-error-details/i.test(body) &&
        /you have been blocked|why have i been blocked|error(?:\s+code)?[\s:]*10(?:0[69]|20)\b/i.test(body.replace(/<[^>]+>/g, ' '));
    }

    function challengePage(response, request) {
      if (response.headers?.['cf-mitigated'] === 'challenge') return true;
      if (!/text\/html/i.test(response.headers?.['content-type'] || '')) return false;
      const body = responseText(response, request);
      return /(?:window\.)?_cf_chl_opt\s*=|\bid\s*=\s*["'](?:challenge-form|cf-challenge-running)["']|<title[^>]*>\s*(?:Just a moment(?:\.{3}|…)?\s*<\/title>|Attention Required!?\s*\|\s*Cloudflare\b)/i.test(body) ||
        (/cloudflare/i.test(body) && /<title[^>]*>\s*(?:请稍候|請稍候|请稍等|請稍等|しばらくお待ちください|잠시만 기다리세요|Un momento|Einen Moment|Один момент|لحظة واحدة)[\s.…!！]*<\/title>/i.test(body));
    }

    function shouldBrowserFallback(response, request) {
      const status = Number(response?.status);
      // 403/429 can be request-layer challenges or rate limits that a real
      // browser session may clear. Ordinary 5xx responses are origin-side
      // failures; opening a browser cannot repair them and only adds latency.
      return status === 403 || status === 429 || (status === 503 && challengePage(response, request));
    }

    function shouldRetryInBrowser(error, request) {
      if (!canBrowserFallback(request) || !error) return false;
      if (error.code === ErrorCode.CLOUDFLARE) return true;
      if (error.code !== ErrorCode.NETWORK) return false;
      // The native transport already classifies failures. Browser fallback is
      // useful for a transient connection failure, but it cannot repair DNS,
      // TLS, timeout, or response-stream failures and would multiply latency.
      const reason = error.diagnostics?.reason;
      return reason === 'CONNECTION';
    }

    async function request(opts) {
      const o = Object.assign({ method: 'GET', headers: {} }, opts);
      o.url = withQuery(o.url, o.params);
      delete o.params;
      o.headers = Object.assign({}, defaults.headers || {}, o.headers || {});
      if (o.multipart !== undefined) {
        if (o.json !== undefined || o.form !== undefined || o.body !== undefined || o.bodyBase64 !== undefined || o.mode === 'browser' || defaults.mode === 'browser') {
          throw new ParkError(ErrorCode.CONFIG, '二进制请求参数无效');
        }
        const input = o.multipart;
        const file = input && input.file;
        const validToken = value => typeof value === 'string' && /^[A-Za-z0-9_.-]{1,100}$/.test(value);
        if (!file || !validToken(file.name) || !validToken(file.filename) || !/^image\/(png|jpeg|webp|gif)$/.test(file.mimeType) ||
          typeof file.base64 !== 'string' || file.base64.length > 2796204 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(file.base64) || !file.base64) {
          throw new ParkError(ErrorCode.CONFIG, '二进制请求参数无效');
        }
        const boundary = 'Park' + await crypto.uuid();
        const utf8 = text => unescape(encodeURIComponent(text));
        let body = '';
        for (const [name, value] of Object.entries(input.fields || {})) {
          if (!validToken(name) || typeof value !== 'string' || value.length > 4096) throw new ParkError(ErrorCode.CONFIG, '二进制请求参数无效');
          body += '--' + boundary + '\r\nContent-Disposition: form-data; name="' + name + '"\r\n\r\n' + utf8(value) + '\r\n';
        }
        body += '--' + boundary + '\r\nContent-Disposition: form-data; name="' + file.name + '"; filename="' + file.filename + '"\r\nContent-Type: ' + file.mimeType + '\r\n\r\n' + atob(file.base64) + '\r\n--' + boundary + '--\r\n';
        if (body.length > 2097152) throw new ParkError(ErrorCode.CONFIG, '二进制请求过大');
        for (const key of Object.keys(o.headers)) if (key.toLowerCase() === 'content-type') delete o.headers[key];
        o.headers['Content-Type'] = 'multipart/form-data; boundary=' + boundary;
        o.bodyBase64 = btoa(body);
        delete o.multipart;
      } else if (o.json !== undefined) {
        o.body = JSON.stringify(o.json);
        if (!hasHeader(o.headers, 'content-type')) o.headers['Content-Type'] = 'application/json; charset=UTF-8';
        delete o.json;
      } else if (o.form !== undefined) {
        o.body = encodeForm(o.form);
        if (!hasHeader(o.headers, 'content-type')) o.headers['Content-Type'] = 'application/x-www-form-urlencoded';
        delete o.form;
      }
      // 默认采用原生请求优先；可判定的拦截由请求层回退到浏览器。
      // 需要浏览器验证、年龄确认或动态页面的源仍可显式声明 mode: 'browser'。
      o.mode = o.mode || defaults.mode || 'auto';
      const method = String(o.method).toUpperCase();
      if ((method === 'GET' || method === 'HEAD') && (o.body != null || o.bodyBase64 != null)) {
        throw new ParkError(ErrorCode.CONFIG, '请求参数无效');
      }
      if (method === 'POST' && o.readOnly === true && typeof o.body === 'string' && o.body.length > 699050) {
        // Count UTF-8 bytes without materializing a second, percent-encoded body.
        let bytes = 0;
        for (const ch of o.body) {
          const cp = ch.codePointAt(0);
          bytes += cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4;
          if (bytes > 2097152) throw new ParkError(ErrorCode.CONFIG, '请求参数无效');
        }
      }
      if (o.mode === 'browser' && o.followRedirects === false) {
        throw new ParkError(ErrorCode.CONFIG, '浏览器网络不支持禁用重定向');
      }
      o.origin = o.origin || ((o.mode === 'browser' || o.mode === 'auto') && url.site(source, o.url)?.origin) || defaults.origin || '';
      // 仅当宿主支持隔离文档时，明确标注的同源公开 GET 才选择文档读取。
      if (o.document === true && method === 'GET' && canBrowserFallback(o) &&
          !o.url.includes('#') && (!defaults.origin || o.origin === defaults.origin) &&
          (!o.responseType || o.responseType === 'text') && !Object.keys(o.headers).length &&
          native().preferDocumentNavigation === true) o.mode = 'browser';
      o.source = source.key;
      if (invocation !== undefined) o.invocation = invocation;
      let res;
      let fallbackAttempted = false;
      try {
        const nativeRequest = {...o, mode: o.mode === 'auto' ? 'native' : o.mode};
        try {
          res = await native().request(nativeRequest);
          if (firewallBlocked(res, o)) throw new ParkError(ErrorCode.BLOCKED, '站点拒绝了当前网络的访问，请更换网络或代理后重试', {status: 403, diagnostics: {reason: 'FIREWALL_BLOCKED'}});
          if (canBrowserFallback(o) && shouldBrowserFallback(res, o)) {
            try {
              res = await native().request({...o, mode: 'browser'});
              fallbackAttempted = true;
            } catch (fallbackError) {
              if (fallbackError?.code !== ErrorCode.UNSUPPORTED) {
                fallbackAttempted = true;
                throw fallbackError;
              }
            }
          }
        } catch (err) {
          rethrowNative(err);
        }
      } catch (err) {
        if (fallbackAttempted) throw err;
        if (!shouldRetryInBrowser(err, o)) throw err;
        try {
          fallbackAttempted = true;
          res = await native().request({...o, mode: 'browser'});
        } catch (fallbackError) {
          if (fallbackError?.code === ErrorCode.UNSUPPORTED) throw err;
          rethrowNative(fallbackError);
        }
      }
      res.headers = res.headers || {};
      if (firewallBlocked(res, o)) throw new ParkError(ErrorCode.BLOCKED, '站点拒绝了当前网络的访问，请更换网络或代理后重试', {status: 403, diagnostics: {reason: 'FIREWALL_BLOCKED'}});
      // 验证文档不能交给插件当作空列表解析。只有原站的只读请求可以恢复。
      const address = url.site(source, res.url || o.url);
      if (address && res.confirmationRequired) {
        throw new ParkError(ErrorCode.CONFIRM_REQUIRED, '站点验证暂未完成', {url: address.href, status: res.status});
      }
      const challenge = challengePage(res, o);
      if (address && challenge && ((['GET', 'HEAD'].includes(String(o.method).toUpperCase()) && o.body == null) ||
        (String(o.method).toUpperCase() === 'POST' && o.readOnly === true && typeof o.body === 'string')) && o.bodyBase64 == null) {
        throw new ParkError(ErrorCode.CONFIRM_REQUIRED, '站点验证暂未完成', {url: address.href, status: res.status});
      }
      res.ok = res.status >= 200 && res.status < 300;
      res.json = () => {
        try {
          return JSON.parse(res.body);
        } catch (e) {
          throw new ParkError(ErrorCode.PARSE, '响应不是 JSON（HTTP {status}）：{body}', { status: res.status, params: { status: res.status, body: String(res.body).slice(0, 120) } });
        }
      };
      return res;
    }

    function ensureOk(res, allow) {
      if (res.ok || (allow && allow.includes(res.status))) return res;
      if (res.status === 404) throw new ParkError(ErrorCode.NOT_FOUND, '内容不存在或已被删除', { status: 404 });
      throw new ParkError(ErrorCode.HTTP, 'HTTP {status}', { status: res.status, body: String(res.body || '').slice(0, 300), params: { status: res.status } });
    }

    return {
      invocation,
      request,
      async get(url, opts) {
        return request(Object.assign({}, opts, { url, method: 'GET' }));
      },
      async post(url, opts) {
        return request(Object.assign({}, opts, { url, method: 'POST' }));
      },
      async text(url, opts) {
        const res = ensureOk(await request(Object.assign({ url }, opts)), opts && opts.allowStatus);
        return res.body;
      },
      async json(url, opts) {
        const res = ensureOk(await request(Object.assign({ url }, opts)), opts && opts.allowStatus);
        return res.json();
      },
      ensureOk,
    };
  }

  function hasHeader(headers, name) {
    const lower = name.toLowerCase();
    return Object.keys(headers).some((k) => k.toLowerCase() === lower);
  }

  // Resolve a source's origin only from its own publication page and validate
  // candidates before storing them. Redirects must stay on the current origin.
  function createDomainResolver(config) {
    if (!config || typeof config.initialOrigin !== 'string' || typeof config.accept !== 'function' ||
        typeof config.discover !== 'function' || typeof config.verify !== 'function') {
      throw new ParkError(ErrorCode.CONFIG, '访问受限');
    }
    let initial;
    function origin(value) {
      try {
        const u = new URL(String(value || ''));
        if (u.protocol !== 'https:' || u.username || u.password || u.port ||
            u.pathname !== '/' || u.search || u.hash || !url.parse(u.href, u.href, [u.hostname])) return '';
        return u.origin;
      } catch (_) { return ''; }
    }
    function initialOrigin() {
      if (!initial) initial = origin(config.initialOrigin);
      if (!initial) throw new ParkError(ErrorCode.CONFIG, '访问受限');
      return initial;
    }
    function allowed(value) {
      const candidate = origin(value);
      return candidate && (candidate === initialOrigin() || config.accept(candidate)) ? candidate : '';
    }
    function current(source) {
      return allowed(source.store.get('resolvedOrigin')) || initialOrigin();
    }
    async function requestAt(source, base, path, options) {
      if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) {
        throw new ParkError(ErrorCode.CONFIG, '访问受限');
      }
      let target = new URL(path, base);
      for (let hop = 0; hop < 5; hop++) {
        if (target.origin !== base || target.username || target.password) throw new ParkError(ErrorCode.BLOCKED, '访问受限');
        const response = await source.http.request({...options, url: target.href, followRedirects: false, mode: 'native'});
        if (new URL(response.url || target.href).origin !== base) throw new ParkError(ErrorCode.BLOCKED, '访问受限');
        if (![301, 302, 303, 307, 308].includes(response.status)) return response;
        const location = response.headers?.location || response.headers?.Location;
        if (!location || !['GET', 'HEAD'].includes(String(options.method || 'GET').toUpperCase())) {
          throw new ParkError(ErrorCode.BLOCKED, '访问受限');
        }
        target = new URL(location, target);
      }
      throw new ParkError(ErrorCode.NETWORK, '访问受限');
    }
    function recoverable(error) {
      if (error?.code === 'TIMEOUT') return true;
      if (error?.code === 'CLOUDFLARE' && error.status === 403) return true;
      if (error?.code === 'BLOCKED' && error.diagnostics?.reason === 'FIREWALL_BLOCKED') return true;
      return error?.code === 'NETWORK' &&
        ['DNS', 'CONNECTION', 'CONNECT_TIMEOUT', 'RECEIVE_TIMEOUT', 'SEND_TIMEOUT', 'NETWORK'].includes(error.diagnostics?.reason);
    }
    async function refresh(source, failed) {
      return (async () => {
        const values = await config.discover(source.http);
        if (!Array.isArray(values) || values.length > 100) throw new ParkError(ErrorCode.PARSE, '加载失败');
        for (const value of [...new Set(values)]) {
          const candidate = allowed(value);
          if (!candidate || candidate === failed) continue;
          try {
            const probe = await requestAt(source, candidate, '/', {method: 'GET', timeout: 12000});
            if (!probe.ok || !config.verify(probe.body)) continue;
            source.store.set('resolvedOrigin', candidate);
            return candidate;
          } catch (error) {
            if (error?.code === 'CANCELLED') throw error;
          }
        }
        return '';
      })();
    }
    return {
      current,
      async request(source, path, options = {}) {
        const method = String(options.method || 'GET').toUpperCase();
        const safeHeaders = new Set(['accept', 'accept-language', 'cache-control', 'pragma', 'x-requested-with']);
        const headers = {...source.network?.headers, ...options.headers};
        const publicHeaders = Object.keys(headers).every(name => safeHeaders.has(name.toLowerCase()));
        const noBody = ['body', 'bodyBase64', 'multipart', 'form', 'json'].every(key => options[key] === undefined);
        const replayable = publicHeaders && ((['GET', 'HEAD'].includes(method) && noBody) ||
          (method === 'POST' && options.bodyBase64 === undefined && options.multipart === undefined &&
           options.readOnly === true && options.allowDomainRetry === true));
        const requestOptions = {...options, method};
        delete requestOptions.allowDomainRetry;
        const base = current(source);
        let response, failure;
        try { response = await requestAt(source, base, path, requestOptions); }
        catch (error) { failure = error; }
        if (failure?.code === 'NETWORK' && failure.diagnostics?.reason === 'DNS' && !failure.status) {
          failure = new ParkError(ErrorCode.NETWORK, '网络连接失败', {diagnostics: failure.diagnostics});
        }
        if (!replayable || (failure ? !recoverable(failure) : ![403, 502, 503, 504].includes(response.status))) {
          if (failure) throw failure;
          return {response, origin: base};
        }
        let next = '';
        try { next = await refresh(source, base); }
        catch (error) { if (error?.code === 'CANCELLED') throw error; }
        if (!next) {
          if (failure) throw failure;
          return {response, origin: base};
        }
        return {response: await requestAt(source, next, path, requestOptions), origin: next};
      },
    };
  }

  // ── Crypto / cookies ────────────────────────────────────

  function call(kind, op, args) {
    return native()[kind](op, args).catch(rethrowNative);
  }

  const crypto = {
    /** md5 of utf8 text; accepts a string or an array of strings (batched). */
    md5Hex: (text) => call('crypto', 'md5Hex', { text }),
    sha256Hex: (text) => call('crypto', 'sha256Hex', { text }),
    hmacSha256Hex: (key, text) => call('crypto', 'hmacSha256Hex', { key, text }),
    /** AES-ECB decrypt base64 data with an utf8 key, PKCS7 unpadding, returns utf8 text. */
    aesEcbDecrypt: (base64, key) => call('crypto', 'aesEcbDecrypt', { base64, key }),
    aesGcmEncrypt: (plaintext, key, iv, aad = '') => call('crypto', 'aesGcmEncrypt', { plaintext, key, iv, aad }),
    aesGcmDecrypt: (ciphertext, key, iv, aad = '') => call('crypto', 'aesGcmDecrypt', { ciphertext, key, iv, aad }),
    uuid: () => call('crypto', 'uuid', {}),
    digestBytes: (algorithm, bytes) => call('crypto', 'digestBytes', { algorithm, bytes: Array.from(bytes) }),
    randomBytes: (length) => call('crypto', 'randomBytes', { length }),
  };

  function createCookies(source, invocation) {
    return {
      get: (url) => call('cookies', 'get', { url, source: source.key, invocation }),
      set: (url, cookies) => call('cookies', 'set', { url, cookies, source: source.key, invocation }),
      clear: (url) => call('cookies', 'clear', { url, source: source.key, invocation }),
    };
  }

  // ── HTML ────────────────────────────────────────────────

  const html = {
    // Extract only text, preserving block and BR boundaries without running site markup.
    paragraphs(node) {
      if (!node) return [];
      const root = node.cloneNode(true);
      for (const unwanted of root.querySelectorAll('script,style,nav,form,button,iframe,aside')) unwanted.remove();
      let value = '';
      const blocks = /^(P|DIV|SECTION|ARTICLE|BLOCKQUOTE|H[1-6]|LI|PRE)$/;
      function walk(n) {
        if (n.nodeType === 3) { value += n.textContent; return; }
        if (n.nodeName === 'BR') { value += '\n'; return; }
        const block = blocks.test(n.nodeName);
        if (block) value += '\n';
        for (const child of n.childNodes || []) walk(child);
        if (block) value += '\n';
      }
      walk(root);
      return value.replace(/\r/g, '').split(/\n+/).map(p => p.replace(/[\t \u00a0]+/g, ' ').trim()).filter(Boolean);
    },
    parse(text) {
      if (typeof DOMParser === 'undefined') throw new ParkError(ErrorCode.CONFIG, 'DOMParser unavailable');
      return new DOMParser().parseFromString(String(text || ''), 'text/html');
    },
    text(node) {
      if (!node) return '';
      return String(node.textContent || '').replace(/\s+/g, ' ').trim();
    },
    attr(node, name) {
      return node ? node.getAttribute(name) || '' : '';
    },
    unescape(text) {
      const named = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' '};
      return String(text || '').replace(/&(amp|lt|gt|quot|apos|nbsp|#\d+|#[xX][0-9a-fA-F]+);/g, (_, entity) => {
        if (entity[0] !== '#') return named[entity];
        const code = entity[1].toLowerCase() === 'x'
          ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
        return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
          ? String.fromCodePoint(code) : '\ufffd';
      });
    },
    strip(text) {
      return html.unescape(String(text || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    },
  };

  // ── Utils ───────────────────────────────────────────────

  const utils = {
    toInt(value, fallback) {
      const n = parseInt(String(value === undefined || value === null ? '' : value).replace(/,/g, ''), 10);
      return Number.isFinite(n) ? n : fallback === undefined ? null : fallback;
    },
    toFloat(value, fallback) {
      const n = parseFloat(String(value === undefined || value === null ? '' : value).replace(/,/g, ''));
      return Number.isFinite(n) ? n : fallback === undefined ? null : fallback;
    },
    /** Parses "7K", "1.2M", "185.8萬" style counts. */
    parseCount(text) {
      const m = /^([\d.,]+)\s*([KkMmWw萬万億亿]?)/.exec(String(text || '').trim());
      if (!m) return null;
      const units = { k: 1e3, m: 1e6, w: 1e4, 万: 1e4, 萬: 1e4, 亿: 1e8, 億: 1e8 };
      const n = parseFloat(m[1].replace(/,/g, ''));
      return Number.isFinite(n) ? Math.round(n * (units[m[2].toLowerCase()] || 1)) : null;
    },
    formatDate(value) {
      let n = Number(value);
      if (!Number.isFinite(n) || n <= 0) return String(value || '');
      if (n < 1e11) n *= 1000;
      const d = new Date(n);
      const pad = (x) => String(x).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    },
    sleep(ms) {
      return new Promise((resolve) => setTimeout(resolve, ms));
    },
    /** Serialises calls so that consecutive starts are at least `interval` ms apart. */
    rateLimiter(interval) {
      let last = 0;
      let chain = Promise.resolve();
      return function wait() {
        const run = chain.then(async () => {
          const delay = last + interval - Date.now();
          if (delay > 0) await utils.sleep(delay);
          last = Date.now();
        });
        chain = run.catch(() => {});
        return run;
      };
    },
    /** Runs async `fn` over items with bounded concurrency, preserving order. */
    async mapLimit(items, limit, fn) {
      if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError('Invalid concurrency limit');
      const results = new Array(items.length);
      let next = 0;
      async function worker() {
        while (next < items.length) {
          const i = next++;
          results[i] = await fn(items[i], i);
        }
      }
      await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
      return results;
    },
    lruMap(limit) {
      if (!Number.isSafeInteger(limit) || limit < 0) throw new RangeError('Invalid cache capacity');
      const map = new Map();
      return {
        get(key) {
          if (!map.has(key)) return undefined;
          const value = map.get(key);
          map.delete(key);
          map.set(key, value);
          return value;
        },
        set(key, value) {
          map.delete(key);
          map.set(key, value);
          while (map.size > limit) map.delete(map.keys().next().value);
        },
        has: (key) => map.has(key),
        delete: (key) => map.delete(key),
      };
    },
  };

  // ── Registry ────────────────────────────────────────────

  const sources = {};

  function createStore(source, initial) {
    const data = Object.assign({}, initial || {});
    let pending = Promise.resolve();
    const snapshot = () => JSON.parse(JSON.stringify(data));
    return {
      get(key, fallback) {
        return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : fallback;
      },
      set(key, value) {
        if (value === undefined || value === null) delete data[key];
        else data[key] = value;
        const next = snapshot();
        pending = pending.then(() => native().persist(source.key, next, false)).catch(() => {});
      },
      /** Flush must succeed before externally creating an account whose credentials cannot be lost. */
      async flush() {
        const next = snapshot();
        pending = pending.catch(() => {}).then(() => native().persist(source.key, next, true));
        return pending;
      },
      all: () => Object.assign({}, data),
    };
  }

  function settingDefaults(def) {
    const out = {};
    for (const s of def.settings || []) out[s.key] = s.default;
    return out;
  }

  function rankingDefs(def) {
    return (def.rankings || []).map(board => ({
      ...board,
      section: board.section || (def.rankingOnly ? 'market' : 'site'),
      kind: board.kind || 'work',
      options: board.options || (def.feeds || []).find(feed => feed.key === board.feed)?.options || [],
    }));
  }

  function normalizeCommonFilters(value, declaration) {
    if (value === undefined || value === null) return {};
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new ParkError(ErrorCode.CONFIG, '通用筛选参数无效');
    }
    const allowedDimensions = ['pages', 'likes', 'duration', 'score', 'favorites'];
    const result = {};
    let sorted = false;
    for (const [key, input] of Object.entries(value)) {
      const capability = declaration && declaration[key];
      if (!allowedDimensions.includes(key) || !capability || typeof capability !== 'object' ||
          Array.isArray(capability) || !input || typeof input !== 'object' || Array.isArray(input) ||
          Object.keys(input).some(field => !['min', 'max', 'order'].includes(field))) {
        throw new ParkError(ErrorCode.CONFIG, '通用筛选参数无效');
      }
      const range = capability.range === true
        ? ['min', 'max']
        : Array.isArray(capability.range) ? capability.range : [];
      const sort = capability.sort === true
        ? ['asc', 'desc']
        : Array.isArray(capability.sort) ? capability.sort : [];
      const validRangeDeclaration = capability.range === undefined || capability.range === false || capability.range === true ||
        (Array.isArray(capability.range) && range.length > 0 &&
          range.every(field => field === 'min' || field === 'max') &&
          new Set(range).size === range.length);
      const validSortDeclaration = capability.sort === undefined || capability.sort === false || capability.sort === true ||
        (Array.isArray(capability.sort) && sort.length > 0 &&
          sort.every(order => order === 'asc' || order === 'desc') &&
          new Set(sort).size === sort.length);
      if (!validRangeDeclaration || !validSortDeclaration) {
        throw new ParkError(ErrorCode.CONFIG, '通用筛选声明无效');
      }
      const normalized = {};
      for (const field of ['min', 'max']) {
        const bound = input[field];
        if (bound === undefined || bound === null || bound === '') continue;
        const validNumber = key === 'duration'
          ? typeof bound === 'number' && Number.isFinite(bound) && bound >= 0
          : typeof bound === 'number' && Number.isSafeInteger(bound) && (key === 'score' || bound >= 0);
        if (!range.includes(field) || !validNumber) {
          throw new ParkError(ErrorCode.CONFIG, '通用筛选范围无效');
        }
        normalized[field] = bound;
      }
      const order = input.order;
      if (order !== undefined && order !== null && order !== '') {
        if (!sort.includes(order) || sorted) {
          throw new ParkError(ErrorCode.CONFIG, '通用筛选排序无效');
        }
        normalized.order = order;
        sorted = true;
      }
      if (normalized.min !== undefined && normalized.max !== undefined && normalized.min > normalized.max) {
        throw new ParkError(ErrorCode.CONFIG, '通用筛选范围无效');
      }
      if (Object.keys(normalized).length) result[key] = normalized;
    }
    return result;
  }

  function pluginSettings(settings) {
    const result = Object.assign({}, settings);
    delete result.siteUserAgent;
    delete result.siteRequestHeaders;
    delete result.siteCookieImport;
    return result;
  }

  /** Strips functions so that the manifest can cross the bridge as JSON. */
  function manifestOf(def) {
    const pick = (obj) => JSON.parse(JSON.stringify(obj === undefined ? null : obj));
    return {
      apiVersion: def.apiVersion || API_VERSION,
      minAppVersion: def.minAppVersion,
      maxAppVersion: def.maxAppVersion,
      key: def.key,
      name: def.name,
      version: def.version || '0.0.0',
      type: def.type || 'comic',
      category: def.category || 'other',
      reverseSearchCategory: def.reverseSearchCategory || 'general',
      color: def.color || '#7C4DFF',
      icon: def.icon || '',
      description: def.description || '',
      homepage: def.homepage || '',
      domains: Array.isArray(def.domains) ? def.domains.map(String) : [],
      language: def.language || '',
      linkPatterns: def.linkPatterns || [],
      idPattern: def.idPattern || '',
      idExample: def.idExample || '',
      imageHeaders: def.imageHeaders || {},
      imageNetwork: def.imageNetwork ? pick(def.imageNetwork) : null,
      imageDecrypt: pick(def.imageDecrypt || {}),
      network: pick(def.network || {}),
      media: pick(def.media || {}),
      chat: pick(def.chat || {}),
      postShortVideos: def.postShortVideos === true,
      subscription: pick(def.subscription ? {hint:def.subscription.hint || '',joinedTargets:typeof def.subscription.targets === 'function',joinedCreators:def.subscription.joinedCreators === true,communities:def.subscription.communities === true,communityHint:def.subscription.communityHint || '',communityExample:def.subscription.communityExample || ''} : null),
      updateSubscriptions: pick(def.updateSubscriptions ? {dimensions:def.updateSubscriptions.dimensions} : null),
      settings: [
        ...pick(def.settings || []).filter(setting => !['siteUserAgent', 'siteRequestHeaders', 'siteCookieImport'].includes(setting.key))
          .map(setting => setting.type === 'select' && setting.values === undefined && Array.isArray(setting.options)
            ? {...setting, values: setting.options} : setting),
        {key: 'siteUserAgent', type: 'text', label: '自定义 User-Agent'},
        {key: 'siteRequestHeaders', type: 'password', label: '自定义请求头（JSON 对象）', secret: true},
        {key: 'siteCookieImport', type: 'password', label: '导入本站 Cookie（name=value; …）', secret: true},
      ],
      account: def.account
        ? {
            type: def.account.type,
            title: def.account.title || '',
            hint: def.account.hint || '',
            fields: pick(def.account.fields || []),
            loginUrl: def.account.loginUrl || '',
            loginDomains: Array.isArray(def.account.loginDomains) ? def.account.loginDomains.map(String) : [],
            cookieUrl: def.account.cookieUrl || '',
            requiredCookies: def.account.requiredCookies || [],
            localStorageKeys: Array.isArray(def.account.localStorageKeys) ? def.account.localStorageKeys.map(String) : [],
            required: !!def.account.required,
            managedAccount: !!def.account.managedAccount,
          }
        : null,
      feeds: pick(def.feeds || []),
      rankingOnly: def.rankingOnly === true,
      metadataOnly: def.metadataOnly === true,
      reverseSearchOnly: typeof def.reverseSearch === 'function' &&
        !(def.feeds && def.feeds.length) && typeof def.search !== 'function',
      rankings: pick(rankingDefs(def)),
      // The plugin's own translations, keyed by its Chinese source text: {locale: {text: translation}}.
      i18n: pick(def.i18n || {}),
      browseLayout: def.browseLayout || '',
      defaultFeed: def.defaultFeed || '',
      anonymousDefaultFeed: def.anonymousDefaultFeed || '',
      searchFilters: pick(def.searchFilters || []),
      searchCommonFilters: pick(def.searchCommonFilters || {}),
      searchHint: def.searchHint || '',
      capabilities: {
        previewContent: def.previewContent === true,
        metadataSearch: typeof def.metadataSearch === 'function',
        metadataDetail: typeof def.metadataDetail === 'function',
        metadataMagnets: typeof def.metadataMagnets === 'function',
        comments: typeof def.comments === 'function',
        resolveContentLink: typeof def.resolveContentLink === 'function',
        searchLink: typeof def.searchLink === 'function',
        liveChat: typeof def.liveChat === 'function' && typeof def.liveChatEvent === 'function',
        reverseSearch: typeof def.reverseSearch === 'function',
        interaction: typeof def.interaction === 'function',
        favorites: typeof def.favorites === 'function',
        favoriteFolders: typeof def.favoriteFolders === 'function',
        favoriteTarget: typeof def.interaction === 'function' && typeof def.favoriteFolders === 'function' && def.favoriteTarget === true,
        related: typeof def.related === 'function',
        searchSuggestions: typeof def.searchSuggestions === 'function',
        filterOptions: typeof def.filterOptions === 'function',
        rankings: Array.isArray(def.rankings) && def.rankings.length > 0,
        subscription: !!(def.subscription && typeof def.subscription.normalize === 'function' && typeof def.subscription.posts === 'function'),
        album: !!(def.subscription && typeof def.subscription.media === 'function'),
        subscriptionUpdates: !!(def.updateSubscriptions && typeof def.updateSubscriptions.check === 'function'),
        search: typeof def.search === 'function',
        detail: typeof def.detail === 'function',
        tavernAsset: typeof def.tavernAsset === 'function',
        resolveLink: typeof def.resolveLink === 'function',
        random: typeof def.random === 'function',
        chapter: typeof def.chapter === 'function',
        textChapter: typeof def.textChapter === 'function',
        resolveImage: typeof def.resolveImage === 'function',
        videos: typeof def.videos === 'function',
        voiceDirectory: typeof def.voiceDirectory === 'function',
        voiceResource: typeof def.voiceResource === 'function',
        webVideo: typeof def.webVideo === 'function',
        onlineGame: typeof def.onlineGame === 'function',
        gameResources: typeof def.gameResources === 'function',
        resolveGameResource: typeof def.resolveGameResource === 'function',
        thumbnails: typeof def.thumbnails === 'function',
        status: !!(def.account && typeof def.account.status === 'function'),
      },
    };
  }

  // 评论只转换成文本、链接与图片数据，绝不把原站 HTML 交给界面执行。
  const comments = {
    url(value, base) {
      if (!value || /[\x00-\x20\x7f\\]/.test(String(value))) return null;
      try {
        const u = new URL(String(value), base);
        return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password &&
          u.hostname.includes('.') && !/(?:^|\.)(?:localhost|local)$/.test(u.hostname) ? u.href : null;
      } catch (_) { return null; }
    },
    text(value) {
      const text = String(value || '').slice(0, 65536), out = [];
      let start = 0;
      for (const m of text.matchAll(/https?:\/\/[^\s<>"\u3000]+/gi)) {
        if (out.length >= 498) break;
        const raw = m[0].replace(/[.,;!?，。；！？、）】》]+$/, '');
        const link = comments.url(raw);
        if (!link) continue;
        if (m.index > start) out.push({type:'text',text:text.slice(start,m.index)});
        out.push({type:'link',text:raw,url:link});
        start = m.index + raw.length;
      }
      if (start < text.length) out.push({type:'text',text:text.slice(start)});
      return out;
    },
    html(value, base) {
      const root = html.parse('<!doctype html><html><body>' + String(value || '').slice(0, 524288) + '</body></html>');
      for (const node of root.querySelectorAll('script,style,iframe,object,embed,form,svg,template')) node.remove();
      const out = [];
      let left = 65536;
      function push(part) {
        if (out.length >= 500 || left <= 0) return;
        if (part.text != null) { part.text = part.text.slice(0,left); left -= part.text.length; }
        if (part.text || part.type === 'image') out.push(part);
      }
      function walk(node, quoted = false) {
        if (out.length >= 500 || left <= 0) return;
        if (node.nodeType === 3) { for (const p of comments.text(node.textContent)) push(quoted && p.type === 'text' ? {...p,type:'quote'} : p); return; }
        const tag = String(node.nodeName).toUpperCase();
        if (tag === 'BR') { push({type:'text',text:'\n'}); return; }
        if (tag === 'IMG') {
          const link = comments.url(node.getAttribute('src') || node.getAttribute('data-src'),base);
          if (link) push({type:'image',url:link,text:node.getAttribute('alt') || ''});
          return;
        }
        if (tag === 'A') {
          const link = comments.url(node.getAttribute('href'),base);
          if (link && !node.querySelector('img')) { push({type:'link',text:node.textContent || link,url:link}); return; }
        }
        if (tag === 'BLOCKQUOTE') {
          for (const child of node.childNodes || []) walk(child,true);
          return;
        }
        const block = /^(P|DIV|LI|PRE|SECTION|ARTICLE|H[1-6])$/.test(tag);
        if (block && out.length) push({type:'text',text:'\n'});
        for (const child of node.childNodes || []) walk(child,quoted);
        if (block) push({type:'text',text:'\n'});
      }
      walk(root.body || root);
      return out;
    },
  };

  // AList 的通用只读文件协议；根目录、语言分类和界面文案仍由各源声明。
  function createVoiceArchive(config) {
    const base = String(config.base || '');
    const paths = config.feeds || {};
    const languageRoots = config.languageRoots || {};
    const subtitleRoots = config.subtitleRoots || {};
    const supported = new Set(['audio', 'video', 'subtitle', 'image', 'script']);
    function path(value) {
      const p = String(value || '');
      if (!p.startsWith('/') || p.length > 4096 || /[\x00-\x1f\x7f\\]/.test(p) ||
          (p !== '/' &&
          p.split('/').some((part, i) => i > 0 && (!part || part === '.' || part === '..')))) {
        throw new ParkError(ErrorCode.CONFIG, '媒体数据无效');
      }
      return p;
    }
    function child(parent, name) {
      if (typeof name !== 'string' || !name || name.includes('/') || name.includes('\\') ||
          name === '.' || name === '..' || /[\x00-\x1f\x7f]/.test(name)) {
        throw new ParkError(ErrorCode.PARSE, '媒体数据无效');
      }
      return path((parent === '/' ? '' : path(parent)) + '/' + name);
    }
    function inside(root, value) {
      root = path(root); value = path(value);
      if (/\.(?:mp3|flac|wav|m4a|aac|ogg|opus|mp4|m4v|mkv|webm|m3u8|lrc|vtt|srt|jpg|jpeg|png|webp|gif|avif|txt|pdf)$/i.test(root)) {
        const parent = root.slice(0, root.lastIndexOf('/')) || '/';
        if (value === parent || (parent === '/' ? value.startsWith('/') : value.startsWith(parent + '/'))) return value;
        throw new ParkError(ErrorCode.CONFIG, '媒体数据无效');
      }
      if (root !== '/' && value !== root && !value.startsWith(root + '/')) throw new ParkError(ErrorCode.CONFIG, '媒体数据无效');
      return value;
    }
    function kind(entry) {
      if (entry.is_dir === true) return 'directory';
      const ext = String(entry.name || '').split('.').pop().toLowerCase();
      if (['mp3', 'flac', 'wav', 'm4a', 'aac', 'ogg', 'opus'].includes(ext)) return 'audio';
      if (['mp4', 'm4v', 'mkv', 'webm', 'm3u8'].includes(ext)) return 'video';
      if (['lrc', 'vtt', 'srt'].includes(ext)) return 'subtitle';
      if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'].includes(ext)) return 'image';
      if (ext === 'txt') return 'script';
      return 'other';
    }
    function node(parent, entry) {
      const id = child(parent, entry.name);
      const type = kind(entry);
      const subtitleLanguage = type === 'subtitle' && Object.entries(subtitleRoots)
        .find(([root]) => id === root || id.startsWith(root + '/'))?.[1];
      return {id, name: entry.name, type, ...(subtitleLanguage ? {subtitleLanguage} : {})};
    }
    async function call(source, endpoint, body) {
      const response = await source.http.post(base + '/api/fs/' + endpoint, {json: body, readOnly: true});
      if (!response.ok) throw new ParkError(ErrorCode.HTTP, 'HTTP {status}', {status: response.status, params: {status: response.status}});
      if (response.body.length > 4 * 1024 * 1024) throw new ParkError(ErrorCode.PARSE, '媒体数据无效');
      const result = response.json();
      if (result.code === 401 || result.code === 403) throw new ParkError(ErrorCode.LOGIN_REQUIRED, '目录需要登录或密码');
      if (result.code !== 200 || !result.data || typeof result.data !== 'object') throw new ParkError(ErrorCode.PARSE, '媒体数据无效');
      return result.data;
    }
    async function list(source, directory, page) {
      directory = path(directory);
      if (!Number.isSafeInteger(page) || page < 1 || page > 10000) throw new ParkError(ErrorCode.CONFIG, '分页参数无效');
      const data = await call(source, 'list', {path: directory, password: '', page, per_page: 100, refresh: false});
      if (data.content !== null && !Array.isArray(data.content)) throw new ParkError(ErrorCode.PARSE, '媒体数据无效');
      const entries = data.content || [];
      const items = entries.map(entry => node(directory, entry));
      const total = Number(data.total);
      return {items, page, ...(Number.isFinite(total) ? {total, totalPages: Math.max(1, Math.ceil(total / 100))} : {}),
        hasNext: Number.isFinite(total) ? page * 100 < total : data.has_more === true};
    }
    async function resource(source, root, id) {
      id = inside(root, id);
      const data = await call(source, 'get', {path: id, password: ''});
      const raw = String(data.raw_url || '');
      let parsed;
      try { parsed = new URL(raw); } catch (_) {}
      if (!parsed || parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port || parsed.hash ||
          !url.parse(parsed.href, base, [parsed.hostname])) throw new ParkError(ErrorCode.PARSE, '媒体数据无效');
      return parsed.href;
    }
    function item(entry) {
      const id = entry.id;
      const languageStatus = Object.entries(languageRoots).find(([root]) => id === root || id.startsWith(root + '/'))?.[1];
      return {id, title: entry.name, subtitle: id.slice(0, id.lastIndexOf('/')) || '/', cover: '', coverAspect: 1, mediaKind: 'voice', voiceNodeType: entry.type,
        ...(languageStatus ? {voiceLanguageStatus: languageStatus} : {}),
        ...(entry.type === 'audio' ? {voiceMediaForm: 'audioOnly'} : {}),
        ...(entry.type === 'video' ? {voiceMediaForm: 'videoOnly'} : {})};
    }
    return {
      async feed(key, request) {
        if (!Object.prototype.hasOwnProperty.call(paths, key)) throw new ParkError(ErrorCode.CONFIG, '未知列表');
        const page = Math.max(1, Math.floor(Number(request.page) || 1));
        const data = await list(this, paths[key], page);
        return {...data, ...(data.hasNext ? {cursor: String(page + 1)} : {}),
          items: data.items.filter(n => n.type === 'directory' || supported.has(n.type)).map(item)};
      },
      async search(request) {
        const keyword = String(request.keyword || '').trim();
        if (!keyword) return {items: [], page: 1, hasNext: false};
        const page = Math.max(1, Math.floor(Number(request.page) || 1));
        const section = String(request.filters?.section || 'all');
        const scope = String(request.filters?.scope || 'directory');
        if ((section !== 'all' && !Object.prototype.hasOwnProperty.call(paths, section)) || !['all', 'directory', 'file'].includes(scope)) {
          throw new ParkError(ErrorCode.CONFIG, '筛选参数无效');
        }
        const parent = section === 'all' ? '/' : paths[section];
        const data = await call(this, 'search', {parent, keywords: keyword,
          scope: {all: 0, directory: 1, file: 2}[scope], page, per_page: 100, password: ''});
        if (data.content !== null && !Array.isArray(data.content)) throw new ParkError(ErrorCode.PARSE, '媒体数据无效');
        const entries = data.content || [];
        const items = entries.map(entry => node(path(entry.parent), entry)).filter(n => n.type === 'directory' || supported.has(n.type));
        const hasNext = page * 100 < Number(data.total || 0);
        return {items: items.map(item), page, total: Number(data.total || 0),
          totalPages: Math.max(1, Math.ceil(Number(data.total || 0) / 100)), hasNext, ...(hasNext ? {cursor: String(page + 1)} : {})};
      },
      async detail(id, preview) {
        id = path(id);
        const data = await call(this, 'get', {path: id, password: ''});
        const entry = {id, name: String(data.name || id.split('/').pop()), type: kind(data)};
        if (preview?.id === id && ['audio', 'video', 'directory'].includes(preview.voiceNodeType)) entry.type = preview.voiceNodeType;
        return {...item(entry), url: base + '/' + id.slice(1).split('/').map(encodeURIComponent).join('/'), voiceRoot: entry};
      },
      async voiceDirectory(id, directory, options = {}) {
        return list(this, inside(id, directory), Math.max(1, Math.floor(Number(options.page) || 1)));
      },
      async voiceResource(id, nodeId) {
        const url = await resource(this, id, nodeId);
        return {url, format: String(nodeId).split('.').pop().toLowerCase()};
      },
      async videos(id, episodeId) {
        const selected = episodeId === '_' ? id : episodeId;
        const url = await resource(this, id, selected);
        const ext = String(selected).split('.').pop().toLowerCase();
        if (!['mp3', 'flac', 'wav', 'm4a', 'aac', 'ogg', 'opus', 'mp4', 'm4v', 'mkv', 'webm', 'm3u8'].includes(ext)) {
          throw new ParkError(ErrorCode.UNSUPPORTED, '媒体格式不支持');
        }
        return [{url, format: ext === 'm3u8' ? 'hls' : ext, label: '原画', preferred: true}];
      },
    };
  }

  const Park = {
    API_VERSION,
    ErrorCode,
    ParkError,
    html,
    comments,
    crypto,
    utils,
    url,
    createDomainResolver,
    createVoiceArchive,
    __native: global.Park && global.Park.__native,
    __pending: null,

    error(code, message, extra) {
      return new ParkError(code, message, extra);
    },

    /** 源显式选择维度，框架只负责规范化协议和稳定 ID。 */
    enableUpdateSubscriptions(def, rules) {
      const dimensions = rules.dimensions.filter(d => d.key === 'posts'
        ? typeof def.subscription?.posts === 'function'
        : d.key === 'work' ? typeof def.detail === 'function'
        : typeof def.search === 'function');
      if (!dimensions.length) return def;
      const bounded = value => {
        const text = String(value || '').trim();
        if (!text || text.length > 2048 || /[\u0000-\u001f]/.test(text)) throw Park.error('CONFIG','订阅目标无效');
        return text;
      };
      const code = value => bounded(value).toUpperCase().replace(/[_\s]/g,'-');
      def.updateSubscriptions = {
        dimensions,
        query(target) {
          const dimension=target.dimension;
          if (!dimensions.some(d=>d.key===dimension) || ['posts','work'].includes(dimension)) throw Park.error('UNSUPPORTED','不支持此订阅维度');
          let keyword=bounded(target.target),filters={...(rules.searchFilters||{})};
          if(dimension==='series'){filters.category=keyword;keyword='';}
          if(dimension==='filter'){
            let data;try{data=JSON.parse(keyword);}catch{throw Park.error('CONFIG','订阅筛选无效');}
            if(!data||typeof data.keyword!=='string'||!data.filters||typeof data.filters!=='object'||Array.isArray(data.filters))throw Park.error('CONFIG','订阅筛选无效');
            keyword=data.keyword;filters={...filters,...data.filters};
          }
          return {keyword,filters};
        },
        async normalize(dimension, input) {
          if (!dimensions.some(d => d.key === dimension)) throw Park.error('UNSUPPORTED','不支持此订阅维度');
          let id = bounded(input);
          if (dimension === 'posts') return this.subscription.normalize.call(this,id);
          if (dimension === 'work') {
            for (const pattern of this.linkPatterns || []) { const m = new RegExp(pattern).exec(id); if (m) {id=m[1];break;} }
            const detail = await this.detail(id);
            if (!detail || !Array.isArray(detail.chapters) || !detail.chapters.length) throw Park.error('UNSUPPORTED','此作品没有可订阅的连载章节');
            return {id: String(detail.id || id), label: String(detail.title || id)};
          }
          if (dimension === 'code') {
            id = code(id);
            if (!/^[A-Z0-9]{2,16}-\d{2,8}$/.test(id)) throw Park.error('CONFIG','请输入完整番号，例如 ABP-123');
          }
          if(dimension==='series' && /^https:\/\//.test(id)) {
            const url=new URL(id);
            if(!(this.domains||[]).some(domain=>url.hostname===domain || url.hostname.endsWith('.'+domain)) || url.username || url.password) throw Park.error('CONFIG','请使用详情页的系列链接');
            id=url.pathname;
          }
          if (dimension === 'series' && (!rules.seriesPattern || !new RegExp(rules.seriesPattern).test(id))) throw Park.error('CONFIG','请使用详情页的系列链接');
          if (dimension === 'filter') {
            let data; try {data=JSON.parse(id);} catch (_) {throw Park.error('CONFIG','订阅筛选无效');}
            if (!data || typeof data.keyword !== 'string' || !data.filters || typeof data.filters !== 'object' || Array.isArray(data.filters)) throw Park.error('CONFIG','订阅筛选无效');
            id=JSON.stringify({keyword:data.keyword,filters:data.filters});
          }
          return {id,label:id};
        },
        async check(target, options = {}) {
          const dimension=target.dimension;
          if (!dimensions.some(d=>d.key===dimension)) throw Park.error('UNSUPPORTED','不支持此订阅维度');
          const cursor=options.cursor;
          if (dimension === 'work') {
            const detail=await this.detail(target.target);
            if (!detail || !Array.isArray(detail.chapters) || !detail.chapters.length) throw Park.error('PARSE','章节目录暂不可用');
            if(detail.chapters.some(c=>!c || c.id==null || !String(c.id).trim())) throw Park.error('PARSE','章节编号无效');
            return {items:detail.chapters.map(c=>({id:target.target+'\u001f'+String(c.id),title:String(detail.title||'')+' · '+String(c.title||c.id),workId:target.target,chapterId:String(c.id),kind:'chapter'})),hasNext:false};
          }
          if (dimension === 'posts') {
            const page=await this.subscription.posts.call(this,target.target,{cursor});
            if(!page || !Array.isArray(page.items) || page.items.some(p=>!p || p.id==null || !String(p.id).trim())) throw Park.error('PARSE','动态编号无效');
            return {...page,windowed:true,items:page.items.map(p=>({id:String(p.id),title:String(p.title||p.text||'').slice(0,512),kind:'post'}))};
          }
          const position=cursor ? JSON.parse(cursor) : {page:1};
          const pageNumber=position.page;
          if (!Number.isInteger(pageNumber) || pageNumber<1 || pageNumber>10000) throw Park.error('CONFIG','分页参数无效');
          const {keyword,filters}=this.updateSubscriptions.query.call(this,target);
          const page=await this.search({keyword,page:pageNumber,cursor:position.sourceCursor,filters});
          if (!page || !Array.isArray(page.items)) throw Park.error('PARSE','订阅列表暂不可用');
          if(page.items.some(i=>!i || i.id==null || !String(i.id).trim())) throw Park.error('PARSE','作品编号无效');
          let items=page.items;
          if (dimension==='code') items=items.filter(i=>code(i.id)===target.target || (String(i.title||'').toUpperCase().match(/[A-Z0-9]{2,16}[-_ ]\d{2,8}/g)||[]).some(c=>code(c)===target.target));
          return {windowed:true,items:items.map(i=>({id:String(i.id),title:String(i.title||''),workId:String(i.id),kind:'work'})),hasNext:page.hasNext===true,cursor:page.hasNext===true?JSON.stringify({page:pageNumber+1,sourceCursor:page.cursor}):null};
        },
      };
      return def;
    },

    /** Called by source scripts. Only the last registered definition per key is kept. */
    register(def) {
      if (!def || !def.key) throw new ParkError(ErrorCode.CONFIG, 'source definition requires a key');
      Park.__pending = def;
      sources[def.key] = { def, ready: null };
      return def;
    },

    /** Host: attach settings/store and run `init`. Returns the manifest. */
    async setup(key, state, { waitForInit = false } = {}) {
      const entry = sources[key];
      if (!entry) throw new ParkError(ErrorCode.CONFIG, '站点未加载');
      const def = entry.def;
      def.settings_ = Object.assign(settingDefaults(def), pluginSettings(state && state.settings));
      def.store = createStore(def, state && state.data);
      def.http = createHttp(def);
      def.chatHttp = createChatHttp(def);
      def.cookies = createCookies(def);
      def.log = (...args) => {
        try {
          native().log(def.key, 'info', args.length === 1 && args[0] && typeof args[0] === 'object' ? args[0] : null);
        } catch (e) {
          /* ignore */
        }
      };
      Object.defineProperty(def, 'config', { get: () => def.settings_, configurable: true });
      const initialized = Promise.resolve().then(() => typeof def.init === 'function' ? def.init() : undefined);
      entry.ready = waitForInit ? initialized : initialized.catch(() => {});
      if (waitForInit) {
        await entry.ready;
        // Installation may commit only after init and all its private-state writes succeed.
        await def.store.flush();
      }
      return manifestOf(def);
    },

    manifest(key) {
      const entry = sources[key];
      return entry ? manifestOf(entry.def) : null;
    },

    updateSettings(key, settings) {
      const entry = sources[key];
      if (!entry) return;
      entry.def.settings_ = Object.assign(settingDefaults(entry.def), pluginSettings(settings));
      if (typeof entry.def.onSettingsChanged === 'function') {
        entry.ready = Promise.resolve(entry.def.onSettingsChanged()).catch(() => {});
      }
    },

    /**
     * Host entry point. `path` is a method name, optionally namespaced ("account.login").
     * Resolves to {ok: true, value} or {ok: false, error: {code, message}} so errors survive the bridge.
     */
    async invoke(key, path, args, invocation) {
      const result = await Park.__invokeEncoded(key, path, args, invocation);
      return result.ok ? { ok: true, value: JSON.parse(result.json) } : result;
    },

    // Internal bridges can move a detached JSON snapshot to the host without
    // materializing a second object graph inside the plugin runtime.
    async __invokeEncoded(key, path, args, invocation) {
      if (invocation === null) invocation = undefined;
      const entry = sources[key];
      if (!entry) return { ok: false, error: { code: ErrorCode.CONFIG, message: '站点未加载' } };
      try {
        await entry.ready;
        // Namespaced methods ("account.login") still run with the source as `this`.
        let target = entry.def;
        for (const part of String(path).split('.')) target = target ? target[part] : undefined;
        if (path === 'subscription.media') {
          const scope = args?.[0], options = args?.[1];
          const targetScope = typeof scope?.target === 'string' && !!scope.target;
          const feedScope = typeof scope?.feed === 'string' && !!scope.feed;
          const searchScope = scope?.search && typeof scope.search === 'object' && !Array.isArray(scope.search);
          if (!scope || typeof scope !== 'object' || Array.isArray(scope) ||
              Number(targetScope) + Number(feedScope) + Number(!!searchScope) !== 1 ||
              Object.keys(scope).some(key => !(
                targetScope ? key === 'target' : searchScope ? key === 'search' : ['feed', 'options', 'common'].includes(key)
              )) ||
              (searchScope && (typeof entry.def.search !== 'function' ||
                typeof scope.search.keyword !== 'string' || scope.search.keyword.length > 512 ||
                Object.keys(scope.search).some(key => !['keyword', 'filters', 'common'].includes(key)) ||
                !scope.search.filters || typeof scope.search.filters !== 'object' || Array.isArray(scope.search.filters))) ||
              (scope.options !== undefined && (!scope.options || typeof scope.options !== 'object' || Array.isArray(scope.options))) ||
              !options || !Number.isSafeInteger(options.page) || options.page < 1 ||
              (options.cursor != null && (typeof options.cursor !== 'string' || !options.cursor))) {
            throw new ParkError(ErrorCode.CONFIG, '相册参数无效');
          }
          if (scope.feed && !(entry.def.feeds || []).some(feed => feed.key === scope.feed)) {
            throw new ParkError(ErrorCode.CONFIG, '未知列表');
          }
          if (feedScope) {
            const feed = entry.def.feeds.find(item => item.key === scope.feed);
            args = [{...scope, common: normalizeCommonFilters(scope.common, feed.commonFilters || {})}, options];
          } else if (searchScope) {
            args = [{...scope, search: {
              ...scope.search,
              common: normalizeCommonFilters(scope.search.common, entry.def.searchCommonFilters || {}),
            }}, options];
          }
        }
        if (path === 'filterOptions') {
          const request = args?.[0];
          if (!request || !['feed', 'search'].includes(request.scope) ||
              typeof request.filter !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(request.filter) ||
              (request.scope === 'feed' && (typeof request.feed !== 'string' || !request.feed)) ||
              (request.scope === 'search' && request.feed !== undefined) ||
              (request.keyword !== undefined && (typeof request.keyword !== 'string' || request.keyword.length > 512)) ||
              !request.values || typeof request.values !== 'object' || Array.isArray(request.values)) {
            throw new ParkError(ErrorCode.CONFIG, '动态筛选请求无效');
          }
          const definitions = request.scope === 'search'
            ? (entry.def.searchFilters || [])
            : (entry.def.feeds || []).find(feed => feed.key === request.feed)?.options || [];
          const optionMap = new Map(definitions.map(item => [item.key, item]));
          const visiting = new Set(), visited = new Set();
          const visit = key => {
            if (visiting.has(key)) throw new ParkError(ErrorCode.CONFIG, '筛选项依赖存在循环');
            if (visited.has(key)) return;
            visiting.add(key);
            const item = optionMap.get(key);
            const parents = item?.dependsOn || [];
            if (!Array.isArray(parents) || new Set(parents).size !== parents.length ||
                parents.some(parent => typeof parent !== 'string' || !optionMap.has(parent))) {
              throw new ParkError(ErrorCode.CONFIG, '筛选项依赖无效');
            }
            parents.forEach(visit);
            visiting.delete(key);
            visited.add(key);
          };
          definitions.forEach(item => visit(item.key));
          const option = definitions.find(value => value.key === request.filter && value.dynamic === true);
          if (!option || typeof entry.def.filterOptions !== 'function') {
            throw new ParkError(ErrorCode.CONFIG, '未知动态筛选');
          }
          const allowedParents = new Set(option.dependsOn || []);
          for (const key of Object.keys(request.values)) {
            if (!allowedParents.has(key)) throw new ParkError(ErrorCode.CONFIG, '筛选条件无效');
            const parent = definitions.find(value => value.key === key);
            const value = request.values[key];
            if (!parent || !['string', 'number', 'boolean'].includes(typeof value) ||
                (parent.values?.length && !parent.values.some(choice => choice.value === value))) {
              throw new ParkError(ErrorCode.CONFIG, '筛选条件无效');
            }
          }
          if ([...allowedParents].some(key => request.values[key] === undefined || request.values[key] === '')) {
            throw new ParkError(ErrorCode.CONFIG, '缺少上级筛选条件');
          }
          const loadFilterOptions = target;
          target = async function (input) {
            const rows = await loadFilterOptions.call(this, input);
            if (!Array.isArray(rows) || rows.length > 500) throw new ParkError(ErrorCode.PARSE, '动态筛选选项无效');
            const seen = new Set();
            return rows.map(row => {
              if (!row || typeof row !== 'object' || Array.isArray(row) ||
                  !['string', 'number'].includes(typeof row.value) ||
                  (typeof row.value === 'number' && !Number.isFinite(row.value)) ||
                  typeof row.label !== 'string' || !row.label.trim() || row.label.length > 256 ||
                  /[\x00-\x1f\x7f]/.test(row.label) || seen.has(JSON.stringify([typeof row.value, row.value])) ||
                  (row.color !== undefined && (typeof row.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(row.color)))) {
                throw new ParkError(ErrorCode.PARSE, '动态筛选选项无效');
              }
              seen.add(JSON.stringify([typeof row.value, row.value]));
              return {value: row.value, label: row.label, ...(row.color ? {color: row.color} : {})};
            });
          };
        }
        if (path === 'ranking' || path === 'rankingOptions') {
          const board = rankingDefs(entry.def).find(b => b.key === args?.[0]);
          if (!board) throw new ParkError(ErrorCode.CONFIG, '未知列表');
          const loadOptions = async function () {
            const declared = board.options || [];
            if (!declared.some(o => o.dynamic)) return declared;
            const dynamic = typeof this.rankingOptions === 'function'
              ? await this.rankingOptions(board.key)
              : board.feed && typeof this.filterOptions === 'function'
                ? await Promise.all(declared.filter(o => o.dynamic).map(async option => ({
                  key: option.key,
                  values: await this.filterOptions({scope: 'feed', feed: board.feed, filter: option.key, values: {}}),
                })))
                : null;
            return declared.map(option => {
              if (!option.dynamic) return option;
              const resolved = dynamic?.find(o => o.key === option.key);
              if (!resolved?.values?.length) throw new ParkError(ErrorCode.PARSE, '排行榜解析失败');
              return {...option, ...resolved};
            });
          };
          const ranking = target;
          target = path === 'rankingOptions' ? loadOptions : async function (_, request = {}) {
            const options = await loadOptions.call(this);
            const selected = {...request.options};
            for (const option of options) {
              const value = selected[option.key] ?? option.default;
              if (option.type === 'multi') {
                if (!Array.isArray(value) || (option.values && value.some(v => !option.values.some(choice => choice.value === v)))) {
                  throw new ParkError(ErrorCode.CONFIG, '未知列表');
                }
              } else if (option.values && !option.values.some(choice => choice.value === value)) {
                throw new ParkError(ErrorCode.CONFIG, '未知列表');
              }
              selected[option.key] = value;
            }
            const req = {...request, options: selected};
            const fromFeed = typeof ranking !== 'function' && board.feed && typeof this.feed === 'function';
            if (!fromFeed && typeof ranking !== 'function') throw new ParkError(ErrorCode.CONFIG, '未知列表');
            const page = fromFeed ? await this.feed(board.feed, req) : await ranking.call(this, board.key, req);
            return {...page, items: (page.items || []).map((item, index) => ({
              ...item,
              kind: board.kind === 'actress' || board.kind === 'seller' ? board.kind : 'work',
              ...(fromFeed ? {rank: item.rank ?? (Number(req.offset) || 0) + index + 1, workId: item.id} : {}),
            }))};
          };
        }
        if (path === 'feed') {
          const feed = (entry.def.feeds || []).find(item => item.key === args?.[0]);
          if (!feed) throw new ParkError(ErrorCode.CONFIG, '未知列表');
          const request = args?.[1] || {};
          args = [args[0], {...request, common: normalizeCommonFilters(request.common, feed.commonFilters || {})}];
        } else if (path === 'search') {
          const request = args?.[0] || {};
          args = [{...request, common: normalizeCommonFilters(request.common, entry.def.searchCommonFilters || {})}];
        }
        if (typeof target !== 'function') {
          throw new ParkError(ErrorCode.UNSUPPORTED, '{site}不支持{action}', { params: { site: entry.def.name, action: path } });
        }
        // Keep the source state shared, but bind HTTP to this invocation even
        // across awaits and nested source methods. Never use a global active ID.
        const http = invocation === undefined ? entry.def.http : createHttp(entry.def, invocation);
        const chatHttp = invocation === undefined ? entry.def.chatHttp : createChatHttp(entry.def, invocation);
        const cookies = invocation === undefined ? entry.def.cookies : createCookies(entry.def, invocation);
        const receiver = invocation === undefined ? entry.def : new Proxy(entry.def, {
          get: (def, property, receiver) => property === 'http' ? http : property === 'chatHttp' ? chatHttp :
            property === 'cookies' ? cookies : Reflect.get(def, property, receiver),
          set: (def, property, value) => Reflect.set(def, property, value),
        });
        const value = await target.apply(receiver, args || []);
        if (path === 'metadataDetail' && value && typeof value.description === 'string') {
          const description = html.unescape(value.description);
          if (/<(?:br|p|div|section|article|ul|li|script|style)\b/i.test(description)) {
            value.description = html.paragraphs(html.parse('<html><body>' + description + '</body></html>').body).join('\n');
          }
        }
        const json = encodeResult(value === undefined ? null : value);
        // A function or symbol at the root isn't JSON. Keep the existing
        // parse error and route it through the same error normalization.
        if (json === undefined) JSON.parse(json);
        return { ok: true, json };
      } catch (err) {
        const code = (err && err.code) || ErrorCode.PARSE;
        const message = (err && err.message) || String(err);
        // The host logs the failure with the method name and the plugin's copy.
        const diagnostics = networkDiagnostics(err);
        // Messages are templates; their values travel separately so the app can translate them.
        const params = err && err.params && typeof err.params === 'object'
          ? Object.fromEntries(Object.entries(err.params).map(([k, v]) => [k, v == null ? '' : String(v)]))
          : undefined;
        return { ok: false, error: { code, message, params, status: err && err.status, url: err && err.url, diagnostics } };
      }
    },

  };

  global.Park = Park;
})(typeof globalThis !== 'undefined' ? globalThis : this);
