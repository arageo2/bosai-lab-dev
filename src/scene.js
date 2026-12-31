/* 立体。単位は km。高さは grp.scale.y で強調する */
export function makeRenderer(cv) { const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); R.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6)); return R; }
/** 1校ぶんの立体。sea(x,y)＝標高のデータがない所（海など）。そこは高さをつけずに平らにかく */
export function makeScene(R, area, H, near, sea) {
  const N = area.N;
  const sc = new THREE.Scene(), grp = new THREE.Group(), cam = new THREE.PerspectiveCamera(36, 1, .02, 80); sc.add(grp);
  sc.add(new THREE.HemisphereLight(0xffffff, 0xa9b8a0, .78)); const su = new THREE.DirectionalLight(0xfff3dc, .55); su.position.set(-4, 5, -3.4); sc.add(su);
  const n = 448, e = n + 1, v = new Float32Array(e * e * 3), uv = new Float32Array(e * e * 2), ok = new Uint8Array(e * e), ix = [];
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
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.fragmentShader = 'uniform sampler2D nearMap,hazMap;uniform vec4 nearBox;uniform float nearOn,hazA;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      vec4 bs=texture2D(map,vUv);vec2 nq=(vUv-nearBox.xy)/(nearBox.zw-nearBox.xy);vec4 nc=texture2D(nearMap,clamp(nq,0.,1.));
      vec2 ed=smoothstep(vec2(0.),vec2(.04),nq)*smoothstep(vec2(0.),vec2(.04),1.-nq);bs.rgb=mix(bs.rgb,nc.rgb,nearOn*ed.x*ed.y);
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
  const setTex = (k, c, sharp) => { const t = k === 'map' ? mat.map : U[k].value; if (t.image === c) { t.needsUpdate = true; return; } t.dispose(); const q = mk(c, sharp); if (k === 'map') mat.map = q; else U[k].value = q; };
  const free = () => { [mat.map, U.nearMap.value, U.hazMap.value].forEach(q => q.dispose()); grp.children.forEach(m => { m.geometry.dispose(); m.material.dispose(); }); };
  return { sc, grp, cam, U, holes, setTex, setRing, free };
}
