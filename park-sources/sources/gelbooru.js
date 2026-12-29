/* Gelbooru：HTML 列表与详情，原图取详情页 Original image 链接。 */
Park.register({
  i18n: {
    "zh-Hant": {"成人美图画廊，支持评分排序、搜索与原图": "成人美圖畫廊，支援評分排序、搜尋與原圖"}, ja: {"成人美图画廊，支持评分排序、搜索与原图": "成人イラストギャラリー。評価順・検索・原寸画像に対応"}, ko: {"成人美图画廊，支持评分排序、搜索与原图": "성인 이미지 갤러리, 점수순 정렬·검색·원본 이미지 지원"}, en: {"成人美图画廊，支持评分排序、搜索与原图": "Adult image gallery with score sorting, search and originals"}, es: {"成人美图画廊，支持评分排序、搜索与原图": "Galería de imágenes para adultos con puntuación, búsqueda y originales"}, ru: {"成人美图画廊，支持评分排序、搜索与原图": "Галерея изображений для взрослых с рейтингом, поиском и оригиналами"}, ar: {"成人美图画廊，支持评分排序、搜索与原图": "معرض صور للبالغين مع الترتيب والبحث والصور الأصلية"},
  },
  key: 'gelbooru', name: 'Gelbooru', version: '0.0.13', minAppVersion: '0.10.5', type: 'comic', category: 'illustration', language: 'en', color: '#657b83',
  homepage: 'https://gelbooru.com/', description: '成人美图画廊，支持评分排序、搜索与原图', domains: ['gelbooru.com'], network: {mode: 'native', vpnHint: true},
  imageHeaders: {Referer: 'https://gelbooru.com/'},
  idPattern: '^\\d{1,12}$', defaultFeed: 'popular', feeds: [{key: 'popular', label: '热门', commonFilters: {score: {range: true}}, options: [
    {key: 'rating', label: '站点分级', default: '', values: [{value: '', label: '全部'}, {value: 'general', label: 'General'}, {value: 'sensitive', label: 'Sensitive'}, {value: 'questionable', label: 'Questionable'}, {value: 'explicit', label: 'Explicit'}]},
    {key: 'sort', label: '排序', default: 'score', values: [{value: 'score', label: '评分'}, {value: 'date', label: '最新'}]},
  ]}],
  searchCommonFilters: {score: {range: true}},
  searchFilters: [
    {key: 'rating', label: '站点分级', default: '', values: [{value: '', label: '全部'}, {value: 'general', label: 'General'}, {value: 'sensitive', label: 'Sensitive'}, {value: 'questionable', label: 'Questionable'}, {value: 'explicit', label: 'Explicit'}]},
    {key: 'sort', label: '排序', default: '', values: [{value: '', label: '默认'}, {value: 'score', label: '评分'}, {value: 'date', label: '最新'}]},
  ], PAGE_SIZE: 42,
  async searchSuggestions(keyword) {
    const match = /^(.*\s)?(-?)([^\s:]+)$/.exec(String(keyword || ''));
    if (!match) return [];
    const rows = await this.http.json('https://gelbooru.com/index.php', {params: {page: 'autocomplete2', term: match[3], type: 'tag_query', limit: 10}});
    if (!Array.isArray(rows)) throw Park.error('PARSE', '媒体数据无效');
    return rows.filter(row => typeof row.value === 'string').slice(0, 10).map(row => ({
      keyword: (match[1] || '') + match[2] + row.value, label: String(row.label || row.value), subtitle: '',
    }));
  },
  validId(v) { const id = String(v || ''); if (!/^\d{1,12}$/.test(id)) throw Park.error('NOT_FOUND', '图片编号无效'); return id; },
  siteUrl(v) { if (typeof v !== 'string' || !v.trim()) return null; try { const u = new URL(String(v), 'https://gelbooru.com/'); return u.protocol === 'https:' && (u.hostname === 'gelbooru.com' || u.hostname.endsWith('.gelbooru.com')) ? u : null; } catch (_) { return null; } },
  async page(req = {}, keyword) {
    const page = Math.max(1, Math.floor(Number(req.page) || 1)), pid = (page - 1) * this.PAGE_SIZE;
    const options = keyword === undefined ? req.options : req.filters;
    const rating = String(options?.rating || ''), sort = String(options?.sort ?? (keyword === undefined ? 'score' : ''));
    if (!['', 'general', 'sensitive', 'questionable', 'explicit'].includes(rating) || !['', 'score', 'date'].includes(sort)) throw Park.error('CONFIG', '筛选参数无效');
    let words = String(keyword || '').trim().split(/\s+/).filter(Boolean);
    if (rating) words = words.filter(w => !/^-?rating:/i.test(w)); if (sort) words = words.filter(w => !/^-?sort:/i.test(w));
    if (rating) words.push('rating:' + rating); if (sort) words.push(sort === 'score' ? 'sort:score:desc' : 'sort:id:desc');
    const score = req.common?.score;
    if (score && (score.min !== undefined || score.max !== undefined)) {
      words = words.filter(word => !/^-?score:/i.test(word));
      if (score.min !== undefined) words.push('score:>=' + score.min);
      if (score.max !== undefined) words.push('score:<=' + score.max);
    }
    const u = 'https://gelbooru.com/index.php?page=post&s=list&tags=' + encodeURIComponent(words.join(' ')) + '&pid=' + pid, r = this.http.ensureOk(await this.http.get(u));
    return {doc: Park.html.parse(r.body), url: u, page};
  },
  cards(doc) { const out = [], seen = new Set(); for (const a of doc.querySelectorAll('a[href*="page=post"][href*="s=view"][href*="id="]')) { const u = this.siteUrl(a.getAttribute('href')), id = u && u.searchParams.get('id'), img = a.querySelector('img'); if (!id || !img || seen.has(id)) continue; const src = img.getAttribute('src') || img.getAttribute('data-src') || '', cover = this.siteUrl(src); if (!cover) continue; seen.add(id); out.push({id, title: img.getAttribute('alt') || 'Gelbooru #' + id, cover: cover.href, coverAspect: Number(img.getAttribute('width')) && Number(img.getAttribute('height')) ? Number(img.getAttribute('width')) / Number(img.getAttribute('height')) : 1, url: 'https://gelbooru.com/index.php?page=post&s=view&id=' + id}); } return out; },
  more(doc, page, count) {
    const pager = doc.querySelector('#paginator');
    if (!pager) return count >= this.PAGE_SIZE;
    return [...pager.querySelectorAll('a[href]')].some(a => {
      const u = this.siteUrl(a.getAttribute('href'));
      return u?.searchParams.get('page') === 'post' && u.searchParams.get('s') === 'list' &&
        Number(u.searchParams.get('pid')) === page * this.PAGE_SIZE;
    });
  },
  async feed(key, req) {
    if (key !== 'popular') throw Park.error('CONFIG', '未知列表');
    const {doc, page} = await this.page(req), items = this.cards(doc);
    const hasNext = this.more(doc, page, items.length);
    return {items, page, hasNext, ...(hasNext ? {cursor: String(page + 1)} : {})};
  },
  async search(req = {}) {
    const text = String(req.keyword || '').trim();
    const phrase = /^[a-z0-9][a-z0-9-]*(?:\s+[a-z0-9][a-z0-9-]*)+$/i.test(text) &&
      !/\b(?:or|and|not)\b/i.test(text) ? text.replace(/\s+/g, '_') : '';
    let joined = !!phrase && Number(req.page) > 1 && req.cursor === 'joined:' + Number(req.page);
    const load = async keyword => {
      const {doc, page} = await this.page(req, keyword);
      const items = this.cards(doc);
      if (!items.length && !/Nobody here|No (?:posts|results) found/i.test(Park.html.text(doc.querySelector('body')))) {
        throw Park.error('PARSE', '媒体数据无效');
      }
      return {items, page, hasNext: this.more(doc, page, items.length)};
    };
    let result = await load(joined ? phrase : text);
    if (phrase && result.page === 1 && !result.items.length) {
      result = await load(phrase);
      joined = true;
    }
    if (joined && result.hasNext) result.cursor = 'joined:' + (result.page + 1);
    return result;
  },
  async detail(value) { const id = this.validId(value), u = 'https://gelbooru.com/index.php?page=post&s=view&id=' + id, r = this.http.ensureOk(await this.http.get(u)); const doc = Park.html.parse(r.body), image = doc.querySelector('#image'); let original = ''; for (const a of doc.querySelectorAll('a[href]')) if (/original image/i.test(Park.html.text(a))) { original = a.getAttribute('href'); break; } const pageTitle = Park.html.text(doc.querySelector('title')) || ''; const title = (pageTitle.split(' - Image View')[0].trim() || Park.html.text(image) || 'Gelbooru #' + id); const cover = this.siteUrl(original) || this.siteUrl(image?.getAttribute('src')) || this.siteUrl(image?.getAttribute('data-src')); if (!cover) throw Park.error('NOT_FOUND', '图片不存在'); const rating = Park.html.text(doc.querySelector('#tag-sidebar, .tag-list')) || ''; return {id, title, cover: cover.href, url: u, pages: 1, description: rating, tags: [], chapters: [{id: '_', title: '原图', count: 1}]}; },
  async comments(value, req = {}) {
    const id = this.validId(value), url = 'https://gelbooru.com/index.php?page=post&s=view&id=' + id;
    if (req.parentId || Number(req.page) > 1) return {items: [], hasNext: false};
    const doc = Park.html.parse(await this.http.text(url));
    if (!doc.querySelector('#image')) throw Park.error('PARSE', '评论数据无效');
    const items = [...doc.querySelectorAll('.commentBody')].map(row => {
      const score = row.querySelector('[id^="sc"]'), cid = score?.getAttribute('id')?.match(/^sc(\d+)$/)?.[1],
        author = row.querySelector('a[href]'), content = row.cloneNode(true);
      if (!cid) throw Park.error('PARSE', '评论数据无效');
      for (const info of content.querySelectorAll('.info')) info.parentElement?.remove();
      // The first author link and timestamp precede two BRs; the trailing span contains voting controls.
      const body = content.innerHTML.replace(/^[\s\S]*?<br\s*\/?\s*>\s*<br\s*\/?\s*>/i, '');
      return {id: cid, author: {name: Park.html.text(author), url: Park.comments.url(author?.getAttribute('href'), url) || undefined,
        avatar: Park.comments.url(row.parentElement?.querySelector('.commentAvatar img')?.getAttribute('src'), url) || undefined},
        body: Park.comments.html(body, url), likes: Number(Park.html.text(score)) || 0};
    }).filter(c => c.body.length);
    return {items, hasNext: false};
  },
  async chapter(value) { const d = await this.detail(value); return {pages: [{url: d.cover, width: undefined, height: undefined}]}; },
});
