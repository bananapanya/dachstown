// node scripts/latest.mjs <릴리스 파일 폴더> <릴리스 노트> [받을 주소]
// 앱이 새 버전을 확인하는 latest.json을 만든다. 폴더에는 설치 파일과 Tauri가 만든 서명(.sig)이 있어야 한다.
// 서명 키는 여기를 거치지 않는다. Tauri가 빌드할 때 환경 변수에서 읽는다.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [folder, notes, from] = process.argv.slice(2);
const { version, productName } = JSON.parse(readFileSync(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8"));
const base = from ?? `https://github.com/bananapanya/dachstown/releases/download/v${version}`;
const entry = (file) => ({ url: `${base}/${file}`, signature: readFileSync(join(folder, `${file}.sig`), "utf8").trim() });
// 유니버설 앱 하나를 두 가지 Mac이 함께 쓴다.
const mac = entry(`${productName}_${version}_universal.app.tar.gz`);
const platforms = {
  "darwin-aarch64": mac,
  "darwin-x86_64": mac,
  "windows-x86_64": entry(`${productName}_${version}_x64-setup.exe`),
};
const latest = { version, notes: readFileSync(notes, "utf8").trim(), pub_date: new Date().toISOString(), platforms };
writeFileSync(join(folder, "latest.json"), JSON.stringify(latest, null, 2) + "\n");
