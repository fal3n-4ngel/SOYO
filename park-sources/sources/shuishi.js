/* Public catalogue only. Downloads stay on the original site's verification page. */
(function () {
  const BASE = 'https://game.shuangkan.top';
  const fail = () => Park.error('PARSE', '睡时游戏站返回的数据无效');
  const idOf = value => {
    const id = String(value);
    if (!/^[1-9][0-9]{0,14}$/.test(id)) throw Park.error('CONFIG', '资源编号无效');
    return id;
  };
  const pageOf = value => {
    const page = value == null ? 1 : value;
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000) throw Park.error('CONFIG', '分页参数无效');
    return page;
  };
  const text = value => typeof value === 'string' ? value : '';
  function image(value) {
    if (!value) return '';
    if (typeof value !== 'string') throw fail();
    let url; try { url = new URL(value, BASE); } catch (_) { throw fail(); }
    if (url.origin !== BASE || !url.pathname.startsWith('/images/') || url.username || url.password || url.search || url.hash) throw fail();
    return url.href;
  }
  const categories = value => text(value).split('#').map(tag => tag.trim()).filter(Boolean);
  const isGame = game => !categories(game.category).includes('视频');
  function item(game) {
    if (!game || !Number.isSafeInteger(game.id) || game.id < 1 || typeof game.title !== 'string' || !game.title.trim()) throw fail();
    return {id: idOf(game.id), title: game.title, cover: image(game.cover),
      subtitle: [game.version, game.platforms, game.gameSize].filter(value => typeof value === 'string' && value).join(' · '),
      uploaded: text(game.updatedAt) || undefined, tags: categories(game.category),
      mediaKind: 'game', contentDomain: 'game', contentRating: 'unknown', language: 'chinese'};
  }
  const categoryFilter = {key: 'category', label: '标签', type: 'select', default: '', dynamic: true, values: []};
  const words = [
    ['睡时游戏站', '睡時遊戲站', '睡時ゲーム', 'Shuishi 게임', 'Shuishi Games', 'Juegos Shuishi', 'Shuishi Games', 'ألعاب Shuishi'],
    ['游戏资源推荐、更新与搜索；下载需在原站完成验证', '遊戲資源推薦、更新與搜尋；下載需在原站完成驗證', 'ゲームのおすすめ・更新・検索。ダウンロードには元サイトでの認証が必要です', '게임 추천·업데이트·검색. 다운로드는 원본 사이트에서 인증해야 합니다', 'Game recommendations, updates and search; downloads require verification on the original site', 'Recomendaciones, novedades y búsqueda de juegos; las descargas requieren verificación en el sitio original', 'Рекомендации, обновления и поиск игр; скачивание требует проверки на исходном сайте', 'توصيات الألعاب وتحديثاتها والبحث؛ يتطلب التنزيل التحقق في الموقع الأصلي'],
    ['睡时游戏站返回的数据无效', '睡時遊戲站回傳的資料無效', '睡時ゲームの応答が無効です', 'Shuishi 게임 응답이 올바르지 않습니다', 'Invalid response from Shuishi Games', 'Respuesta no válida de Juegos Shuishi', 'Недействительный ответ Shuishi Games', 'استجابة غير صالحة من ألعاب Shuishi'],
    ['站长推荐', '站長推薦', '管理者のおすすめ', '운영자 추천', 'Editor picks', 'Selección del editor', 'Выбор редактора', 'اختيارات المحرر'],
    ['资源更新', '資源更新', 'リソース更新', '자료 업데이트', 'Resource updates', 'Actualizaciones de recursos', 'Обновления ресурсов', 'تحديثات الموارد'],
    ['在原站验证后下载', '在原站驗證後下載', '元サイトで認証してダウンロード', '원본 사이트에서 인증 후 다운로드', 'Verify and download on the original site', 'Verificar y descargar en el sitio original', 'Проверить и скачать на исходном сайте', 'التحقق والتنزيل في الموقع الأصلي'],
    ['本站下载需要数学验证，可能还需要 Turnstile；请在原站自行完成。', '本站下載需要數學驗證，可能還需要 Turnstile；請在原站自行完成。', 'ダウンロードには計算問題や Turnstile が必要な場合があります。元サイトで手動で完了してください。', '다운로드에는 수학 인증과 Turnstile이 필요할 수 있습니다. 원본 사이트에서 직접 완료하세요.', 'Downloads require a math challenge and may require Turnstile. Complete verification yourself on the original site.', 'Las descargas requieren un reto matemático y pueden requerir Turnstile. Completa la verificación en el sitio original.', 'Для скачивания нужна математическая проверка, иногда Turnstile. Пройдите её самостоятельно на исходном сайте.', 'يتطلب التنزيل مسألة حسابية وقد يتطلب Turnstile. أكمل التحقق بنفسك في الموقع الأصلي.'],
    ['资源入口已更新，请刷新资源列表', '資源入口已更新，請重新整理資源清單', 'リソースが更新されました。一覧を再読み込みしてください', '자료가 변경되었습니다. 목록을 새로고침하세요', 'Resource links changed. Refresh the resource list.', 'Los enlaces cambiaron. Actualiza la lista de recursos.', 'Ссылки изменились. Обновите список ресурсов.', 'تغيرت روابط الموارد. حدّث قائمة الموارد.'],
    ['资源编号无效', '資源編號無效', 'リソースIDが無効です', '잘못된 자료 ID입니다', 'Invalid resource ID', 'ID de recurso no válido', 'Неверный ID ресурса', 'معرّف المورد غير صالح'],
    ['该资源不属于游戏资源区', '該資源不屬於遊戲資源區', 'このリソースはゲームではありません', '이 자료는 게임 자료가 아닙니다', 'This resource is not a game', 'Este recurso no es un juego', 'Этот ресурс не является игрой', 'هذا المورد ليس لعبة'],
  ];
  Park.register({
    key: 'shuishi', name: '睡时游戏站', version: '0.0.3', minAppVersion: '0.13.6',
    type: 'game', category: 'game', color: '#527966', language: 'chinese',
    description: '游戏资源推荐、更新与搜索；下载需在原站完成验证',
    homepage: BASE, domains: ['shuangkan.top'],
    imageHeaders: {Referer: BASE + '/'},
    // Same-origin public GETs can use the existing isolated browser fallback
    // for Cloudflare; no age/login automation or CAPTCHA solving is performed.
    network: {mode: 'auto', origin: BASE, vpnHint: true},
    linkPatterns: ['https?://game\\.shuangkan\\.top/game/([1-9][0-9]*)(?:[/?#]|$)'],
    idPattern: '^([1-9][0-9]{0,14})$', idExample: '1',
    i18n: Object.fromEntries(['zh-Hant', 'ja', 'ko', 'en', 'es', 'ru', 'ar'].map((locale, index) =>
      [locale, Object.fromEntries(words.map(row => [row[0], row[index + 1]]))])),
    defaultFeed: 'recommended',
    feeds: [{key: 'recommended', label: '站长推荐'}, {key: 'latest', label: '资源更新', directory: {option: 'category', mode: 'shortcut'}, options: [categoryFilter]}],
    searchFilters: [categoryFilter],
    async categoryData() {
      const data = await this.http.json(BASE + '/api/games', {params: {page: 1, limit: 1}});
      if (!data || !Array.isArray(data.categories) || data.categories.some(tag => typeof tag !== 'string' || !tag)) throw fail();
      return data.categories.filter(tag => tag !== '视频');
    },
    async filterOptions(request) {
      if (request.filter !== 'category') return [];
      return [{value: '', label: '全部'}, ...(await this.categoryData()).map(tag => ({value: tag, label: tag}))];
    },
    async list(page, keyword, category, cursor) {
      page = pageOf(page);
      if (typeof keyword !== 'string' || keyword.length > 120 || typeof category !== 'string' || category.length > 120) throw Park.error('CONFIG', '筛选参数无效');
      // 跳过整页视频，游标保留下一次请求的原站页号。限制单次连续翻页数。
      const start = cursor ? pageOf(Number(cursor)) : page;
      for (let current = start; current < start + 3; current++) {
        const data = await this.http.json(BASE + '/api/games', {params: {page: current, limit: 24, q: keyword, category}});
        if (!data || !Array.isArray(data.games) || data.page !== current || !Number.isSafeInteger(data.pages) || data.pages < 1 ||
            !Number.isSafeInteger(data.total) || data.total < 0 || data.games.length > 24) throw fail();
        const items = data.games.filter(isGame).map(item);
        const hasNext = current < data.pages;
        if (items.length || !hasNext || current === start + 2) {
          return {items, page, hasNext, cursor: hasNext ? String(current + 1) : null};
        }
      }
    },
    async feed(key, {page = 1, cursor, options = {}} = {}) {
      page = pageOf(page);
      if (key === 'recommended') {
        if (page > 1) return {items: [], page, hasNext: false};
        const data = await this.http.json(BASE + '/api/recommendations');
        if (!data || !Array.isArray(data.items) || data.items.length > 10) throw fail();
        // Recommendations contain only summaries. Read their metadata for tags,
        // versions and to exclude explicitly video-tagged archives from games.
        const results = await Promise.allSettled(data.items.map(async row => this.game(item(row).id, true)));
        const games = results.filter(result => result.status === 'fulfilled').map(result => result.value);
        if (!games.length && results.length) throw results[0].reason;
        return {items: games.filter(isGame).map(item), page, hasNext: false};
      }
      if (key !== 'latest') throw Park.error('CONFIG', '未知列表');
      return this.list(page, '', options.category || '', cursor);
    },
    async search({keyword, page = 1, cursor, filters = {}}) {
      return this.list(page, text(keyword).trim(), filters.category || '', cursor);
    },
    async game(value, includeOther = false) {
      const id = idOf(value), game = await this.http.json(BASE + '/api/games/' + id);
      if (!game || String(game.id) !== id || !Array.isArray(game.links) || !Array.isArray(game.screenshots)) throw fail();
      item(game);
      if (!includeOther && !isGame(game)) throw Park.error('NOT_FOUND', '该资源不属于游戏资源区');
      return game;
    },
    async detail(value) {
      const game = await this.game(value);
      return {...item(game), url: BASE + '/game/' + idOf(game.id), description: text(game.description),
        size: text(game.gameSize), authors: [], thumbnails: game.screenshots.map(row => image(row.path)).filter(Boolean),
        tags: [{namespace: 'tags', label: '标签', tags: categories(game.category).map(tag =>
          ({name: tag, keyword: '', filters: {category: tag}}))}]};
    },
    async gameResources(value) {
      const game = await this.game(value);
      return game.links.map(link => {
        if (!Number.isSafeInteger(link.id) || link.id < 1 || !['r2', 'b2', 'external'].includes(link.targetType)) throw fail();
        return {id: idOf(link.id), title: text(link.title), version: text(game.version), size: text(game.gameSize),
          testStatus: 'unknown', notes: '本站下载需要数学验证，可能还需要 Turnstile；请在原站自行完成。',
          channels: [{id: 'website', kind: 'external', label: '在原站验证后下载'}]};
      });
    },
    async resolveGameResource(value, resourceId, channelId) {
      const id = idOf(value), resource = idOf(resourceId);
      if (channelId !== 'website') throw Park.error('CONFIG', '资源编号无效');
      const game = await this.game(id), selected = game.links.find(link => String(link.id) === resource);
      if (!selected) throw Park.error('NOT_FOUND', '资源入口已更新，请刷新资源列表');
      // A stable verification page is an external handoff, never a direct file.
      // No download/challenge/verify POSTs, private storage paths or signatures.
      if (!['r2', 'b2', 'external'].includes(selected.targetType)) throw fail();
      const url = selected.targetType === 'external' ? BASE + '/game/' + id : BASE + '/resource/' + id + '/' + resource;
      return {kind: 'external', url, urls: [url]};
    },
  });
})();
