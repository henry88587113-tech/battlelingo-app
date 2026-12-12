/* =========================================================================
   InstallUX — PWA 설치 안내를 모든 앱에서 똑같이 동작하게 만드는 공용 모듈
   · beforeinstallprompt 를 직접 잡아 두고, 버튼을 누르면 네이티브 설치창을 띄운다.
   · 사용자가 '설치'를 수락하면 즉시 "📲 앱을 설치 중입니다..." 스피너를 띄우고,
     appinstalled 가 오면 "✅ 설치 완료!" 로 바꾼다.
   · 프롬프트가 없는 환경(카톡·네이버·인스타 인앱, 삼성인터넷, iOS Safari, PC)과
     이미 설치된 환경에서도 절대 무반응이 되지 않고, 그 브라우저에 맞는 안내를 즉시 띄운다.
   의존성 없음 · ES5 · window.InstallUX 로 노출.
   ========================================================================= */
(function () {
  if (typeof window === 'undefined' || window.InstallUX) return;

  /* ---------------- 문구 ---------------- */
  var STR = {
    ko: {
      title: '앱 설치',
      installing: '📲 앱을 설치 중입니다...',
      installingBody: '5~10초 후 폰 홈 화면에 아이콘이 생성됩니다.\n잠시만 기다려 주세요.',
      installingHint: '아직 아이콘이 안 보이나요? 홈 화면으로 나가서 위에서 아래로 한 번 당겨 새로고침한 뒤 다시 확인해 보세요.',
      done: '✅ 설치 완료!',
      doneBody: '홈 화면에서 앱을 열어보세요.\n주소창 없이 전체 화면으로 열립니다.',
      already: '✅ 이미 앱으로 설치되어 있어요',
      alreadyBody: '홈 화면의 아이콘으로 열면 주소창 없는 앱 화면으로 실행됩니다.',
      guideTitle: '앱 설치하는 방법',
      dismissed: '설치를 취소하셨어요. 직접 추가하려면 이렇게 하세요.',
      close: '닫기',
      ok: '확인',
      copy: '링크 복사',
      copied: '복사했어요 ✅',
      openChrome: '크롬으로 열기',
      openBrowser: 'Safari로 열기',
      note: {
        kakao: '지금 카카오톡 안에서 보고 계세요. 카카오톡 안에서는 앱 설치가 막혀 있어요.',
        naver: '지금 네이버 앱 안에서 보고 계세요. 앱 안 브라우저에서는 설치가 막혀 있어요.',
        instagram: '지금 인스타그램 안에서 보고 계세요. 앱 안 브라우저에서는 설치가 막혀 있어요.',
        facebook: '지금 페이스북·메신저 안에서 보고 계세요. 앱 안 브라우저에서는 설치가 막혀 있어요.',
        line: '지금 라인 안에서 보고 계세요. 앱 안 브라우저에서는 설치가 막혀 있어요.',
        daum: '지금 다음 앱 안에서 보고 계세요. 앱 안 브라우저에서는 설치가 막혀 있어요.',
        inapp: '지금 다른 앱 안의 브라우저에서 보고 계세요. 앱 안 브라우저에서는 설치가 막혀 있어요.',
        ios_inapp: '지금 아이폰 앱 안 브라우저에서 보고 계세요. Safari로 열어야 설치할 수 있어요.',
        ios: '아이폰은 Safari 공유 버튼으로 홈 화면에 추가합니다.',
        samsung: '삼성 인터넷 메뉴에서 홈 화면에 추가할 수 있어요.',
        android: '크롬 메뉴에서 앱을 설치할 수 있어요.',
        android_other: '지금 쓰시는 브라우저 메뉴에서 홈 화면에 추가할 수 있어요.',
        desktop: 'PC 브라우저 주소창의 설치 아이콘으로 설치할 수 있어요.'
      },
      steps: {
        kakao: ['오른쪽 위(또는 아래)에 있는 ⋮(점 세 개) 또는 ⋯ 버튼을 누르세요.', '“다른 브라우저로 열기”를 누르고 크롬을 고르세요.', '크롬이 열리면 “앱 다운로드”를 다시 누르면 설치됩니다.'],
        naver: ['오른쪽 위 ⋮ 를 누르세요.', '“다른 브라우저로 열기”를 누르세요.', '크롬이 열리면 “앱 다운로드”를 다시 누르세요.'],
        instagram: ['오른쪽 위 ⋯ 를 누르세요.', '“브라우저에서 열기”를 누르세요.', '브라우저가 열리면 “앱 다운로드”를 다시 누르세요.'],
        facebook: ['오른쪽 위 ⋯ 를 누르세요.', '“브라우저에서 열기”를 누르세요.', '브라우저가 열리면 “앱 다운로드”를 다시 누르세요.'],
        line: ['오른쪽 위 ⋯ 를 누르세요.', '“ブラウザで開く / 브라우저에서 열기”를 누르세요.', '브라우저가 열리면 “앱 다운로드”를 다시 누르세요.'],
        daum: ['오른쪽 위 ⋮ 또는 ⋯ 를 누르세요.', '“브라우저로 열기”를 누르세요.', '브라우저가 열리면 “앱 다운로드”를 다시 누르세요.'],
        inapp: ['오른쪽 위 ⋮ 또는 ⋯ 를 누르세요.', '“브라우저에서 열기”를 누르세요.', '브라우저가 열리면 “앱 다운로드”를 다시 누르세요.'],
        ios_inapp: ['오른쪽 위 ⋯ 를 누르세요.', '“Safari로 열기”를 누르세요.', 'Safari 공유 버튼(⬆️) → “홈 화면에 추가” → “추가”.'],
        ios: ['Safari 아래쪽 공유 버튼(⬆️ 네모)을 누르세요.', '아래로 내려 “홈 화면에 추가”를 누르세요.', '오른쪽 위 “추가”를 누르면 홈 화면에 앱 아이콘이 생깁니다.'],
        samsung: ['삼성 인터넷 오른쪽 아래(또는 위)의 ≡ 메뉴를 누르세요.', '“홈 화면에 추가”를 누르세요.', '“추가”를 누르면 홈 화면에 앱 아이콘이 생깁니다.'],
        android: ['크롬 오른쪽 위 ⋮ 를 누르세요.', '“앱 설치” 또는 “홈 화면에 추가”를 누르세요.', '“설치”를 누르면 홈 화면에 앱 아이콘이 생깁니다.'],
        android_other: ['브라우저 메뉴(⋮ 또는 ≡)를 여세요.', '“홈 화면에 추가”를 고르세요.', '“추가”를 누르면 홈 화면에 앱 아이콘이 생깁니다.'],
        desktop: ['주소창 오른쪽의 설치 아이콘(모니터↓)을 누르세요.', '없으면 ⋮ 메뉴 → “앱 설치”.', '“설치”를 누르면 앱처럼 열립니다.']
      }
    },
    en: {
      title: 'Install app',
      installing: '📲 Installing the app...',
      installingBody: 'The icon appears on your home screen in 5–10 seconds.\nPlease wait a moment.',
      installingHint: 'No icon yet? Go to your home screen and pull down once to refresh, then check again.',
      done: '✅ Installed!',
      doneBody: 'Open it from your home screen.\nIt runs full screen with no address bar.',
      already: '✅ Already installed',
      alreadyBody: 'Open it from the icon on your home screen to run it without the address bar.',
      guideTitle: 'How to install',
      dismissed: 'Install was cancelled. To add it yourself:',
      close: 'Close',
      ok: 'OK',
      copy: 'Copy link',
      copied: 'Copied ✅',
      openChrome: 'Open in Chrome',
      openBrowser: 'Open in Safari',
      note: {
        kakao: 'You are inside KakaoTalk. Installation is blocked in the in-app browser.',
        naver: 'You are inside the NAVER app. Installation is blocked in the in-app browser.',
        instagram: 'You are inside Instagram. Installation is blocked in the in-app browser.',
        facebook: 'You are inside Facebook or Messenger. Installation is blocked in the in-app browser.',
        line: 'You are inside LINE. Installation is blocked in the in-app browser.',
        daum: 'You are inside the Daum app. Installation is blocked in the in-app browser.',
        inapp: 'You are inside another app’s browser. Installation is blocked there.',
        ios_inapp: 'You are inside an iPhone app’s browser. Open it in Safari to install.',
        ios: 'On iPhone, use the Safari Share button to add it to your home screen.',
        samsung: 'In Samsung Internet, add it from the menu.',
        android: 'In Chrome, install it from the menu.',
        android_other: 'In your browser’s menu, choose Add to Home screen.',
        desktop: 'On a PC, use the install icon in the address bar.'
      },
      steps: {
        kakao: ['Tap ⋮ or ⋯ at the top right (or bottom).', 'Choose “Open in another browser” → Chrome.', 'In Chrome, tap “Install app” again to install.'],
        naver: ['Tap ⋮ at the top right.', 'Choose “Open in another browser”.', 'In Chrome, tap “Install app” again.'],
        instagram: ['Tap ⋯ at the top right.', 'Choose “Open in browser”.', 'In the browser, tap “Install app” again.'],
        facebook: ['Tap ⋯ at the top right.', 'Choose “Open in browser”.', 'In the browser, tap “Install app” again.'],
        line: ['Tap ⋯ at the top right.', 'Choose “Open in browser”.', 'In the browser, tap “Install app” again.'],
        daum: ['Tap ⋮ or ⋯ at the top right.', 'Choose “Open in browser”.', 'In the browser, tap “Install app” again.'],
        inapp: ['Tap ⋮ or ⋯ at the top right.', 'Choose “Open in browser”.', 'In the browser, tap “Install app” again.'],
        ios_inapp: ['Tap ⋯ at the top right.', 'Choose “Open in Safari”.', 'Safari Share (⬆️) → “Add to Home Screen” → “Add”.'],
        ios: ['Tap the Share button at the bottom of Safari (⬆️).', 'Scroll down and tap “Add to Home Screen”.', 'Tap “Add” — the app icon appears on your screen.'],
        samsung: ['Tap ≡ at the bottom right (or top) of Samsung Internet.', 'Tap “Add to Home screen”.', 'Tap “Add” — the app icon appears on your screen.'],
        android: ['Tap ⋮ at the top right of Chrome.', 'Tap “Install app” or “Add to Home screen”.', 'Tap “Install” — the app icon appears on your screen.'],
        android_other: ['Open your browser menu (⋮ or ≡).', 'Choose “Add to Home screen”.', 'Tap “Add” — the app icon appears on your screen.'],
        desktop: ['Click the install icon at the right of the address bar.', 'Or ⋮ menu → “Install app”.', 'Click “Install” to run it as an app.']
      }
    },
    ja: {
      title: 'アプリをインストール',
      installing: '📲 アプリをインストール中です...',
      installingBody: '5〜10秒でホーム画面にアイコンができます。\nそのままお待ちください。',
      installingHint: 'まだアイコンが見えないときは、ホーム画面で下に引いて更新してから確認してください。',
      done: '✅ インストール完了！',
      doneBody: 'ホーム画面からアプリを開いてください。\nアドレスバーなしの全画面で開きます。',
      already: '✅ すでにアプリとしてインストール済みです',
      alreadyBody: 'ホーム画面のアイコンから開くと、アドレスバーなしで起動します。',
      guideTitle: 'インストール方法',
      dismissed: 'インストールをキャンセルしました。手動で追加するには：',
      close: '閉じる',
      ok: 'OK',
      copy: 'リンクをコピー',
      copied: 'コピーしました ✅',
      openChrome: 'Chromeで開く',
      openBrowser: 'Safariで開く',
      note: {
        kakao: 'いまカカオトークの中です。アプリ内ブラウザではインストールできません。',
        naver: 'いまNAVERアプリの中です。アプリ内ブラウザではインストールできません。',
        instagram: 'いまInstagramの中です。アプリ内ブラウザではインストールできません。',
        facebook: 'いまFacebook・Messengerの中です。アプリ内ブラウザではインストールできません。',
        line: 'いまLINEの中です。アプリ内ブラウザではインストールできません。',
        daum: 'いまDaumアプリの中です。アプリ内ブラウザではインストールできません。',
        inapp: 'いま他のアプリ内ブラウザです。そこではインストールできません。',
        ios_inapp: 'iPhoneのアプリ内ブラウザです。Safariで開くとインストールできます。',
        ios: 'iPhoneはSafariの共有ボタンからホーム画面に追加します。',
        samsung: 'Samsung Internetのメニューから追加できます。',
        android: 'Chromeのメニューからインストールできます。',
        android_other: 'お使いのブラウザのメニューから「ホーム画面に追加」を選んでください。',
        desktop: 'PCはアドレスバー右のインストールアイコンから追加できます。'
      },
      steps: {
        kakao: ['右上（または下）の ⋮ / ⋯ をタップ。', '「他のブラウザで開く」→ Chrome を選択。', 'Chromeで「アプリを入れる」をもう一度タップ。'],
        naver: ['右上の ⋮ をタップ。', '「他のブラウザで開く」を選択。', 'Chromeで「アプリを入れる」をもう一度。'],
        instagram: ['右上の ⋯ をタップ。', '「ブラウザで開く」を選択。', 'ブラウザで「アプリを入れる」をもう一度。'],
        facebook: ['右上の ⋯ をタップ。', '「ブラウザで開く」を選択。', 'ブラウザで「アプリを入れる」をもう一度。'],
        line: ['右上の ⋯ をタップ。', '「ブラウザで開く」を選択。', 'ブラウザで「アプリを入れる」をもう一度。'],
        daum: ['右上の ⋮ / ⋯ をタップ。', '「ブラウザで開く」を選択。', 'ブラウザで「アプリを入れる」をもう一度。'],
        inapp: ['右上の ⋮ / ⋯ をタップ。', '「ブラウザで開く」を選択。', 'ブラウザで「アプリを入れる」をもう一度。'],
        ios_inapp: ['右上の ⋯ をタップ。', '「Safariで開く」を選択。', 'Safari共有（⬆️）→「ホーム画面に追加」→「追加」。'],
        ios: ['Safari下の共有ボタン（⬆️）をタップ。', '下にスクロールして「ホーム画面に追加」。', '右上「追加」でホーム画面にアイコンができます。'],
        samsung: ['Samsung Internet 右下（または上）の ≡ をタップ。', '「ホーム画面に追加」をタップ。', '「追加」でアイコンができます。'],
        android: ['Chrome右上の ⋮ をタップ。', '「アプリをインストール」または「ホーム画面に追加」。', '「インストール」でアイコンができます。'],
        android_other: ['ブラウザのメニュー（⋮ / ≡）を開く。', '「ホーム画面に追加」を選ぶ。', '「追加」でアイコンができます。'],
        desktop: ['アドレスバー右のインストールアイコンをクリック。', 'なければ ⋮ メニュー →「アプリをインストール」。', '「インストール」でアプリとして開きます。']
      }
    },
    es: {
      title: 'Instalar app',
      installing: '📲 Instalando la app...',
      installingBody: 'El icono aparece en tu pantalla de inicio en 5–10 segundos.\nEspera un momento.',
      installingHint: '¿Aún no ves el icono? Ve a la pantalla de inicio, desliza hacia abajo para actualizar y comprueba otra vez.',
      done: '✅ ¡Instalada!',
      doneBody: 'Ábrela desde tu pantalla de inicio.\nSe abre a pantalla completa, sin barra de direcciones.',
      already: '✅ Ya está instalada',
      alreadyBody: 'Ábrela desde el icono de tu pantalla de inicio para usarla sin barra de direcciones.',
      guideTitle: 'Cómo instalar',
      dismissed: 'Instalación cancelada. Para añadirla tú mismo:',
      close: 'Cerrar',
      ok: 'OK',
      copy: 'Copiar enlace',
      copied: 'Copiado ✅',
      openChrome: 'Abrir en Chrome',
      openBrowser: 'Abrir en Safari',
      note: {
        kakao: 'Estás dentro de KakaoTalk. La instalación está bloqueada en su navegador.',
        naver: 'Estás dentro de la app NAVER. La instalación está bloqueada en su navegador.',
        instagram: 'Estás dentro de Instagram. La instalación está bloqueada en su navegador.',
        facebook: 'Estás dentro de Facebook o Messenger. La instalación está bloqueada en su navegador.',
        line: 'Estás dentro de LINE. La instalación está bloqueada en su navegador.',
        daum: 'Estás dentro de la app Daum. La instalación está bloqueada en su navegador.',
        inapp: 'Estás en el navegador de otra app. Ahí no se puede instalar.',
        ios_inapp: 'Estás en el navegador de una app de iPhone. Ábrelo en Safari para instalar.',
        ios: 'En iPhone, usa Compartir de Safari para añadirla a inicio.',
        samsung: 'En Samsung Internet, añádela desde el menú.',
        android: 'En Chrome, instálala desde el menú.',
        android_other: 'En el menú de tu navegador elige Añadir a pantalla de inicio.',
        desktop: 'En PC, usa el icono de instalar de la barra de direcciones.'
      },
      steps: {
        kakao: ['Toca ⋮ o ⋯ arriba (o abajo).', 'Elige “Abrir en otro navegador” → Chrome.', 'En Chrome, toca “Instalar app” otra vez.'],
        naver: ['Toca ⋮ arriba a la derecha.', 'Elige “Abrir en otro navegador”.', 'En Chrome, toca “Instalar app” otra vez.'],
        instagram: ['Toca ⋯ arriba a la derecha.', 'Elige “Abrir en el navegador”.', 'En el navegador, toca “Instalar app” otra vez.'],
        facebook: ['Toca ⋯ arriba a la derecha.', 'Elige “Abrir en el navegador”.', 'En el navegador, toca “Instalar app” otra vez.'],
        line: ['Toca ⋯ arriba a la derecha.', 'Elige “Abrir en el navegador”.', 'En el navegador, toca “Instalar app” otra vez.'],
        daum: ['Toca ⋮ o ⋯ arriba a la derecha.', 'Elige “Abrir en el navegador”.', 'En el navegador, toca “Instalar app” otra vez.'],
        inapp: ['Toca ⋮ o ⋯ arriba a la derecha.', 'Elige “Abrir en el navegador”.', 'En el navegador, toca “Instalar app” otra vez.'],
        ios_inapp: ['Toca ⋯ arriba a la derecha.', 'Elige “Abrir en Safari”.', 'Compartir (⬆️) → “Añadir a inicio” → “Añadir”.'],
        ios: ['Toca Compartir abajo en Safari (⬆️).', 'Baja y toca “Añadir a pantalla de inicio”.', 'Toca “Añadir”: el icono aparece en tu pantalla.'],
        samsung: ['Toca ≡ abajo a la derecha (o arriba) en Samsung Internet.', 'Toca “Añadir a pantalla de inicio”.', 'Toca “Añadir”: el icono aparece en tu pantalla.'],
        android: ['Toca ⋮ arriba a la derecha en Chrome.', 'Toca “Instalar app” o “Añadir a pantalla de inicio”.', 'Toca “Instalar”: el icono aparece en tu pantalla.'],
        android_other: ['Abre el menú del navegador (⋮ o ≡).', 'Elige “Añadir a pantalla de inicio”.', 'Toca “Añadir”: el icono aparece en tu pantalla.'],
        desktop: ['Haz clic en el icono de instalar de la barra de direcciones.', 'Si no está: menú ⋮ → “Instalar app”.', 'Haz clic en “Instalar” para abrirla como app.']
      }
    }
  };

  /* ---------------- 상태 ---------------- */
  var lang = 'ko';
  var deferred = null;
  var overlay = null;
  var hintTimer = null;
  var closeTimer = null;

  function normLang(l) {
    l = String(l || '').slice(0, 2).toLowerCase();
    return STR[l] ? l : null;
  }
  function t(key) {
    var pack = STR[normLang(lang) || 'en'] || STR.en;
    return pack[key];
  }
  function noteFor(key) { return t('note')[key] || ''; }
  function stepsFor(key) { return t('steps')[key] || t('steps').android; }

  function ua() { return navigator.userAgent || ''; }
  function isStandalone() {
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
      if (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) return true;
      if (navigator.standalone === true) return true;
    } catch (e) {}
    return false;
  }
  function isIOS() {
    return /iPad|iPhone|iPod/.test(ua()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function detect() {
    if (isStandalone()) return 'installed';
    var u = ua();
    var inapp =
      /KAKAOTALK/i.test(u) ? 'kakao' :
      /NAVER\(inapp/i.test(u) ? 'naver' :
      /Instagram/i.test(u) ? 'instagram' :
      /FBAN|FBAV|FB_IAB|Messenger/i.test(u) ? 'facebook' :
      /Line\//i.test(u) ? 'line' :
      /DaumApps/i.test(u) ? 'daum' :
      /everytime|Twitter|Snapchat|TikTok|musical_ly|BAND/i.test(u) ? 'inapp' : '';
    if (isIOS()) return inapp ? 'ios_inapp' : 'ios';
    if (inapp) return inapp;
    if (/SamsungBrowser/i.test(u)) return 'samsung';
    if (/Android/i.test(u)) return /Chrome\/|CriOS|EdgA/i.test(u) ? 'android' : 'android_other';
    if (/Mobile/i.test(u)) return 'android_other';
    return 'desktop';
  }
  function appUrl() {
    try {
      var link = document.querySelector('link[rel="manifest"]');
      if (link) {
        var abs = new URL(link.getAttribute('href'), location.href);
        return abs.origin + abs.pathname.replace(/[^/]*$/, '');
      }
    } catch (e) {}
    return location.origin + location.pathname;
  }
  function intentUrl() {
    var base = appUrl();
    var host = base.replace(/^https?:\/\//, '');
    return 'intent://' + host + '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' +
      encodeURIComponent(base) + ';end';
  }

  /* ---------------- 스타일 ---------------- */
  function injectStyle() {
    if (document.getElementById('installux-style')) return;
    var css = '' +
      '#installux-root{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:18px;' +
        'background:rgba(6,10,20,.62);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);' +
        'font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",system-ui,sans-serif;}' +
      '#installux-root *{box-sizing:border-box;}' +
      '.iux-card{position:relative;width:100%;max-width:380px;max-height:88vh;overflow:auto;background:#fff;color:#111827;' +
        'border-radius:20px;padding:22px 20px 18px;box-shadow:0 24px 70px -20px rgba(0,0,0,.55);text-align:center;' +
        'animation:iux-in .18s ease-out;}' +
      '@keyframes iux-in{from{transform:translateY(10px) scale(.98);opacity:0}to{transform:none;opacity:1}}' +
      '.iux-x{position:absolute;top:10px;right:10px;width:34px;height:34px;border:0;border-radius:50%;background:#f1f5f9;' +
        'color:#475569;font-size:16px;line-height:1;cursor:pointer;}' +
      '.iux-ico{font-size:34px;line-height:1;margin:2px 0 10px;}' +
      '.iux-h{margin:0 0 6px;font-size:18px;font-weight:800;letter-spacing:-.02em;color:#0f172a;}' +
      '.iux-p{margin:0;font-size:13.5px;line-height:1.6;color:#4b5563;white-space:pre-line;}' +
      '.iux-note{margin:14px 0 0;padding:10px 12px;border-radius:12px;background:#fff7ed;color:#9a3412;' +
        'font-size:12.5px;line-height:1.55;text-align:left;font-weight:600;}' +
      '.iux-steps{margin:14px 0 0;padding:0;list-style:none;text-align:left;}' +
      '.iux-steps li{display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-top:1px solid #f1f5f9;' +
        'font-size:13px;line-height:1.5;color:#374151;}' +
      '.iux-steps li:first-child{border-top:0;}' +
      '.iux-n{flex:0 0 auto;width:20px;height:20px;margin-top:1px;border-radius:50%;background:#eef2ff;color:#4338ca;' +
        'font-size:11.5px;font-weight:800;display:flex;align-items:center;justify-content:center;}' +
      '.iux-url{margin:14px 0 0;padding:9px 10px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;' +
        'font-size:11.5px;color:#64748b;word-break:break-all;text-align:left;}' +
      '.iux-btn{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;margin-top:8px;padding:13px 14px;' +
        'border:0;border-radius:14px;font-size:14.5px;font-weight:800;cursor:pointer;font-family:inherit;text-decoration:none;' +
        '-webkit-tap-highlight-color:transparent;}' +
      '.iux-btn.primary{background:#111827;color:#fff;}' +
      '.iux-btn.primary:active{transform:scale(.99);}' +
      '.iux-btn.ghost{background:#f1f5f9;color:#334155;}' +
      '.iux-spin{width:42px;height:42px;margin:6px auto 14px;border-radius:50%;' +
        'border:4px solid #e5e7eb;border-top-color:#2563eb;animation:iux-spin .9s linear infinite;}' +
      '@keyframes iux-spin{to{transform:rotate(360deg)}}' +
      '.iux-hint{margin:14px 0 0;font-size:12px;line-height:1.55;color:#64748b;text-align:left;' +
        'background:#f8fafc;border-radius:10px;padding:10px;}';
    var st = document.createElement('style');
    st.id = 'installux-style';
    st.appendChild(document.createTextNode(css));
    document.head.appendChild(st);
  }

  /* ---------------- 오버레이 ---------------- */
  function close() {
    if (hintTimer) { clearTimeout(hintTimer); hintTimer = null; }
    if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null;
  }
  function shell(inner) {
    injectStyle();
    close();
    overlay = document.createElement('div');
    overlay.id = 'installux-root';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    var card = document.createElement('div');
    card.className = 'iux-card';
    card.innerHTML = inner;
    var x = document.createElement('button');
    x.type = 'button';
    x.className = 'iux-x';
    x.setAttribute('aria-label', t('close'));
    x.textContent = '✕';
    x.addEventListener('click', close);
    card.appendChild(x);
    overlay.appendChild(card);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    document.body.appendChild(overlay);
    var onKey = function (e) { if (e.key === 'Escape') { document.removeEventListener('keydown', onKey); close(); } };
    document.addEventListener('keydown', onKey);
    return card;
  }
  function btn(label, kind, fn) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'iux-btn ' + (kind || 'primary');
    b.textContent = label;
    b.addEventListener('click', fn);
    return b;
  }
  function copyLink() {
    var url = appUrl();
    var done = function () {
      var el = document.getElementById('iux-copy');
      if (el) el.textContent = t('copied');
    };
    function legacy() {
      try {
        var ta = document.createElement('textarea');
        ta.value = url; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); document.body.removeChild(ta); done();
      } catch (e) {}
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, legacy);
      } else legacy();
    } catch (e) { legacy(); }
  }

  function showAlready() {
    var c = shell('<div class="iux-ico">✅</div><h2 class="iux-h">' + t('already') + '</h2>' +
      '<p class="iux-p">' + t('alreadyBody') + '</p>');
    c.appendChild(btn(t('ok'), 'primary', close));
  }

  function showInstalling() {
    var c = shell('<div class="iux-spin" aria-hidden="true"></div>' +
      '<h2 class="iux-h" id="iux-installing">' + t('installing') + '</h2>' +
      '<p class="iux-p">' + t('installingBody') + '</p>' +
      '<p class="iux-hint" id="iux-hint" style="display:none">' + t('installingHint') + '</p>');
    hintTimer = setTimeout(function () {
      var h = document.getElementById('iux-hint');
      if (h) h.style.display = '';
    }, 12000);
  }

  function showDone() {
    var c = shell('<div class="iux-ico">🎉</div><h2 class="iux-h" id="iux-done">' + t('done') + '</h2>' +
      '<p class="iux-p">' + t('doneBody') + '</p>');
    c.appendChild(btn(t('ok'), 'primary', close));
    if (closeTimer) clearTimeout(closeTimer);
    closeTimer = setTimeout(close, 14000);
  }

  function showGuide(opts) {
    opts = opts || {};
    var key = opts.platform || detect();
    if (key === 'installed') return showAlready();
    var steps = stepsFor(key);
    var note = noteFor(key);
    var isInApp = /^(kakao|naver|instagram|facebook|line|daum|inapp)$/.test(key);
    var html = '<div class="iux-ico">📲</div><h2 class="iux-h">' + t('guideTitle') + '</h2>';
    if (opts.dismissed) html += '<p class="iux-p">' + t('dismissed') + '</p>';
    if (note) html += '<p class="iux-note">' + note + '</p>';
    html += '<ol class="iux-steps">';
    for (var i = 0; i < steps.length; i++) {
      html += '<li><span class="iux-n">' + (i + 1) + '</span><span>' + steps[i] + '</span></li>';
    }
    html += '</ol>';
    html += '<div class="iux-url">' + appUrl() + '</div>';
    var c = shell(html);
    if (isInApp) {
      var opener = document.createElement('a');
      opener.className = 'iux-btn primary';
      opener.href = intentUrl();
      opener.target = '_blank';
      opener.rel = 'noopener';
      opener.textContent = '🌐 ' + t('openChrome');
      c.appendChild(opener);
    } else if (key === 'ios_inapp') {
      c.appendChild(btn('🧭 ' + t('openBrowser'), 'primary', function () { close(); }));
    }
    var cp = btn('🔗 ' + t('copy'), 'ghost', copyLink);
    cp.id = 'iux-copy';
    c.appendChild(cp);
    c.appendChild(btn(t('close'), 'ghost', close));
  }

  /* ---------------- 설치 실행 ---------------- */
  function start() {
    if (isStandalone()) return showAlready();
    if (!deferred) return showGuide();
    var dp = deferred;
    deferred = null;
    try {
      dp.prompt();
      var choice = dp.userChoice;
      if (choice && choice.then) {
        choice.then(function (r) {
          if (r && r.outcome === 'accepted') showInstalling();
          else showGuide({ dismissed: true });
        }).catch(function () { showGuide(); });
      } else {
        showInstalling();
      }
    } catch (e) {
      showGuide();
    }
  }

  /* ---------------- 이벤트 ---------------- */
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', function (e) {
      try { e.preventDefault(); } catch (err) {}
      deferred = e;
    });
    window.addEventListener('appinstalled', function () {
      deferred = null;
      showDone();
    });
    try {
      var mq = window.matchMedia && window.matchMedia('(display-mode: standalone)');
      if (mq && mq.addEventListener) {
        mq.addEventListener('change', function (ev) { if (ev.matches) showDone(); });
      }
    } catch (e) {}
    var guess = normLang(document.documentElement.getAttribute('lang') || navigator.language || 'ko');
    if (guess) lang = guess;
  }

  window.InstallUX = {
    start: start,
    guide: showGuide,
    installing: showInstalling,
    done: showDone,
    close: close,
    setLang: function (l) { var n = normLang(l); if (n) lang = n; return lang; },
    platform: detect,
    isStandalone: isStandalone,
    hasPrompt: function () { return !!deferred; },
    url: appUrl
  };
})();
