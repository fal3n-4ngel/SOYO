/*
 * JMComic (禁漫天堂) — mobile app API.
 * - API domains rotate often: the current list is fetched from the official domain server (AES-ECB
 *   encrypted), with built-in fallbacks; failed requests automatically move on to the next domain.
 * - Each request carries token = md5(ts + secret) and tokenparam = "ts,version"; the `data` field of the
 *   response is AES-ECB encrypted with md5(ts + data secret).
 * - Images are scrambled into horizontal strips (count derived from md5(photoId + filename)); the host
 *   reassembles them natively using the `transform` descriptor returned with each page.
 */
const jmThemes = {
  hot: ['乳汁', '王者荣耀', '丰满', '兄妹', 'Gyou', '活火山', '真。网友大推', '韩漫天花板', '珠希副社', '韶多小可爱'],
  theme: ['无修正', '剧情向', '青年漫', '校服', '纯爱', '人妻', '教师', '百合', 'Yaoi', '性转', 'NTR', '女装', '痴女', '全彩', '女性向', '完结', '禁漫汉化组'],
  role: ['御姐', '熟女', '巨乳', '贫乳', '女性支配', '教师', '女仆', '护士', '泳装', '眼镜', '连裤袜', '其他制服', '兔女郎'],
  play: ['群交', '足交', '束缚', '肛交', '阿黑颜', '药物', '扶他', '调教', '野外露出', '催眠', '自慰', '触手', '兽交', '亚人', '怪物女孩', '皮物', 'ryona', '骑大车'],
  other: ['CG', '重口', '猎奇', '非H', '血腥暴力', '站长推荐'],
};

Park.register({
  i18n: {
    "zh-Hant": {"自动续登录（在本机保存账号和密码）": "自動重新登入（在本機儲存帳號和密碼）", "开启后请重新登录一次。退出登录会清除保存的凭据。": "開啟後請重新登入一次。登出時會清除已儲存的憑證。", "登录后可使用原站收藏。如需自动续登录，请先在站点设置中开启，再登录。": "登入後可使用原站收藏。如需自動重新登入，請先在站點設定中開啟，再登入。", "所选 API 线路不可用，请重新选择线路": "所選 API 線路無法使用，請重新選擇線路", "API 线路": "API 線路", "JM{value0} 不存在": "JM{value0} 不存在", "中文本子与韩漫资源丰富，支持连载分话、自动切换线路与图片还原": "中文字子與韓漫資源豐富，支援連載分話、自動切換線路與圖片還原", "作品": "作品", "分流 4": "分流 4", "单本": "單本", "可搜索作品名、作者、标签；直接输入车号（如 350234）可跳转作品。在「标签」范围输入 +全彩 +眼鏡 可同时匹配两项。": "可搜尋作品名、作者、標籤；直接輸入車號（如 350234）可跳轉作品。在「標籤」範圍輸入 +全彩 +眼鏡 可同時比對兩項。", "图片分流": "圖片分流", "所有禁漫线路均不可用": "所有禁漫線路均不可用", "搜索范围": "搜尋範圍", "最多喜欢": "最多喜歡", "最多图片": "最多圖片", "没有可随机的作品": "沒有可隨機的作品", "登场人物": "登場人物", "禁漫天堂": "禁漫天堂", "禁漫汉化组": "禁漫漢化組", "禁漫漢化組": "禁漫漢化組", "禁漫线路 {value0} 异常（HTTP {value1}）": "禁漫線路 {value0} 異常（HTTP {value1}）", "禁漫：{value0}": "禁漫：{value0}", "章节没有图片": "章節沒有圖片", "线路 1": "線路 1", "线路 2": "線路 2", "线路 3": "線路 3", "线路 4": "線路 4", "美漫": "美漫", "自动模式会在请求失败时依次尝试其他线路": "自動模式會在請求失敗時依次嘗試其他線路", "类别": "類別", "热门关键词（全部字段）": "熱門關鍵字（全部欄位）", "主题A漫": "主題A漫", "角色 / 扮演": "角色 / 扮演", "特殊PLAY": "特殊玩法", "最新A漫": "最新A漫", "角色扮演": "角色扮演", "禁漫书库": "禁漫書庫", "无法确认移动结果，请检查原站收藏夹": "無法確認移動結果，請檢查原站收藏夾"},
    "ja": {"自动续登录（在本机保存账号和密码）": "自動再ログイン（ユーザー名とパスワードをこの端末に保存）", "开启后请重新登录一次。退出登录会清除保存的凭据。": "有効にしてから再度ログインしてください。ログアウト時に保存した認証情報が削除されます。", "登录后可使用原站收藏。如需自动续登录，请先在站点设置中开启，再登录。": "ログインするとサイトのお気に入りを利用できます。自動再ログインを使うには、ログイン前にサイト設定で有効にしてください。", "所选 API 线路不可用，请重新选择线路": "選択した API 回線は利用できません。別の回線を選択してください。", "API 线路": "APIライン", "JM{value0} 不存在": "JM{value0}は存在しません", "中文本子与韩漫资源丰富，支持连载分话、自动切换线路与图片还原": "中国語の字幕と韓国語の漫画はリソースが豊富で、シリアル化、自動行切り替え、画像復元をサポートしています。", "作品": "作品", "分流 4": "サーバー 4", "单本": "単一コピー", "可搜索作品名、作者、标签；直接输入车号（如 350234）可跳转作品。在「标签」范围输入 +全彩 +眼鏡 可同时匹配两项。": "作品名・作者・タグで検索できます。作品 ID（例：350234）を入力すると直接開けます。タグ範囲で +全彩 +眼鏡 と入力すると両方に一致します。", "图片分流": "画像サーバー", "所有禁漫线路均不可用": "禁止されている漫画のセリフはすべて利用できません", "搜索范围": "検索範囲", "最多喜欢": "ほとんどの場合と同様に、", "最多图片": "ほとんどの写真", "没有可随机的作品": "ランダムな仕事は存在しない", "登场人物": "キャラクター", "禁漫天堂": "JMComic", "禁漫汉化组": "禁断の漫画中国語グループ", "禁漫漢化組": "禁断の漫画中国語グループ", "禁漫线路 {value0} 异常（HTTP {value1}）": "禁止された漫画行 {value0} 例外 (HTTP {value1})", "禁漫：{value0}": "禁断の漫画：{value0}", "章节没有图片": "章には絵がありません", "线路 1": "1行目", "线路 2": "2行目", "线路 3": "3行目", "线路 4": "4行目", "美漫": "アメリカンコミックス", "自动模式会在请求失败时依次尝试其他线路": "自動モードでは、リクエストが失敗した場合に他の行を順番に試行します。", "类别": "カテゴリ", "热门关键词（全部字段）": "人気キーワード（全項目）", "主题A漫": "漫画のテーマ", "角色 / 扮演": "キャラクター・役柄", "特殊PLAY": "特殊なテーマ", "最新A漫": "新着漫画", "角色扮演": "コスプレ", "禁漫书库": "JMライブラリ", "无法确认移动结果，请检查原站收藏夹": "移動を確認できません。元サイトのお気に入りフォルダをご確認ください"},
    "ko": {"自动续登录（在本机保存账号和密码）": "자동 재로그인(이 기기에 아이디와 비밀번호 저장)", "开启后请重新登录一次。退出登录会清除保存的凭据。": "옵션을 켠 후 다시 로그인하세요. 로그아웃하면 저장된 로그인 정보가 삭제됩니다.", "登录后可使用原站收藏。如需自动续登录，请先在站点设置中开启，再登录。": "로그인하면 사이트 즐겨찾기를 사용할 수 있습니다. 자동 재로그인을 사용하려면 로그인 전에 사이트 설정에서 켜세요.", "所选 API 线路不可用，请重新选择线路": "선택한 API 경로를 사용할 수 없습니다. 다른 경로를 선택하세요.", "API 线路": "API 라인", "JM{value0} 不存在": "JM{value0}가 존재하지 않습니다.", "中文本子与韩漫资源丰富，支持连载分话、自动切换线路与图片还原": "중국어 자막과 한국 만화의 풍부한 자원, 연재 및 분할 지원, 자동 줄바꿈 및 그림 복원 지원", "作品": "일하다", "分流 4": "서버 4", "单本": "단일 사본", "可搜索作品名、作者、标签；直接输入车号（如 350234）可跳转作品。在「标签」范围输入 +全彩 +眼鏡 可同时匹配两项。": "제목, 작가, 태그로 검색할 수 있습니다. 작품 ID(예: 350234)를 입력하면 바로 열립니다. 태그 범위에서 +全彩 +眼鏡을 입력하면 두 태그를 모두 검색합니다.", "图片分流": "이미지 서버", "所有禁漫线路均不可用": "금지된 만화 대사는 모두 사용할 수 없습니다.", "搜索范围": "검색범위", "最多喜欢": "가장 좋아하는 것", "最多图片": "대부분의 사진", "没有可随机的作品": "임의의 작품이 없습니다", "登场人物": "캐릭터", "禁漫天堂": "JMComic", "禁漫汉化组": "금지된 만화 중국어 그룹", "禁漫漢化組": "금단의 만화 중국어판 그룹", "禁漫线路 {value0} 异常（HTTP {value1}）": "금지된 만화 줄 {value0} 예외(HTTP {value1})", "禁漫：{value0}": "금지된 만화: {value0}", "章节没有图片": "챕터에 사진이 없습니다", "线路 1": "1호선", "线路 2": "2호선", "线路 3": "3호선", "线路 4": "4호선", "美漫": "미국 만화", "自动模式会在请求失败时依次尝试其他线路": "요청이 실패하면 자동 모드는 순차적으로 다른 라인을 시도합니다.", "类别": "카테고리", "热门关键词（全部字段）": "인기 키워드(모든 필드)", "主题A漫": "만화 주제", "角色 / 扮演": "캐릭터와 역할", "特殊PLAY": "특수 테마", "最新A漫": "최신 만화", "角色扮演": "코스프레", "禁漫书库": "JM 서재", "无法确认移动结果，请检查原站收藏夹": "이동 결과를 확인할 수 없습니다. 원본 사이트의 즐겨찾기 폴더를 확인하세요"},
    "en": {"自动续登录（在本机保存账号和密码）": "Sign back in automatically (save username and password on this device)", "开启后请重新登录一次。退出登录会清除保存的凭据。": "Sign in again after enabling this option. Signing out clears saved credentials.", "登录后可使用原站收藏。如需自动续登录，请先在站点设置中开启，再登录。": "Sign in to use site favorites. To sign back in automatically, enable the option in site settings before signing in.", "所选 API 线路不可用，请重新选择线路": "The selected API route is unavailable. Select a different route.", "API 线路": "API line", "JM{value0} 不存在": "JM{value0} does not exist", "中文本子与韩漫资源丰富，支持连载分话、自动切换线路与图片还原": "Chinese subtitles and Korean comics are rich in resources, supporting serialization, automatic line switching and picture restoration.", "作品": "Works", "分流 4": "Server 4", "单本": "Single copy", "可搜索作品名、作者、标签；直接输入车号（如 350234）可跳转作品。在「标签」范围输入 +全彩 +眼鏡 可同时匹配两项。": "Search by title, author or tag; enter a work ID (e.g. 350234) to open it directly. In the tag scope, enter +全彩 +眼鏡 to match both tags.", "图片分流": "Image server", "所有禁漫线路均不可用": "All prohibited comic lines are unavailable", "搜索范围": "Search scope", "最多喜欢": "Like most", "最多图片": "Most pictures", "没有可随机的作品": "There is no random work", "登场人物": "Characters on the stage", "禁漫天堂": "JMComic", "禁漫汉化组": "Forbidden comic Chinese group", "禁漫漢化組": "Forbidden comic Chinese group", "禁漫线路 {value0} 异常（HTTP {value1}）": "Forbidden comic line {value0} exception (HTTP {value1})", "禁漫：{value0}": "Forbidden comics: {value0}", "章节没有图片": "Chapter has no picture", "线路 1": "Line 1", "线路 2": "Line 2", "线路 3": "Line 3", "线路 4": "Line 4", "美漫": "American comics", "自动模式会在请求失败时依次尝试其他线路": "Automatic mode will try other lines in sequence when the request fails.", "类别": "Categories", "热门关键词（全部字段）": "Popular keywords (all fields)", "主题A漫": "Comic themes", "角色 / 扮演": "Characters and roles", "特殊PLAY": "Special themes", "最新A漫": "Latest comics", "角色扮演": "Cosplay", "禁漫书库": "JM library", "无法确认移动结果，请检查原站收藏夹": "Could not confirm the move. Check the folder on the site."},
    "es": {"自动续登录（在本机保存账号和密码）": "Volver a iniciar sesión automáticamente (guardar usuario y contraseña en este dispositivo)", "开启后请重新登录一次。退出登录会清除保存的凭据。": "Vuelve a iniciar sesión tras activar esta opción. Al cerrar sesión se borran las credenciales guardadas.", "登录后可使用原站收藏。如需自动续登录，请先在站点设置中开启，再登录。": "Inicia sesión para usar los favoritos del sitio. Si quieres que la sesión se renueve automáticamente, activa la opción en los ajustes del sitio antes de iniciar sesión.", "所选 API 线路不可用，请重新选择线路": "La ruta API seleccionada no está disponible. Elige otra ruta.", "API 线路": "Línea API", "JM{value0} 不存在": "JM{value0} no existe", "中文本子与韩漫资源丰富，支持连载分话、自动切换线路与图片还原": "Amplios recursos de subtítulos chinos y cómics coreanos, que admiten serialización y división, cambio automático de líneas y restauración de imágenes.", "作品": "Obras", "分流 4": "Servidor 4", "单本": "Copia única", "可搜索作品名、作者、标签；直接输入车号（如 350234）可跳转作品。在「标签」范围输入 +全彩 +眼鏡 可同时匹配两项。": "Busca por título, autor o etiqueta; introduce el ID de una obra (p. ej., 350234) para abrirla directamente. En el ámbito de etiquetas, +全彩 +眼鏡 exige ambas.", "图片分流": "Servidor de imágenes", "所有禁漫线路均不可用": "Todas las líneas cómicas prohibidas no están disponibles", "搜索范围": "Alcance de la búsqueda", "最多喜欢": "Como la mayoría", "最多图片": "La mayoría de las imágenes", "没有可随机的作品": "No hay trabajo aleatorio", "登场人物": "Personajes en el escenario", "禁漫天堂": "JMComic", "禁漫汉化组": "Grupo chino cómico prohibido.", "禁漫漢化組": "Grupo chino cómico prohibido.", "禁漫线路 {value0} 异常（HTTP {value1}）": "Línea cómica prohibida {value0} excepción (HTTP {value1})", "禁漫：{value0}": "Cómics prohibidos: {value0}", "章节没有图片": "El capítulo no tiene imagen.", "线路 1": "Línea 1", "线路 2": "Línea 2", "线路 3": "Línea 3", "线路 4": "Línea 4", "美漫": "Cómics americanos", "自动模式会在请求失败时依次尝试其他线路": "El modo automático probará secuencialmente otras líneas si la solicitud falla", "类别": "Categorías", "热门关键词（全部字段）": "Palabras populares (todos los campos)", "主题A漫": "Temas de cómics", "角色 / 扮演": "Personajes y roles", "特殊PLAY": "Temas especiales", "最新A漫": "Últimos cómics", "角色扮演": "Cosplay", "禁漫书库": "Biblioteca JM", "无法确认移动结果，请检查原站收藏夹": "No se pudo confirmar el traslado. Comprueba la carpeta en el sitio."},
    "ru": {"自动续登录（在本机保存账号和密码）": "Автоматический повторный вход (сохранить логин и пароль на устройстве)", "开启后请重新登录一次。退出登录会清除保存的凭据。": "После включения войдите снова. При выходе сохранённые данные для входа удаляются.", "登录后可使用原站收藏。如需自动续登录，请先在站点设置中开启，再登录。": "Войдите, чтобы использовать избранное сайта. Для автоматического повторного входа включите эту опцию в настройках сайта перед входом.", "所选 API 线路不可用，请重新选择线路": "Выбранный маршрут API недоступен. Выберите другой маршрут.", "API 线路": "Линия API", "JM{value0} 不存在": "JM{value0} не существует", "中文本子与韩漫资源丰富，支持连载分话、自动切换线路与图片还原": "Китайские субтитры и корейские комиксы богаты ресурсами, поддерживающими сериализацию, автоматическое переключение строк и восстановление изображений.", "作品": "Работы", "分流 4": "Сервер 4", "单本": "Единственный экземпляр", "可搜索作品名、作者、标签；直接输入车号（如 350234）可跳转作品。在「标签」范围输入 +全彩 +眼鏡 可同时匹配两项。": "Ищите по названию, автору или тегу; введите ID произведения (например, 350234), чтобы открыть его напрямую. В режиме тегов запрос +全彩 +眼鏡 требует оба тега.", "图片分流": "Сервер изображений", "所有禁漫线路均不可用": "Все запрещенные комиксы недоступны.", "搜索范围": "Область поиска", "最多喜欢": "Как и большинство", "最多图片": "Большинство фотографий", "没有可随机的作品": "Случайной работы нет.", "登场人物": "Персонажи на сцене", "禁漫天堂": "JMComic", "禁漫汉化组": "Запрещенная комическая китайская группа", "禁漫漢化組": "Запрещенная комическая китайская группа", "禁漫线路 {value0} 异常（HTTP {value1}）": "Исключение запрещенной строки комикса {value0} (HTTP {value1})", "禁漫：{value0}": "Запрещенные комиксы: {value0}", "章节没有图片": "В главе нет изображений", "线路 1": "Строка 1", "线路 2": "Строка 2", "线路 3": "Строка 3", "线路 4": "Строка 4", "美漫": "Американские комиксы", "自动模式会在请求失败时依次尝试其他线路": "Автоматический режим будет пробовать другие линии последовательно, если запрос не удался.", "类别": "Категории", "热门关键词（全部字段）": "Популярные запросы (все поля)", "主题A漫": "Темы комиксов", "角色 / 扮演": "Персонажи и роли", "特殊PLAY": "Особые темы", "最新A漫": "Новые комиксы", "角色扮演": "Косплей", "禁漫书库": "Библиотека JM", "无法确认移动结果，请检查原站收藏夹": "Не удалось подтвердить перемещение. Проверьте папку на сайте."},
    "ar": {"自动续登录（在本机保存账号和密码）": "إعادة تسجيل الدخول تلقائيًا (حفظ اسم المستخدم وكلمة المرور على هذا الجهاز)", "开启后请重新登录一次。退出登录会清除保存的凭据。": "سجّل الدخول مجددًا بعد التفعيل. تُحذف بيانات الدخول المحفوظة عند تسجيل الخروج.", "登录后可使用原站收藏。如需自动续登录，请先在站点设置中开启，再登录。": "سجّل الدخول لاستخدام مفضلة الموقع. لإعادة تسجيل الدخول تلقائيًا، فعّل الخيار في إعدادات الموقع قبل تسجيل الدخول.", "所选 API 线路不可用，请重新选择线路": "مسار API المحدد غير متاح. اختر مسارًا آخر.", "API 线路": "خط API", "JM{value0} 不存在": "JM{value0} غير موجود", "中文本子与韩漫资源丰富，支持连载分话、自动切换线路与图片还原": "الترجمات الصينية والقصص المصورة الكورية غنية بالموارد، وتدعم التسلسل، والتبديل التلقائي للسطور، واستعادة الصورة.", "作品": "يعمل", "分流 4": "الخادم 4", "单本": "نسخة واحدة", "可搜索作品名、作者、标签；直接输入车号（如 350234）可跳转作品。在「标签」范围输入 +全彩 +眼鏡 可同时匹配两项。": "ابحث بالعنوان أو المؤلف أو الوسم؛ أدخل معرّف العمل (مثل 350234) لفتحه مباشرة. في نطاق الوسوم، اكتب ‎+全彩 +眼鏡‎ لمطابقة الوسمين.", "图片分流": "خادم الصور", "所有禁漫线路均不可用": "جميع الخطوط الكوميدية المحظورة غير متوفرة", "搜索范围": "نطاق البحث", "最多喜欢": "مثل معظم", "最多图片": "معظم الصور", "没有可随机的作品": "لا يوجد عمل عشوائي", "登场人物": "الشخصيات على المسرح", "禁漫天堂": "JMComic", "禁漫汉化组": "مجموعة صينية كوميدية محظورة", "禁漫漢化組": "مجموعة صينية كوميدية محظورة", "禁漫线路 {value0} 异常（HTTP {value1}）": "استثناء الخط الهزلي المحظور {value0} (HTTP {value1})", "禁漫：{value0}": "القصص المصورة المحرمة: {value0}", "章节没有图片": "الفصل ليس به صور", "线路 1": "السطر 1", "线路 2": "السطر 2", "线路 3": "السطر 3", "线路 4": "السطر 4", "美漫": "القصص المصورة الأمريكية", "自动模式会在请求失败时依次尝试其他线路": "سيحاول الوضع التلقائي الأسطر الأخرى بالتسلسل عند فشل الطلب.", "类别": "الفئات", "热门关键词（全部字段）": "كلمات شائعة (كل الحقول)", "主题A漫": "مواضيع القصص المصورة", "角色 / 扮演": "الشخصيات والأدوار", "特殊PLAY": "مواضيع خاصة", "最新A漫": "أحدث القصص المصورة", "角色扮演": "تقمص الشخصيات", "禁漫书库": "مكتبة JM", "无法确认移动结果，请检查原站收藏夹": "تعذّر تأكيد النقل. تحقّق من مجلد المفضلة على الموقع."},
  },
  key: 'jm',
  name: '禁漫天堂',
  version: '0.0.24', minAppVersion: '0.9.2',
  type: 'comic',
  category: 'doujin',
  color: '#F7841E',
  icon: 'https://18comic.vip/favicon.ico',
  description: '中文本子与韩漫资源丰富，支持连载分话、自动切换线路与图片还原',
  homepage: 'https://18comic.vip',
  domains: [
    '18comic.vip', 'www.cdnhjk.net', 'www.cdngwc.cc', 'www.cdngwc.net',
    'www.cdngwc.club', 'www.cdnutc.me', 'www.cdnutc.cc', 'www.cdnutc.club',
  ],
  language: 'zh',
  linkPatterns: [
    '(?:18comic|jmcomic|jm-?comic|18-comic)[\\w.-]*\\.\\w+/(?:album|photo)s?/(\\d{3,9})',
    '(?:^|[^a-zA-Z0-9])[Jj][Mm]\\s*[-_:：#]?\\s*(\\d{3,9})(?!\\d)',
  ],
  idPattern: '^(?:[Jj][Mm])?(\\d{3,9})$',
  idExample: 'JM350234',
  imageHeaders: {
    Referer: 'https://18comic.vip/',
  },

  account: {
    type: 'password',
    title: '登录',
    hint: '登录后可使用原站收藏。如需自动续登录，请先在站点设置中开启，再登录。',
    required: false,
    fields: [
      { key: 'username', label: '账号' },
      { key: 'password', label: '密码', secret: true },
    ],
    async login(values) {
      const username = String(values.username || '').trim();
      const password = String(values.password || '');
      if (!username || !password) throw Park.error('LOGIN_REQUIRED', '需要登录');
      if ((!this.config.apiDomain || this.config.apiDomain === 'auto') && !this.routes.includes(this.store.get('route')?.host)) await this.ensureRoute();
      const host = this.routes[this.domainOrder()[0]];
      const remember = this.config.autoRelogin === true;
      const uid = await this.signInAt(host, username, password);
      this.store.set('relogin', remember && this.config.autoRelogin === true ? { host, uid, username, password } : null);
      this.store.set('loginHost', host);
      this.sessionCheckedAt = Date.now();
      await this.store.flush();
      return { name: username };
    },
    async logout() {
      const host = this.loginHost();
      await this.forgetSession();
      if (host) await this.cookies.clear('https://' + host);
    },
    async status() {
      // 本地有记录不代表 Cookie 仍有效。线路故障时保留上次状态。
      if (this.loginHost() && Date.now() - (this.sessionCheckedAt || 0) > 60000) {
        try { await this.accountApi('/favorite'); } catch (_) {}
      }
      return { loggedIn: !!this.loginHost() };
    },
  },

  async signInAt(host, username, password) {
    if (!this.apiHosts.includes(host)) throw Park.error('LOGIN_REQUIRED', '需要登录');
    const user = await this.requestApi(host, '/login', undefined, { username, password });
    const uid = String(user?.uid);
    if (!/^[1-9]\d*$/.test(uid)) throw Park.error('LOGIN_REQUIRED', '需要登录');
    return uid;
  },

  async forgetSession() {
    this.store.set('relogin', null);
    this.store.set('loginHost', null);
    this.sessionCheckedAt = 0;
    await this.store.flush();
  },

  async applyLoginPreference() {
    if (this.config.autoRelogin !== true && this.store.get('relogin')) {
      this.store.set('relogin', null);
      await this.store.flush();
    }
  },

  loginHost() {
    const host = this.store.get('loginHost');
    return this.apiHosts.includes(host) ? host : null;
  },

  settings: [
    {
      key: 'autoRelogin',
      type: 'switch',
      label: '自动续登录（在本机保存账号和密码）',
      description: '开启后请重新登录一次。退出登录会清除保存的凭据。',
      default: false,
    },
    {
      key: 'apiDomain',
      type: 'select',
      label: 'API 线路',
      description: '自动模式会在请求失败时依次尝试其他线路',
      default: 'auto',
      options: [
        { value: 'auto', label: '自动' },
        { value: '0', label: '线路 1' },
        { value: '1', label: '线路 2' },
        { value: '2', label: '线路 3' },
        { value: '3', label: '线路 4' },
      ],
    },
    {
      key: 'imageStream',
      type: 'select',
      label: '图片分流',
      default: 'auto',
      options: [
        { value: 'auto', label: '自动' },
        { value: '1', label: '分流 1' },
        { value: '2', label: '分流 2' },
        { value: '3', label: '分流 3' },
        { value: '4', label: '分流 4' },
      ],
    },
  ],

  rankings: [{ key: 'ranking', label: '排行榜', category: 'doujin', metric: '站内热度', feed: 'ranking' }],
  defaultFeed: 'promote',
  feeds: [
    { key: 'promote', label: '推荐' },
    { key: 'latest', label: '最新' },
    {
      key: 'ranking',
      label: '排行榜',
      options: [
        {
          key: 'period',
          label: '周期',
          default: 'mv_m',
          values: [
            { value: 'mv_t', label: '日榜' },
            { value: 'mv_w', label: '周榜' },
            { value: 'mv_m', label: '月榜' },
            { value: 'mv', label: '总榜' },
          ],
        },
      ],
    },
    {
      key: 'category',
      label: '分类', directory: {option: 'category', mode: 'page'},
      options: [
        {
          key: 'category',
          label: '分类',
          default: 'doujin',
          values: [
            { value: 'doujin', label: '同人' },
            { value: 'single', label: '单本' },
            { value: 'short', label: '短篇' },
            { value: 'hanman', label: '韩漫' },
            { value: 'meiman', label: '美漫' },
            { value: 'another', label: '其他' },
            { value: 'doujin_cosplay', label: 'Cosplay' },
            { value: '3D', label: '3D' },
            { value: '禁漫漢化組', label: '禁漫汉化组' },
          ],
        },
        {
          key: 'sort',
          label: '排序',
          default: 'mr',
          values: [
            { value: 'mr', label: '最新' },
            { value: 'mv', label: '最多观看' },
            { value: 'mv_w', label: '本周热门' },
            { value: 'tf', label: '最多喜欢' },
            { value: 'mp', label: '最多图片' },
          ],
        },
      ],
    },
    {
      key: 'tags',
      label: '类别',
      options: [
        {
          key: 'kind',
          label: '类别',
          default: 'latest',
          values: [
            { value: 'latest', label: '最新A漫' },
            { value: 'cosplay', label: '角色扮演' },
            { value: '3D', label: '3D' },
            { value: 'library', label: '禁漫书库' },
          ],
        },
        {
          key: 'hot',
          label: '热门关键词（全部字段）',
          type: 'multi',
          default: [],
          values: jmThemes.hot.map(value => ({ value, label: value })),
        },
        {
          key: 'theme',
          label: '主题A漫',
          type: 'multi',
          default: [],
          values: jmThemes.theme.map(value => ({ value, label: value })),
        },
        {
          key: 'role',
          label: '角色 / 扮演',
          type: 'multi',
          default: [],
          values: jmThemes.role.map(value => ({ value, label: value })),
        },
        {
          key: 'play',
          label: '特殊PLAY',
          type: 'multi',
          default: [],
          values: jmThemes.play.map(value => ({ value, label: value })),
        },
        {
          key: 'other',
          label: '其他',
          type: 'multi',
          default: [],
          values: jmThemes.other.map(value => ({ value, label: value })),
        },
        {
          key: 'sort',
          label: '排序',
          default: 'mr',
          values: [
            { value: 'mr', label: '最新' },
            { value: 'mv', label: '最多观看' },
            { value: 'mv_w', label: '本周热门' },
            { value: 'tf', label: '最多喜欢' },
            { value: 'mp', label: '最多图片' },
          ],
        },
      ],
    },
  ],

  searchHint: '可搜索作品名、作者、标签；直接输入车号（如 350234）可跳转作品。在「标签」范围输入 +全彩 +眼鏡 可同时匹配两项。',
  searchFilters: [
    {
      key: 'sort',
      label: '排序',
      default: 'mr',
      values: [
        { value: 'mr', label: '最新' },
        { value: 'mv', label: '最多观看' },
        { value: 'mv_m', label: '本月热门' },
        { value: 'mv_w', label: '本周热门' },
        { value: 'mv_t', label: '今日热门' },
        { value: 'tf', label: '最多喜欢' },
        { value: 'mp', label: '最多图片' },
      ],
    },
    {
      key: 'mainTag',
      label: '搜索范围',
      default: '0',
      values: [
        { value: '0', label: '全部' },
        { value: '1', label: '作品' },
        { value: '2', label: '作者' },
        { value: '3', label: '标签' },
        { value: '4', label: '登场人物' },
      ],
    },
  ],

  APP_VERSION: '2.0.16',
  TOKEN_SECRET: '18comicAPPContent',
  DATA_SECRET: '185Hcomic3PAPP7R',
  DOMAIN_SECRET: 'diosfjckwpqpdfjkvnqQjsik',
  DOMAIN_SERVERS: [
    'https://rup4a04-c02.tos-cn-hongkong.bytepluses.com/newsvr-2025.txt',
    'https://rup4a04-c01.tos-ap-southeast-1.bytepluses.com/newsvr-2025.txt',
    'https://rup4a04-c03.tos-cn-beijing.bytepluses.com.cn/newsvr-2025.txt',
  ],
  FALLBACK_IMAGE_HOST: 'https://cdn-msp.jmapinodeudzn.net',
  UA: 'Mozilla/5.0 (Linux; Android 10; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36',

  async init() {
    const hosts = this.domains.filter(host => host !== '18comic.vip');
    this.apiHosts = hosts;
    const cached = this.store.get('domains');
    this.routes = Array.isArray(cached) ? cached.filter(host => hosts.includes(host)) : [];
    if (!this.routes.length) this.routes = hosts.slice();
    // 原生宿主会在返回前排空微任务。首屏直接用缓存或备用图床，不排队测速。
    const storedImage = this.store.get('imageHost');
    const route = this.store.get('route');
    this.imageHost = this.validImageHost(storedImage) ? String(storedImage).replace(/\/$/, '')
      : route && this.validImageHost(route.imageHost) ? String(route.imageHost).replace(/\/$/, '')
      : this.FALLBACK_IMAGE_HOST;
    this.preferred = Math.max(0, this.routes.indexOf(route?.host));
    this.selectedStream = route?.stream;
    this.routeOptions = this.currentRouteOptions();
    await this.applyLoginPreference();
  },

  currentRouteOptions() {
    return [this.config.apiDomain || 'auto', this.config.imageStream || 'auto'].join(':');
  },

  async onSettingsChanged() {
    await this.applyLoginPreference();
    const next = this.currentRouteOptions();
    if (this.routeOptions === next) return;
    this.routeOptions = next;
    // 仅在用户切换线路时重新选路；修改续登录开关不触发探测。
    if (next === 'auto:auto') await this.ensureRoute();
    await this.refreshImageHost();
  },

  async decrypt(data, secret) {
    const text = await Park.crypto.aesEcbDecrypt(String(data).trim(), await Park.crypto.md5Hex(secret));
    const start = text.search(/[[{]/);
    const end = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
    return JSON.parse(text.slice(start, end + 1));
  },

  async refreshDomains() {
    for (const url of this.DOMAIN_SERVERS) {
      try {
        const res = await this.http.get(url, { timeout: 8000 });
        if (!res.ok) continue;
        const body = String(res.body).replace(/^[^\x00-\x7f]+/, '');
        const json = await this.decrypt(body, this.DOMAIN_SECRET);
        const routes = Array.isArray(json.Server) ? json.Server.filter(host => this.apiHosts.includes(host)) : [];
        if (routes.length) {
          this.routes = [...new Set(routes)].slice(0, 6);
          this.store.set('domains', this.routes);
          this.store.set('domainsAt', Date.now());
          return this.routes;
        }
      } catch (e) {
        if (e.code === 'CANCELLED') throw e;
      }
    }
    return this.routes;
  },

  async refreshImageHost() {
    const automatic = !this.config.imageStream || this.config.imageStream === 'auto';
    const stream = automatic ? this.selectedStream || '1' : this.config.imageStream;
    const host = this.routes[this.domainOrder()[0]];
    const setting = await this.requestApi(host, '/setting', { app_img_shunt: stream, express: '' });
    if (this.validImageHost(setting?.img_host)) {
      this.imageHost = String(setting.img_host).replace(/\/$/, '');
      this.store.set('imageHost', this.imageHost);
      this.store.set('imageRoute', { options: this.currentRouteOptions(), host, at: Date.now() });
      const route = this.store.get('route');
      if (route) this.store.set('route', { ...route, imageHost: this.imageHost });
    }
  },

  async routeFingerprint() {
    const host = this.store.get('route')?.host || this.routes[0];
    try {
      const response = await this.http.get(`https://${host}/cdn-cgi/trace`, { mode: 'native', timeout: 4000 });
      const ip = response.ok && String(response.body).match(/^ip=([0-9a-fA-F:.]+)$/m)?.[1];
      return ip ? Park.crypto.sha256Hex(ip) : null;
    } catch (_) { return null; }
  },

  async ensureRoute() {
    if (this.routePending) return this.routePending;
    this.routePending = (async () => {
      const fingerprint = await this.routeFingerprint();
      const previous = this.store.get('route');
      let signature = `${this.routes.join('|')}:${this.config.imageStream || 'auto'}`;
      const reusable = fingerprint && previous?.fingerprint === fingerprint && previous.signature === signature && this.routes.includes(previous.host);
      let route = previous;
      if (!reusable) {
        let selected;
        try {
          selected = await this.probeRoutes();
        } catch (error) {
          if (!this.canSwitchRoute(error)) throw error;
          const before = this.routes.join('|');
          await this.refreshDomains();
          if (!this.routes.length || this.routes.join('|') === before) throw error;
          selected = await this.probeRoutes();
          signature = `${this.routes.join('|')}:${this.config.imageStream || 'auto'}`;
        }
        route = { ...selected, fingerprint, signature };
      }
      this.preferred = this.routes.indexOf(route.host);
      this.selectedStream = route.stream;
      if (route.imageHost) { this.imageHost = route.imageHost; this.store.set('imageHost', route.imageHost); }
      this.store.set('route', route);
      if (!reusable) route.fingerprint = await this.routeFingerprint();
      this.store.set('route', route);
      await this.store.flush();
      return route;
    })();
    try { return await this.routePending; } finally { this.routePending = null; }
  },

  validImageHost(value) {
    return typeof value === 'string' && /^https:\/\/[a-z0-9.-]+\/?$/i.test(value);
  },

  async catalogSample(host) {
    const sample = await this.requestApi(host, '/categories/filter', { page: 1, order: '', c: '0', o: 'mr' });
    const rows = sample?.content ?? sample?.list;
    if (!Array.isArray(rows)) throw Park.error('PARSE', '站点返回了无效结果');
    return rows;
  },

  async probeRoutes() {
    const stream = this.config.imageStream && this.config.imageStream !== 'auto' ? this.config.imageStream : '1';
    const probes = await Promise.allSettled(this.routes.map(async host => {
      const start = Date.now();
      const setting = await this.requestApi(host, '/setting', { app_img_shunt: stream, express: '' });
      const imageHost = this.validImageHost(setting?.img_host) ? setting.img_host : undefined;
      // 部分响应只提供应用版本与地区。此时用业务结果验证 API 线路。
      const sample = imageHost ? undefined : await this.catalogSample(host);
      return { host, setting, imageHost, sample, ms: Date.now() - start };
    }));
    const candidates = probes.filter(result => result.status === 'fulfilled').map(result => result.value);
    candidates.sort((a, b) => {
      const mainland = x => x.setting?.is_cn === 1 && x.setting?.cn_base_url === `https://${x.host}` ? 0 : 1;
      return mainland(a) - mainland(b) || a.ms - b.ms;
    });
    const best = candidates[0];
    if (!best) {
      // 优先保留登录、验证等需要用户处理的失败，其次返回首条线路的真实故障。
      const failures = probes.filter(result => result.status === 'rejected');
      const failure = failures.find(result => !this.canSwitchRoute(result.reason)) || failures[0];
      if (failure) throw failure.reason;
      throw Park.error('NETWORK', '所有禁漫线路均不可用');
    }
    let selected = { stream, imageHost: best.imageHost };
    if (!this.config.imageStream || this.config.imageStream === 'auto') {
      const sample = best.sample ?? await this.catalogSample(best.host).catch(() => []);
      const sampleId = sample[0]?.id;
      const images = (await Promise.all(['1', '2', '3', '4'].map(async value => {
        try {
          if (!/^\d+$/.test(String(sampleId))) return null;
          const setting = await this.requestApi(best.host, '/setting', { app_img_shunt: value, express: '' });
          if (!this.validImageHost(setting?.img_host)) return null;
          const start = Date.now();
          const response = await this.http.get(`${String(setting.img_host).replace(/\/$/, '')}/media/albums/${sampleId}_3x4.jpg`, {
            mode: 'native', timeout: 6000, responseType: 'base64', headers: { Range: 'bytes=0-1023' },
          });
          if (!response.ok || !String(response.body).startsWith('/9j/')) return null;
          return { stream: value, imageHost: setting.img_host, ms: Date.now() - start };
        } catch (_) { return null; }
      }))).filter(Boolean).sort((a, b) => a.ms - b.ms);
      if (images.length) selected = images[0];
    }
    return { host: best.host, stream: selected.stream, imageHost: selected.imageHost };
  },

  async requestApi(domain, path, params, form) {
    const ts = Math.floor(Date.now() / 1000);
    const headers = this.headers(ts);
    headers.token = await Park.crypto.md5Hex(`${ts}${this.TOKEN_SECRET}`);
    const res = await this.http.request({
      url: `https://${domain}${path}`, method: form ? 'POST' : 'GET', params, form, headers,
      followRedirects: !form, timeout: 8000, mode: 'native',
    });
    // 仅 JM 明确要求登录才续期。网关 HTML 或其他 401 不能触发密码提交。
    let json;
    if (res.ok) json = res.json();
    else if (res.status === 401) {
      try { json = res.json(); } catch (_) {}
    }
    const unauthorized = res.status === 401 || Number(json?.code) === 401;
    if (unauthorized && /^(請先登入會員|请先登入会员|请先登录会员)[!！。.]?$/.test(String(json?.errorMsg || json?.message || '').trim())) {
      throw Park.error('LOGIN_REQUIRED', '需要登录', { status: 401, sessionExpired: true });
    }
    if (unauthorized && path !== '/login') throw Park.error('HTTP', '禁漫线路 {value0} 异常（HTTP {value1}）', {
      status: 401, params: { value0: domain, value1: '401' },
    });
    if (!res.ok) {
      const code = [408, 504].includes(res.status) ? 'TIMEOUT' : res.status === 429 ? 'RATE_LIMITED' : res.status === 404 ? 'NOT_FOUND' : 'HTTP';
      throw Park.error(code, '禁漫线路 {value0} 异常（HTTP {value1}）', {
        status: res.status, params: { value0: domain, value1: String(res.status) },
      });
    }
    if (path === '/login' && json.code !== undefined && Number(json.code) !== 200) {
      const status = Number(json.code);
      if (status === 429 || status >= 500) {
        throw Park.error(status === 429 ? 'RATE_LIMITED' : 'HTTP', '禁漫线路 {value0} 异常（HTTP {value1}）', {
          status, params: { value0: domain, value1: String(status) },
        });
      }
      throw Park.error('LOGIN_REQUIRED', '需要登录');
    }
    if (json.code !== undefined && Number(json.code) !== 200) {
      const msg = json.errorMsg || json.message || `code ${json.code}`;
      if (/不存在|not found|找不到/i.test(msg)) throw Park.error('NOT_FOUND', msg);
      throw Park.error('HTTP', '禁漫：{value0}', { params: {value0: msg} });
    }
    // 收藏写入的回执不作为成功依据，调用方会重新读取作品或目标夹。
    if (form && (path === '/favorite' || path === '/favorite_folder')) return;
    return typeof json.data === 'string' ? this.decrypt(json.data, `${ts}${this.DATA_SECRET}`) : json.data;
  },

  domainOrder() {
    const fixed = this.config.apiDomain;
    if (fixed !== undefined && fixed !== 'auto') {
      if (!this.routes[Number(fixed)]) throw Park.error('CONFIG', '所选 API 线路不可用，请重新选择线路');
      return [Number(fixed)];
    }
    const order = [];
    for (let i = 0; i < this.routes.length; i++) order.push((this.preferred + i) % this.routes.length);
    return order;
  },

  // 连接、网关或单条线路响应异常可在自动模式切换，登录、验证与限流按原始错误返回。
  canSwitchRoute(error) {
    return ['NETWORK', 'TIMEOUT', 'PARSE'].includes(error?.code)
      || (error?.code === 'HTTP' && error.status >= 500);
  },

  headers(ts) {
    return {
      Accept: '*/*',
      'Accept-Language': 'zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7',
      Origin: 'https://localhost',
      Referer: 'https://localhost/',
      'X-Requested-With': 'com.example.app',
      'User-Agent': this.UA,
      Authorization: 'Bearer',
      tokenparam: `${ts},${this.APP_VERSION}`,
    };
  },

  /** Calls an API path on the first working domain and returns the decrypted `data`. */
  async api(path, params, form) {
    const automatic = !this.config.apiDomain || this.config.apiDomain === 'auto';
    // 懒加载：先用缓存的上次线路（init 已恢复 preferred）或默认顺序，失败再切换。
    let lastError = null;
    let refreshed = false;
    while (true) {
      for (const index of this.domainOrder()) {
        const domain = this.routes[index];
        try {
          const data = await this.requestApi(domain, path, params, form);
          this.preferred = index;
          if (automatic) this.rememberRoute(domain);
          return data;
        } catch (err) {
          if (!automatic || form || !this.canSwitchRoute(err)) throw err;
          this.store.set('route', null);
          lastError = err;
          continue;
        }
      }
      // 线路可能在缓存到期前轮换，全部失败后刷新一次再重试。
      if (refreshed) break;
      refreshed = true;
      const before = this.routes.join('|');
      await this.refreshDomains();
      if (!this.routes.length || this.routes.join('|') === before) break;
    }
    throw lastError || Park.error('NETWORK', '所有禁漫线路均不可用');
  },

  // 记住本次成功的线路，供下次打开直接使用；保留已有的指纹与图片分流信息。
  rememberRoute(domain) {
    const prev = this.store.get('route');
    if (prev && prev.host === domain) return;
    const next = { ...(prev || {}), host: domain };
    if (prev && prev.host !== domain) delete next.fingerprint;
    if (!next.stream) next.stream = this.selectedStream || '1';
    this.store.set('route', next);
  },

  cover(id) {
    return `${this.imageHost}/media/albums/${id}_3x4.jpg`;
  },

  cleanText(value) {
    return String(value || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  },

  toItem(e) {
    const cat = this.cleanText((e.category && e.category.title) || '');
    const sub = this.cleanText((e.category_sub && e.category_sub.title) || '');
    return {
      id: String(e.id),
      title: this.cleanText(e.name) || `JM${e.id}`,
      subtitle: this.cleanText(Array.isArray(e.author) ? e.author.join(', ') : e.author),
      cover: this.cover(e.id),
      coverAspect: 0.75,
      category: sub && sub !== cat ? `${cat}·${sub}` : cat,
      likes: Park.utils.toInt(e.likes),
      views: Park.utils.toInt(e.total_views),
      uploaded: e.update_at ? Park.utils.formatDate(e.update_at) : '',
    };
  },

  pageOf(data, page) {
    const rows = data?.content ?? data?.list;
    if (!Array.isArray(rows)) throw Park.error('PARSE', '站点返回了无效结果');
    const items = rows.map((e) => this.toItem(e));
    const total = Park.utils.toInt(data.total, 0);
    const totalPages = total ? Math.ceil(total / 80) : null;
    return { items, page, totalPages, total, hasNext: totalPages ? page < totalPages : items.length >= 80 };
  },

  async renewSession(host, saved) {
    if (this.config.autoRelogin !== true || saved?.host !== host || !saved.username || !saved.password || !saved.uid) {
      await this.forgetSession();
      throw Park.error('LOGIN_REQUIRED', '需要登录');
    }
    // 网络超时、限流或进程重启后，短时间内不反复提交密码。
    if (saved.retryAt > Date.now()) throw Park.error('AUTH', '原站操作未成功，请重试');
    const attempt = { ...saved, retryAt: Date.now() + 5 * 60000 };
    this.store.set('relogin', attempt);
    await this.store.flush();
    try {
      if (this.store.get('relogin') !== attempt) throw Park.error('LOGIN_REQUIRED', '需要登录');
      const uid = await this.signInAt(host, saved.username, saved.password);
      if (uid !== saved.uid || this.store.get('relogin') !== attempt) throw Park.error('LOGIN_REQUIRED', '需要登录');
      this.store.set('relogin', { ...saved, retryAt: 0 });
      await this.store.flush();
    } catch (error) {
      if (error.code === 'LOGIN_REQUIRED' && this.store.get('relogin') === attempt) await this.forgetSession();
      throw error;
    }
  },

  async accountApi(path, params, form) {
    // 自动选线可能随网络变化，收藏和续登录都只访问原登录主机。
    const host = this.loginHost();
    if (!host) throw Park.error('LOGIN_REQUIRED', '需要登录');
    const saved = this.store.get('relogin');
    const request = async () => {
      const data = await this.requestApi(host, path, params, form);
      if (!form && path === '/favorite') this.sessionCheckedAt = Date.now();
      return data;
    };
    try {
      return await request();
    } catch (error) {
      if (!error.sessionExpired || this.loginHost() !== host) throw error;
      if (this.renewing) await this.renewing;
      else if (saved === this.store.get('relogin')) {
        this.renewing = this.renewSession(host, saved);
        try { await this.renewing; } finally { this.renewing = null; }
      }
      const renewed = this.store.get('relogin');
      if (!renewed || renewed.uid !== saved?.uid || this.loginHost() !== host) throw error;
      // 收藏是切换操作，自动重放可能反向修改。只重试一次读取。
      if (form) throw Park.error('AUTH', '原站操作未成功，请重试');
      try {
        return await request();
      } catch (retryError) {
        if (retryError.sessionExpired && renewed === this.store.get('relogin')) await this.forgetSession();
        throw retryError;
      }
    }
  },

  async favoriteFolders() {
    const data = await this.accountApi('/favorite');
    if (!Array.isArray(data?.folder_list)) throw Park.error('PARSE', '站点返回了无效结果');
    const folders = new Map();
    for (const entry of data.folder_list) {
      const id = String(entry?.FID);
      if (id === '0') continue; // 全部收藏由客户端提供。
      if (!/^[1-9]\d*$/.test(id) || typeof entry?.name !== 'string' || !entry.name.trim()) {
        throw Park.error('PARSE', '站点返回了无效结果');
      }
      folders.set(id, entry.name);
    }
    return Array.from(folders, ([id, name]) => ({ id, name }));
  },

  async favorites({ folder, page = 1 } = {}) {
    if (!Number.isSafeInteger(page) || page < 1 || (folder != null && !/^\d+$/.test(folder))) {
      throw Park.error('CONFIG', '原站互动数据无效');
    }
    const data = await this.accountApi('/favorite', { folder_id: folder ?? '0', page, o: 'mr' });
    if (!Array.isArray(data?.list) || !/^\d+$/.test(String(data.total)) ||
        data.list.some(row => !/^[1-9]\d*$/.test(String(row?.id)))) {
      throw Park.error('PARSE', '站点返回了无效结果');
    }
    // 收藏每页 20 条，与分类和搜索的 80 条不同。
    const total = Number(data.total);
    const totalPages = Math.ceil(total / 20);
    return { items: data.list.map(row => this.toItem(row)), page, total, totalPages, hasNext: page < totalPages };
  },

  favoriteTarget: true,

  async interaction(id, req = {}) {
    const aid = String(id).replace(/^jm/i, '');
    const folder = req.folder;
    if (!/^\d{3,9}$/.test(aid) ||
        (folder != null && (req.value !== true || typeof folder !== 'string' || !/^[1-9]\d*$/.test(folder))) ||
        (req.value !== undefined && (req.type !== 'favorite' || typeof req.value !== 'boolean'))) {
      throw Park.error('CONFIG', '原站互动数据无效');
    }
    // 游客访问 /album 也会返回 is_favorite: false，先用受保护的接口确认会话。
    if (folder == null) {
      await this.accountApi('/favorite');
    } else if (!(await this.favoriteFolders()).some(entry => entry.id === folder)) {
      throw Park.error('CONFIG', '原站互动数据无效');
    }
    const read = async () => {
      const album = await this.accountApi('/album', { id: aid });
      if (String(album?.id) !== aid || typeof album.is_favorite !== 'boolean') {
        throw Park.error('PARSE', '原站互动数据无效');
      }
      return album.is_favorite;
    };
    let saved = await read();
    if (req.value !== undefined && saved !== req.value) {
      // /favorite 切换状态。只提交一次，回读确认，不在失败后重放。
      await this.accountApi('/favorite', undefined, { aid });
      saved = await read();
      if (saved !== req.value) throw Park.error('AUTH', '原站操作未成功，请重试');
    }
    if (folder != null) {
      await this.accountApi('/favorite_folder', undefined, { type: 'move', folder_id: folder, aid });
      // 移动旧收藏不会改变收藏时间。限量回读，无法确认时不重复提交写操作。
      const seen = new Set();
      for (let page = 1; page <= 10; page++) {
        const result = await this.favorites({ folder, page });
        if (result.items.some(item => item.id === aid)) return [{ type: 'favorite', value: true, folder }];
        const previous = seen.size;
        for (const item of result.items) seen.add(item.id);
        if (!result.hasNext || seen.size === previous) break;
      }
      throw Park.error('AUTH', '无法确认移动结果，请检查原站收藏夹');
    }
    return [{ type: 'favorite', value: saved }];
  },

  pickedTags(options) {
    const picked = [];
    const seen = new Set();
    for (const [key, allowed] of Object.entries(jmThemes)) {
      const raw = options[key];
      const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
      for (const item of list) {
        const name = String(item || '').trim();
        if (!name) continue;
        if (!allowed.includes(name)) throw Park.error('CONFIG', '筛选参数无效');
        if (seen.has(name)) continue;
        seen.add(name);
        picked.push(name);
      }
    }
    return picked;
  },

  async themeFeed(options, page) {
    const kind = String(options.kind || 'latest');
    if (!['latest', 'cosplay', '3D', 'library'].includes(kind)) throw Park.error('CONFIG', '筛选参数无效');
    const sort = String(options.sort || 'mr');
    if (!['mr', 'mv', 'mv_w', 'tf', 'mp'].includes(sort)) throw Park.error('CONFIG', '筛选参数无效');
    const tags = this.pickedTags(options);
    const extra = kind === 'cosplay' ? '角色扮演' : kind === '3D' ? '3D' : kind === 'library' ? '禁漫书库' : '';
    if (extra && !tags.includes(extra)) tags.unshift(extra);
    if (!tags.length) return this.filter('0', sort, page);
    // /categories/filter 的 c 只认站点分类，标签名会被忽略并退回全部最新。
    // 热门关键词包含作者和作品名，只有这组或特殊类别参与时才使用全字段匹配。
    const data = await this.api('/search', {
      search_query: tags.map((name) => '+' + name).join(' '),
      page,
      o: sort,
      main_tag: extra || options.hot?.length ? '0' : '3',
    });
    return this.pageOf(data, page);
  },

  async feed(key, req) {
    const page = Math.max(1, req.page || 1);
    const o = req.options || {};
    if (key === 'promote') {
      const data = await this.api('/promote', { page: 0 });
      if (!Array.isArray(data)) throw Park.error('PARSE', '站点返回了无效结果');
      const sections = data
        .filter((s) => !['library', 'novels'].includes(s.type) && Array.isArray(s.content) && s.content.length)
        .map((s) => ({ title: String(s.title || '').replace(/→.*$/, '').trim(), items: s.content.map((e) => this.toItem(e)) }));
      return { sections, page: 1, hasNext: false };
    }
    if (key === 'latest') {
      // 原站最新列表从第 0 页开始，仅返回作品数组，不提供总数。
      const rows = await this.api('/latest', { page: page - 1 });
      if (!Array.isArray(rows) || rows.some(row => !/^[1-9]\d*$/.test(String(row?.id)))) {
        throw Park.error('PARSE', '站点返回了无效结果');
      }
      return { items: rows.map(row => this.toItem(row)), page, hasNext: rows.length >= 80 };
    }
    if (key === 'ranking') return this.filter('0', o.period || 'mv_m', page);
    if (key === 'tags') return this.themeFeed(o, page);
    return this.filter(o.category || 'doujin', o.sort || 'mr', page);
  },

  async filter(category, order, page) {
    const data = await this.api('/categories/filter', { page, order: '', c: category, o: order });
    return this.pageOf(data, page);
  },

  async search(req) {
    const page = Math.max(1, req.page || 1);
    const f = req.filters || {};
    const keyword = String(req.keyword || '').trim().replace(/^jm\s*(?=\d+$)/i, '');
    // The search endpoint returns nothing without a keyword: browse everything in the chosen order instead.
    if (!keyword) return this.filter('0', f.sort || 'mr', page);
    const data = await this.api('/search', {
      search_query: keyword,
      page,
      o: f.sort || 'mr',
      main_tag: f.mainTag || '0',
    });
    if (data && data.redirect_aid) {
      const d = await this.detail(String(data.redirect_aid));
      return { items: [d], page: 1, totalPages: 1, hasNext: false };
    }
    return this.pageOf(data, page);
  },

  async random() {
    const first = await this.filter('0', 'mr', 1);
    const pages = Math.max(1, Math.min(first.totalPages || 1, 200));
    const page = 1 + Math.floor(Math.random() * pages);
    const listing = page === 1 ? first : await this.filter('0', 'mr', page);
    const items = listing.items.length ? listing.items : first.items;
    if (!items.length) throw Park.error('NOT_FOUND', '没有可随机的作品');
    return items[Math.floor(Math.random() * items.length)].id;
  },

  resolveContentLink(value) {
    let url; try { url = new URL(String(value)); } catch (_) { return null; }
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port ||
        !['18comic.vip', 'www.18comic.vip'].includes(url.hostname)) return null;
    const match = /^\/albums?\/(\d{3,9})\/?$/.exec(url.pathname);
    return match ? {type: 'work', id: match[1]} : {type: 'external', url: url.href};
  },

  commentBody(html) {
    return Park.comments.html(html, this.homepage).flatMap(part => {
      if (part.type !== 'text') return [part];
      const out = [], value = part.text || '', pattern = /(?:\bJM\s*[-_:：#]?\s*|车号\s*[:：#]?\s*)([1-9]\d{2,8})(?!\d)|([1-9]\d{4,6})(?!\d)/gi;
      let start = 0, match;
      while ((match = pattern.exec(value))) {
        const before = value.slice(0, match.index), after = value.slice(pattern.lastIndex);
        const explicit = !!match[1];
        if (/[\w./:@%?=&+\-]$/.test(before) || /^[\w./:@%?=&+\-]/.test(after)) continue;
        if (!explicit && (/(?:^|[^\d])(?:第|楼层|楼|数量|金额|点赞|阅读|浏览|版本|日期|价格|页数)\s*$/.test(before) ||
            /^\s*(?:年|月|日|时|分|秒|楼|层|元|个|次|张|页|赞|条|views?\b|likes?\b|pages?\b)/i.test(after))) continue;
        if (match.index > start) out.push({type: 'text', text: value.slice(start, match.index)});
        out.push({type: 'link', text: match[0], url: this.homepage + '/album/' + (match[1] || match[2]) + '/'});
        start = pattern.lastIndex;
      }
      if (start < value.length) out.push({type: 'text', text: value.slice(start)});
      return out;
    });
  },

  async comments(value, req = {}) {
    const id = String(value), page = Math.max(1, Math.floor(Number(req.page) || 1));
    if (!/^\d{3,9}$/.test(id)) throw Park.error('NOT_FOUND', '作品编号无效');
    if (req.parentId) throw Park.error('UNSUPPORTED', '此内容暂不支持评论');
    const data = await this.api('/forum', {mode: 'manhua', aid: id, page});
    if (!Array.isArray(data?.list) || !/^\d+$/.test(String(data.total))) throw Park.error('PARSE', '评论数据无效');
    const parse = (c, parentId) => {
      if (!c.CID || typeof c.content !== 'string') throw Park.error('PARSE', '评论数据无效');
      const replies = (Array.isArray(c.replys) ? c.replys : []).map(r => parse(r, String(c.CID))).filter(r => r.body.length);
      return {id: String(c.CID), author: {name: String(c.nickname || c.username || c.name || ''),
        avatar: Park.comments.url(c.photo, this.imageHost) || undefined}, body: this.commentBody(c.content),
        date: c.addtime || c.update_at, likes: Number(c.likes) || 0, spoiler: c.spoiler === true || String(c.spoiler) === '1',
        parentId: parentId || (Number(c.parent_CID) ? String(c.parent_CID) : undefined), replies,
        replyCount: replies.length};
    };
    return {items: data.list.map(c => parse(c)).filter(c => c.body.length), total: Number(data.total), hasNext: page * 10 < Number(data.total)};
  },

  async detail(id) {
    const aid = String(id).replace(/^jm/i, '');
    const d = await this.api('/album', { id: aid });
    if (!d || !d.name) throw Park.error('NOT_FOUND', 'JM{value0} 不存在', { params: {value0: aid} });
    const series = (d.series || []).slice().sort((a, b) => Number(a.sort) - Number(b.sort));
    const chapters = series.length
      ? series.map((e) => ({ id: String(e.id), title: String(e.name || '').trim() || `第 ${e.sort} 话` }))
      : null;
    // 站点可能用空字符串占位。跳过空项，保留真实名称和对应的搜索语法。
    const names = (list) => (list || []).filter((name) => typeof name === 'string' && name.trim());
    const authors = names(d.author);
    const group = (label, list, mainTag) =>
      list.length
        ? { namespace: label, label, tags: list.map((name) => ({
          name, keyword: name, filters: { mainTag },
          searchTerm: mainTag === '3' && /^[^\s+"|-]+$/u.test(name) ? '+' + name : undefined,
        })) }
        : null;
    return {
      id: aid,
      title: this.cleanText(d.name) || `JM${aid}`,
      subtitle: `JM${aid}`,
      cover: this.cover(aid),
      url: `https://18comic.vip/album/${aid}/`,
      authors,
      pages: Park.utils.toInt(d.total_photos, 0),
      likes: Park.utils.toInt(d.likes),
      views: Park.utils.toInt(d.total_views),
      uploaded: Park.utils.formatDate(d.addtime),
      description: String(d.description || '').trim(),
      comments: Park.utils.toInt(d.comment_total),
      tags: [
        group('作者', authors, '2'),
        group('作品', names(d.works), '1'),
        group('登场人物', names(d.actors), '4'),
        group('标签', names(d.tags), '3'),
      ].filter(Boolean),
      chapters,
      related: (d.related_list || []).map((e) => this.toItem(e)),
    };
  },

  /** Number of strips an image was cut into (0 = not scrambled). */
  segments(photoId, filename, hash) {
    const pid = Number(photoId);
    if (pid < 220980) return 0;
    if (pid < 268850) return 10;
    const mod = pid < 421926 ? 10 : 8;
    return (hash.charCodeAt(hash.length - 1) % mod) * 2 + 2;
  },

  async chapter(id, chapterId) {
    const pid = String(chapterId && chapterId !== '_' ? chapterId : id).replace(/^jm/i, '');
    const d = await this.api('/chapter', { id: pid });
    const images = (d && d.images) || [];
    if (!images.length) throw Park.error('NOT_FOUND', '章节没有图片');
    // 已确认可读的 API 线路只需一次设置查询。失败时保留可用图床。
    const cached = this.store.get('imageRoute');
    if (cached?.options !== this.currentRouteOptions() || cached.host !== this.routes[this.preferred] ||
        Date.now() - cached.at > 6 * 3600 * 1000) {
      try { await this.refreshImageHost(); }
      catch (error) { if (error.code === 'CANCELLED') throw error; }
    }
    const names = images.map((name) => name.replace(/\.[^.]+$/, ''));
    const hashes = await Park.crypto.md5Hex(names.map((n) => `${pid}${n}`));
    return {
      pages: images.map((name, i) => {
        const n = name.toLowerCase().endsWith('.gif') ? 0 : this.segments(pid, names[i], hashes[i]);
        const page = { url: `${this.imageHost}/media/photos/${pid}/${name}` };
        if (n > 1) page.transform = { type: 'unscramble-strips', segments: n };
        return page;
      }),
    };
  },
});

// 更新订阅维度由本站插件声明，保留原有浏览入口。
Park.enableUpdateSubscriptions(Park.__pending, {"dimensions":[{"key":"search","label":"搜索关键词","hint":"输入作品、作者或话题关键词"},{"key":"filter","label":"标签或作者筛选","hint":"从详情页标签菜单添加"},{"key":"work","label":"作品连载","hint":"作品编号或详情链接"}],"searchFilters":{"sort":"mr"}});
