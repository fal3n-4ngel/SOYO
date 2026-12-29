Park.register({
  key: 'google_lens', name: '谷歌智能镜头', version: '0.0.14', minAppVersion: '0.9.2', apiVersion: 2,
  type: 'comic', category: 'other', reverseSearchCategory: 'general', homepage: 'https://lens.google.com/',
  description: '综合图片反搜，使用整张图片查找出处',
  domains: ['google.com'], network: { vpnHint: true },
  i18n: {
    'zh-Hant': {"谷歌智能镜头":"Google 智慧鏡頭", '综合图片反搜，使用整张图片查找出处': '綜合圖片反搜，使用整張圖片尋找出處' },
    en: {"谷歌智能镜头":"Google Lens", '综合图片反搜，使用整张图片查找出处': 'Find sources using the entire image' },
    ja: {"谷歌智能镜头":"Google レンズ", '综合图片反搜，使用整张图片查找出处': '画像全体を使って出典を検索' },
    ko: {"谷歌智能镜头":"Google 렌즈", '综合图片反搜，使用整张图片查找出处': '이미지 전체로 출처 검색' },
    es: {"谷歌智能镜头":"Google Lens", '综合图片反搜，使用整张图片查找出处': 'Busca fuentes con la imagen completa' },
    ru: {"谷歌智能镜头":"Google Объектив", '综合图片反搜，使用整张图片查找出处': 'Поиск источников по всему изображению' },
    ar: {"谷歌智能镜头":"عدسة Google", '综合图片反搜，使用整张图片查找出处': 'البحث عن المصادر باستخدام الصورة كاملة' },
  },
  // Lens encodes the normalized center and size in the selection field of vsint.
  // Keep the server's search mode, session, image dimensions and other fields.
  fullImageUrl(location) {
    const invalid = () => Park.error('PARSE', '反搜服务返回无效数据');
    let url;
    try { url = new URL(location); } catch (_) { throw invalid(); }
    if (url.origin !== 'https://www.google.com' || url.pathname !== '/search' ||
        url.username || url.password || url.hash || !url.searchParams.get('vsrid')) throw invalid();
    const selection = url.searchParams.get('vsint') || '';
    if (!/^[\w-]{1,2048}={0,2}$/.test(selection)) throw invalid();
    let bytes;
    try { bytes = atob(selection.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(selection.length / 4) * 4, '=')); }
    catch (_) { throw invalid(); }
    // Four little-endian float32 fields: (0.5, 0.5, 1, 1). The final enum selects normalized units.
    const box = /\x0a\x16\x0d[\s\S]{4}\x15[\s\S]{4}\x1d[\s\S]{4}\x25[\s\S]{4}\x30\x01/;
    if (!box.test(bytes)) throw invalid();
    const full = bytes.replace(box, '\x0a\x16\x0d\0\0\0\x3f\x15\0\0\0\x3f\x1d\0\0\x80\x3f\x25\0\0\x80\x3f\x30\x01');
    url.searchParams.set('vsint', btoa(full).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''));
    return url.href;
  },
  async reverseSearch(image) {
    const upload = await this.http.post('https://lens.google.com/v3/upload?hl=en&re=df&stcs=' + Date.now() + '&ep=subb', {
      multipart: { file: { name: 'encoded_image', filename: 'image.png', mimeType: image.mimeType, base64: image.base64 } },
      mode: 'native', followRedirects: false, timeout: 60000,
    });
    if (![302, 303].includes(upload.status)) throw Park.error('PARSE', '反搜服务返回无效数据');
    const url = this.fullImageUrl(upload.headers.location);
    let response = await this.http.get(url, { mode: 'native', followRedirects: false });
    // Some sessions only return a JS bootstrap. Render the GET in the isolated
    // document reader without opening a search UI or replaying the upload.
    if (response.ok && !/id=["'](?:rso|search)["']/i.test(response.body) &&
        /enablejs|enable javascript|window\.google\.|\/httpservice\/retry/i.test(response.body)) {
      response = await this.http.get(url, {
        mode: 'browser', document: true, timeout: 35000,
        resultSelector: '#rso a[href], #search a[href]',
      });
    }
    if (!response.ok) throw Park.error('PARSE', '反搜服务返回无效数据');
    return this.reverseSearchResult({ url: response.url, html: response.body });
  },
  async reverseSearchResult(page) {
    const parsed = Park.html.parse(page.html);
    // HTML 含不可见的脚本和 noscript 文案，不能据此判定正常结果页失效。
    for (const node of parsed.querySelectorAll('script, style, noscript, template')) node.remove();
    const text = Park.html.text(parsed.querySelector('body') || parsed.documentElement);
    if (!/^https:\/\/www\.google\.com\/search\?/.test(page.url) || !/[?&]vsrid=/.test(page.url)) {
      throw Park.error('PARSE', '反搜服务返回无效数据');
    }
    if (/unusual traffic|expired visual search|enable javascript/i.test(text)) {
      throw Park.error('PARSE', '反搜服务返回无效数据');
    }
    const candidates = [], seen = new Map();
    for (const anchor of parsed.querySelectorAll('#rso a[href], #search a[href]')) {
      const raw = Park.html.attr(anchor, 'href');
      const thumbnail = anchor.querySelector('img');
      const title = (Park.html.text(anchor) || Park.html.attr(anchor, 'aria-label') || Park.html.attr(thumbnail, 'alt')).trim();
      if (title.length > 4096) throw Park.error('PARSE', '反搜服务返回无效数据');
      let url = '', redirect = '';
      if (/^\/(goto|url|imgres)\?/.test(raw)) {
        for (const name of ['imgrefurl', 'url', 'q']) {
          const value = (raw.match(new RegExp('[?&]' + name + '=([^&]+)')) || [])[1];
          if (!value) continue;
          let decoded;
          try { decoded = decodeURIComponent(value.replace(/\+/g, ' ')); } catch (_) { continue; }
          if (/^https?:\/\//i.test(decoded)) { url = decoded; break; }
        }
        if (!url) redirect = 'https://www.google.com' + raw;
      } else if (/^https?:\/\//i.test(raw)) { url = raw; }
      else continue;
      if (url && (!/^https?:\/\/(?![^/]*@)[^/\s?#]+(?:[/?#]|$)/i.test(url) ||
          /^https?:\/\/(?:[^/]+\.)?google\.com(?:[/:?#]|$)/i.test(url))) continue;
      const key = url || redirect;
      const image = Park.html.attr(thumbnail, 'src') || Park.html.attr(thumbnail, 'data-src');
      if (seen.has(key)) {
        const existing = seen.get(key);
        if (image && !existing.images.includes(image)) existing.images.push(image);
        if (title && !existing.titles.includes(title)) existing.titles.push(title);
        continue;
      }
      const candidate = { title: title || key, url, redirect, images: image ? [image] : [], titles: title ? [title] : [] };
      seen.set(key, candidate); candidates.push(candidate);
      if (candidates.length > 1000) throw Park.error('PARSE', '反搜服务返回无效数据');
    }
    if (!candidates.length) {
      if (/No matches for your search|No exact matches found|No results found|No matching images found|couldn't find any results/i.test(text)) return [];
      throw Park.error('PARSE', '反搜服务返回无效数据');
    }
    return this.reverseSearchMore({ candidates, matches: [] }, { batchSize: 20 });
  },
  async reverseSearchMore(continuation, options = {}) {
    if (!Array.isArray(continuation?.candidates) || !Array.isArray(continuation.matches)) {
      throw Park.error('PARSE', '反搜服务返回无效数据');
    }
    const { candidates, matches } = continuation;
    if (!options.batchSize) return this.resolveCandidates(candidates, matches);
    // 原生宿主逐次执行跳转请求。每批限制网络等待，直接链接可一起解析。
    const limit = Math.min(20, Math.max(1, Math.floor(options.batchSize)));
    let requests = 0, size = 0;
    for (const candidate of candidates) {
      if (size >= limit || (!candidate.url && ++requests > 4)) break;
      size++;
    }
    const rows = await this.resolveCandidates(candidates.slice(0, size), matches);
    return candidates.length > size
      ? { matches: rows, continuation: { candidates: candidates.slice(size), matches: rows } }
      : rows;
  },
  async resolveCandidates(candidates, previous = []) {
    const resolved = new Array(candidates.length);
    let next = 0, failure;
    // 仅识别服务给出的 HTTP 跳转。返回脚本页时保留原始结果链接，不执行脚本。
    await Promise.all(Array.from({ length: Math.min(4, candidates.length) }, async () => {
      while (next < candidates.length) {
        const index = next++, candidate = candidates[index];
        try {
          let url = candidate.url, indirect = false;
          if (!url) {
            if (!/^https:\/\/www\.google\.com\/(goto|url|imgres)\?[^\s#]+$/.test(candidate.redirect)) {
              throw Park.error('PARSE', '反搜服务返回无效数据');
            }
            const response = await this.http.get(candidate.redirect, { followRedirects: false, timeout: 8000 });
            if ([301, 302, 303, 307, 308].includes(response.status)) url = response.headers.location || '';
            else if (response.status === 200 && candidate.titles.length &&
                /^https:\/\/www\.google\.com\/goto\?url=[^&]+/.test(candidate.redirect) &&
                candidate.redirect.length <= 4096 && /<script\b/i.test(response.body)) {
              url = candidate.redirect;
              indirect = true;
            }
          }
          resolved[index] = { ...candidate, url, indirect };
        } catch (error) { failure = failure || error; }
      }
    }));
    const matches = previous.map(match => ({ ...match, images: [...match.images],
      details: { ...match.details, titles: [...match.details.titles] } }));
    const urls = new Map(matches.map(match => [match.url, match]));
    for (const candidate of resolved) {
      if (!candidate) continue;
      const url = candidate.url;
      if (!/^https?:\/\/(?![^/]*@)[^/\s?#]+(?:[/?#]|$)/i.test(url) ||
          (!candidate.indirect && /^https?:\/\/(?:[^/]+\.)?google\.com(?:[/:?#]|$)/i.test(url))) {
        throw Park.error('PARSE', '反搜服务返回无效数据');
      }
      const images = candidate.images.filter(image => /^(https?:\/\/|data:image\/(?:png|jpeg|webp|gif);base64,)/i.test(image)).map(url => ({ url }));
      if (urls.has(url)) {
        const existing = urls.get(url);
        for (const image of images) {
          if (!existing.images.some(i => i.url === image.url)) existing.images.push(image);
        }
        for (const title of candidate.titles) {
          if (!existing.details.titles.includes(title)) existing.details.titles.push(title);
        }
        continue;
      }
      const match = {
        title: candidate.title, url, indirect: candidate.indirect,
        images, details: { title: candidate.title, titles: candidate.titles, url },
      };
      urls.set(url, match); matches.push(match);
    }
    if (failure) throw failure;
    if (!matches.length) throw failure || Park.error('PARSE', '反搜服务返回无效数据');
    return matches;
  },
});
