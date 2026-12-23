#!/usr/bin/env bash
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
source_dir="${HOME}/src/kuytu-firefox-esr153"
expected="$(awk -F': ' '/^release_commit: / { print $2; exit }' "$repo_root/gecko/UPSTREAM.lock")"

echo "Kuytu Gecko ilk kurulum sihirbazı"
echo "Kaynak: Firefox ESR 153.9.0"
echo "Hedef: $source_dir"
echo "Bu işlem kaynak kodunu indirir, Mozilla build bağımlılıklarını kurmayı teklif eder ve Kuytu'yu derler."
echo "Checkout için en az 45 GiB, derleme için en az 20 GiB boş alan gerekir."

bash "$repo_root/scripts/gecko-preflight.sh" "$source_dir"

if [[ ! -d "$source_dir" ]]; then
  bash "$repo_root/scripts/gecko-checkout.sh" "$source_dir"
else
  actual="$(git -C "$source_dir" rev-parse HEAD 2>/dev/null || true)"
  [[ "$actual" == "$expected" ]] || {
    printf 'Kaynak klasörü beklenen ESR commitinde değil. Beklenen: %s / Bulunan: %s\n' "$expected" "$actual" >&2
    exit 1
  }
  bash "$repo_root/scripts/gecko-preflight.sh" --build "$source_dir"
fi

if ! command -v rsvg-convert >/dev/null 2>&1; then
  echo "Kuytu ikonlarını üretmek için librsvg gerekiyor."
  read -r -p "CachyOS/Arch üzerinde sudo pacman -S --needed librsvg çalıştırılsın mı? [y/N] " answer
  [[ "$answer" == [yY] || "$answer" == [yY][eE][sS] ]] || {
    echo "librsvg kurulmadan devam edilemiyor." >&2
    exit 1
  }
  sudo pacman -S --needed librsvg
fi

echo
echo "Mozilla bootstrap başlıyor. Firefox for Desktop seç ve gösterilen paket/lisans işlemlerini inceleyerek onayla."
cd "$source_dir"
./mach bootstrap

echo
echo "Bootstrap tamamlandı. Kuytu derlemesi ve ilk açılış testi başlıyor."
bash "$repo_root/scripts/gecko-build.sh" "$source_dir"
