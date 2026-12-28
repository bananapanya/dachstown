#!/bin/bash
# 앱을 설치용 DMG로 묶는다. 창에는 배경 그림, 앱, Applications 바로가기가 있다.
#   bash scripts/dmg.sh <DachsTown.app> <만들 DMG>
# Tauri가 CI에서 만드는 DMG에는 창 배치가 없어, 배치를 직접 써 넣는 dmgbuild로 만든다.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)/dmg"
app="$1"
dmg="$2"
tool="$here/../../target/dmgbuild"

if ! cmp -s "$here/requirements.txt" "$tool/requirements.txt"; then
    python3 -m venv --clear "$tool"
    "$tool/bin/pip" install --quiet --disable-pip-version-check -r "$here/requirements.txt"
    cp "$here/requirements.txt" "$tool/requirements.txt"
fi
xcrun swift "$here/background.swift" "$tool/background.tiff"
"$tool/bin/dmgbuild" -s "$here/settings.py" -D "app=$app" -D "background=$tool/background.tiff" DachsTown "$dmg" > /dev/null
