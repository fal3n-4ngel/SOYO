(function () {
'use strict';
const baiduUrl = (value, base = 'https://graph.baidu.com/') => {
  if (typeof value !== 'string' || !/^(https?:)?\/\//i.test(value)) return '';
  try { const url = new URL(value, base); return !url.username && !url.password && /^https?:\/\//i.test(url.href) ? url.href : ''; } catch (_) { return ''; }
};
const serviceUrl = value => { const url = baiduUrl(value); return /^https:\/\/graph\.baidu\.com\//.test(url) ? url : ''; };
const thumbnailUrl = value => {
  const url = baiduUrl(value, 'https://www.baidu.com/');
  // 百度图片 CDN 的接口仍返回 HTTP；使用其 HTTPS 地址，避免明文链路被拦截。
  return /^http:\/\/(?:[^/]+\.)?baidu\.com\//i.test(url) ? url.replace(/^http:/i, 'https:') : url;
};
const baiduCards = (doc) => {
  for (const script of doc.querySelectorAll('script')) {
    const text = script.textContent || '';
    if (!text.includes('window.cardData')) continue;
    const assignment = /window\.cardData\s*=\s*/.exec(text);
    if (!assignment || text[assignment.index + assignment[0].length] !== '[') throw Park.error('PARSE', '反搜服务返回无效数据');
    const start = assignment.index + assignment[0].length;
    let depth = 0, quoted = false, escaped = false;
    for (let i = start; i < text.length; i++) {
      const char = text[i];
      if (quoted) { if (escaped) escaped = false; else if (char === '\\') escaped = true; else if (char === '"') quoted = false; continue; }
      if (char === '"') quoted = true;
      else if (char === '[') depth++;
      else if (char === ']' && --depth === 0) {
        try { return JSON.parse(text.slice(start, i + 1)); } catch (_) { break; }
      }
    }
    throw Park.error('PARSE', '反搜服务返回无效数据');
  }
  return null;
};

Park.register({
  i18n: {
    "zh-Hant": {
      "百度识图要求完成验证码，请稍后在百度原站验证后重试": "百度識圖要求完成驗證碼，請稍後在百度原站驗證後重試","百度":"百度",
      "通用图片反搜；结果覆盖取决于百度识图索引": "通用圖片反搜；結果涵蓋範圍取決於百度識圖索引",
      "百度识图拒绝了图片上传，请稍后重试或更换图片": "百度識圖拒絕了圖片上傳，請稍後重試或更換圖片"
    },
    "ja": {
      "百度识图要求完成验证码，请稍后在百度原站验证后重试": "Baidu画像検索で確認が必要です。Baidu公式サイトで確認してから再試行してください","百度":"Baidu",
      "通用图片反搜；结果覆盖取决于百度识图索引": "画像の逆検索。検索範囲は Baidu のインデックスに依存",
      "百度识图拒绝了图片上传，请稍后重试或更换图片": "Baidu が画像のアップロードを拒否しました。後で再試行するか別の画像をお試しください"
    },
    "ko": {
      "百度识图要求完成验证码，请稍后在百度原站验证后重试": "Baidu 이미지 검색에서 인증이 필요합니다. Baidu 원본 사이트에서 인증한 후 다시 시도하세요","百度":"바이두",
      "通用图片反搜；结果覆盖取决于百度识图索引": "일반 이미지 역검색, 검색 범위는 Baidu 색인에 따라 달라짐",
      "百度识图拒绝了图片上传，请稍后重试或更换图片": "Baidu에서 이미지 업로드를 거부했습니다. 나중에 다시 시도하거나 다른 이미지를 사용하세요"
    },
    "en": {
      "百度识图要求完成验证码，请稍后在百度原站验证后重试": "Baidu image search requires a verification step. Complete it on the Baidu site and try again later","百度":"Baidu",
      "通用图片反搜；结果覆盖取决于百度识图索引": "General reverse image search; coverage depends on the Baidu index",
      "百度识图拒绝了图片上传，请稍后重试或更换图片": "Baidu rejected the image upload. Try again later or choose another image"
    },
    "es": {
      "百度识图要求完成验证码，请稍后在百度原站验证后重试": "Baidu requiere una verificación. Complétala en el sitio de Baidu y vuelve a intentarlo más tarde","百度":"Baidu",
      "通用图片反搜；结果覆盖取决于百度识图索引": "Búsqueda inversa general; la cobertura depende del índice de Baidu",
      "百度识图拒绝了图片上传，请稍后重试或更换图片": "Baidu rechazó la imagen. Inténtalo más tarde o elige otra imagen"
    },
    "ru": {
      "百度识图要求完成验证码，请稍后在百度原站验证后重试": "Для поиска изображений Baidu требуется проверка. Пройдите её на сайте Baidu и повторите попытку позже","百度":"Baidu",
      "通用图片反搜；结果覆盖取决于百度识图索引": "Обратный поиск изображений; охват зависит от индекса Baidu",
      "百度识图拒绝了图片上传，请稍后重试或更换图片": "Baidu отклонил загрузку. Повторите позже или выберите другое изображение"
    },
    "ar": {
      "百度识图要求完成验证码，请稍后在百度原站验证后重试": "يتطلب بحث الصور في Baidu إجراء تحقق. أكمله على موقع Baidu ثم أعد المحاولة لاحقًا","百度":"بايدو",
      "通用图片反搜；结果覆盖取决于百度识图索引": "بحث عكسي عام؛ تعتمد التغطية على فهرس Baidu",
      "百度识图拒绝了图片上传，请稍后重试或更换图片": "رفض Baidu رفع الصورة. أعد المحاولة لاحقًا أو اختر صورة أخرى"
    }
  },
  key: 'baidu', name: '百度', version: '0.0.9', minAppVersion: '0.9.2', apiVersion: 2,
  type: 'comic', category: 'other', reverseSearchCategory: 'general',
  homepage: 'https://graph.baidu.com/',
  description: '通用图片反搜；结果覆盖取决于百度识图索引',
  domains: ['baidu.com'],
  parseResults(data) {
    if (!Array.isArray(data)) throw Park.error('PARSE', '反搜服务返回无效数据');
    if (data.some(card => card?.cardName === 'noresult')) return [];
    const cards = [];
    for (const card of data) {
      if (!card || typeof card !== 'object') continue;
      if (!['same','simipic'].includes(card.cardName)) continue;
      const list = card?.tplData?.list;
      if (!Array.isArray(list)) throw Park.error('PARSE', '反搜服务返回无效数据');
      cards.push(...list);
    }
    if (cards.length > 1000) throw Park.error('PARSE', '反搜服务返回无效数据');
    return cards.map(item => {
      if (!item || typeof item !== 'object') throw Park.error('PARSE', '反搜服务返回无效数据');
      if (item.title != null && typeof item.title !== 'string' && !(Array.isArray(item.title) && item.title.every(value => typeof value === 'string'))) throw Park.error('PARSE', '反搜服务返回无效数据');
      const url = baiduUrl(item.url || item.fromUrl, 'https://www.baidu.com/');
      // 当前相似图接口不再返回网页标题，直接显示真实出处 URL，不推断作品名。
      const title = Park.html.strip(Array.isArray(item.title) ? String(item.title[0] || '') : String(item.title || '')) || url;
      if (!url) throw Park.error('PARSE', '反搜服务返回无效数据');
      const thumbnail = thumbnailUrl(item.image_src) || thumbnailUrl(item.thumbUrl);
      return { title, url, images: thumbnail ? [{ url: thumbnail }] : [], details: { title: item.title, url, image: thumbnail, source: String(item.site_name || item.from || '') } };
    });
  },
  async reverseSearch(image) {
    const upload = await this.http.post('https://graph.baidu.com/upload', {
      headers: {'Acs-Token':'', Referer:'https://graph.baidu.com/', Origin:'https://graph.baidu.com'},
      multipart: { fields: { from: 'pc' }, file: { name: 'image', filename: 'image.png', mimeType: image.mimeType, base64: image.base64 } },
      timeout: 80000,
    });
    this.http.ensureOk(upload);
    let payload;
    try { payload = upload.json(); } catch (_) { throw Park.error('PARSE', '反搜服务返回无效数据'); }
    if (payload?.status === 1 && payload?.msg === 'Reject') throw Park.error('BLOCKED', '百度识图拒绝了图片上传，请稍后重试或更换图片');
    if (payload?.status !== 0) throw Park.error('PARSE', '反搜服务返回无效数据');
    const resultUrl = serviceUrl(payload?.data?.url);
    if (!resultUrl) throw Park.error('PARSE', '反搜服务返回无效数据');
    if (new URL(resultUrl).pathname === '/errpage') throw Park.error('BLOCKED', '百度识图拒绝了图片上传，请稍后重试或更换图片');
    const result = await this.http.get(resultUrl, { timeout: 80000 });
    this.http.ensureOk(result);
    const cards = baiduCards(Park.html.parse(result.body));
    if (cards === null) throw Park.error('PARSE', '反搜服务返回无效数据');
    if (cards.some(card => card?.cardName === 'captcha')) throw Park.error('BLOCKED', '百度识图要求完成验证码，请稍后在百度原站验证后重试');
    if (cards.some(card => card?.cardName === 'noresult')) return [];
    const similar = cards.find(card => card?.cardName === 'simipic')?.tplData?.firstUrl;
    if (similar) {
      const nextUrl = serviceUrl(similar);
      if (!nextUrl) throw Park.error('PARSE', '反搜服务返回无效数据');
      const next = await this.http.get(nextUrl, { timeout: 80000 });
      this.http.ensureOk(next);
      const more = next.json();
      if (!Array.isArray(more?.data?.list)) throw Park.error('PARSE', '反搜服务返回无效数据');
      return this.parseResults([{ cardName: 'same', tplData: { list: cards.find(card => card?.cardName === 'same')?.tplData?.list || [] } }, {cardName:'simipic',tplData:{list:more.data.list}}]);
    }
    if (!cards.some(card => ['same','simipic','noresult'].includes(card?.cardName))) throw Park.error('PARSE', '反搜服务返回无效数据');
    return this.parseResults(cards);
  },
});
})();
