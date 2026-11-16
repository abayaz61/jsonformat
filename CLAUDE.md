# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> Bu dosyadaki açıklamalar Türkçedir; kod, komut ve teknik terimler İngilizce bırakılmıştır.

## Proje Özeti

JSON formatter / validator / tree viewer. **Tek bir statik Next.js build'i** hem web'de (PWA, `jsonformat.info`) hem de Tauri v2 ile sarmalanarak masaüstünde (Windows/Linux) çalışır. Sunucu tarafı yoktur — `output: "export"`, tüm mantık istemcide.

## Komutlar

**Önemli: npm project root repo kökü değil, `src/` klasörüdür.** `package.json`, `node_modules`, `next.config.ts`, `tsconfig.json`, `public/`, `src-tauri/` hepsi `src/` içindedir. Tüm npm komutları `cd src` sonrası çalıştırılır.

```powershell
cd src
npm install
npm run dev              # Next.js dev server → localhost:3000
npm run build            # statik export → src/out
npm run lint             # eslint (aşağıdaki "Bilinen durumlar"a bak)
npm run serve            # üretilen src/out klasörünü lokalde servis et
npm run tauri:dev        # Tauri debug (Next'i 3001 portunda ayağa kaldırır)
npm run tauri:build      # msi + nsis + deb + appimage
```

### Test

`package.json` içinde **test script'i yoktur**. Testler `node:test` ile yazılmıştır ve `.ts` kaynaklarını doğrudan import eder; Node 24'ün yerleşik TypeScript type-stripping özelliği sayesinde ek araç gerekmez:

```powershell
cd src
node --test utils/jwt.test.js          # tek dosya
node --test "utils/**/*.test.js"       # tümü
```

Test dosyaları kaynak dosyanın yanında durur (`utils/jwt.ts` ↔ `utils/jwt.test.js`). `sessionState.ts` gibi modüller storage nesnelerini global'den okumak yerine **parametre olarak alır** (`StorageLike`) — testlerin DOM olmadan çalışmasının sebebi budur; yeni kod yazarken bu deseni koru.

### Deploy

`deploy/deploy.ps1` (ayrıca `deploy_windows.ps1` / `deploy_mac.ps1` — sadece path separator'ları farklı) Next build alır, `src/out`'u tar'layıp SSH ile sunucuya atar, Nginx + Let's Encrypt kurulumunu ve SSL yenileme cron'unu yönetir. Nginx config'leri `deploy/nginx-initial.conf` ve `deploy/nginx-ssl.conf`. Script sunucu IP'si ve domain'i sabit tutar; CI yoktur, deploy manueldir.

## Mimari

### Durum akışı

Routing yoktur; `src/app/page.tsx` tek client component olarak **tüm uygulama durumunu birleştiren tek yerdir**. `layout.tsx` provider'ları sarar: `SettingsProvider > ThemeProvider > LanguageProvider`.

`page.tsx` şunları birbirine bağlar: `useJsonFormatter` (içerik + validation), `useSettings` (kalıcılık), `useLanguage` (`t`), `useFullscreen` ve 8 adet `useLocalStorage` (zoom + filtre bayrakları).

`useJsonFormatter` sadece `content` ve `validation` tutar. Dikkat: döndürdüğü `setContent` düz bir setter **değildir** — girdi JSON olarak parse edilemezse `parseJwt` denenir ve başarılıysa içerik çözülmüş JWT JSON'u ile **değiştirilir**. `format()` üç kademeli davranır: `formatJson` → hata alırsa `partialFormatJson` → o da olmazsa `false`; `page.tsx` bu üç sonucu success/warning/error toast'larına eşler.

`useLocalStorage`, `useSyncExternalStore` üzerine kuruludur ve hem native `storage` event'ini hem de kendi tetiklediği `local-storage:${key}` custom event'ini dinler — aynı key'i kullanan hook'lar tek sekme içinde de senkron kalır.

### Görünüm sekmeleri (`ViewTab`)

`activeTab` local state'tir (URL'de veya localStorage'da tutulmaz). Prop sözleşmeleri **aynı değildir**:

| Sekme | Bileşen | Bağ |
|---|---|---|
| editor | `JsonEditor` | controlled — düzenlemeler `content`'e geri akar |
| tree / query | `JsonTree` / `JsonQuery` | salt okunur, `content`'i tüketir |
| diff / converter | `JsonDiff` / `JsonConverter` | `initialContent` ile **fork** eder; düzenlemeler ana içeriğe dönmez |

### JSON pipeline (`utils/jsonOperations.ts`)

Uygulamanın ayırt edici özelliği bilerek hoşgörülü olan parse zinciridir. `buildParseCandidates` sırayla dener: çözülmüş JWT → ham girdi → sondaki çöpü kırpma → `repairJsonLikeInput` (bare-word değerleri tırnaklayan state machine, `{"status": Error}` → `{"status":"Error"}`) → NDJSON'u array'e sarma (eksik virgülleri enjekte ederek). Ardından `expandJsonStrings` string içine gömülü JSON'ları gerçek nesneye açar, sonra `applyFilters` çalışır.

`FormatOptions` bayrakları sabit sırayla uygulanır: `ignoreNull` → `ignoreDefaultDates` → `ignoreZeros` → `ignoreEmptyArrays` → `convertDotNetDates` (`/Date(…)/` → okunabilir tarih) → `trim`.

### Platform soyutlaması (`utils/tauri.ts`)

Masaüstü runtime'ını bilen **tek dosya**. `isTauri()` = `'__TAURI_INTERNALS__' in window` — build flag'i yok, aynı statik bundle her iki ortama hizmet eder. Tüm `@tauri-apps/*` import'ları branch içinde **dinamik `await import()`** ile yapılır, böylece web bundle'ı bu paketleri yüklemez. `clipboard`, `fileSystem`, `dialog`, `openExternal` namespace'lerinin her birinin Tauri ve web yolu vardır; `clipboard.ts` / `fileOperations.ts` bunların ince sarmalayıcılarıdır.

Rust tarafı (`src/src-tauri/src/lib.rs`) kasıtlı olarak incedir: custom command yoktur, sadece plugin kaydı ve debug'da devtools açma. **Yeni özellik Rust'a değil TS'e yazılır.**

### Monaco

Monaco **CDN'den yüklenir** (`@monaco-editor/react` varsayılanı → `cdn.jsdelivr.net`). Kodda hiçbir yerde `loader.config(...)` çağrısı yok; `layout.tsx` preconnect ediyor, Tauri CSP'si jsdelivr'a izin veriyor. `monaco-editor` paketi **devDependency**'dir, sadece `import type` içindir — bundle'a girmez.

Dört ayrı Monaco yüzeyi var: `JsonEditor`, `JsonQuery` (sql + salt okunur sonuç), `JsonDiff` (`DiffEditor`), `JsonConverter` (iki editor). Hepsi `utils/monacoTheme.ts` üzerinden ortak temayı kullanır. `defineMonacoTheme` **her çağrıda yeni ve benzersiz bir tema adı üretir** (`custom-${color}-${mode}-v${n}`) — bu, Monaco'nun stale tema cache'ini aşmak için bilinçli bir tercihtir, "gereksiz" diye sadeleştirme.

`JsonEditor`'da anahtarların **değer tipine göre** renklendirilmesi Monaco tokenizer'ıyla yapılamadığı için elle yazılmış bir JSON parser (`collectJsonKeyDecorations`) decoration üretir; renkler CSS custom property'lerinden gelir.

JWT ve epoch hover'ları **tek** bir hover provider'da sıralı denenir (`utils/jwt.ts` → `utils/epochHover.ts`), `JsonEditor.tsx` içinde register edilir ve unmount'ta dispose edilir.

**Zoom ve Monaco:** İçerik alanı zoom'u `page.tsx` içinde `.content-panels` üzerine `transform: scale()` olarak uygulanır. Monaco transform altında popup'ları (hover, öneri listesi) yanlış konumlar: ölçtüğü ölçekli boyutu ölçeksiz koordinatta kullanır. Bu yüzden **her Monaco editörü `components/ui/ZoomNeutral` ile sarılır** (dış ölçeği geri alır) ve zoom editöre seçenek olarak verilir: `fontSize: scaledFontSize(...)` + `...scaledEditorChrome(zoomLevel, padding)` (`utils/zoom.ts`). Zoom değeri `useContentZoom()` hook'undan okunur. Yeni bir Monaco yüzeyi eklerken bu üçünü de uygula. Ctrl+tekerlek `page.tsx`'te window capture'da yakalanır, çünkü Monaco tekerlek olaylarını tüketir.

**Monaco iç API yaması:** `utils/monacoHover.ts` → `fitContentHoverToEditor`, `JsonEditor`'da hover kutusunun Monaco'daki sabit `max(editör/4, 250px)` sınırını editör alanına göre açar. Bunu yaparken Monaco'nun **dışa açık olmayan** `ContentHoverWidget` metotlarını (`_updateMaxDimensions`, `_availableVerticalSpaceAbove/Below`) yamalar. Bu adlar CDN'deki 0.55.1 build'inde minify edilmemiştir. İç yapı beklenenden farklıysa yama hiçbir şeye dokunmaz ve 250px'lik varsayılana döner. **Monaco sürümü değişince** (CDN sürümü `@monaco-editor/loader`'dan gelir) JWT hover'ının 100%'de kaydırmasız açıldığını kontrol et.

### Tema

`ThemeContext` tek DOM yan etkisi olarak `document.documentElement`'e `data-theme` (light/dark) ve `data-color` (21 palet) yazar; geri kalan her şey `app/globals.css` (~2700 satır) içindeki CSS değişkenleridir.

**Yeni renk teması eklemek 3 dosyaya dokunmayı gerektirir:** `types/index.ts` (`ColorTheme` union), `app/globals.css` (light + dark blokları), `utils/monacoTheme.ts` (`colorThemeTokens` + `themeBackgroundMap`).

### i18n

`locales/{en,tr,de,fr,it,zh}.json` dosyalarının **altısı da** `LanguageContext.tsx` içinde statik import edilir — lazy loading yok, hepsi ana bundle'da. Sözleşme `types/index.ts` içindeki `TranslationStrings` interface'idir; yeni UI metni eklerken interface + 6 locale dosyası birlikte güncellenmelidir.

Dil seçimi **yalnızca localStorage**'dan gelir. `?lang=xx` linkleri SEO metadata'sında ve `SeoContent`'te görünse de hiçbir kod bu query param'ı okumaz; `navigator.language` algılaması da yoktur, varsayılan her zaman `'en'`'dir.

### Depolama anahtarları

localStorage: `json-formatter-theme`, `json-formatter-language`, `json-formatter-settings`, `json-formatter-content`, `json-formatter-tabs-store`, `json-formatter-zoom`, `json-formatter-auto-format`, `json-formatter-ignore-null`, `json-formatter-ignore-dates`, `json-formatter-ignore-zeros`, `json-formatter-convert-dotnet-dates`, `json-formatter-ignore-empty-arrays`, `json-formatter-trim`, `json-query-last-sql`, `json-query-history`, `json-query-view-mode`, `json-formatter-welcome-shown`, `json-formatter-privacy-acknowledged`, `pwa-install-postponed-until`

sessionStorage: `json-formatter-tab-id`, `json-formatter-tab-content`

`sessionState.ts` sekme başına içerik izolasyonu uygular: sekmenin kendi içeriği sessionStorage'da, son aktif içerik localStorage'da, sekme geçmişi ise en fazla 10 kayıtlık bir store'da tutulur.

## Bilinen durumlar ve tuzaklar

Bunlar tespit edilmiş gerçek durumlardır — "bozuk" sanıp kendiliğinden düzeltmeye kalkma, önce sor.

- **Lint temiz değil.** Mevcut baseline: 13 error + 10 warning (`lib/gtag.ts` içinde `any` kullanımları, `converters.ts` ve `sessionState.ts` içinde `prefer-const`). Yeni hata eklemediğinden emin olmak için değişiklik öncesi/sonrası sayıyı karşılaştır.
- **`utils/jsonOperations.test.js` şu an başarısız.** Sebep mantık hatası değil: `jsonOperations.ts` içindeki `import { parseJwt } from './jwt'` uzantısızdır; webpack çözer ama Node'un ESM resolver'ı çözemez (`ERR_MODULE_NOT_FOUND`). Diğer 32 test geçer.
- **Tauri dev portu 3001'dir**, 3000 değil (`tauri.conf.json` → `devUrl` + `beforeDevCommand`). `README.md` ve `.agent/workflows/tauri-build.md` hâlâ 3000 yazıyor; dokümanlar yanlış.
- **Turbopack kullanma.** `dev` ve `build` script'leri bilinçli olarak `--webpack` içerir; `next.config.ts` içinde alasql'i tarayıcı bundle'ına yönlendiren webpack-only bir alias var (varsayılan `alasql.fs.js` entry'si react-native modülleri çeker). Turbopack SQL query özelliğini bozar.
- **Kod üreticileri iki yerde ve farklı çıktı veriyor.** `utils/converters.ts` (Converter sekmesi) Dart destekler, Rust desteklemez; `components/ExportModal/ExportModal.tsx` kendi bağımsız üreteç setine sahiptir, Rust destekler, Dart desteklemez. "JSON → TypeScript" hangi yoldan gidildiğine göre farklı çıktı üretir. Bu alanda değişiklik yaparken iki tarafı da kontrol et.
- **`converter` ve `diff` çeviri blokları sadece `en.json` ve `tr.json`'da var.** `TranslationStrings`'te bu yüzden opsiyoneller; call site'lar `t.diff?.swap ?? 'Yer Değiştir'` şeklinde Türkçe fallback kullanır. `JsonConverter.tsx` içinde hâlâ hardcoded Türkçe metinler var.
- **`src/json-formatter/` ölü koddur** — `app/components/InstallPrompt.tsx`'in kopyasıdır, hiçbir yerden import edilmez.
- **`Settings.theme` ve `Settings.language` alanları kullanılmıyor.** Gerçek tema ve dil kendi context'lerinde, kendi localStorage anahtarlarında yaşar. `updateSettings` hiçbir yerden çağrılmıyor.
- **`sql-formatter` paketi bağımlılıklarda ama hiç import edilmiyor**; `JsonQuery.tsx` kendi `beautifySql()` implementasyonunu kullanır.
- **İki kopyala butonu soyutlamayı atlıyor:** `JsonQuery.handleCopyResult` ve `ExportModal.handleCopy` doğrudan `navigator.clipboard.writeText` çağırır, Tauri clipboard plugin'ini kullanmaz.
- `epochHover.ts` içindeki "Local" satırı uygulama dilinden bağımsız olarak `toLocaleString('tr-TR')` ile biçimlenir.
- `utils/jwt.ts` içindeki `formatJwtTimeClaims` şu an identity fonksiyonudur (kalıntı).

## Commit ve dokümantasyon

Commit mesajları Türkçe ve Conventional Commits formatındadır (mevcut geçmişe bak). Kullanıcı ayarı gereği trailer olarak `Co-Authored-By: abdullah.ayaz@matriksdata.com` eklenir; Claude/Anthropic imzası kullanılmaz.

`README.md` kurulum/derleme adımlarını, `docs/tasks.md` özellik durumunu, `.agent/workflows/tauri-build.md` derleme workflow'unu kapsar. Bu alanları etkileyen bir değişiklik yaptıysan ilgili dosyayı da güncelle.
