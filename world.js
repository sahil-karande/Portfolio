/* The 3D world behind the page: a sun, dark water and the live apps as curved screens.
   Plain WebGL2, no libraries. index.html calls World.start() and feeds it the scroll position. */
(function () {
  const SKY = `#version 300 es
  precision highp float;
  uniform vec2 R; uniform float T, tf, oy, sr, ecl, glow, flare, chop; uniform vec3 cam, S, top, mid, hor, sunA, sunB; uniform mat3 M;
  out vec4 o;
  vec3 sky(vec3 d) {
    float h = max(d.y, 0.);
    vec3 c = mix(hor, mid, smoothstep(0., .2, h)); c = mix(c, top, smoothstep(.12, .62, h));
    vec3 up = normalize(vec3(0., 1., 0.) - S * S.y), side = cross(S, up);
    float f = dot(d, S); vec2 q = vec2(dot(d, side), dot(d, up)); float a = f > 0. ? atan(length(q), f) : 3.;
    float e = max(a - sr, 0.);
    c += sunA * glow * (.20 * exp(-e * 3.2) + .34 * exp(-e * 11.) + .5 * ecl * exp(-e * 60.));
    vec3 disc = mix(sunB, sunA, smoothstep(-.9, .55, q.y / sr)) * (1. + .10 * smoothstep(1., .2, a / sr));
    float w = max(fwidth(a), .0012);
    float moon = smoothstep(-w, w, length(q - vec2(.9, .55) * sr * 2.1 * (1. - ecl)) - sr * .985);
    disc = mix(vec3(.012, .006, .016), disc, moon);
    c = mix(c, disc, smoothstep(w, -w, a - sr));
    c += (sunA * .8 + .25) * flare * exp(-abs(q.y) * 170.) * exp(-abs(q.x) * 2.2);
    c += vec3(1., .86, .6) * flare * ecl * exp(-length(q - vec2(.72, .69) * sr) * 55.) * 1.6;
    return c;
  }
  vec2 waves(vec2 p) {
    vec2 g = vec2(0.); float a = .5, f = 1.1, r = .6;
    for (int i = 0; i < 6; i++) { vec2 d = vec2(cos(r), sin(r)); g += d * cos(dot(p, d) * f + T * sqrt(f) * 1.15) * a; a *= .72; f *= 1.73; r += 2.1; }
    return g;
  }
  void main() {
    vec2 n = gl_FragCoord.xy / R * 2. - 1.;
    vec3 d = normalize(M * vec3(n.x * tf * R.x / R.y, (n.y - oy) * tf, -1.)), c;
    if (d.y >= 0.) c = sky(d);
    else {
      float t = cam.y / max(-d.y, .0004); vec2 p = cam.xz + d.xz * t;
      vec2 g = waves(p) * chop / (1. + t * .035);
      vec3 r = reflect(d, normalize(vec3(g.x, 1., g.y))); r.y = abs(r.y);
      float fr = .2 + .8 * pow(1. - clamp(-d.y, 0., 1.), 5.);
      c = sky(normalize(r)) * fr * .82 + top * .25;
      c = mix(c, hor, smoothstep(40., 420., t) * .55);
    }
    vec2 v = gl_FragCoord.xy / R - .5; c *= 1. - dot(v, v) * .55;
    c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 160.;
    o = vec4(c, 1.);
  }`;
  const SV = `#version 300 es
  in vec2 a; uniform vec3 cam, pos; uniform float yaw, wid, flip, tf, oy, asp; uniform mat3 M; out vec2 u; out float dist, wy;
  void main() {
    float k = .42, x = a.x * k; vec3 p = vec3(sin(x) / k, a.y * .5, (1. - cos(x)) / k * 1.0) * wid * .5;
    p = vec3(cos(yaw) * p.x + sin(yaw) * p.z, p.y, -sin(yaw) * p.x + cos(yaw) * p.z) + pos;
    wy = p.y; p.y *= flip; u = a * .5 + .5; vec3 v = (p - cam) * M; dist = -v.z;
    gl_Position = vec4(v.x / (tf * asp), v.y / tf + oy * dist, dist - .2, dist);
  }`;
  const SF = `#version 300 es
  precision highp float;
  in vec2 u; in float dist, wy; uniform sampler2D tex; uniform float flip, T, lit, far; uniform vec3 tint; out vec4 o;
  void main() {
    vec2 q = u; float A = 1.;
    if (flip < 0.) { q.x += sin(wy * 26. + T * 2.1) * .006 * (1. + wy) + sin(wy * 9. - T * 1.3) * .008; A = .5 * exp(-wy * .95); }
    vec2 b = abs(q - .5) * vec2(2., 1.) - vec2(1., .5) + .045; float s = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - .045, w = fwidth(s);
    A *= smoothstep(w, -w, s);
    vec3 c = texture(tex, vec2(clamp(q.x, 0., 1.), 1. - q.y)).rgb * (.16 + .84 * lit);
    float edge = smoothstep(-.016 - w, -.004, s); c = mix(c, tint * (.5 + .6 * lit), edge * .85);
    c += vec3(1., .95, .85) * .07 * lit * smoothstep(.12, 0., abs(q.x + q.y * .35 - fract(T * .06) * 2.4 + .4));
    A *= smoothstep(.5, 1.5, dist) * smoothstep(far, far * .55, dist);
    o = vec4(c * A, A);
  }`;
  const hex = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 1.0);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v) }, io = v => v < .5 ? 4 * v ** 3 : 1 - (-2 * v + 2) ** 3 / 2;
  const pal = (top, mid, hor, a, b) => ({ top: hex(top), mid: hex(mid), hor: hex(hor), sunA: hex(a), sunB: hex(b) });
  const blend = (p, q, t) => Object.fromEntries(Object.keys(p).map(k => [k, p[k].map((v, i) => mix(v, q[k][i], t))]));
  const NIGHT = pal('#030207', '#07040d', '#160a14', '#ffb31a', '#ff3d12'), HERO = pal('#0b0616', '#2c0c22', '#7d2114', '#ffb31a', '#ff3d12'), DUSK = pal('#0a0518', '#2b0a2a', '#7a1d1a', '#d9441a', '#8f1230');
  const WORK = [pal('#030817', '#08204d', '#1c58a8', '#8dbbff', '#2a6bf0'), pal('#0b0503', '#33160a', '#96480f', '#ffb04a', '#d8480f'), pal('#020f0c', '#06372c', '#168062', '#a5f5c8', '#12a878'),
  pal('#020c16', '#06324f', '#1079a8', '#8fe4ff', '#0d86d6'), pal('#09041a', '#28104f', '#5b2fae', '#c4a8ff', '#6a35ee'), pal('#0c0416', '#3a0d4a', '#9a2390', '#ff9ae8', '#a024d8')];
  const TINT = ['#7db1ff', '#ffb04a', '#8ff0bd', '#7fdcff', '#b99cff', '#f08cff'].map(hex);

  window.World = {
    start(canvas, opt) {
      const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
      if (!gl) return null;
      const prog = (v, f) => {
        const p = gl.createProgram();
        for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h) }
        gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
        const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name) }
        return { p, u };
      };
      let A, B; try { A = prog('#version 300 es\nin vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }', SKY); B = prog(SV, SF) } catch (e) { console.error(e); return null }
      const strip = []; for (let i = 0; i <= 32; i++) strip.push(i / 16 - 1, -1, i / 16 - 1, 1);
      const buf = d => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); return b };
      const quad = buf([-1, -1, 3, -1, -1, 3]), sheet = buf(strip); gl.enableVertexAttribArray(0); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const aniso = gl.getExtension('EXT_texture_filter_anisotropic'), tex = [];
      const load = (src, i) => new Promise(ok => {
        const im = new Image(); im.onerror = ok; im.onload = async () => {
          try { await im.decode() } catch { }
          const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); tex[i] = t; ok();
        }; im.src = src;
      });
      const ready = Promise.all((window.TEXTURES || []).map(load));

      let W, H, asp, q = 1, px = 0, py = 0, mx = 0, my = 0, sy = scrollY, last = 0, slow = 0, t0 = 0, introDone = !opt.intro, moved = true, lost = false;
      const FOV = .8, tf = Math.tan(FOV / 2), LEN = 5.4;
      const size = () => { W = innerWidth; H = canvas.clientHeight || innerHeight; asp = W / H; const d = Math.min(devicePixelRatio || 1, 1.5) * q; canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); moved = true };
      addEventListener('resize', size); size();
      canvas.addEventListener('webglcontextlost', () => { lost = true; opt.fail() });
      if (opt.live) addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mx = e.clientX / W - .5; my = e.clientY / H - .5 } }, { passive: true });

      // screens: a corridor for the opening, then one per project along the flight
      const GAP = 14, side = i => i % 2 ? -1 : 1, zi = i => -30 - i * GAP;
      const wide = () => asp > 1.05, back = () => wide() ? Math.max(5.7, 10 / asp) : 2.3 / (tf * asp), off = () => wide() ? 1.6 : 0;
      const corridor = Array.from({ length: 14 }, (_, k) => ({ t: (k * 5 + (k > 6)) % 6, x: k % 2 ? -3.1 : 3.1, y: 1.5, z: 58 - (k >> 1) * 6.5 - (k % 2) * 3.2, yaw: k % 2 ? .7 : -.7, w: 4.6 }));

      // phones: the same corridor turned on its side, with screens above and below the flight path
      const stack = Array.from({ length: 14 }, (_, k) => ({ t: (k * 5 + (k > 6)) % 6, x: 0, up: k % 2 ? -3.4 : 3.4, z: 54 - (k >> 1) * 7 - (k % 2) * .8, yaw: 0, w: 2.75 }));

      function frame(now) {
        requestAnimationFrame(frame); if (lost) return;
        const dt = Math.min(now - last, 60); last = now;
        const L = opt.layout(), target = scrollY; sy += (target - sy) * (opt.live ? 1 - Math.exp(-dt / 95) : 1); if (Math.abs(target - sy) < .3) sy = target;
        if (sy > L.end + H * .1 && introDone) { opt.tick(null); return }
        px += (mx - px) * .05; py += (my - py) * .05;
        if (!opt.live && !moved) return; moved = false;
        if (opt.live && introDone && document.visibilityState === 'visible') { slow = slow * .96 + dt * .04; if (slow > 25 && q > .5) { q *= .82; slow = 14; size() } }

        const T = now / 1000, t = introDone ? 99 : t0 ? (now - t0) / 1000 : 0; if (t > LEN && !introDone) introDone = true;
        const big = Math.min(.285, FOV / 2 * asp * .84), a = clamp(sy / H), D = back();
        const fly = io(clamp((t - .6) / 3.5)), open = ss(3.35, 4.7, t);
        const enter = ss(0, 1, (sy - H * .25) / (L.work - H * .25)), u = clamp((sy - L.work) / (L.workH - H)) * 6, i = Math.min(5, Math.floor(u)), f = u - i, pos = i < 5 ? i + ss(.56, 1, f) : 5, fr = pos - Math.floor(pos);
        const n = Math.round(pos), swing = Math.sin(fr * Math.PI), sd = side(Math.floor(pos));
        const cz = mix(mix(66, 7, fly), zi(0) + D, enter) - pos * GAP, cam = [(wide() ? -sd * swing * 1.75 : 0) + px * .5, 1.3 + swing * .25 - py * .25 + (wide() || introDone ? 0 : 5 * (1 - ss(.75, 1, fly))), cz];
        const inWork = ss(.8, 1, enter);
        const pitch = mix(mix(.02, .135, fly), .05, enter) + (wide() ? 0 : -.0 * enter), yaw = px * -.05 + (wide() ? sd * swing * .16 : 0), roll = (wide() ? sd * swing * .05 : 0) + Math.sin(fly * Math.PI) * .035;
        const el = mix(pitch + mix(.03, wide() ? .055 : .075, fly), mix(.02, .055, inWork), ss(0, .75, enter)), az = mix(mix(0, wide() ? .36 : .1, ss(.1, .9, a)), side(n) * .0 + mix(side(Math.floor(pos)), side(Math.min(5, Math.floor(pos) + 1)), fr) * (wide() ? .27 : 0), inWork);
        const sr = mix(mix(.075, big, ss(0, 1, fly) ** 1.6), mix(big * .8, .2 * Math.min(1, asp), inWork), ss(0, .7, enter));
        let P = blend(NIGHT, HERO, Math.max(open, 0)); P = blend(P, DUSK, ss(.12, .7, a)); P = blend(P, WORK[0], inWork); if (pos > 0) P = blend(WORK[Math.floor(pos)], WORK[Math.min(5, Math.floor(pos) + 1)], fr);
        const S = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)], ecl = 1 - open;
        const cy = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr2 = Math.sin(roll);
        // columns: right, up, back
        const r0 = [cy, 0, -syw], u0 = [syw * sp, cp, cy * sp], b0 = [syw * cp, -sp, cy * cp];
        const Mx = [0, 1, 2].map(k => r0[k] * cr + u0[k] * sr2).concat([0, 1, 2].map(k => u0[k] * cr - r0[k] * sr2), b0), oy = wide() ? 0 : mix(mix(-.06, .12, ss(.6, 1, fly)), .36 + .21 * clamp((770 - H) / 130), inWork);
        const wake = ss(.1, 1.1, t), glow = (introDone ? 1 : wake * mix(.75, 1, open)), flare = introDone ? 0 : (wake * .35 * (1 - ss(1.2, 2.4, t)) + ss(3.2, 3.8, t) * (1 - ss(3.9, 5.2, t)) * 1.1);

        gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.BLEND); gl.useProgram(A.p); const U = A.u;
        gl.uniform2f(U.R, canvas.width, canvas.height); gl.uniform1f(U.T, T % 900); gl.uniform1f(U.tf, tf); gl.uniform1f(U.oy, oy); gl.uniform1f(U.sr, sr); gl.uniform1f(U.ecl, ecl); gl.uniform1f(U.glow, glow); gl.uniform1f(U.flare, flare); gl.uniform1f(U.chop, .085);
        gl.uniform3fv(U.cam, cam); gl.uniform3fv(U.S, S); gl.uniformMatrix3fv(U.M, false, Mx); for (const k in P) gl.uniform3fv(U[k], P[k]);
        gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);

        const list = [];
        if (!introDone && t > .2) (wide() ? corridor : stack).forEach(s => list.push({ ...s, y: s.up ? cam[1] + s.up : s.y, far: wide() ? 34 : 30, lit: ss(26, 9, cz - s.z) }));
        if (inWork > .02) for (let k = 0; k < 6; k++) { const d = cz - zi(k); if (d > .3 && d < GAP + D + 2) list.push({ t: k, x: side(k) * off(), y: 1.42 + (wide() ? 0 : 6 * ss(0, .42, pos - k)), z: zi(k), yaw: -side(k) * (wide() ? .2 : 0), w: 4.1, far: (GAP + D) * (k ? .98 : 1.6 * ss(0, .6, inWork) + .001), lit: ss(D * 1.9, D * 1.12, d) }) }
        if (list.length) {
          gl.enable(gl.BLEND); gl.useProgram(B.p); const V = B.u; gl.bindBuffer(gl.ARRAY_BUFFER, sheet); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.uniform1i(V.tex, 0);
          gl.uniform3fv(V.cam, cam); gl.uniformMatrix3fv(V.M, false, Mx); gl.uniform1f(V.tf, tf); gl.uniform1f(V.oy, oy); gl.uniform1f(V.asp, asp); gl.uniform1f(V.T, T % 900);
          list.sort((p, q) => p.z - q.z).forEach(s => {
            if (!tex[s.t]) return; gl.bindTexture(gl.TEXTURE_2D, tex[s.t]); gl.uniform3f(V.pos, s.x, s.y + Math.sin(T * .7 + s.z) * .03, s.z); gl.uniform1f(V.yaw, s.yaw + px * .12); gl.uniform1f(V.wid, s.w); gl.uniform1f(V.lit, s.lit); gl.uniform1f(V.far, s.far); gl.uniform3fv(V.tint, TINT[s.t]);
            for (const d of [-1, 1]) { if (d < 0 && !wide() && introDone) continue; gl.uniform1f(V.flip, d); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 66) }
          });
        }
        opt.tick({ t, done: introDone, a, open, k: sr / big, cy: 50 - (oy + Math.tan(mix(.03, wide() ? .055 : .075, fly)) / tf) * 50, px, py, pos, fr, n, inWork, enter });
      }
      requestAnimationFrame(n => { last = n; frame(n) });
      return { ready, play() { t0 = performance.now() }, skip() { introDone = true; if (!t0) t0 = 1 }, fps: () => slow, stop: k => { const L = opt.layout(); return L.work + (L.workH - H) * (k + .28) / 6 } };
    }
  };
})();
