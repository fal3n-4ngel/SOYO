/* 由 tools/build_gallery_sources.mjs 生成；请修改模板与站点配置。 */
(function () {
  'use strict';
  const SITE = {
  "key": "pixibb",
  "name": "PixiBB",
  "domain": "pixibb.com",
  "home": "https://hub.pixibb.com",
  "api": "https://sexy.pixibb.com/wp-json/wp/v2",
  "color": "#02B6E8",
  "language": "en",
  "description": "Cosplay 与写真图集，支持推荐、分类与搜索",
  "ero": 0,
  "nude": 0,
  "categories": [
    10,
    112
  ],
  "excludeCategories": [
    74,
    209
  ],
  "excludeTags": [
    3472,
    3821
  ],
  "aiCategories": [
    24,
    119
  ],
  "aiTags": [
    3535,
    3881
  ],
  "popular": "/home/",
  "popularSelector": ".featured__post-single .post-title a[href]",
  "month": "",
  "week": "",
  "titleNoise": "\\s*\\(\\d+ photos?(?: \\+ \\d+ videos?)?\\)|\\s*\\bSexy (?:Cosplay|Girls?)\\s*$"
};
  const PAGE_SIZE = 20;
  const EXCLUDES = {categories: SITE.excludeCategories, tags: SITE.excludeTags};
  const cache = new Map();
  const popularCache = new Map();
  const option = {key: 'rating', label: '站点分级', type: 'select', default: 'all', values: [
    {value: 'all', label: '全部'}, {value: 'ero', label: '非裸露分类'}, {value: 'nude', label: '裸露分类'},
  ]};
  const filters = [...(SITE.ero ? [option] : []), {key: 'category', label: '分类', type: 'select', default: '', dynamic: true, ...(SITE.ero ? {dependsOn: ['rating']} : {}), values: []}];

  function hostAllowed(url, domain = SITE.domain) {
    try {
      const u = new URL(url);
      return u.protocol === 'https:' && !u.username && !u.password && (!u.port || u.port === '443') &&
        (u.hostname === domain || u.hostname.endsWith('.' + domain));
    } catch (_) { return false; }
  }
  // 图片可能迁到独立 CDN（如 WordPress 图片加速域名），只要求是公网 HTTPS 地址；
  // 作品与链接身份仍用 hostAllowed 按站点域名校验。
  function imageAllowed(url) {
    try { const u = new URL(String(url || '').trim()); return !!Park.url.parse(u.href, u.href, [u.hostname]); } catch (_) { return false; }
  }
  function idValue(id) {
    let value;
    try { value = decodeURIComponent(String(id)); } catch (_) { throw Park.error('NOT_FOUND', '图集编号无效'); }
    if (!/^[\p{L}\p{N}_-]{1,240}$/u.test(value)) throw Park.error('NOT_FOUND', '图集编号无效');
    return value;
  }
  function numberFilter(value) {
    if (value === undefined || value === null || value === '') return '';
    if (!/^[1-9]\d{0,9}$/.test(String(value))) throw Park.error('CONFIG', '图片筛选参数无效');
    return String(value);
  }
  function pageNumber(value) { return Math.max(1, Math.floor(Number(value) || 1)); }
  function text(value) { return Park.html.strip(String(value || '')); }
  function title(post) { return text(post.title && post.title.rendered).replace(SITE.titleNoise ? new RegExp(SITE.titleNoise, 'i') : /$^/, '').trim(); }
  function terms(post, taxonomy) {
    return (post._embedded && post._embedded['wp:term'] || []).flat()
      .filter(t => t && t.taxonomy === taxonomy && Number.isInteger(t.id));
  }
  function excludes(source) {
    return {categories: [...EXCLUDES.categories, ...(source.config.blockAI ? SITE.aiCategories : [])],
      tags: [...EXCLUDES.tags, ...(source.config.blockAI ? SITE.aiTags : [])]};
  }
  function allowed(source, post, filters = {}) {
    if (!post || !Number.isSafeInteger(post.id) || post.id < 1) return false;
    const categories = post.categories || [], tags = post.tags || [], blocked = excludes(source);
    if (categories.some(c => blocked.categories.includes(c)) || tags.some(t => blocked.tags.includes(t))) return false;
    if (SITE.categories.length && !SITE.categories.some(c => categories.includes(c))) return false;
    if (SITE.ero && !categories.includes(SITE.ero) && !categories.includes(SITE.nude)) return false;
    if (filters.rating === 'ero' && (!categories.includes(SITE.ero) || categories.includes(SITE.nude))) return false;
    if (filters.rating === 'nude' && !categories.includes(SITE.nude)) return false;
    if (filters.category && !categories.includes(Number(filters.category))) return false;
    if (filters.tag && !tags.includes(Number(filters.tag))) return false;
    return true;
  }
  function images(post) {
    const doc = Park.html.parse(post.content && post.content.rendered || ''), out = [], seen = new Set();
    for (const img of doc.querySelectorAll('img')) {
      const url = Park.html.unescape(img.getAttribute('data-src') || img.getAttribute('src') || '').trim();
      if (!imageAllowed(url) || !/\.(?:jpe?g|png|webp|gif)$/i.test(new URL(url).pathname)) continue;
      if (SITE.domain !== 'pixibb.com' && !new URL(url).pathname.includes('/wp-content/uploads/')) continue;
      const width = Number(img.getAttribute('width')) || 0, height = Number(img.getAttribute('height')) || 0;
      if (width && height && Math.max(width, height) < 500 || seen.has(url)) continue;
      seen.add(url);
      out.push({url, ...(width ? {width} : {}), ...(height ? {height} : {})});
    }
    return out;
  }
  function remember(post) {
    cache.delete(String(post.id)); cache.set(String(post.id), {post, time: Date.now()});
    while (cache.size > 40) cache.delete(cache.keys().next().value);
  }
  function item(post) {
    const pages = images(post), media = (post._embedded && post._embedded['wp:featuredmedia'] || [])[0];
    const mediaUrl = media && media.source_url;
    const cover = imageAllowed(mediaUrl) ? mediaUrl : (pages[0] && pages[0].url || '');
    if (!pages.length || !title(post)) return null;
    const size = imageAllowed(mediaUrl) ? media.media_details || {} : pages[0];
    const category = terms(post, 'category').map(t => text(t.name)).join(' · ');
    return {id: String(post.workID), title: title(post), cover, pages: pages.length, uploaded: post.date || '',
      category, ...(size.width > 0 && size.height > 0 ? {coverAspect: size.width / size.height} : {}),
      tags: terms(post, 'post_tag').map(t => text(t.name))};
  }
  function headersNumber(response, name) {
    const pair = Object.entries(response.headers || {}).find(([key]) => key.toLowerCase() === name);
    return pair && /^\d+$/.test(String(pair[1])) ? Number(pair[1]) : null;
  }
  // 映射经公开分类归档及其规范跳转确认。两个主分类使用独立首页。
  const pixiCategories = [
    {id: 10, slug: 'cosplay', name: 'Cosplay', archive: 'https://cosplay.pixibb.com/home2/'},
    {id: 112, slug: 'sexy-girls', name: 'Sexy Girls', archive: 'https://sexy.pixibb.com/home1/'},
    {id: 74, slug: 'anime', name: 'Anime'},
    {id: 209, slug: 'toon-girls', name: 'Toon Girls'},
    {id: 24, slug: 'ai-lookbook', name: 'AI Lookbook'},
    {id: 119, slug: 'almost-real', name: 'Almost Real'},
  ];
  const pixiKnownTags = new Map([
    ['aigirl', 3535], ['ai-enhanced', 3881], ['sexy-cosplay', 446], ['sexy-girl', 487],
    ['sexy-girls', 162], ['patreon', 455],
  ]);
  const pixiTagCache = new Map();
  const pixiTagPending = new Map();
  function pixiSlug(value) {
    if (typeof value !== 'string' || value.length > 240 || !/^(?:[a-z0-9_-]|%[a-f0-9]{2})+$/i.test(value)) return false;
    try { return /^[\p{L}\p{N}_-]+$/u.test(decodeURIComponent(value)); } catch (_) { return false; }
  }

  function htmlCategoryOptions() {
    return [{value: '', label: '全部'}, ...pixiCategories.filter(term => SITE.categories.includes(term.id))
      .map(term => ({value: String(term.id), label: term.name}))];
  }

  async function pixiTagId(source, slug) {
    if (!pixiSlug(slug)) throw Park.error('PARSE', '标签数据格式无效');
    const known = pixiKnownTags.get(slug) || pixiTagCache.get(slug);
    if (known) return known;
    if (pixiTagPending.has(slug)) return pixiTagPending.get(slug);
    const pending = (async () => {
      const response = source.http.ensureOk(await source.http.get(SITE.home + '/tag/' + slug + '/'));
      const doc = Park.html.parse(response.body);
      const classes = (doc.querySelector('body')?.getAttribute('class') || '').split(/\s+/);
      const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href');
      if (!canonical || decodeURI(new URL(canonical, SITE.home).href) !== decodeURI(SITE.home + '/tag/' + slug + '/')) {
        throw Park.error('PARSE', '标签数据格式无效');
      }
      // HTML 中公开的 alternate 标识可区分纯数字 slug 与 taxonomy ID。
      const alternate = doc.querySelector('link[rel="alternate"][type="application/json"]')?.getAttribute('href') || '';
      const archiveId = /\/wp-json\/wp\/v2\/tags\/([1-9]\d{0,9})\/?$/.exec(alternate)?.[1];
      const id = archiveId ? 'tag-' + archiveId : classes.find(c => /^tag-[1-9]\d{0,9}$/.test(c) && c !== 'tag-' + slug);
      if (!id || !classes.includes(id) || !classes.includes('tag')) throw Park.error('PARSE', '标签数据格式无效');
      const value = Number(id.slice(4));
      pixiTagCache.set(slug, value);
      if (pixiTagCache.size > 512) pixiTagCache.delete(pixiTagCache.keys().next().value);
      return value;
    })();
    pixiTagPending.set(slug, pending);
    try { return await pending; } finally { pixiTagPending.delete(slug); }
  }

  async function pixiTaxonomy(source, article) {
    const classes = (article.getAttribute('class') || '').split(/\s+/);
    const categories = pixiCategories.filter(term => classes.includes('category-' + term.slug))
      .map(({id, slug, name}) => ({id, slug, name, taxonomy: 'category'}));
    const labels = new Map();
    for (const link of article.querySelectorAll('.tags a[href*="/tag/"]')) {
      const raw = link.getAttribute('href');
      let url;
      try { url = new URL(raw, SITE.home); } catch (_) { continue; }
      const match = /^\/tag\/([^/]+)\/$/.exec(url.pathname);
      if (url.origin === SITE.home && match && pixiSlug(match[1])) labels.set(match[1].toLowerCase(), Park.html.text(link));
    }
    const tags = [];
    // 依据文章的全部标签执行排除，不依赖主题展示了哪些标签链接。
    const slugs = new Set(labels.keys());
    const linkedClasses = new Set([...slugs].map(slug => 'tag-' + slug.replace(/%[a-f0-9]{2}/gi, '')));
    for (const field of classes) {
      if (field.startsWith('tag-') && !linkedClasses.has(field)) slugs.add(field.slice(4));
    }
    const resolved = await Promise.all([...slugs].map(async slug => ({
      id: await pixiTagId(source, slug), slug, name: labels.get(slug) || slug, taxonomy: 'post_tag',
    })));
    tags.push(...resolved);
    return {categories: categories.map(t => t.id), tags: tags.map(t => t.id),
      _embedded: {'wp:term': [categories, tags]}};
  }

  async function pixiArchive(source, filters = {}) {
    const tag = Number(numberFilter(filters.tag)), category = Number(numberFilter(filters.category));
    if (tag) {
      const slug = filters.tagSlug || [...pixiKnownTags, ...pixiTagCache].find(([, id]) => id === tag)?.[0];
      if (slug && pixiSlug(slug) && await pixiTagId(source, slug) === tag) return SITE.home + '/tag/' + slug + '/';
    }
    return pixiCategories.find(term => term.id === category)?.archive || '';
  }

  const pixiContentOrigin = 'https://sexy.pixibb.com';
  const pixiCosplayOrigin = 'https://cosplay.pixibb.com';

  function pixiWorkSlug(href, base) {
    if (!href) return '';
    try {
      const link = new URL(href, base);
      if (![pixiContentOrigin, pixiCosplayOrigin].includes(link.origin) || link.username || link.password) return '';
      const match = /^\/([^/]+)\/?$/.exec(link.pathname);
      return match ? link.hostname + '/' + idValue(match[1]) : '';
    } catch (_) { return ''; }
  }

  async function pixiDocument(source, url) {
    const response = await source.http.get(url);
    if (response.status === 404 || response.status === 410) throw Park.error('NOT_FOUND', '图集不存在');
    source.http.ensureOk(response);
    return {doc: Park.html.parse(response.body), url: response.url || url};
  }

  // Both a card slug and a saved numeric ID resolve to the same WordPress post.
  async function pixiLoadPost(source, value) {
    const workKey = String(value);
    const qualified = /^(sexy|cosplay)\.pixibb\.com\/([^/]+)$/.exec(workKey);
    const cosplayID = /^cosplay-([1-9]\d{0,14})$/.exec(workKey);
    const origin = qualified?.[1] === 'cosplay' || cosplayID ? pixiCosplayOrigin : pixiContentOrigin;
    const id = idValue(qualified?.[2] || cosplayID?.[1] || workKey);
    const numeric = !qualified && /^[1-9]\d{0,14}$/.test(id);
    const cached = numeric || cosplayID ? cache.get(workKey) : [...cache.values()].find(entry =>
      entry.post.workSlug === new URL(origin).hostname + '/' + id);
    let post = cached && Date.now() - cached.time < 5 * 60 * 1000 ? cached.post : null;
    if (!post) {
      const path = numeric ? '/?p=' + id : '/' + encodeURIComponent(id) + '/';
      let result;
      try { result = await pixiDocument(source, origin + path); }
      catch (error) {
        if (error.code === 'NOT_FOUND' && !qualified && !numeric) return pixiLoadPost(source, 'cosplay.pixibb.com/' + id);
        throw error;
      }
      const {doc, url} = result;
      const article = doc.querySelector('article[id^="post-"]');
      const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href') || url;
      const slug = pixiWorkSlug(canonical, url);
      const postID = article && /^post-([1-9]\d{0,14})$/.exec(article.getAttribute('id') || '');
      if (!postID || !slug || new URL(canonical, url).origin !== origin || numeric && postID[1] !== id) throw Park.error('NOT_FOUND', '图集不存在');
      const content = article.querySelector('.entry-content'), heading = article.querySelector('h1') || doc.querySelector('h1');
      if (!content || !heading) throw Park.error('PARSE', '图集数据格式无效');
      const taxonomy = await pixiTaxonomy(source, article, doc);
      const media = doc.querySelector('meta[property="og:image"]')?.getAttribute('content') || '';
      const width = Number(doc.querySelector('meta[property="og:image:width"]')?.getAttribute('content'));
      const height = Number(doc.querySelector('meta[property="og:image:height"]')?.getAttribute('content'));
      const media_details = Number.isSafeInteger(width) && width > 0 && Number.isSafeInteger(height) && height > 0
        ? {width, height} : undefined;
      const workID = (origin === pixiCosplayOrigin ? 'cosplay-' : '') + postID[1];
      post = {...taxonomy, id: Number(postID[1]), workID, workSlug: slug, link: new URL(canonical, url).href,
        title: {rendered: heading.innerHTML}, content: {rendered: content.innerHTML},
        date: doc.querySelector('meta[property="article:published_time"]')?.getAttribute('content') || '',
        excerpt: {rendered: doc.querySelector('meta[property="og:description"]')?.getAttribute('content') || ''},
        _embedded: {...taxonomy._embedded, 'wp:featuredmedia': [{source_url: media, media_details}]}};
      cache.delete(workID);
      cache.set(workID, {post, time: Date.now()});
      while (cache.size > 40) cache.delete(cache.keys().next().value);
    }
    return post;
  }

  async function htmlPost(source, value) {
    const post = await pixiLoadPost(source, value);
    if (!allowed(source, post)) throw Park.error('BLOCKED', '此图集已被站点的筛选规则屏蔽');
    if (!item(post)) throw Park.error('NOT_FOUND', '此图集没有可用图片');
    return post;
  }

  function pixiCardSlugs(doc, url) {
    const slugs = new Set();
    for (const link of doc.querySelectorAll(SITE.popularSelector)) {
      const slug = pixiWorkSlug(link.getAttribute('href'), url);
      if (slug) slugs.add(slug);
    }
    return [...slugs];
  }

  async function pixiItems(source, slugs, filters, limit = slugs.length) {
    const entries = [];
    // A recommendation page needs six matches and one lookahead. Avoid
    // downloading another full batch just to establish hasNext.
    for (let start = 0; start < slugs.length && entries.length < limit;) {
      const batchSize = Math.min(7, limit - entries.length);
      const batch = await Promise.all(slugs.slice(start, start + batchSize).map(async slug => {
        try {
          const post = await pixiLoadPost(source, slug);
          const entry = allowed(source, post, filters) && item(post);
          return entry || null;
        } catch (error) {
          if (error.code === 'NOT_FOUND') return null;
          throw error;
        }
      }));
      start += batch.length;
      entries.push(...batch.filter(Boolean));
    }
    return entries;
  }

  async function pixiListing(source, req, filters, keyword) {
    const page = pageNumber(req.page);
    const archive = await pixiArchive(source, filters);
    const listing = new URL(archive || SITE.home);
    if (/^\/(?:home[12]\/?)?$/.test(listing.pathname)) listing.pathname = keyword ? '/' : '/albums/';
    if (page > 1) listing.pathname = listing.pathname.replace(/\/?$/, '/') + 'page/' + page + '/';
    if (keyword) listing.searchParams.set('s', keyword);
    let result;
    try { result = await pixiDocument(source, listing.href); }
    catch (error) {
      if (page > 1 && error.code === 'NOT_FOUND') return {items: [], page, hasNext: false};
      throw error;
    }
    const {doc, url} = result, slugs = pixiCardSlugs(doc, url);
    if (!slugs.length && !doc.querySelector('body.search-no-results,.no-results')) {
      throw Park.error('PARSE', '图集数据格式无效');
    }
    return {items: await pixiItems(source, slugs, filters), page, hasNext: !!doc.querySelector('a.next[href],a[rel="next"][href]')};
  }

  async function htmlFeed(source, key, req) {
    const filters = req.options || {};
    if (key === 'latest') return pixiListing(source, req, filters, '');
    if (key !== 'recommend') throw Park.error('CONFIG', '未知图片列表');
    const page = pageNumber(req.page);
    // Keep page boundaries stable during pagination. Opening page one refreshes the list.
    const previous = popularCache.get(key);
    let slugs = page > 1 && previous && Date.now() - previous.time < 5 * 60 * 1000 && previous.slugs;
    if (!slugs) {
      const {doc, url} = await pixiDocument(source, SITE.home + SITE.popular);
      slugs = pixiCardSlugs(doc, url);
      if (!slugs.length) throw Park.error('PARSE', '未找到图片推荐或热门列表');
      popularCache.set(key, {slugs, time: Date.now()});
    }
    const pageSize = 6, start = (page - 1) * pageSize;
    const entries = await pixiItems(source, slugs, filters, start + pageSize + 1);
    return {items: entries.slice(start, start + pageSize), page, hasNext: entries.length > start + pageSize};
  }

  async function htmlSearch(source, req) {
    return pixiListing(source, req, req.filters || {}, String(req.keyword || '').trim());
  }

  async function htmlRandom(source) {
    const {doc, url} = await pixiDocument(source, SITE.home + '/albums/');
    const pageNumbers = [...doc.querySelectorAll('a.page-numbers[href]')].map(link =>
      Number(/\/page\/(\d+)\/?$/.exec(new URL(link.getAttribute('href'), url).pathname)?.[1]) || 1);
    const page = 1 + Math.floor(Math.random() * Math.max(1, ...pageNumbers));
    const archive = page === 1 ? {doc, url} : await pixiDocument(source, SITE.home + '/albums/page/' + page + '/');
    const slugs = pixiCardSlugs(archive.doc, archive.url);
    while (slugs.length) {
      const index = Math.floor(Math.random() * slugs.length), slug = slugs.splice(index, 1)[0];
      const [entry] = await pixiItems(source, [slug], {});
      if (entry) return entry.id;
    }
    throw Park.error('NOT_FOUND', '没有可用图集');
  }

  async function pixiComments(source, value, req = {}) {
    const post = await htmlPost(source, value);
    const page = pageNumber(req.page);
    const permalink = new URL(post.link);
    if (page > 1) permalink.pathname = permalink.pathname.replace(/\/?$/, '/') + 'comment-page-' + page + '/';
    const {doc} = await pixiDocument(source, permalink.href);
    const items = [];
    for (const row of doc.querySelectorAll('#comments li[id^="comment-"]')) {
      const id = /^comment-(\d+)$/.exec(row.getAttribute('id'))?.[1];
      const comment = row.querySelector('.comment-body');
      const content = comment?.querySelector('.comment-content');
      if (!id || !content) continue;
      const reply = comment.querySelector('[data-commentid]');
      const parent = row.parentElement?.closest('li[id^="comment-"]');
      const parentId = parent?.getAttribute('id')?.slice(8) || undefined;
      if (parentId !== (req.parentId ? String(req.parentId) : undefined)) continue;
      const body = Park.comments.html(content.innerHTML, post.link);
      if (body.length) items.push({id, parentId, body, author: {name:
        Park.html.text(comment.querySelector('.comment-author .fn')) || reply?.getAttribute('data-replyto') || ''},
        date: comment.querySelector('time')?.getAttribute('datetime') || undefined});
    }
    return {items, hasNext: !!doc.querySelector('#comments a.next.page-numbers[href]')};
  }

  const categoryOptions = htmlCategoryOptions;
  const getPost = htmlPost;

  Park.register({
    i18n: {
  "zh-Hant": {
    "Cosplay 与写真图集，支持推荐、分类与搜索": "Cosplay 與寫真圖集，支援推薦、分類與搜尋",
    "PixiBB": "PixiBB"
  },
  "ja": {
    "Cosplay 与写真图集，支持推荐、分类与搜索": "コスプレ・写真集。おすすめ・カテゴリ・検索に対応",
    "PixiBB": "PixiBB"
  },
  "ko": {
    "Cosplay 与写真图集，支持推荐、分类与搜索": "코스플레이 및 화보, 추천·분류·검색 지원",
    "PixiBB": "PixiBB"
  },
  "en": {
    "Cosplay 与写真图集，支持推荐、分类与搜索": "Cosplay and photo galleries with recommendations, categories and search",
    "PixiBB": "PixiBB"
  },
  "es": {
    "Cosplay 与写真图集，支持推荐、分类与搜索": "Galerías de cosplay y fotografía con recomendaciones, categorías y búsqueda",
    "PixiBB": "PixiBB"
  },
  "ru": {
    "Cosplay 与写真图集，支持推荐、分类与搜索": "Косплей и фотосессии: рекомендации, категории и поиск",
    "PixiBB": "PixiBB"
  },
  "ar": {
    "Cosplay 与写真图集，支持推荐、分类与搜索": "معارض كوسبلاي وتصوير مع توصيات وتصنيفات وبحث",
    "PixiBB": "PixiBB"
  }
},
    key: SITE.key, name: SITE.name, version: '0.0.12', minAppVersion: '0.9.2', type: 'comic', category: 'gallery',
    color: SITE.color, description: SITE.description, homepage: SITE.home, domains: [SITE.domain], language: SITE.language,
    network: {mode: 'native', vpnHint: true}, imageHeaders: {Referer: SITE.home + '/'},
    linkPatterns: ['((?:sexy|cosplay)\\.pixibb\\.com/[^/?#]+)(?:/|[?#]|$)', 'hub\\.pixibb\\.com/([^/?#]+)(?:/|[?#]|$)'], idPattern: '^(?:cosplay-)?[1-9]\\d{0,14}$',
    defaultFeed: SITE.key === 'pixibb' ? 'recommend' : 'popular',
    feeds: [
      {key: SITE.key === 'pixibb' ? 'recommend' : 'popular', label: SITE.key === 'pixibb' ? '推荐' : '热门', directory: {option: 'category', mode: 'shortcut'}, options: filters},
      ...(SITE.month ? [{key: 'month', label: '本月热门', directory: {option: 'category', mode: 'shortcut'}, options: filters},
        {key: 'week', label: '本周热门', directory: {option: 'category', mode: 'shortcut'}, options: filters}] : []),
      {key: 'latest', label: '最新', directory: {option: 'category', mode: 'shortcut'}, options: filters},
    ],
    searchFilters: filters,
    async filterOptions(request) {
      if (request.filter !== 'category') return [];
      return categoryOptions(this, request.values.rating || 'all');
    },
    searchHint: '搜索角色、作品名、模特或 Coser',
    settings: [{key: 'blockAI', label: '屏蔽 AI 图片', type: 'switch', default: true}],
    feed(key, req) { return htmlFeed(this, key, req); },
    search(req) { return htmlSearch(this, req); },
    random() { return htmlRandom(this); },
    comments(value, req) { return pixiComments(this, value, req); },
    async detail(id) {
      const post = await getPost(this, id), entry = item(post);
      const groups = ['category', 'post_tag'].map(taxonomy => ({namespace: taxonomy === 'category' ? 'category' : 'tag',
        label: taxonomy === 'category' ? '分类' : '标签', tags: terms(post, taxonomy).map(term => ({name: text(term.name), keyword: '',
          filters: {[taxonomy === 'category' ? 'category' : 'tag']: String(term.id), ...(taxonomy === 'post_tag' && term.slug ? {tagSlug: term.slug} : {})}}))})).filter(g => g.tags.length);
      return {...entry, url: hostAllowed(post.link) ? post.link : SITE.home, chapters: null, authors: [],
        thumbnails: images(post).map(page => page.url),
        description: text(post.excerpt && post.excerpt.rendered), tags: groups};
    },
    async chapter(id) { return {pages: images(await getPost(this, id))}; },
  });
})();

// 更新订阅维度由本站插件声明，保留原有浏览入口。
Park.enableUpdateSubscriptions(Park.__pending, {"dimensions":[{"key":"search","label":"搜索关键词","hint":"输入作品、作者或话题关键词"},{"key":"filter","label":"标签或作者筛选","hint":"从详情页标签菜单添加"}]});
