#!/usr/bin/env bash
# Membuat APK rilis dari commit terakhir. Jalankan dari Git Bash: bash scripts/build-apk.sh
# Untuk emulator: ARCHS=x86_64 bash scripts/build-apk.sh (hasilnya berakhiran -uji, jangan dirilis).
# Memakai salinan bersih tanpa .env supaya API key tidak ikut ke APK yang dibagikan publik.
# Pengecualian: alamat dan kunci publik Supabase, yang memang dibuat untuk dibawa aplikasi.
set -euo pipefail

SRC="$(git rev-parse --show-toplevel)"
WORK="${WORK_DIR:-/c/omnitrack-build}"          # jalur pendek; build native Windows gagal di jalur panjang
KEYS="${KEY_DIR:-$HOME/.omnitrack-keys}"        # kunci tanda tangan, JANGAN sampai hilang atau ter-commit
export JAVA_HOME="${BUILD_JAVA_HOME:-$HOME/tools/jdk21}"
export ANDROID_HOME="${ANDROID_HOME:-$LOCALAPPDATA/Android/Sdk}"

[ -f "$KEYS/release.jks" ] && [ -f "$KEYS/password.txt" ] || { echo "Kunci tanda tangan tidak ada di $KEYS"; exit 1; }

[ -d "$WORK/.git" ] || git clone -q "$SRC" "$WORK"
cd "$WORK"
git fetch -q origin && git checkout -q --detach "$(git -C "$SRC" rev-parse HEAD)"
[ ! -e .env ] || { echo ".env tidak boleh ada di folder build"; exit 1; }

# REUSE=1: lanjutkan folder build yang sudah ada (hanya kalau paket dan bagian native tidak berubah).
if [ -z "${REUSE:-}" ]; then
  npm ci --no-audit --no-fund
  CI=1 npx expo prebuild --platform android --clean --no-install
fi

# Hanya dua nilai ini yang diteruskan dari .env. Kunci rahasia ditolak, dan key Gemini tidak pernah ikut.
unset EXPO_PUBLIC_GEMINI_API_KEY EXPO_PUBLIC_SUPABASE_URL EXPO_PUBLIC_SUPABASE_ANON_KEY
if [ -f "$SRC/.env" ]; then
  env_value() { sed -n "s/^$1=//p" "$SRC/.env" | tail -n 1 | tr -d '\r"\047'; }
  export EXPO_PUBLIC_SUPABASE_URL="$(env_value EXPO_PUBLIC_SUPABASE_URL)"
  export EXPO_PUBLIC_SUPABASE_ANON_KEY="$(env_value EXPO_PUBLIC_SUPABASE_ANON_KEY)"
  node -e '
    const k = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    let role = k.startsWith("sb_publishable_") ? "anon" : "";
    try { role ||= JSON.parse(Buffer.from(k.split(".")[1], "base64url")).role; } catch {}
    if (k && role !== "anon") { console.error("Kunci Supabase di .env bukan kunci publik (anon/publishable)."); process.exit(1); }
  '
fi

cd android
# Bundel JS dibuat ulang supaya nilai di atas tidak diambil dari sisa build sebelumnya.
rm -rf app/build/generated/assets/createBundleReleaseJsAndAssets
# Gradle tidak sadar kalau ada gambar baru; tanpa ini gambar itu tidak muncul di aplikasi.
rm -rf app/build/generated/assets/createReleaseUpdatesResources
export CMAKE_BUILD_PARALLEL_LEVEL=3               # hemat memori di laptop 16 GB
PASS="$(tr -d '\r\n' < "$KEYS/password.txt")"
env "ORG_GRADLE_PROJECT_android.injected.signing.store.file=$(cygpath -m "$KEYS/release.jks")" \
    "ORG_GRADLE_PROJECT_android.injected.signing.store.password=$PASS" \
    "ORG_GRADLE_PROJECT_android.injected.signing.key.alias=omnitrack" \
    "ORG_GRADLE_PROJECT_android.injected.signing.key.password=$PASS" \
    ./gradlew assembleRelease --no-daemon -Pandroid.enableMinifyInReleaseBuilds=true -Pandroid.enableShrinkResourcesInReleaseBuilds=true -PreactNativeArchitectures="${ARCHS:-arm64-v8a,armeabi-v7a}" \
    --max-workers=2 -Dorg.gradle.parallel=false -Pkotlin.compiler.execution.strategy=in-process -Dorg.gradle.jvmargs="-Xmx3g -XX:MaxMetaspaceSize=1g"

VERSION="$(node -p "require('$(cygpath -m "$WORK")/app.json').expo.version")"
cp app/build/outputs/apk/release/app-release.apk "$WORK/OmniTrack-$VERSION${ARCHS:+-uji}.apk"
echo "Selesai: $WORK/OmniTrack-$VERSION${ARCHS:+-uji}.apk"
