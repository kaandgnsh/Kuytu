# Kuytu — Eski teknik şartname arşivi

> **DURUM: GEÇERSİZ / TARİHSEL.** Bu dosya önceki mimari araştırmalarını ve karar taslaklarını korumak için tutulur. Yeni geliştirmelerde normatif kaynak değildir.

## Güncel ve yetkili belgeler

1. [Ürün Kararları ve Gereksinimler](docs/PRODUCT_DECISIONS.md) — kullanıcının onayladığı ürün kapsamı, varsayılanlar ve teknik doğrulama koşulları.
2. [Gecko Geçiş Planı](docs/GECKO_MIGRATION_PLAN.md) — Firefox ESR kaynak kodu fork'una geçiş envanteri ve aşamaları.
3. [Aktif Geliştirme Planı](NEXT_ACTIONS.md) — sıradaki mühendislik işleri ve bloklayıcılar.

## Mimari hüküm

Kuytu, **Mozilla Firefox ESR kaynak kodunu temel alan, Gecko motorlu bağımsız bir masaüstü tarayıcısıdır.** Firefox/LibreWolf eklentisi değildir. İlk hedef Arch tabanlı Linux'tur; daha geniş Linux desteği, Windows ve macOS sonraki aşamalardadır.

Aşağıdaki eski yaklaşımlar hedef mimari değildir:

- PySide6 / QtWebEngine / Chromium tabanlı masaüstü kabuğu.
- QtWebEngine'e özgü profil, sekme yaşam döngüsü ve ağ API'leri.
- Eski Firefox WebExtension/Native Messaging prototiplerinin doğrulanmadan çalışan ürün özelliği sayılması.
- LibreWolf'a özel profil yolları veya dağıtım yamalarına çalışma zamanı bağımlılığı.

## Tarihsel kaynak

Bu dosyanın önceki kapsamlı taslak ve araştırma içeriği Git geçmişinde korunmaktadır:
[Önceki SPEC.md sürümü](https://github.com/kaandgnsh/Kuytu/blob/2afe35e8e70a73621e4850c3628eae598ecb6a4e/SPEC.md).

## Uygulama kuralı

Ürün kararı, kodlanmış özellik, test edilmiş özellik ve yayımlanmış özellik birbirinden ayrı tutulmalıdır. Bir gereksinimin PRODUCT_DECISIONS.md içinde bulunması uygulandığı anlamına gelmez. Gecko sürümünde gerçek test ve doğrulama olmadan özellik tamamlandı işaretlenemez.
