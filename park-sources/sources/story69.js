/* 69story：只读取同站小说，正文与广告分离。 */
Park.register({
  i18n: {
    "zh-Hant": {"69成人小说网":"69成人小說網","中文短篇小说，支持最新与分类阅读；站点无有效搜索": "中文短篇小說，支援最新與分類閱讀；站點無有效搜尋", "都市生活": "都市生活"},
    "ja": {"69成人小说网":"69成人小説網","中文短篇小说，支持最新与分类阅读；站点无有效搜索": "中国語の短編小説。新着・カテゴリ閲覧に対応。サイト検索は利用できません", "都市生活": "都市生活"},
    "ko": {"69成人小说网":"69story","中文短篇小说，支持最新与分类阅读；站点无有效搜索": "중국어 단편 소설; 최신 및 분류별 읽기 지원; 사이트 검색은 지원하지 않습니다", "都市生活": "도시 생활"},
    "en": {"69成人小说网":"69story","中文短篇小说，支持最新与分类阅读；站点无有效搜索": "Chinese short stories with latest and category browsing; no working site search", "都市生活": "City life"},
    "es": {"69成人小说网":"69story","中文短篇小说，支持最新与分类阅读；站点无有效搜索": "Relatos cortos en chino por novedades y categorías; sin búsqueda funcional", "都市生活": "Vida urbana"},
    "ru": {"69成人小说网":"69story","中文短篇小说，支持最新与分类阅读；站点无有效搜索": "Короткие рассказы на китайском: новинки и категории; поиск на сайте недоступен", "都市生活": "Городская жизнь"},
    "ar": {"69成人小说网":"69story","中文短篇小说，支持最新与分类阅读；站点无有效搜索": "قصص صينية قصيرة حسب الأحدث والفئات؛ لا يتوفر بحث فعال", "都市生活": "الحياة في المدينة"},
  },
  key: 'story69', name: '69成人小说网', version: '0.0.10', minAppVersion: '0.9.2', type: 'novel', category: 'novel',
  language: 'zh-Hant', color: '#D56A74', homepage: 'https://69story.com',
  description: '中文短篇小说，支持最新与分类阅读；站点无有效搜索',
  domains: ['69story.com'], network: {mode: 'native', vpnHint: true},
  defaultFeed: 'latest', feeds: [{key: 'latest', label: '最新'}, {key: 'categories', label: '分类', directory: {option: 'category', mode: 'page'}, options: [{key: 'category', label: '分类', type: 'select', default: '', dynamic: true, values: []}]}],
  linkPatterns: ['69story\\.com/article/(\\d+)-'], idPattern: '^\\d{1,12}$',
  BASE: 'https://69story.com',
  idValue(value) {
    if (!/^\d{1,12}$/.test(String(value))) throw Park.error('NOT_FOUND', '作品编号无效');
    return String(value);
  },
  siteUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    try { const u = new URL(value, this.BASE); return u.origin === this.BASE && !u.username && !u.password && !u.hash ? u : null; }
    catch (_) { return null; }
  },
  async page(url) {
    if (!this.siteUrl(url)) throw Park.error('CONFIG', '站点链接无效');
    const r = this.http.ensureOk(await this.http.get(url));
    if (!this.siteUrl(r.url || url)) throw Park.error('BLOCKED', '站点需要在浏览器中确认后访问');
    return {doc: Park.html.parse(r.body), url: r.url || url};
  },
  cards(doc, rows = 'main tr[id^="post-"]') {
    const items = [], seen = new Set();
    for (const row of doc.querySelectorAll(rows)) {
      const a = row.querySelector('td.entry-content a[rel="bookmark"]'), u = a && this.siteUrl(a.getAttribute('href'));
      const m = u && /^\/article\/(\d{1,12})-[^/]+\.html$/.exec(u.pathname), rawTitle = Park.html.text(a);
      const category = Park.html.text(row.querySelector('.entry-header small a')),
        title = rawTitle.replace(/\s*\/\s*[^/]*成人(?:小說|小说|文學|文学)\s*$/, '').trim();
      if (!m || !title || seen.has(m[1])) continue;
      seen.add(m[1]); items.push({id: m[1], title, subtitle: '', authors: [], category, tags: [], uploaded: '', url: u.href, cover: '', mediaKind: 'novel', language: 'zh-Hant'});
    }
    return items;
  },
  async feed(key, req) {
    if (!this.feeds.some(x => x.key === key)) throw Park.error('CONFIG', '未知列表');
    const page = Math.max(1, Math.floor(Number(req.page) || 1));
    const category = key === 'categories' ? String(req.options?.category || '') : '';
    if (category && !/^(?:wife|school|family|bdsm-abuse|sex-in-the-city)$/.test(category)) throw Park.error('CONFIG', '分类无效');
    const base = category ? '/' + category : '';
    const {doc} = await this.page(this.BASE + base + (page > 1 ? '/page/' + page + '/' : '/'));
    const items = this.cards(doc);
    const nextPath = base + '/page/' + (page + 1) + '/';
    const hasNext = [...doc.querySelectorAll('a[href]')].some(a => this.siteUrl(a.getAttribute('href'))?.pathname.replace(/\/$/, '') === nextPath.replace(/\/$/, ''));
    return {items, page, hasNext};
  },
  async filterOptions(req) {
    if (req.scope !== 'feed' || req.feed !== 'categories' || req.filter !== 'category') return [];
    const {doc} = await this.page(this.BASE), options = [{value: '', label: '全部'}], seen = new Set();
    for (const a of doc.querySelectorAll('a[href]')) {
      const u = this.siteUrl(a.getAttribute('href')), m = u && /^\/(wife|school|family|bdsm-abuse|sex-in-the-city)\/?$/.exec(u.pathname);
      if (!m || seen.has(m[1])) continue;
      seen.add(m[1]); options.push({value: m[1], label: Park.html.text(a)});
    }
    if (!seen.size) throw Park.error('PARSE', '未找到分类');
    return options;
  },
  async detail(value) {
    const id = this.idValue(value), {doc, url} = await this.page(this.BASE + '/?p=' + id);
    const article = doc.querySelector('article#post-' + id), title = Park.html.text(article?.querySelector('h1'));
    if (!article || !title) throw Park.error('NOT_FOUND', '小说不存在');
    const tags = [...article.querySelectorAll('a[rel="tag"]')].map(a => ({name: Park.html.text(a)})).filter(x => x.name);
    return {id, title, url, cover: '', mediaKind: 'novel', language: 'zh-Hant', chapters: null, authors: [], tags,
      related: this.cards(doc, '#related-entries tr[id^="post-"]').filter(x => x.id !== id)};
  },
  paragraphs(doc, id) {
    const body = doc.querySelector('article#post-' + this.idValue(id) + ' > div.entry-content');
    if (!body) throw Park.error('PARSE', '小说正文为空或受限');
    for (const ad of body.querySelectorAll('script,style,iframe,ins,div')) ad.remove();
    const paragraphs = Park.html.paragraphs(body);
    if (!paragraphs.length) throw Park.error('PARSE', '小说正文为空或受限');
    return paragraphs;
  },
  async textChapter(value, chapterId) {
    const id = this.idValue(value);
    if (chapterId && chapterId !== '_' && chapterId !== id) throw Park.error('NOT_FOUND', '章节编号无效');
    const {doc} = await this.page(this.BASE + '/?p=' + id);
    return {paragraphs: this.paragraphs(doc, id)};
  },
});
