/* 立体。単位は km。高さは grp.scale.y で強調する */
export function makeRenderer(cv, lite) { const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); R.setPixelRatio(lite ? 1 : Math.min(devicePixelRatio || 1, 1.6)); return R; }
/** 1校ぶんの立体。n＝格子の数（軽くするときは半分）。sea(x,y)＝標高のデータがない所（海など）。そこは高さをつけずに平らにかく */
export function makeScene(R, area, H, near, sea, n = 448) {
  const N = area.N;
  const sc = new THREE.Scene(), grp = new THREE.Group(), cam = new THREE.PerspectiveCamera(36, 1, .02, 80); sc.add(grp);
  sc.add(new THREE.HemisphereLight(0xffffff, 0xa9b8a0, .78)); const su = new THREE.DirectionalLight(0xfff3dc, .55); su.position.set(-4, 5, -3.4); sc.add(su);
  const e = n + 1, v = new Float32Array(e * e * 3), uv = new Float32Array(e * e * 2), ok = new Uint8Array(e * e), ix = [];
  let holes = 0, low = Infinity;
  for (let j = 0, k = 0; j < e; j++) for (let i = 0; i < e; i++, k++) {
    const x = i / n * N, y = j / n * N, h = H(x, y); const land = Number.isFinite(h); ok[k] = land || sea(x, y) ? 1 : 0; if (!ok[k]) holes++; else if (land) low = Math.min(low, h);
    v.set([x - N / 2, (land ? h : 0) * .001, y - N / 2], k * 3); uv.set([i / n, 1 - j / n], k * 2);
  }
  // 標高を読みこめなかった所は面を張らない（0 m の平地に見せない）
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * e + i, b = a + 1, c = a + e, d = c + 1; if (ok[a] && ok[b] && ok[c]) ix.push(a, c, b); if (ok[b] && ok[c] && ok[d]) ix.push(b, c, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(v, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(ix); geo.computeVertexNormals();
  const blank = document.createElement('canvas'); blank.width = blank.height = 4; const bx = blank.getContext('2d'); bx.fillStyle = '#b9c7be'; bx.fillRect(0, 0, 4, 4);
  const mk = (c, sharp) => { const t = new THREE.CanvasTexture(c); t.generateMipmaps = !sharp; t.magFilter = sharp ? THREE.NearestFilter : THREE.LinearFilter; t.minFilter = sharp ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter; if (!sharp) t.anisotropy = R.capabilities.getMaxAnisotropy(); return t; };
  const clear = document.createElement('canvas'); clear.width = clear.height = 4;
  const U = { nearMap: { value: mk(blank) }, hazMap: { value: mk(clear, true) }, nearBox: { value: new THREE.Vector4(near[0] / N, 1 - near[3] / N, near[2] / N, 1 - near[1] / N) }, nearOn: { value: 0 }, hazA: { value: 0 } };
  const mat = new THREE.MeshLambertMaterial({ map: mk(blank) });
  // nq を clamp してから読むと、学校のまわりの写真の外の四すみで座標の変化が0になり、描画装置によっては不正な値（NaN）が返って真っ黒になる。clamp せずに読み、範囲の外では混ぜない
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.fragmentShader = 'uniform sampler2D nearMap,hazMap;uniform vec4 nearBox;uniform float nearOn,hazA;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      vec4 bs=texture2D(map,vUv);vec2 nq=(vUv-nearBox.xy)/(nearBox.zw-nearBox.xy);vec4 nc=texture2D(nearMap,nq);
      vec2 ed=smoothstep(vec2(0.),vec2(.04),nq)*smoothstep(vec2(0.),vec2(.04),1.-nq);float nw=nearOn*ed.x*ed.y;if(nw>0.)bs.rgb=mix(bs.rgb,nc.rgb,nw);
      vec4 hz=texture2D(hazMap,vUv);bs.rgb=mix(bs.rgb,hz.rgb,hz.a*hazA);diffuseColor*=bs;`);
  };
  grp.add(new THREE.Mesh(geo, mat));
  // 側面
  const sv = [], co = [], si = [], bt = Math.min(0, Number.isFinite(low) ? low * .001 : 0) - .035;
  [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]].forEach(([a, b, c, d]) => {
    const o = sv.length / 3; let prev = false;
    for (let i = 0; i <= n; i++) { const x = (a + (c - a) * i / n) * N, y = (b + (d - b) * i / n) * N, q = H(x, y), g = Number.isFinite(q) || sea(x, y), h = Number.isFinite(q) ? q : 0; sv.push(x - N / 2, g ? h * .001 : bt, y - N / 2, x - N / 2, bt, y - N / 2); co.push(.66, .53, .38, .42, .34, .27); if (i && g && prev) { const k = o + (i - 1) * 2; si.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } prev = g; }
  });
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sv, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(co, 3)); sg.setIndex(si);
  grp.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  // 半径500 m の輪。細い帯で描く
  const K = 180, ri = []; for (let i = 0; i < K; i++) { const k = i * 2; ri.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((K + 1) * 6), 3)); rg.setIndex(ri);
  const ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); ring.frustumCulled = false; grp.add(ring); let rk = '';
  const inn = x => Math.min(N, Math.max(0, x)), setRing = p => {
    ring.visible = !!p; const key = p ? p.x + '_' + p.y : ''; if (!p || key === rk) return; rk = key; const a = rg.attributes.position; let n = 0;
    for (let i = 0; i <= K; i++) for (const r of [.496, .506]) { const t = i / K * 2 * Math.PI, x = inn(p.x + r * Math.cos(t)), y = inn(p.y + r * Math.sin(t)), h = H(x, y); a.setXYZ(n++, x - N / 2, (Number.isFinite(h) ? h : 0) * .001 + .0025, y - N / 2); } a.needsUpdate = true;
  };
  // 断面の位置（学校を通る東西の線）
  const lg = new THREE.BufferGeometry(), li = []; for (let i = 0; i < 280; i++) { const k = i * 2; li.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(281 * 6), 3)); lg.setIndex(li);
  const line = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: 0xd13a08, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); line.frustumCulled = false; line.visible = false; grp.add(line); let lk = null;
  const setLine = y => {
    line.visible = y !== null; if (y === null || y === lk) return; lk = y; const a = lg.attributes.position; let q = 0;
    for (let i = 0; i <= 280; i++) for (const r of [-.012, .012]) { const x = i / 280 * N, z = inn(y + r), h = H(x, z); a.setXYZ(q++, x - N / 2, (Number.isFinite(h) ? h : 0) * .001 + .003, z - N / 2); } a.needsUpdate = true;
  };
  const setTex = (k, c, sharp) => { const t = k === 'map' ? mat.map : U[k].value; if (t.image === c) { t.needsUpdate = true; return; } t.dispose(); const q = mk(c, sharp); if (k === 'map') mat.map = q; else U[k].value = q; };
  const free = () => { [mat.map, U.nearMap.value, U.hazMap.value].forEach(q => q.dispose()); grp.children.forEach(m => { m.geometry.dispose(); m.material.dispose(); }); };
  return { sc, grp, cam, U, holes, setTex, setRing, setLine, free };
}
