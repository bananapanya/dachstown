// node scripts/latest.mjs <릴리스 파일 폴더> <릴리스 노트> [받을 주소]
// 앱이 새 버전을 확인하는 latest.json을 만든다. 폴더에는 설치 파일과 Tauri가 만든 서명(.sig)이 있어야 한다.
// 서명 키는 여기를 거치지 않는다. Tauri가 빌드할 때 환경 변수에서 읽는다.
import { createHash, createPublicKey, verify } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [folder, notes, from] = process.argv.slice(2);
const { version, productName, plugins } = JSON.parse(readFileSync(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8"));
const base = from ?? `https://github.com/bananapanya/dachstown/releases/download/v${version}`;

// 앱 안의 공개 키로 확인한다. 다른 키로 서명한 파일을 올리면 설치된 앱이 업데이트를 모두 거절한다.
// minisign 형식: 알고리즘 2바이트, 키 번호 8바이트, 나머지가 키나 서명. 서명은 파일의 BLAKE2b 해시에 한다.
const minisign = (text) => Buffer.from(Buffer.from(text, "base64").toString().split("\n")[1], "base64").subarray(10);
const ed25519 = Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), minisign(plugins.updater.pubkey)]);
const key = createPublicKey({ key: ed25519, format: "der", type: "spki" });
const entry = (file) => {
  const signature = readFileSync(join(folder, `${file}.sig`), "utf8").trim();
  const hash = createHash("blake2b512").update(readFileSync(join(folder, file))).digest();
  if (!verify(null, hash, key, minisign(signature))) throw new Error(`${file}의 서명이 tauri.conf.json의 pubkey와 맞지 않습니다`);
  return { url: `${base}/${file}`, signature };
};

// 유니버설 앱 하나를 두 가지 Mac이 함께 쓴다.
const mac = entry(`${productName}_${version}_universal.app.tar.gz`);
const platforms = {
  "darwin-aarch64": mac,
  "darwin-x86_64": mac,
  "windows-x86_64": entry(`${productName}_${version}_x64-setup.exe`),
};
const latest = { version, notes: readFileSync(notes, "utf8").trim(), pub_date: new Date().toISOString(), platforms };
writeFileSync(join(folder, "latest.json"), JSON.stringify(latest, null, 2) + "\n");
