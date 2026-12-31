#!/bin/bash
# 全データの取得可否：HTTP の結果、CORS、大きさ。3校の位置を含むズーム14（昔の地図は Z15、Y軸は逆）
D=https://disaportaldata.gsi.go.jp/raster; C=https://cyberjapandata.gsi.go.jp/xyz
one(){ curl -s -m 25 -H 'Origin: null' -D /tmp/ph -o /tmp/pb -w '%{http_code}' "$2" > /tmp/pc; printf '%s\t%s\t%s\t%s\t%sB\t%s\n' "$1" "$(cat /tmp/pc)" "CORS=$(grep -i '^access-control-allow-origin' /tmp/ph | tr -d '\r' | cut -d' ' -f2)" "$(grep -i '^content-type' /tmp/ph | tr -d '\r' | cut -d' ' -f2)" "$(stat -c %s /tmp/pb)" "$2"; }
for s in "清南 14534 6465" "厚木 14534 6464" "西湘 14526 6474"; do set -- $s; t="14/$2/$3"
 one "$1 標高" $C/dem_png/$t.png; one "$1 写真" $C/seamlessphoto/$t.jpg; one "$1 標準" $C/std/$t.png; one "$1 淡色" $C/pale/$t.png; one "$1 治水地形" $C/lcmfc2/$t.png
 for k in 01_flood_l2_shinsuishin_data 05_dosekiryukeikaikuiki 05_kyukeishakeikaikuiki 05_jisuberikeikaikuiki 02_naisui_data 03_hightide_l2_shinsuishin_data 04_tsunami_newlegend_data; do one "$1 $k" $D/$k/$t.png; done
 for e in 00 01 02 03; do one "$1 今昔$e" https://ktgis.net/kjmapw/kjtilemap/kanto/$e/14/$2/$((16383-$3)).png; done
done
