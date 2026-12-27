/* 由 tools/build_feed_sources.mjs 生成；请修改模板与站点配置。 */
(function () {
  'use strict';
  const SITE = {"key":"feedmrds","name":"每日大赛","names":{"zh-Hant":"每日大賽","en":"MRDS","ja":"毎日大賽","ko":"매일대회","es":"MRDS","ru":"MRDS","ar":"MRDS"},"homepage":"https://mrdsk.com","home":"https://www.mrds66.com","domain":"mrds66.com","release":"https://mrdsk.com/","encodedRelease":true,"releaseSelector":"a[href]","hostPattern":"^(?:www\\.)?mrds[0-9]+\\.com$","linkPattern":"(?:www\\.)?mrds[0-9]+\\.com","articleTags":true,"tagSubscriptions":true};
  const catalogCache = new Map();
  const option = (key, label) => ({key, label, type: 'multi', default: [], dynamic: true, values: []});
  const text = node => Park.html.text(node);
  const resolver = SITE.release ? Park.createDomainResolver({
    initialOrigin: SITE.home,
    accept: origin => new RegExp(SITE.hostPattern).test(new URL(origin).hostname),
    async discover(http) {
      const response = await http.get(SITE.release, {mode: 'native', followRedirects: false, timeout: 15000});
      http.ensureOk(response);
      if (response.url !== SITE.release || typeof response.body !== 'string' || response.body.length > 2097152) {
        throw Park.error('PARSE', '加载失败');
      }
      let html = response.body;
      if (SITE.encodedRelease) {
        const encoded = /document\.write\(Base64\.decode\(['"]([A-Za-z0-9+/=]+)['"]\)\)/.exec(html)?.[1];
        if (!encoded || encoded.length > 2097152) throw Park.error('PARSE', '加载失败');
        try {
          html = decodeURIComponent([...atob(encoded)].map(char => '%' + char.charCodeAt(0).toString(16).padStart(2, '0')).join(''));
        } catch (_) { throw Park.error('PARSE', '加载失败'); }
      }
      const doc = Park.html.parse(html), result = [];
      for (const node of doc.querySelectorAll(SITE.releaseSelector)) {
        try {
          const candidate = new URL(node.getAttribute('href'), SITE.release);
          if (candidate.protocol === 'https:' && !candidate.username && !candidate.password && !candidate.port &&
              candidate.pathname === '/' && !candidate.search && !candidate.hash &&
              new RegExp(SITE.hostPattern).test(candidate.hostname)) result.push(candidate.origin);
        } catch (_) { /* Ignore unrelated links on the publication page. */ }
      }
      return [...new Set(result)];
    },
    verify(body) {
      if (typeof body !== 'string' || body.length > 2097152) return false;
      const doc = Park.html.parse(body);
      return !!doc.querySelector(SITE.archive ? 'a.category-nav__link' : 'nav a[href*="/category/"]') &&
        !!doc.querySelector(SITE.archive ? '.video-item a[href*="/archives/"]' : 'article .post-card');
    },
  }) : null;

  function imageUrl(value, base) {
    try {
      if (!value) return '';
      const url = new URL(String(value || ''), base);
      if (SITE.archive && url.origin === SITE.home && base !== SITE.home && !url.username && !url.password) {
        const line = new URL(base);
        if (line.protocol === 'https:' && !line.port && new RegExp(SITE.hostPattern).test(line.hostname)) {
          url.hostname = line.hostname;
        }
      }
      return Park.url.parse(url.href, base, [url.hostname])?.href || '';
    } catch (_) { return ''; }
  }
  function idValue(value) {
    const id = String(value || '');
    if (!/^[1-9]\d{0,14}$/.test(id)) throw Park.error('NOT_FOUND', '内容不存在');
    return id;
  }
  function validTagPath(pathname) {
    if (typeof pathname !== 'string' || !/^\/tag\/[^/]+\/$/.test(pathname)) return false;
    try {
      const name = decodeURIComponent(pathname.slice(5, -1));
      return !!name && name.length <= 200 && !/[\/\\\x00-\x1f\x7f]/.test(name);
    } catch (_) { return false; }
  }
  function tagDocumentPath(value, page) {
    if (typeof value !== 'string' || !/^https:\/\//i.test(value)) return null;
    const parsed = Park.url.parse(value, SITE.home, [SITE.domain]);
    if (!parsed || parsed.search || String(value).includes('#') || !validTagPath(parsed.pathname)) return null;
    return parsed.pathname + (page === 1 ? '' : (SITE.archive ? 'page/' : '') + page + '/');
  }
  const articlePath = id => '/archives/' + id + '/';
  function pageValue(value) {
    const page = Number(value ?? 1);
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000) throw Park.error('CONFIG', '访问受限');
    return page;
  }
  function itemId(href, base) {
    try {
      const url = new URL(href, base);
      if (url.origin !== base || !Park.url.parse(url.href, base, [url.hostname])) return '';
      return /^\/archives\/([1-9]\d{0,14})(?:\.html|\/)$/i.exec(url.pathname)?.[1] || '';
    } catch (_) { return ''; }
  }
  function image(node, base) {
    if (!node) return '';
    const preferred = ['x-bg-loader-url', 'z-bg-loader-url', 'z-image-loader-url', 'data-src', 'data-original', 'src'];
    for (const name of preferred) {
      const value = node.getAttribute(name);
      if (value && !/\/(?:zw|placeholder)\.(?:png|gif)/i.test(value)) {
        const url = imageUrl(value, base);
        if (url) return url;
      }
    }
    for (const attr of node.attributes || []) {
      if (/^data-/i.test(attr.name) && /^https:\/\//i.test(attr.value)) {
        const url = imageUrl(attr.value, base);
        if (url) return url;
      }
    }
    return '';
  }
  function cover(card, base) {
    for (const node of card.querySelectorAll('[x-bg-loader-url], [z-bg-loader-url], [z-image-loader-url], img')) {
      const direct = image(node, base);
      if (direct) return direct;
    }
    for (const script of card.querySelectorAll('script')) {
      const match = /loadBannerDirect\(\s*['"]([^'"]+)['"]/.exec(script.textContent || '');
      if (match) return imageUrl(match[1], base);
    }
    return '';
  }
  function coverImages(card, base) {
    const found = new Set();
    for (const node of card.querySelectorAll('[x-bg-loader-url], [z-bg-loader-url], [z-image-loader-url], img')) {
      const url = image(node, base);
      if (url) found.add(url);
      if (found.size >= 6) break;
    }
    return [...found];
  }
  const bodySelector = SITE.archive ? '.detail-page .editormd-preview' : '.post-content[itemprop="articleBody"]';
  const playerSelector = '.dplayer, [data-video_id][config], [data-video_id][data-config]';
  const ignoredContent = 'script, style, iframe, nav, form, template, noscript, svg, .post-actions, .post-near, .hot-news-section, .content-tabs, .tags, .article-download, .article-ads-btn, .txt-apps';
  function player(node, base) {
    const id = node.getAttribute('data-video_id') || '';
    if (!/^[1-9]\d{0,20}(?:_\d{1,8})?$/.test(id)) throw Park.error('PARSE', '加载失败');
    let data;
    try { data = JSON.parse(node.getAttribute('data-config') || node.getAttribute('config') || '{}'); }
    catch (_) { /* 仍展示原站标记的视频，打开时报告缺少可用线路。 */ }
    const url = imageUrl(data?.video?.url, base);
    const path = url ? new URL(url).pathname : '';
    const format = /\.m3u8$/i.test(path) ? 'hls' : /\.mp4$/i.test(path) ? 'mp4' : '';
    const preview = imageUrl(data?.video?.pic || data?.video?.poster || data?.pic || data?.poster || node.getAttribute('poster') || node.getAttribute('data-poster'), base);
    return {id, url, format, preview};
  }
  function articleBody(doc) {
    const root = doc.querySelector(bodySelector), base = doc.__feedOrigin;
    if (!root) throw Park.error('PARSE', '加载失败');
    const blocks = [], videos = new Map();
    let ended = false, pending = '';
    function flush() {
      const value = pending.replace(/\s+/g, ' ').trim();
      if (value) blocks.push({type: 'text', text: value});
      pending = '';
    }
    function walk(node, inText = false) {
      if (node.nodeType === 3) { if (inText) pending += node.textContent || ''; return; }
      if (node.nodeType !== 1) return;
      if (node.hasAttribute('data-reading-content-end')) { ended = true; return; }
      if (node.matches(ignoredContent)) return;
      const tag = node.tagName.toUpperCase();
      if (tag === 'BLOCKQUOTE' && node.querySelectorAll('a[href^="https://"]').length > 1) return;
      if (node.matches(playerSelector)) {
        flush();
        const video = player(node, base);
        videos.set(video.id, video);
        blocks.push({type: 'video', id: video.id, preview: video.preview});
        return;
      }
      if (tag === 'IMG') {
        if (!inText && node.parentElement !== root && !node.closest('figure')) return;
        flush();
        const url = image(node, base);
        if (url) blocks.push({type: 'image', url});
        return;
      }
      if (inText && tag === 'BR') { pending += ' '; return; }
      const paragraph = /^(P|BLOCKQUOTE|H[1-6]|LI|FIGCAPTION)$/.test(tag);
      if (paragraph) flush();
      // 包装层本身不产生内容；按文档顺序寻找段落、图片和播放器。
      for (const child of node.childNodes || []) {
        walk(child, inText || paragraph);
        if (ended) break;
      }
      if (paragraph) flush();
    }
    for (const child of root.children || []) {
      walk(child);
      if (ended) break;
    }
    return {root, blocks, videos};
  }
  Park.register({
    key: SITE.key, name: SITE.name, version: '0.0.16', minAppVersion: '0.13.6',
    type: 'article', category: 'feed', color: '#488A7B', language: 'zh',
    description: '吃瓜图文，支持分类、标签、搜索与视频',
    i18n: {
      'zh-Hant': {[SITE.name]: SITE.names['zh-Hant'],'吃瓜图文，支持分类、标签、搜索与视频':'吃瓜圖文，支援分類、標籤、搜尋與影片'},
      ja: {[SITE.name]: SITE.names['ja'],'吃瓜图文，支持分类、标签、搜索与视频':'画像付き記事。カテゴリ、タグ、検索、動画に対応'},
      ko: {[SITE.name]: SITE.names['ko'],'吃瓜图文，支持分类、标签、搜索与视频':'이미지 기사, 분류, 태그, 검색 및 동영상 지원'},
      en: {[SITE.name]: SITE.names['en'],'吃瓜图文，支持分类、标签、搜索与视频':'Gossip articles with images, categories, tags, search and video'},
      es: {[SITE.name]: SITE.names['es'],'吃瓜图文，支持分类、标签、搜索与视频':'Artículos con imágenes, categorías, etiquetas, búsqueda y vídeo'},
      ru: {[SITE.name]: SITE.names['ru'],'吃瓜图文，支持分类、标签、搜索与视频':'Статьи с изображениями, категориями, тегами, поиском и видео'},
      ar: {[SITE.name]: SITE.names['ar'],'吃瓜图文，支持分类、标签、搜索与视频':'مقالات مصورة مع تصنيفات ووسوم وبحث وفيديو'},
    },
    homepage: SITE.homepage || SITE.home, domains: [SITE.domain], network: {mode: 'native', vpnHint: true},
    imageDecrypt: {type: 'aes-cbc', key: 'f5d965df75336270', iv: '97b60394abc2fbe1'},
    media: {mode: 'native', scope: 'session', origin: SITE.home},
    linkPatterns: [SITE.linkPattern + '/archives/([1-9]\\d{0,14})(?:\\.html|/)(?:[?#]|$)'],
    idPattern: '^([1-9]\\d{0,14})$',
    defaultFeed: 'recommend',
    feeds: [
      {key: 'recommend', label: '推荐'},
      {key: 'category', label: '分类', directory: {option: 'category', mode: 'page'}, options: [option('category', '分类')]},
      {key: 'tag', label: '标签', options: [
        {key: 'tagPage', label: '标签页', type: 'number', default: 1},
        {...option('tag', '标签'), dependsOn: ['tagPage']},
      ]},
    ],
    async document(path) {
      const {response: res, origin} = resolver
        ? await resolver.request(this, path, {method: 'GET', timeout: 20000})
        : {response: await this.http.get(new URL(path, SITE.home).href, {timeout: 20000}), origin: SITE.home};
      this.http.ensureOk(res);
      const doc = Park.html.parse(res.body);
      doc.__feedOrigin = origin;
      return doc;
    },
    async catalog(kind, page = 1) {
      const cacheKey = kind + ':' + page;
      const cached = catalogCache.get(cacheKey);
      if (cached && Date.now() - cached.at < 120000) return cached.values;
      const tagsPath = SITE.archive ? (page === 1 ? '/tags/' : '/tags/page/' + page + '/') : (page === 1 ? '/tags.html' : '/tags/' + page + '/');
      const doc = await this.document(kind === 'category' ? '/' : tagsPath);
      const base = doc.__feedOrigin;
      const selector = kind === 'category' ? (SITE.archive ? 'a.category-nav__link' : 'nav a[href*="/category/"]') : 'a[href*="/tag/"]';
      const found = new Map();
      for (const node of doc.querySelectorAll(selector)) {
        let url;
        try { url = new URL(node.getAttribute('href'), base); } catch (_) { continue; }
        if (url.origin !== base || url.search || url.hash) continue;
        const pattern = kind === 'category' ? (SITE.archive ? /^\/[a-z0-9_-]+\/$/i : /^\/category\/[a-z0-9_-]+\/$/i) : /^\/tag\/[^/]+\/$/i;
        if (!pattern.test(url.pathname)) continue;
        const label = text(node) || node.getAttribute('title') || '';
        if (label && label.length <= 256 && !/[\x00-\x1f\x7f]/.test(label)) found.set(url.pathname, label);
      }
      const values = [...found].map(([value, label]) => ({value, label}));
      if (!values.length || values.length > 500) throw Park.error('PARSE', '加载失败');
      catalogCache.set(cacheKey, {at: Date.now(), values});
      return values;
    },
    async filterOptions(request) {
      if (request.scope !== 'feed' || !['category', 'tag'].includes(request.filter) || request.feed !== request.filter) {
        throw Park.error('CONFIG', '访问受限');
      }
      return this.catalog(request.filter, request.filter === 'tag' ? pageValue(request.values.tagPage) : 1);
    },
    cards(doc, page, search = false) {
      const items = [], seen = new Set(), base = doc.__feedOrigin;
      if (SITE.archive) {
        for (const card of doc.querySelectorAll('.video-item, a.result-item[href*="/archives/"]')) {
          const link = card.matches('a[href]') ? card : card.querySelector('a[href*="/archives/"]');
          const id = itemId(link?.getAttribute('href'), base);
          const title = text(card.querySelector('.title, .result-title'));
          if (!id || !title || seen.has(id)) continue;
          seen.add(id);
          items.push({id, title, cover: image(card.querySelector('img'), base), mediaKind: 'article'});
        }
        // 有结果时页面也带有空状态模板。存在服务端结果区或卡片时仍须成功解析。
        if (search && !items.length && !doc.querySelector('.search-ssr, .result-item, .video-item') &&
            doc.querySelector('.search-result-page .result-nodata, .search-empty, .empty-result')) {
          return {items, page, hasNext: false};
        }
        if (!items.length && !doc.querySelector('.pagination, .tag-main-list, .video-list') &&
            !(search && doc.querySelector('a.category-nav__link'))) throw Park.error('PARSE', '加载失败');
        return {items, page, hasNext: !!doc.querySelector('link[rel="next"], .pagination a.next, a[rel="next"]')};
      }
      for (const card of doc.querySelectorAll('article .post-card')) {
        const article = card.closest('article');
        const link = article?.querySelector('a[href*="/archives/"]');
        const id = itemId(link?.getAttribute('href'), base);
        const titleNode = card.querySelector('[itemprop="headline"], .post-card-bottom-title, h2');
        if (!id || !titleNode || seen.has(id)) continue;
        const clone = titleNode.cloneNode(true);
        for (const badge of clone.querySelectorAll('.wrap')) badge.remove();
        const title = text(clone);
        if (!title) continue;
        seen.add(id);
        items.push({id, title, cover: cover(card, base), coverImages: coverImages(card, base), mediaKind: 'article',
          uploaded: card.querySelector('[itemprop="datePublished"]')?.getAttribute('content') || ''});
      }
      if (!items.length && !doc.querySelector('#archive, .page-nav')) throw Park.error('PARSE', '加载失败');
      const next = doc.querySelector('link[rel="next"], .page-navigator .next a');
      return {items, page, hasNext: !!next};
    },
    async feed(key, {page = 1, cursor, options = {}} = {}) {
      page = pageValue(page);
      let path = '/';
      if (key === 'category' || key === 'tag') {
        const values = options[key] || [];
        if (!Array.isArray(values) || values.some(value => typeof value !== 'string')) throw Park.error('CONFIG', '访问受限');
        if (values.length) {
          const choices = await this.catalog(key, key === 'tag' ? pageValue(options.tagPage) : 1);
          if (values.some(value => !choices.some(choice => choice.value === value))) throw Park.error('CONFIG', '访问受限');
          const paths = [...new Set(values)];
          let state = {paths, pages: paths.map(() => 1), seen: []};
          if (cursor) {
            try { state = JSON.parse(cursor); } catch (_) { throw Park.error('CONFIG', '访问受限'); }
            if (JSON.stringify(state.paths) !== JSON.stringify(paths) ||
                !Array.isArray(state.pages) || state.pages.length !== paths.length ||
                state.pages.some(p => !Number.isSafeInteger(p) || p < 0 || p > 10000) ||
                !Array.isArray(state.seen) || state.seen.some(id => !/^[1-9]\d{0,14}$/.test(id))) throw Park.error('CONFIG', '访问受限');
          } else if (page !== 1) throw Park.error('CONFIG', '访问受限');
          const seen = new Set(state.seen), items = [];
          // One branch per request bounds both response size and simultaneous source connections.
          const nextPage = Math.min(...state.pages.filter(p => p > 0));
          const branch = state.pages.findIndex(p => p > 0 && p === nextPage);
          if (branch < 0) return {items, page, hasNext: false};
          const branchPage = state.pages[branch];
          path = paths[branch] + (branchPage === 1 ? '' : (SITE.archive ? 'page/' : '') + branchPage + '/');
          const result = this.cards(await this.document(path), page);
          for (const item of result.items) if (!seen.has(item.id)) { seen.add(item.id); items.push(item); }
          state.pages[branch] = result.hasNext ? branchPage + 1 : 0;
          state.seen = [...seen];
          const hasNext = state.pages.some(p => p > 0);
          return {items, page, hasNext, cursor: hasNext ? JSON.stringify(state) : undefined};
        }
      } else if (key !== 'recommend') throw Park.error('CONFIG', '访问受限');
      path = page === 1 ? path : path === '/' ? '/page/' + page + '/' : path + (SITE.archive ? 'page/' : '') + page + '/';
      return this.cards(await this.document(path), page);
    },
    async search({keyword, page = 1, filters = {}} = {}) {
      page = pageValue(page);
      if (SITE.tagSubscriptions && filters && typeof filters === 'object' && Object.prototype.hasOwnProperty.call(filters, 'tag')) {
        const path = tagDocumentPath(filters.tag, page);
        if (!path) throw Park.error('CONFIG', '访问受限');
        return this.cards(await this.document(path), page);
      }
      const value = String(keyword || '').trim();
      if (!value || value.length > 200) throw Park.error('CONFIG', '访问受限');
      if (SITE.archive) {
        const path = '/search/' + encodeURIComponent(value) + '/' + (page === 1 ? '' : 'page/' + page + '/');
        return this.cards(await this.document(path), page, true);
      }
      const path = '/search/' + encodeURIComponent(value) + '/' + (page === 1 ? '' : page + '/');
      return this.cards(await this.document(path), page);
    },
    async detail(value) {
      const id = idValue(value), path = articlePath(id), doc = await this.document(path);
      const base = doc.__feedOrigin;
      const title = SITE.archive ? text(doc.querySelector('h1.detail-title'))
        : text(doc.querySelector('h1.post-title')) || String(doc.querySelector('article.post meta[itemprop="headline"]')?.getAttribute('content') || '').trim();
      const {root, blocks: content} = articleBody(doc);
      if (!title || !content.length) throw Park.error('PARSE', '加载失败');
      const tagLinks = [];
      const nodes = SITE.articleTags
        ? doc.querySelectorAll('.tags a[href*="/tag/"], .article-tag-list a[href], .keywords a[href], article a[rel=tag][href]')
        : root.querySelectorAll('.tags a[href*="/tag/"]');
      const seenPaths = new Set(), seenNames = new Set();
      for (const node of nodes) {
        const href = node.getAttribute('href'), name = text(node);
        if (!href || !name || name.length > 256 || /[\x00-\x1f\x7f]/.test(name)) continue;
        try {
          const tag = new URL(href, base);
          if (tag.protocol !== 'https:' || tag.origin !== base || tag.username || tag.password ||
              tag.port || tag.search || tag.hash || !validTagPath(tag.pathname)) continue;
          const nameKey = name.toLowerCase();
          if (seenPaths.has(tag.pathname) || seenNames.has(nameKey)) continue;
          seenPaths.add(tag.pathname);
          seenNames.add(nameKey);
          tagLinks.push({name, url: SITE.home + tag.pathname});
        } catch (_) { /* Ignore malformed tag links. */ }
      }
      const standardCover = imageUrl(doc.querySelector('meta[itemprop="image"]')?.getAttribute('content'), base);
      const bodyCover = content.find(block => block.type === 'image')?.url || '';
      return {id, title, url: base + path, blocks: content, tags: tagLinks.map(tag => tag.name), tagLinks, mediaKind: 'article',
        uploaded: doc.querySelector('meta[itemprop="datePublished"]')?.getAttribute('content') || '',
        cover: standardCover || bodyCover,
        coverImages: content.filter(block => block.type === 'image').map(block => block.url).slice(0, 6)};
    },
    async searchLink(value, {page = 1} = {}) {
      page = pageValue(page);
      const path = tagDocumentPath(value, page);
      if (!path) throw Park.error('CONFIG', '访问受限');
      return this.cards(await this.document(path), page);
    },
    async comments(value, request = {}) {
      const id = idValue(value), page = pageValue(request.page ?? 1);
      if (request.sort != null && request.sort !== 'default') throw Park.error('UNSUPPORTED', '该媒体暂不支持，请在原站打开');
      if (page > 1) return {items: [], page, hasNext: false};
      const requestedParent = request.parentId == null ? '' : String(request.parentId);
      if (requestedParent.length > 256) throw Park.error('CONFIG', '访问受限');
      const {response: res, origin} = await resolver.request(this, '/comment/' + id + '.json', {method: 'GET', timeout: 20000});
      this.http.ensureOk(res);
      if (typeof res.body !== 'string' || res.body.length > 4 * 1024 * 1024) throw Park.error('PARSE', '加载失败');
      let raw;
      try { raw = JSON.parse(res.body); } catch (_) { throw Park.error('PARSE', '加载失败'); }
      if (!Array.isArray(raw)) throw Park.error('PARSE', '加载失败');
      const pageUrl = origin + articlePath(id), seenIds = new Set(), counts = new Map();
      let requestedReplies;
      function stableHash(value) {
        let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
        const input = String(value || '');
        for (let i = 0; i < input.length; i++) {
          const ch = input.charCodeAt(i);
          h1 = Math.imul(h1 ^ ch, 2654435761);
          h2 = Math.imul(h2 ^ ch, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
      }
      function parseComments(list, parentId, depth) {
        const result = [];
        if (!Array.isArray(list) || depth > 5) return result;
        for (const row of list) {
          if (seenIds.size >= 2000) throw Park.error('PARSE', '加载失败');
          if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
          const author = Park.html.strip(typeof row.author === 'string' ? row.author : '').slice(0, 200);
          const date = typeof row.date === 'string' ? row.date.trim().slice(0, 100) : '';
          const rawText = typeof row.text === 'string' ? row.text : '';
          const body = Park.comments.html(rawText, pageUrl).filter(part => part.type !== 'text' || (part.text || '').trim());
          if (!body.length) continue;
          const supplied = row.id ?? row.cid ?? row.comment_id ?? row.commentId;
          let local = '';
          if ((typeof supplied === 'string' || typeof supplied === 'number') &&
              /^[A-Za-z0-9_-]{1,64}$/.test(String(supplied))) local = String(supplied);
          else local = 'h' + stableHash(JSON.stringify([author, date, rawText]));
          const baseId = parentId ? parentId + '.' + local : local;
          let commentId = baseId, suffix = counts.get(baseId) || 1;
          while (seenIds.has(commentId)) commentId = baseId + '-' + (++suffix);
          counts.set(baseId, suffix);
          seenIds.add(commentId);
          const replies = depth < 5 ? parseComments(row.children, commentId, depth + 1) : [];
          if (commentId === requestedParent) requestedReplies = replies;
          result.push({id: commentId, author: {name: author}, body, date,
            ...(parentId ? {parentId} : {}),
            replyCount: replies.length,
            ...(replies.length ? {replies} : {})});
        }
        return result;
      }
      const items = parseComments(raw, '', 0);
      if (requestedParent && !requestedReplies) throw Park.error('NOT_FOUND', '内容不存在');
      return {items: requestedReplies || items, page, hasNext: false};
    },
    async videos(value, episodeId) {
      const id = idValue(value), episode = String(episodeId || '');
      if (!/^[1-9]\d{0,20}(?:_\d{1,8})?$/.test(episode)) throw Park.error('NOT_FOUND', '内容不存在');
      const doc = await this.document(articlePath(id));
      const video = articleBody(doc).videos.get(episode);
      if (!video?.format) throw Park.error('UNSUPPORTED', '该媒体暂不支持，请在原站打开');
      return [{quality: 0, label: '原画', url: video.url, format: video.format, preferred: true,
        ...(doc.__feedOrigin === SITE.home ? {headers: {Referer: SITE.home + articlePath(id)}} : {})}];
    },
  });
  if (SITE.tagSubscriptions) {
    Park.enableUpdateSubscriptions(Park.__pending, {dimensions: [
      {key: 'filter', label: '标签或作者筛选', hint: '从详情页标签菜单添加'},
    ]});
  }
})();
