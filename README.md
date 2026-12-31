# 防災ラボ S4 開発版（位置は仮）
開発中の版。学校の座標はすべて仮で、確認が済んでいない（D26）。授業や避難の判断には使わない。GitHub Pages では配信しない。

## 開き方
`BosaiLab_S4-2_dev.html` を Chrome か Edge で開く。標高・航空写真・洪水は HTML に内蔵しているので、通信がなくても出る。土砂災害の図だけは配信元から読む。
アドレスの末尾に `?net` を付けると、内蔵の画像を使わず、すべて配信元から読む。「端末の試験」を押すと、表示までの時間、回転のなめらかさ、通信の可否を測れる（結果は送信も保存もしない）。
立体を使わない表示を試すときは、アドレスの末尾に `?flat` を付ける。

## 組み立てと試験（Node 22）
- `npm install`（試験用の pngjs だけ）
- `npm run build` → `dist/dev/BosaiLab_S4-2_dev.html`（使う画像を取得して内蔵する。画像は `tiles-cache/` に置き、リポジトリには入れない）
- `npm run build:public` → 仮の座標や未確認の範囲が1つでもあれば失敗する（今は必ず失敗するのが正しい）
- `npm test`（通信なし。指示書第6章の値、64通り、public の失敗）
- `npm run test:ui`（Playwright と Chromium が要る。写真は `dist/shots/`。`PART=1/2` と `PART=2/2` で分けて動かせる）
- `bash tests/probe.sh`（全データの取得可否）

## 中身
| 場所 | 内容 |
|---|---|
| `data/schools.dev.json` | 3校の仮の位置と対象範囲（Drive の原本の写し） |
| `data/areas.dev.json` | 見せる範囲、視点、地名の位置、この段階で使う学校 |
| `data/sources.json` | 地図のURL、ズーム、公式図のリンク、出典 |
| `src/geo.js` `judge.js` `release.js` | 計算、判定、公開前の点検（画面なしで試験できる） |
| `src/tiles.js` `scene.js` `app.js` `bench.js` | 取得、立体、画面、端末の試験 |
| `vendor/three-0.128.0` | three.js r128（MIT） |
| `tests/fixtures` | v0.5.0 に内蔵されていた地理院タイル（標高）とハザードマップポータルサイト（洪水）の画像。照合用 |

今昔マップと J-SHIS のデータは入れていない。
