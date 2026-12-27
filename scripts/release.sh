#!/bin/bash
# GitHub 릴리스에 올릴 파일을 만든다. 공개는 하지 않고, 끝나면 공개하는 명령을 보여 준다.
#   scripts/release.sh              CI가 이 커밋으로 만든 앱을 받아 서명하고 Apple 공증을 받는다.
#   scripts/release.sh sign <노트>  업데이트 파일에 서명하고 latest.json을 만든다. 키의 암호를 묻는다.
# 인증서와 공증 로그인은 키체인에, 업데이트 서명 키는 홈 폴더에 있다. 어느 것도 저장소에 두지 않는다.
set -euo pipefail
cd "$(dirname "$0")/.."
profile="${NOTARY_PROFILE:-dachsniff}" # Apple 계정이 하나라 Dachsniff의 공증 로그인을 함께 쓴다.
key="${UPDATE_KEY:-$HOME/.tauri/dachstown.key}"
repo=bananapanya/dachstown

fail() { echo "$1" >&2; exit 1; }
conf() { node -p "require('./src-tauri/tauri.conf.json').$1"; }
version="$(conf version)"
work="$PWD/target/release-$version"
files="$work/files"
dmg="$files/DachsTown_${version}_universal.dmg"
bundle="$files/DachsTown_${version}_universal.app.tar.gz"
setup="$files/DachsTown_${version}_x64-setup.exe"

if [ "${1:-}" = sign ]; then
    notes="${2:-}"
    [ -f "$notes" ] || fail "릴리스 노트 파일을 적어 주세요: scripts/release.sh sign <노트>"
    [ -f "$bundle" ] && [ -f "$setup" ] || fail "먼저 scripts/release.sh로 파일을 만드세요."
    # 앱 안의 공개 키와 짝이 아니면 설치된 앱이 업데이트를 모두 거절한다.
    [ "$(cat "$key.pub")" = "$(conf plugins.updater.pubkey)" ] || fail "$key.pub이 tauri.conf.json의 pubkey와 다릅니다."
    if [ -z "${TAURI_SIGNING_PRIVATE_KEY_PASSWORD+x}" ]; then
        read -rsp "업데이트 키의 암호: " TAURI_SIGNING_PRIVATE_KEY_PASSWORD && echo
        export TAURI_SIGNING_PRIVATE_KEY_PASSWORD
    fi
    for file in "$bundle" "$setup"; do
        npx tauri signer sign --private-key-path "$key" --app-version "$version" "$file" > /dev/null
    done
    node scripts/latest.mjs "$files" "$notes"
    ls -lh "$files"
    echo "공개하려면: gh release create v$version -R $repo --target $(cat "$work/commit") --title \"DachsTown $version\" --notes-file \"$notes\" \"$dmg\" \"$setup\" \"$bundle\" \"$files/latest.json\""
    exit
fi

commit="$(git rev-parse HEAD)"
run="$(gh run list -R $repo --workflow build.yml --commit "$commit" --status success --limit 1 --json databaseId --jq '.[].databaseId')"
[ -n "$run" ] || fail "이 커밋($commit)으로 통과한 CI가 없습니다. 푸시하고 기다리거나 gh workflow run build.yml로 돌리세요."
identity="$(security find-identity -v -p codesigning | sed -n 's/.*"\(Developer ID Application: .*\)"$/\1/p' | sed -n 1p)"
[ -n "$identity" ] || fail "키체인에 Developer ID Application 인증서가 없습니다."
notarize() {
    local result="$work/notarize-${1##*.}.json"
    echo "Apple 공증을 기다리는 중입니다: ${1##*/}"
    xcrun notarytool submit "$1" --keychain-profile "$profile" --wait --output-format json > "$result" \
        || { cat "$result" >&2; fail "공증 제출에 실패했습니다. 프로필 만들기: xcrun notarytool store-credentials $profile"; }
    [ "$(plutil -extract status raw -o - "$result")" = Accepted ] \
        || fail "공증이 거절되었습니다. 이유 보기: xcrun notarytool log $(plutil -extract id raw -o - "$result") --keychain-profile $profile"
}

[ ! -e "$work" ] || mv "$work" "$work-$(date +%Y%m%d%H%M%S)"
mkdir -p "$files" "$work/disk"
echo "$commit" > "$work/commit"
gh run download "$run" -R $repo --name DachsTown-windows --dir "$files"
gh run download "$run" -R $repo --name DachsTown-macos --dir "$work/ci"
[ -f "$setup" ] || fail "CI가 만든 Windows 설치 파일의 버전이 $version이 아닙니다."

# CI가 만든 DMG를 고쳐 쓸 수 있게 바꿔, 창 모양은 두고 앱만 서명한 것으로 갈아 끼운다.
hdiutil convert -quiet "$work/ci/${dmg##*/}" -format UDRW -o "$work/edit.dmg"
hdiutil resize -size 100m "$work/edit.dmg"
trap 'hdiutil detach -quiet "$work/disk" 2>/dev/null || true' EXIT
hdiutil attach -quiet -nobrowse -noautoopen -mountpoint "$work/disk" "$work/edit.dmg"
app="$work/DachsTown.app"
ditto "$work/disk/DachsTown.app" "$app"
[ "$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")" = "$version" ] || fail "CI가 만든 앱의 버전이 $version이 아닙니다."
xcrun lipo "$app/Contents/MacOS/dachstown" -verify_arch arm64 x86_64 || fail "두 가지 Mac에서 모두 도는 앱이 아닙니다."

codesign --force --options runtime --timestamp --sign "$identity" "$app"
ditto -c -k --keepParent "$app" "$work/app.zip"
notarize "$work/app.zip"
xcrun stapler staple -q "$app"
codesign --verify --deep --strict "$app"
spctl --assess --type execute "$app"

# 공증 결과를 붙인 앱으로 업데이트 파일과 DMG를 만든다.
COPYFILE_DISABLE=1 tar --no-xattrs -czf "$bundle" -C "$work" DachsTown.app
ditto "$app" "$work/disk/DachsTown.app"
codesign --verify --deep --strict "$work/disk/DachsTown.app"
hdiutil detach -quiet "$work/disk"
hdiutil convert -quiet "$work/edit.dmg" -format UDZO -imagekey zlib-level=9 -o "$dmg"
codesign --sign "$identity" --timestamp "$dmg"
notarize "$dmg"
xcrun stapler staple -q "$dmg"
spctl --assess --type open --context context:primary-signature "$dmg"
ls -lh "$files"
echo "다음: scripts/release.sh sign <노트>"
