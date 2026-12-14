/**
 * Procedural 3D game generator: every prompt seeds a fresh world
 * (terrain, lighting, obstacles, enemies, collectibles, objectives)
 * rendered with Three.js + simple custom physics (gravity, ground and
 * AABB collision). No static template — same prompt + tweaks = same world.
 */

export interface GameTweaks {
  night: boolean;
  enemies: number;
  speed: number;
}

export interface ProceduralGame {
  title: string;
  html: string;
  theme: string;
  enemies: number;
}

function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function buildProceduralGame(prompt: string, tweaks: GameTweaks): ProceduralGame {
  const cleanPrompt = (prompt || '').trim();
  const lower = cleanPrompt.toLowerCase();
  const theme = /horror|bhoot|ghost|scary|dark|डर|भूत|darawna/.test(lower)
    ? 'horror'
    : /free fire|battle|shooter|gun|war|fight|pubg|banduk/.test(lower)
      ? 'battle'
      : /race|racing|car|drive|gaadi|गाड़ी|रेस/.test(lower)
        ? 'racing'
        : 'adventure';
  const night = tweaks.night || theme === 'horror';
  const enemies = Math.min(24, Math.max(0, tweaks.enemies || (theme === 'battle' ? 10 : 6)));
  const speed = tweaks.speed || 1;
  const objectiveCount = theme === 'battle' ? enemies : 10;
  const seed = hashSeed(cleanPrompt + '|' + night + '|' + enemies + '|' + speed);
  const title = (cleanPrompt.slice(0, 42) || 'Chikki 3D Adventure').replace(/[<>"']/g, '');

  const spec = { theme, night, enemies, speed, objectiveCount, seed };

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<style>
  html,body{margin:0;padding:0;height:100%;overflow:hidden;background:#050816;font-family:sans-serif;-webkit-user-select:none;user-select:none}
  #c{position:fixed;inset:0;display:block}
  #hud{position:fixed;top:0;left:0;right:0;display:flex;justify-content:space-between;align-items:center;padding:10px 12px;color:#e2f4ff;text-shadow:0 1px 6px #000;pointer-events:none;z-index:5}
  #hud .t{font-weight:800;font-size:15px;letter-spacing:.04em}
  #hud .s{font-size:13px;font-weight:700}
  #cross{position:fixed;left:50%;top:50%;width:8px;height:8px;margin:-4px 0 0 -4px;border-radius:50%;border:2px solid rgba(255,255,255,.85);z-index:5;pointer-events:none}
  .btn{position:fixed;z-index:6;width:64px;height:64px;border-radius:50%;background:rgba(8,30,55,.72);border:2px solid rgba(103,232,249,.55);color:#e0f7ff;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center;touch-action:none}
  #btnShoot{right:18px;bottom:92px}
  #btnJump{right:96px;bottom:22px}
  #joy{position:fixed;left:18px;bottom:22px;width:110px;height:110px;border-radius:50%;background:rgba(8,30,55,.4);border:2px solid rgba(103,232,249,.4);z-index:6;touch-action:none}
  #joyKnob{position:absolute;left:35px;top:35px;width:40px;height:40px;border-radius:50%;background:rgba(103,232,249,.75)}
  #hint{position:fixed;left:0;right:0;bottom:6px;text-align:center;color:rgba(226,244,255,.75);font-size:11px;z-index:5;pointer-events:none;text-shadow:0 1px 4px #000}
  #end{position:fixed;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;background:rgba(2,6,20,.78);color:#fff;z-index:9;text-align:center;padding:20px}
  #end h1{font-size:30px;margin:0 0 8px}
  #end button{margin-top:14px;padding:10px 22px;border-radius:12px;border:0;background:#22d3ee;color:#04202f;font-weight:800;font-size:15px}
  #load{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#67e8f9;font-weight:700;z-index:8;background:#050816}
</style>
</head>
<body>
<div id="load">World ban raha hai...</div>
<div id="hud"><div class="t" id="hudTitle"></div><div class="s" id="hudScore"></div></div>
<div id="cross"></div>
<div id="joy"><div id="joyKnob"></div></div>
<button class="btn" id="btnShoot">SHOOT</button>
<button class="btn" id="btnJump">JUMP</button>
<div id="hint">WASD / joystick se chalo · SPACE jump · click/F shoot · crystals collect karo</div>
<div id="end"><h1 id="endTitle"></h1><p id="endText"></p><button onclick="location.reload()">Play Again</button></div>
<canvas id="c"></canvas>
<script src="https://unpkg.com/three@0.160.0/build/three.min.js"><\/script>
<script>
(function(){
  var SPEC = ${JSON.stringify(spec)};
  var TITLE = ${JSON.stringify(title)};
  if (typeof THREE === 'undefined') {
    document.getElementById('load').textContent = '3D engine load nahi hua - internet chahiye.';
    return;
  }
  document.getElementById('hudTitle').textContent = TITLE;

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function() {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var rng = mulberry32(SPEC.seed);

  var THEMES = {
    horror:   { sky: 0x0b0620, fog: 0x170b33, fogD: 0.011, ground1: 0x24304d, ground2: 0x4a5878, enemy: 0x7c3aed, crystal: 0xff3355, sun: 0x9d8cff, sunI: 0.5, hemi: 0.35 },
    battle:   { sky: 0x87b5e6, fog: 0xc7d9ee, fogD: 0.004, ground1: 0x8a7a52, ground2: 0xb39b62, enemy: 0xb3541e, crystal: 0xffd34d, sun: 0xffffff, sunI: 1.1, hemi: 0.75 },
    racing:   { sky: 0x9fd4ff, fog: 0xd6ecff, fogD: 0.004, ground1: 0x5d8a52, ground2: 0x87b46a, enemy: 0x334155, crystal: 0x38bdf8, sun: 0xffffff, sunI: 1.15, hemi: 0.8 },
    adventure:{ sky: 0x87ceeb, fog: 0xcfe9ff, fogD: 0.005, ground1: 0x4d8a4a, ground2: 0x74b06a, enemy: 0x8a4b2a, crystal: 0xffd34d, sun: 0xfff2d9, sunI: 1.1, hemi: 0.8 }
  };
  var T = THEMES[SPEC.theme] || THEMES.adventure;
  if (SPEC.night) { T = Object.assign({}, T, { sky: 0x0b1026, fog: 0x111a3d, sun: 0xaac4ff, sunI: 0.45, hemi: 0.3 }); }
  var AMP = SPEC.theme === 'horror' ? 2.2 : SPEC.theme === 'battle' ? 1.2 : SPEC.theme === 'racing' ? 0.6 : 1.8;

  function groundHeight(x, z) {
    return Math.sin(x * 0.08) * Math.cos(z * 0.07) * AMP + Math.sin(x * 0.25 + z * 0.18) * AMP * 0.35;
  }

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(T.sky);
  scene.fog = new THREE.FogExp2(T.fog, T.fogD);
  var camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 400);
  var renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  document.getElementById('load').style.display = 'none';

  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x223044, T.hemi));
  var sun = new THREE.DirectionalLight(T.sun, T.sunI);
  sun.position.set(40, 70, 25);
  scene.add(sun);
  var fill = new THREE.PointLight(T.sun, SPEC.night ? 0.7 : 0.25, 90);
  fill.position.set(0, 14, 0);
  scene.add(fill);

  // Terrain with vertex colours by height
  var geo = new THREE.PlaneGeometry(150, 150, 52, 52);
  geo.rotateX(-Math.PI / 2);
  var pos = geo.attributes.position;
  var colors = [];
  var c1 = new THREE.Color(T.ground1), c2 = new THREE.Color(T.ground2), tmpC = new THREE.Color();
  for (var vi = 0; vi < pos.count; vi++) {
    var vx = pos.getX(vi), vz = pos.getZ(vi);
    var vy = groundHeight(vx, vz);
    pos.setY(vi, vy);
    var mixAmt = THREE.MathUtils.clamp((vy + AMP) / (AMP * 2), 0, 1);
    tmpC.copy(c1).lerp(c2, mixAmt);
    colors.push(tmpC.r, tmpC.g, tmpC.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  var terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.02 }));
  scene.add(terrain);

  // Obstacles with colliders
  var colliders = [];
  var obstacleMat = new THREE.MeshStandardMaterial({ color: SPEC.theme === 'horror' ? 0x3b2d5e : 0x64748b, roughness: 0.85 });
  for (var oi = 0; oi < 18; oi++) {
    var ow = 2 + rng() * 4, od = 2 + rng() * 4, oh = 1.5 + rng() * 3.5;
    var ox = (rng() - 0.5) * 110, oz = (rng() - 0.5) * 110;
    if (Math.abs(ox) < 7 && Math.abs(oz) < 7) continue;
    var box = new THREE.Mesh(new THREE.BoxGeometry(ow, oh, od), obstacleMat);
    box.position.set(ox, groundHeight(ox, oz) + oh / 2, oz);
    scene.add(box);
    colliders.push({ x: ox, z: oz, hw: ow / 2, hd: od / 2 });
  }

  // Player (capsule body + head)
  var player = new THREE.Group();
  var bodyMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, roughness: 0.45, metalness: 0.25, emissive: 0x0a3d4d });
  var body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 1.05, 14), bodyMat);
  body.position.y = 0.53;
  var head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 14), new THREE.MeshStandardMaterial({ color: 0xfcd9b8, roughness: 0.6 }));
  head.position.y = 1.32;
  var gun = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.62), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.4, metalness: 0.6 }));
  gun.position.set(0.32, 0.95, -0.4);
  player.add(body); player.add(head); player.add(gun);
  player.position.set(0, groundHeight(0, 0) + 1.05, 6);
  scene.add(player);

  // Enemies (patrol / chase, 3 HP)
  var enemies = [];
  var enemyMatBase = new THREE.MeshStandardMaterial({ color: T.enemy, roughness: 0.7 });
  for (var ei = 0; ei < SPEC.enemies; ei++) {
    var eg = new THREE.Group();
    var ebody = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.15, 0.5), enemyMatBase.clone());
    ebody.position.y = 0.58;
    var ehead = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), ebody.material);
    ehead.position.y = 1.35;
    var eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3344 });
    var eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
    eyeL.position.set(-0.1, 1.4, -0.26);
    var eyeR = eyeL.clone(); eyeR.position.x = 0.1;
    eg.add(ebody); eg.add(ehead); eg.add(eyeL); eg.add(eyeR);
    var ex = (rng() - 0.5) * 100, ez = (rng() - 0.5) * 100;
    eg.position.set(ex, groundHeight(ex, ez), ez);
    scene.add(eg);
    enemies.push({ mesh: eg, body: ebody, hp: 3, tx: ex, tz: ez, flash: 0 });
  }

  // Collectibles (objective crystals)
  var crystals = [];
  var crystalMat = new THREE.MeshStandardMaterial({ color: T.crystal, emissive: T.crystal, emissiveIntensity: 0.55, roughness: 0.25, metalness: 0.4 });
  for (var ci = 0; ci < SPEC.objectiveCount; ci++) {
    var cx = (rng() - 0.5) * 105, cz = (rng() - 0.5) * 105;
    var crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), crystalMat);
    crystal.position.set(cx, groundHeight(cx, cz) + 1.4, cz);
    scene.add(crystal);
    crystals.push(crystal);
  }

  var score = 0, hearts = 3, collected = 0, killed = 0, invulnUntil = 0, over = false;
  var hudScore = document.getElementById('hudScore');
  function hud() {
    var obj = SPEC.theme === 'battle'
      ? ('Crystals ' + collected + '/' + SPEC.objectiveCount + ' · Kills ' + killed + '/' + SPEC.enemies)
      : ('Collected ' + collected + '/' + SPEC.objectiveCount);
    hudScore.textContent = 'Score ' + score + ' · ♥ ' + hearts + ' · ' + obj;
  }
  hud();

  var keys = {};
  window.addEventListener('keydown', function(e) { keys[e.code] = true; if (e.code === 'Space') e.preventDefault(); });
  window.addEventListener('keyup', function(e) { keys[e.code] = false; });

  var joyVec = { x: 0, y: 0 };
  var joy = document.getElementById('joy'), knob = document.getElementById('joyKnob');
  var joyId = null;
  function joyMove(touch) {
    var r = joy.getBoundingClientRect();
    var dx = touch.clientX - (r.left + r.width / 2);
    var dy = touch.clientY - (r.top + r.height / 2);
    var max = r.width / 2 - 8;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var cl = Math.min(len, max);
    dx = dx / len * cl; dy = dy / len * cl;
    knob.style.left = (35 + dx) + 'px';
    knob.style.top = (35 + dy) + 'px';
    joyVec.x = dx / max; joyVec.y = dy / max;
  }
  joy.addEventListener('touchstart', function(e) { joyId = e.changedTouches[0].identifier; joyMove(e.changedTouches[0]); e.preventDefault(); }, { passive: false });
  joy.addEventListener('touchmove', function(e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyId) joyMove(e.changedTouches[i]);
    }
    e.preventDefault();
  }, { passive: false });
  function joyEnd(e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyId) {
        joyId = null; joyVec.x = 0; joyVec.y = 0;
        knob.style.left = '35px'; knob.style.top = '35px';
      }
    }
  }
  joy.addEventListener('touchend', joyEnd);
  joy.addEventListener('touchcancel', joyEnd);

  var vy = 0, grounded = true, playerYaw = Math.PI;
  function jump() { if (grounded && !over) { vy = 9.5; grounded = false; } }
  document.getElementById('btnJump').addEventListener('touchstart', function(e) { jump(); e.preventDefault(); }, { passive: false });
  document.getElementById('btnJump').addEventListener('mousedown', jump);

  function forwardVec() {
    return new THREE.Vector3(-Math.sin(playerYaw), 0, -Math.cos(playerYaw));
  }
  function shoot() {
    if (over) return;
    var fwd = forwardVec();
    var best = null, bestScore = 0.995;
    enemies.forEach(function(en) {
      var to = new THREE.Vector3().subVectors(en.mesh.position, player.position);
      var dist = to.length();
      if (dist > 46 || dist < 0.001) return;
      to.normalize();
      if (to.dot(fwd) > bestScore) { bestScore = to.dot(fwd); best = en; }
    });
    if (best) {
      best.hp -= 1;
      best.flash = 0.16;
      best.body.material = new THREE.MeshStandardMaterial({ color: 0xff2222, roughness: 0.7 });
      var knock = new THREE.Vector3().subVectors(best.mesh.position, player.position).normalize().multiplyScalar(2.2);
      best.mesh.position.add(knock);
      if (best.hp <= 0) {
        scene.remove(best.mesh);
        enemies.splice(enemies.indexOf(best), 1);
        killed += 1;
        score += 100;
        hud();
        checkWin();
      }
    }
  }
  document.getElementById('btnShoot').addEventListener('touchstart', function(e) { shoot(); e.preventDefault(); }, { passive: false });
  document.getElementById('btnShoot').addEventListener('mousedown', shoot);
  window.addEventListener('click', function(e) {
    if (e.target && e.target.tagName !== 'BUTTON') shoot();
  });

  function checkWin() {
    var done = collected >= SPEC.objectiveCount && (SPEC.theme !== 'battle' || killed >= SPEC.enemies);
    if (done && !over) {
      over = true;
      document.getElementById('endTitle').textContent = 'You Win!';
      document.getElementById('endText').textContent = 'Score: ' + score;
      document.getElementById('end').style.display = 'flex';
    }
  }
  function gameOver() {
    if (over) return;
    over = true;
    document.getElementById('endTitle').textContent = 'Game Over';
    document.getElementById('endText').textContent = 'Score: ' + score;
    document.getElementById('end').style.display = 'flex';
  }

  var clock = new THREE.Clock();
  var camPos = new THREE.Vector3(0, 8, 16);
  function animate() {
    requestAnimationFrame(animate);
    var dt = Math.min(clock.getDelta(), 0.05);
    var tNow = performance.now() / 1000;

    var inputX = joyVec.x, inputZ = joyVec.y;
    if (keys['KeyW'] || keys['ArrowUp']) inputZ -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) inputZ += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) inputX -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) inputX += 1;
    if (keys['Space']) jump();

    var moveLen = Math.sqrt(inputX * inputX + inputZ * inputZ);
    if (moveLen > 0.01 && !over) {
      var speedMul = SPEC.theme === 'racing' ? 13 : 8;
      var mx = inputX * speedMul * SPEC.speed * dt;
      var mz = inputZ * speedMul * SPEC.speed * dt;
      var nx = THREE.MathUtils.clamp(player.position.x + mx, -68, 68);
      var nz = THREE.MathUtils.clamp(player.position.z + mz, -68, 68);
      // Obstacle push-out (circle vs AABB)
      for (var oi = 0; oi < colliders.length; oi++) {
        var c = colliders[oi];
        var dx = nx - c.x, dz = nz - c.z;
        var px = c.hw + 0.55 - Math.abs(dx), pz = c.hd + 0.55 - Math.abs(dz);
        if (px > 0 && pz > 0) {
          if (px < pz) nx = c.x + (dx >= 0 ? c.hw + 0.55 : -(c.hw + 0.55));
          else nz = c.z + (dz >= 0 ? c.hd + 0.55 : -(c.hd + 0.55));
        }
      }
      player.position.x = nx;
      player.position.z = nz;
      var targetYaw = Math.atan2(mx, mz) + Math.PI;
      var dyaw = targetYaw - playerYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      playerYaw += dyaw * Math.min(1, dt * 10);
      player.rotation.y = playerYaw;
    }

    vy -= 24 * dt;
    player.position.y += vy * dt;
    var gy = groundHeight(player.position.x, player.position.z) + 1.05;
    if (player.position.y <= gy) {
      player.position.y = gy;
      vy = 0;
      grounded = true;
    }

    // Camera follow
    var desired = new THREE.Vector3(
      player.position.x,
      player.position.y + 6.5,
      player.position.z + 10
    );
    camPos.lerp(desired, Math.min(1, dt * 4));
    camera.position.copy(camPos);
    camera.lookAt(player.position.x, player.position.y + 1.2, player.position.z);

    // Crystals bob + collect
    for (var ci2 = crystals.length - 1; ci2 >= 0; ci2--) {
      var cr = crystals[ci2];
      cr.rotation.y += dt * 2.2;
      cr.position.y = groundHeight(cr.position.x, cr.position.z) + 1.4 + Math.sin(tNow * 2.4 + ci2) * 0.22;
      var ddx = cr.position.x - player.position.x, ddz = cr.position.z - player.position.z;
      if (ddx * ddx + ddz * ddz < 3.2 && Math.abs(cr.position.y - player.position.y) < 2.4) {
        scene.remove(cr);
        crystals.splice(ci2, 1);
        collected += 1;
        score += 50;
        hud();
        checkWin();
      }
    }

    // Enemies patrol / chase + hit flash decay
    enemies.forEach(function(en) {
      if (en.flash > 0) {
        en.flash -= dt;
        if (en.flash <= 0) en.body.material = enemyMatBase;
      }
      var toPlayer = new THREE.Vector3().subVectors(player.position, en.mesh.position);
      var distP = Math.hypot(toPlayer.x, toPlayer.z);
      var goalX = en.tx, goalZ = en.tz, spd = 2.1 * SPEC.speed;
      if (distP < 17 && distP > 0.01) {
        goalX = player.position.x; goalZ = player.position.z;
        spd = 3.0 * SPEC.speed;
      }
      var dx2 = goalX - en.mesh.position.x, dz2 = goalZ - en.mesh.position.z;
      var dlen = Math.hypot(dx2, dz2);
      if (dlen < 0.6) {
        en.tx = (rng() - 0.5) * 110; en.tz = (rng() - 0.5) * 110;
      } else if (!over) {
        en.mesh.position.x += (dx2 / dlen) * spd * dt;
        en.mesh.position.z += (dz2 / dlen) * spd * dt;
        en.mesh.rotation.y = Math.atan2(dx2, dz2);
      }
      en.mesh.position.y = groundHeight(en.mesh.position.x, en.mesh.position.z) + Math.abs(Math.sin(tNow * 5 + en.mesh.position.x)) * 0.08;
      if (!over && distP < 1.5 && performance.now() > invulnUntil) {
        hearts -= 1;
        invulnUntil = performance.now() + 1100;
        hud();
        if (hearts <= 0) gameOver();
        else {
          player.position.x += (player.position.x - en.mesh.position.x) * 0.5;
          player.position.z += (player.position.z - en.mesh.position.z) * 0.5;
        }
      }
    });

    renderer.render(scene, camera);
  }
  animate();

  window.addEventListener('resize', function() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
})();
</script>
</body>
</html>`;

  return { title, html, theme, enemies };
}
