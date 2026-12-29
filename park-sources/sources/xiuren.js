/* 由 tools/build_gallery_sources.mjs 生成；请修改模板与站点配置。 */
(function () {
  'use strict';
  const SITE = {
  "key": "xiuren",
  "name": "秀人网",
  "domain": "xiuren.biz",
  "home": "https://xiuren.biz",
  "api": "https://xiuren.biz/wp-json/wp/v2",
  "color": "#E59637",
  "language": "zh-Hans",
  "description": "工作室写真图集，支持热门、模特搜索与整套阅读",
  "ero": 0,
  "nude": 0,
  "categories": [],
  "excludeCategories": [],
  "excludeTags": [],
  "aiCategories": [
    1558
  ],
  "aiTags": [
    1559,
    1560
  ],
  "popular": "/most_popular/",
  "popularSelector": ".jeg_main_content article .jeg_post_title a[href]",
  "month": "/popular-this-month/",
  "week": "/popular-this-week/",
  "titleNoise": ""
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
    return {id: String(post.id), title: title(post), cover, pages: pages.length, uploaded: post.date || '',
      category, ...(size.width > 0 && size.height > 0 ? {coverAspect: size.width / size.height} : {}),
      tags: terms(post, 'post_tag').map(t => text(t.name))};
  }
  function headersNumber(response, name) {
    const pair = Object.entries(response.headers || {}).find(([key]) => key.toLowerCase() === name);
    return pair && /^\d+$/.test(String(pair[1])) ? Number(pair[1]) : null;
  }
  function filtersFor(source, filters = {}) {
    const blocked = excludes(source), categories = [...SITE.categories];
    const params = {};
    if (SITE.ero) {
      const rating = filters.rating || 'all';
      if (!['all', 'ero', 'nude'].includes(rating)) throw Park.error('CONFIG', '图片筛选参数无效');
      categories.push(...(rating === 'ero' ? [SITE.ero] : rating === 'nude' ? [SITE.nude] : [SITE.ero, SITE.nude]));
      if (rating === 'ero') blocked.categories.push(SITE.nude);
    }
    const category = numberFilter(filters.category), tag = numberFilter(filters.tag);
    if (category) params.categories = category;
    else if (categories.length) params.categories = categories.join(',');
    if (tag) params.tags = tag;
    if (blocked.categories.length) params.categories_exclude = blocked.categories.join(',');
    if (blocked.tags.length) params.tags_exclude = blocked.tags.join(',');
    return params;
  }
  async function posts(source, params) {
    const response = await source.http.get(SITE.api + '/posts', {params: {_embed: 'wp:term,wp:featuredmedia', ...params}});
    if (!response.ok) {
      let code;
      try { code = response.json().code; } catch (_) { /* Status remains authoritative. */ }
      if (response.status === 400 && code === 'rest_post_invalid_page_number') return {data: [], response, ended: true};
      throw Park.error('HTTP', 'HTTP ' + response.status, {status: response.status});
    }
    const data = response.json();
    if (!Array.isArray(data)) throw Park.error('PARSE', '图集数据格式无效');
    data.forEach(remember);
    return {data, response, ended: false};
  }
  async function categoryOptions(source, rating = 'all') {
    const allowedIds = SITE.ero ? (rating === 'ero' ? [SITE.ero] : rating === 'nude' ? [SITE.nude] : [SITE.ero, SITE.nude]) : SITE.categories;
    const data = [];
    let pages = 1;
    for (let page = 1; page <= pages; page++) {
      const response = source.http.ensureOk(await source.http.get(SITE.api + '/categories', {params: {
        hide_empty: true, per_page: 100, page, orderby: 'count', order: 'desc',
        ...(allowedIds.length ? {include: allowedIds.join(',')} : {}),
      }}));
      const batch = response.json();
      if (!Array.isArray(batch)) throw Park.error('PARSE', '分类数据格式无效');
      data.push(...batch);
      pages = headersNumber(response, 'x-wp-totalpages') || 1;
      if (pages > 5) throw Park.error('PARSE', '分类数据格式无效');
    }
    return [{value: '', label: '全部'}, ...data.filter(category => Number.isInteger(category.id) && category.count > 0 &&
      !SITE.excludeCategories.includes(category.id) && !(source.config.blockAI && SITE.aiCategories.includes(category.id)) &&
      (!allowedIds.length || allowedIds.includes(category.id)))
      .map(category => ({value: String(category.id), label: text(category.name)}))];
  }
  async function listing(source, req, filters = {}, extra = {}) {
    const page = pageNumber(req.page), query = filtersFor(source, filters);
    const {data, response, ended} = await posts(source, {per_page: PAGE_SIZE, page, ...query, ...extra});
    const totalPages = headersNumber(response, 'x-wp-totalpages'), total = headersNumber(response, 'x-wp-total');
    return {items: data.filter(p => allowed(source, p, filters)).map(item).filter(Boolean), page,
      ...(totalPages !== null ? {totalPages} : {}), ...(total !== null ? {total} : {}),
      hasNext: !ended && (totalPages !== null ? page < totalPages : data.length === PAGE_SIZE)};
  }
  function popularSlugs(html) {
    const doc = Park.html.parse(html), slugs = [];
    let links;
    if (SITE.key === 'cosplaytele') {
      const heading = [...doc.querySelectorAll('h3')].find(h => /Popular Cosplay/i.test(Park.html.text(h)));
      const slider = heading && heading.parentElement.nextElementSibling;
      links = slider ? slider.querySelectorAll('.post-title a[href]') : [];
    } else links = doc.querySelectorAll(SITE.popularSelector);
    for (const link of links) {
      const href = link.getAttribute('href');
      if (!hostAllowed(href)) continue;
      const match = /^\/([^/]+)\/$/.exec(new URL(href).pathname);
      if (!match) continue;
      try { const slug = idValue(match[1]); if (!slugs.includes(slug)) slugs.push(slug); } catch (_) { /* Ignore non-work links. */ }
    }
    if (!slugs.length) throw Park.error('PARSE', '未找到图片推荐或热门列表');
    return slugs.slice(0, 100);
  }
  // The site's public JNews next/previous widget serves 30 ranked posts
  // per page. Keep its order and hydrate only the current page through REST.
  async function popular(source, req, path) {
    const page = pageNumber(req.page), filters = req.options || {};
    const sort = path === SITE.week ? 'popular_post_week' :
      path === SITE.month ? 'popular_post_month' : 'popular_post';
    let doc, hasNext;
    if (page === 1) {
      const root = Park.html.parse(await source.http.text(SITE.home + path));
      doc = root.querySelector('.jeg_main_content .jeg_pagination_nextprev');
      if (!doc) throw Park.error('PARSE','未找到图片推荐或热门列表');
      hasNext = !!doc.querySelector('.jeg_block_nav .next:not(.disabled)');
    } else {
      const fields = {
        action:'jnews_module_ajax_jnews_block_15', module:'true',
        'data[filter]':0, 'data[filter_type]':'all', 'data[current_page]':page,
        'data[attribute][pagination_number_post][size]':30,
      };
      for (const [k, v] of Object.entries({post_type:'post', content_type:'all',
        number_post:30, post_offset:0, unique_content:'disable', sort_by:sort,
        pagination_mode:'nextprev', paged:1, column_class:'jeg_col_3o3', class:'jnews_block_15'})) {
        fields['data[attribute][' + k + ']'] = v;
      }
      const body = Object.entries(fields).map(([k,v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
      const response = source.http.ensureOk(await source.http.post(SITE.home + '/?ajax-request=jnews', {
        readOnly:true, headers:{'Content-Type':'application/x-www-form-urlencoded', 'X-Requested-With':'XMLHttpRequest', Referer:SITE.home + path}, body,
      }));
      const result = response.json();
      if (typeof result?.content !== 'string' || typeof result.next !== 'boolean') throw Park.error('PARSE','图集数据格式无效');
      if (!result.next && !result.content.trim()) return {items:[], page, hasNext:false};
      doc = Park.html.parse(result.content);
      hasNext = result.next;
    }
    const slugs = [];
    for (const link of doc.querySelectorAll('article .jeg_post_title a[href]')) {
      const href = link.getAttribute('href');
      if (!hostAllowed(href)) continue;
      const match = /^\/([^/]+)\/$/.exec(new URL(href).pathname);
      if (!match) continue;
      try { const slug = idValue(match[1]); if (!slugs.includes(slug)) slugs.push(slug); } catch (_) { /* Not an album. */ }
    }
    if (!slugs.length || slugs.length > 30) throw Park.error('PARSE','未找到图片推荐或热门列表');
    const params = filtersFor(source, filters), bySlug = new Map();
    for (let i = 0; i < slugs.length; i += PAGE_SIZE) {
      const {data} = await posts(source, {per_page:PAGE_SIZE, slug:slugs.slice(i,i+PAGE_SIZE).join(','), ...params});
      for (const post of data) {
        if (allowed(source, post, filters)) bySlug.set(idValue(post.slug), post);
      }
    }
    const items = slugs.map(slug=>bySlug.get(slug)).filter(Boolean).map(item).filter(Boolean);
    return {items, page, hasNext};
  }
  async function getPost(source, value) {
    const id = idValue(value), cached = cache.get(id);
    if (cached && Date.now() - cached.time < 5 * 60 * 1000) {
      if (!allowed(source, cached.post)) throw Park.error('BLOCKED', '此图集已被站点的筛选规则屏蔽');
      return cached.post;
    }
    let post;
    if (/^[1-9]\d{0,14}$/.test(id)) {
      post = await source.http.json(SITE.api + '/posts/' + id, {params: {_embed: 'wp:term,wp:featuredmedia'}});
    } else {
      const {data} = await posts(source, {slug: id, per_page: 1});
      post = data[0];
    }
    if (!post || !post.id) throw Park.error('NOT_FOUND', '图集不存在');
    if (!allowed(source, post)) throw Park.error('BLOCKED', '此图集已被站点的筛选规则屏蔽');
    if (!item(post)) throw Park.error('NOT_FOUND', '此图集没有可用图片');
    remember(post);
    return post;
  }

  Park.register({
    i18n: {
  "zh-Hant": {
    "工作室写真图集，支持热门、模特搜索与整套阅读": "工作室寫真圖集，支援熱門、模特兒搜尋與整套閱讀",
    "秀人网": "秀人網"
  },
  "ja": {
    "工作室写真图集，支持热门、模特搜索与整套阅读": "スタジオ写真集。人気作品・モデル検索・全画像の閲覧に対応",
    "秀人网": "秀人網"
  },
  "ko": {
    "工作室写真图集，支持热门、模特搜索与整套阅读": "스튜디오 화보, 인기 목록·모델 검색·전체 감상 지원",
    "秀人网": "슈런"
  },
  "en": {
    "工作室写真图集，支持热门、模特搜索与整套阅读": "Studio photo galleries with popular works, model search and full-set viewing",
    "秀人网": "XiuRen"
  },
  "es": {
    "工作室写真图集，支持热门、模特搜索与整套阅读": "Galerías de estudio con populares, búsqueda de modelos y lectura completa",
    "秀人网": "XiuRen"
  },
  "ru": {
    "工作室写真图集，支持热门、模特搜索与整套阅读": "Студийные фотосессии: популярные работы, поиск моделей и полный просмотр",
    "秀人网": "XiuRen"
  },
  "ar": {
    "工作室写真图集，支持热门、模特搜索与整套阅读": "معارض صور استوديو مع أعمال شائعة وبحث عن العارضين وعرض المجموعة كاملة",
    "秀人网": "XiuRen"
  }
},
    key: SITE.key, name: SITE.name, version: '0.0.11', minAppVersion: '0.9.2', type: 'comic', category: 'gallery',
    color: SITE.color, description: SITE.description, homepage: SITE.home, domains: [SITE.domain], language: SITE.language,
    network: {mode: 'native', vpnHint: true}, imageHeaders: {Referer: SITE.home + '/'},
    linkPatterns: [SITE.domain.replace(/\./g, '\\.') + '/([^/?#]+)(?:/|[?#]|$)'], idPattern: '^[1-9]\\d{0,14}$',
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
    async feed(key, req) {
      if (key === 'latest') return listing(this, req, req.options || {});
      if (key === 'popular' && SITE.key !== 'pixibb' || key === 'recommend' && SITE.key === 'pixibb') return popular(this, req, SITE.popular);
      if (key === 'month' && SITE.month) return popular(this, req, SITE.month);
      if (key === 'week' && SITE.week) return popular(this, req, SITE.week);
      throw Park.error('CONFIG', '未知图片列表');
    },
    async search(req) { return listing(this, req, req.filters || {}, {search: String(req.keyword || '').trim()}); },
    async random() {
      const initial = await listing(this, {page: 1});
      if (!initial.total) {
        if (!initial.items.length) throw Park.error('NOT_FOUND', '没有可用图集');
        return initial.items[Math.floor(Math.random() * initial.items.length)].id;
      }
      const page = Math.floor(Math.random() * initial.total) + 1;
      const {data} = await posts(this, {per_page: 1, page, ...filtersFor(this)});
      const found = data.find(p => allowed(this, p) && item(p));
      if (!found) throw Park.error('NOT_FOUND', '没有可用图集');
      return String(found.id);
    },
    async comments(value, req = {}) {
      const raw = idValue(value), id = /^[1-9]\d{0,14}$/.test(raw) ? raw : String((await getPost(this, raw)).id);
      const page = pageNumber(req.page), parent = req.parentId ? numberFilter(req.parentId) : null;
      const response = await this.http.get(SITE.api + '/comments', {params: {
        post: id, page, per_page: 20, ...(parent ? {parent} : {}),
      }});
      if (!response.ok) {
        let code; try { code = response.json().code; } catch (_) {}
        if (response.status === 400 && code === 'rest_comment_invalid_page_number') return {items: [], hasNext: false};
        this.http.ensureOk(response);
      }
      const rows = response.json();
      if (!Array.isArray(rows) || rows.some(c => !c.id || String(c.post) !== id || typeof c.content?.rendered !== 'string'))
        throw Park.error('PARSE', '评论数据无效');
      const items = rows.map(c => ({id: String(c.id), author: {name: String(c.author_name || ''),
        avatar: c.author_avatar_urls?.['96'] || c.author_avatar_urls?.['48'], url: c.author_url || undefined},
        body: Park.comments.html(c.content.rendered, SITE.home), date: c.date_gmt ? c.date_gmt + 'Z' : c.date,
        parentId: c.parent ? String(c.parent) : undefined})).filter(c => c.body.length);
      const totalPages = headersNumber(response, 'x-wp-totalpages'), total = headersNumber(response, 'x-wp-total');
      return {items, hasNext: totalPages !== null && page < totalPages, ...(total !== null ? {total} : {})};
    },
    async detail(id) {
      const post = await getPost(this, id), entry = item(post);
      const groups = ['category', 'post_tag'].map(taxonomy => ({namespace: taxonomy === 'category' ? 'category' : 'tag',
        label: taxonomy === 'category' ? '分类' : '标签', tags: terms(post, taxonomy).map(term => ({name: text(term.name), keyword: '',
          filters: {[taxonomy === 'category' ? 'category' : 'tag']: String(term.id)}}))})).filter(g => g.tags.length);
      return {...entry, url: hostAllowed(post.link) ? post.link : SITE.home, chapters: null, authors: [],
        thumbnails: images(post).map(page => page.url),
        description: text(post.excerpt && post.excerpt.rendered), tags: groups};
    },
    async chapter(id) { return {pages: images(await getPost(this, id))}; },
  });
})();

// 更新订阅维度由本站插件声明，保留原有浏览入口。
Park.enableUpdateSubscriptions(Park.__pending, {"dimensions":[{"key":"search","label":"搜索关键词","hint":"输入作品、作者或话题关键词"},{"key":"filter","label":"标签或作者筛选","hint":"从详情页标签菜单添加"}]});
