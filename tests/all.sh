#!/bin/bash
# 画面の試験を4つに分けて同時に動かす
cd "$(dirname "$0")/.."; for i in 1 2 3 4; do CO=2 PART=$i/4 timeout ${T:-150} node tests/ui.mjs > dist/u$i.txt 2>&1 & done; wait
grep -hE '^不合格|[0-9]+/[0-9]+ 合格|Error' dist/u[1234].txt
