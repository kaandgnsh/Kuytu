# Gecko çalışma ağacı

Bu klasör Firefox kaynak kodunu içermez. Mozilla kaynak kodu Kuytu deposuna vendored/subtree olarak kopyalanmamalıdır.

## Hazırlama

Depo kökünden:

```bash
bash scripts/prepare-gecko-worktree.sh
```

İsteğe bağlı olarak farklı bir hedef dizin verilebilir:

```bash
bash scripts/prepare-gecko-worktree.sh /path/to/gecko-esr153
```

Hazırlayıcı:
- `gecko/UPSTREAM.candidate` içindeki incelenmiş tam commit SHA'sını kullanır; hareketli dalın güncel ucunu körlemesine checkout etmez.
- Mozilla'nın resmi GitHub aynasından yalnızca ayrı bir çalışma dizinine checkout yapar.
- Hedef dizin zaten varsa üzerine yazmaz.
- 30 GB altı boş disk alanında durur.
- Checkout SHA'sını doğrular ve çalışma dizinine `KUYTU_UPSTREAM_CANDIDATE.lock` yazar.

**Önemli:** Bu yalnızca aday kaynak ağacını hazırlar. ESR 153.9.0 release tag'i ile karşılaştırma, kalıcı pin onayı, bootstrap, derleme ve çalışma testi henüz tamamlanmış sayılmaz.

## Derleme

Derlemeden önce Mozilla'nın güncel [Linux build guide](https://source.firefox.dev/docs/setup/linux_build.html) belgesini izle. Build host bağımlılıklarını kurduktan sonra Firefox kaynak ağacında:

```bash
./mach bootstrap
./mach build
./mach run
```

İlk tam derleme uzun sürebilir ve 30 GB minimumun üzerinde boş alan gerektirebilir. Başarılı sayılması için `./mach build` çıktısında başarı mesajı ve `./mach run` ile açılan gerçek uygulama doğrulanmalıdır. Build logu, mozconfig, compiler/Rust/Python sürümleri ve commit SHA birlikte saklanmalıdır.

Mozilla kaynak kodunun MPL-2.0 ve üçüncü taraf lisans bildirimleri upstream çalışma ağacında korunmalıdır.
