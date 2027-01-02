// 14kl_maprender.js — #14612: a filled_map in the first-person hand (HeldItemRenderer.renderMapInOneHand /
// renderMapInBothHands / renderFirstPersonMap) and in an item frame (ItemFrameEntityRenderer + MapRenderer).
// Each map is one textured quad drawn through the hand pipeline with the painted canvas as its texture.
(function (NS) {
  'use strict';
  var MR = NS.MapRender = {};
  var D2R = Math.PI / 180, PI = Math.PI, sin = Math.sin, sqrt = Math.sqrt, cos = Math.cos;

  MR.isMap = function (idx) { var It = NS.Items; return !!It && idx >= 0 && idx === It.of('filled_map'); };

  /** The canvas of one map as `{key, ver, cv}`; repainted at most every 100 ms and only when it changed. */
  var cache = {};
  MR.image = function (id, state, tag, frame, P) {
    var key = (frame ? 'f' : 'h') + id, c = cache[key], now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (c && c.state === state && now - c.at < 100) return c;
    var h = 2166136261, i;
    for (i = 0; i < 16384; i++) h = Math.imul(h ^ state.colors[i], 16777619);
    var sig = h + '|' + JSON.stringify(NS.MapState.iconList(state, tag)) + (frame || !P ? '' : JSON.stringify(NS.MapState.playerIcon(state, P)));
    if (!c) { c = cache[key] = { key: key, ver: 0, cv: document.createElement('canvas') }; c.cv.width = c.cv.height = frame ? 256 : 284; }
    if (c.sig !== sig || c.state !== state) {
      NS.Hud.paintMap(c.cv.getContext('2d'), state, tag, 2, frame, P);
      c.sig = sig; c.ver++;
    }
    c.at = now; c.state = state;
    return c;
  };

  /** One quad over map units lo..hi at depth z, transformed by m, as a hand-pipeline draw of `img`. */
  MR.quad = function (m, lo, hi, z, light, img) {
    var out = new Float32Array(60), o = 0;
    [[lo, hi, 0, 1], [hi, hi, 1, 1], [hi, lo, 1, 0], [lo, hi, 0, 1], [hi, lo, 1, 0], [lo, lo, 0, 0]].forEach(function (v) {
      out[o] = m[0] * v[0] + m[4] * v[1] + m[8] * z + m[12];
      out[o + 1] = m[1] * v[0] + m[5] * v[1] + m[9] * z + m[13];
      out[o + 2] = m[2] * v[0] + m[6] * v[1] + m[10] * z + m[14];
      out.set([v[2], v[3], -1, light, 1, 1, 1], o + 3);
      o += 10;
    });
    return { verts: out, floats: 60, quads: 1, tex: img && img.cv, texKey: img && img.key, texVer: img && img.ver };
  };

  /** HeldItemRenderer.getMapAngle: how far a two-handed map is tipped up, from the pitch (down positive). */
  MR.mapAngle = function (pitch) {
    var f = Math.max(0, Math.min(1, 1 - pitch / 45 + 0.1));
    return -cos(f * PI) * 0.5 + 0.5;
  };

  /** renderFirstPersonMap's own chain: after it, map units are x, y and the camera sees the face. */
  function mapSpace(m) {
    var M = NS.Hand3D._m;
    M.rotY(m, 180); M.rotZ(m, 180); M.scale(m, 0.38, 0.38, 0.38);
    M.translate(m, -0.5, -0.5, 0); M.scale(m, 0.0078125, 0.0078125, 0.0078125);
    return m;
  }
  MR.bothPose = function (m, pitch, equipped, swing) {
    var M = NS.Hand3D._m, root = sqrt(swing), a = MR.mapAngle(pitch);
    M.translate(m, 0, 0.2 * sin(swing * PI) / 2, -0.4 * sin(root * PI));
    M.translate(m, 0, 0.04 + equipped * -1.2 + a * -0.5, -0.72);
    M.rotX(m, a * -85);
    var arms = new Float32Array(m);
    M.rotX(m, sin(root * PI) * 20);
    M.scale(m, 2, 2, 2);
    mapSpace(m);
    return arms;
  };
  MR.onePose = function (m, i, equipped, swing) {
    var M = NS.Hand3D._m, root = sqrt(swing), s = sin(root * PI);
    M.translate(m, i * 0.125, -0.125, 0);
    var base = new Float32Array(m);
    M.translate(m, i * 0.51, -0.08 + equipped * -1.2, -0.75);
    M.translate(m, i * -0.5 * s, 0.4 * sin(root * PI * 2) - 0.3 * s, -0.3 * sin(swing * PI));
    M.rotX(m, s * -45); M.rotY(m, i * s * -30);
    mapSpace(m);
    return base;
  };

  /** The player model part's own pivot and roll, then pixels (`PlayerEntityRenderer.render*Arm`). */
  function armPart(m, i) {
    var H3 = NS.Hand3D, M = H3._m;
    M.translate(m, i * H3.ARM_PART[0] / 16, H3.ARM_PART[1] / 16, H3.ARM_PART[2] / 16);
    M.rotZ(m, i * H3.ARM_ROLL_RAD / D2R);
    M.scale(m, 1 / 16, 1 / 16, 1 / 16);
    return m;
  }
  /** `renderArm`: one of the two arms under a two-handed map (i = +1 right, -1 left). */
  MR.twoArm = function (arms, i) {
    var M = NS.Hand3D._m, m = new Float32Array(arms);
    M.rotY(m, 90); M.rotY(m, 92); M.rotX(m, 45); M.rotZ(m, i * -41);
    M.translate(m, i * 0.3, -1.1, 0.45);
    return armPart(m, i);
  };
  /** `renderArmHoldingItem` beside a one-handed map. */
  MR.oneArm = function (base, i, equipped, swing) {
    var H3 = NS.Hand3D, M = H3._m, m = new Float32Array(base), root = sqrt(swing);
    M.rotZ(m, i * 10);
    M.translate(m, i * (H3.ARM_SWING_X * sin(root * PI) + H3.ARM_X), H3.ARM_SWING_Y * sin(root * PI * 2) + H3.ARM_Y + equipped * H3.ARM_Y,
      H3.ARM_SWING_Z * sin(swing * PI) + H3.ARM_Z);
    M.rotY(m, i * H3.ARM_ROT_Y);
    M.rotY(m, i * sin(root * PI) * H3.ARM_SWING_ROT_Y);
    M.rotZ(m, i * sin(swing * swing * PI) * H3.ARM_SWING_ROT_Z);
    M.translate(m, i * H3.ARM_TAIL_T[0], H3.ARM_TAIL_T[1], H3.ARM_TAIL_T[2]);
    M.rotZ(m, i * H3.ARM_TAIL_Z); M.rotX(m, H3.ARM_TAIL_X); M.rotY(m, i * H3.ARM_TAIL_Y);
    M.translate(m, i * H3.ARM_TAIL_T2, 0, 0);
    return armPart(m, i);
  };

  /**
   * The hand-frame of a held map (hand 0 main, 1 off): `{floats: 0, arm, maps: [background+picture]}`.
   * Two-handed only for the main hand with an empty off hand.
   */
  MR.hand = function (p, partial, hand, stack, light) {
    var H3 = NS.Hand3D, Hd = NS.Hand, S = NS.Settings;
    var m0 = NS.MapState.of(stack, Math.floor(p.x), Math.floor(p.z));
    var swing = Hd.swingArm === hand ? Hd.swingProgress(partial) : 0;
    var o = hand ? Hd.oOffHandHeight : Hd.oMainHandHeight, h = hand ? Hd.offHandHeight : Hd.mainHandHeight;
    var equipped = 1 - ((o || 0) + ((h === undefined ? 1 : h) - (o || 0)) * partial);
    var side = (S && S.mainHand === 'left' ? -1 : 1) * (hand ? -1 : 1);
    var offIdx = Hd.offHandItem === undefined ? Hd.indexOfStack(Hd.offHandStackOf(p)) : Hd.offHandItem;
    var hidden = NS.Effects && NS.Effects.hasStatusEffect && NS.Effects.hasStatusEffect(p, 'invisibility');
    var m = H3.viewBase(new Float32Array(16), p, partial), armMats = [];
    if (!hand && !(offIdx >= 0)) {
      var arms = MR.bothPose(m, H3.viewXRot(p, partial), equipped, swing);
      armMats = [[MR.twoArm(arms, 1), 1], [MR.twoArm(arms, -1), -1]];
    } else {
      var base = MR.onePose(m, side, equipped, swing);
      armMats = [[MR.oneArm(base, side, equipped, swing), side]];
    }
    var arm = null;
    if (!hidden) {
      var all = [], n = 0;
      armMats.forEach(function (a) {
        var b = H3.buildArm(a[0], light, a[1] < 0);
        if (b) { all.push(b.verts.slice(0, b.floats)); n += b.floats; }
      });
      if (n) {
        var v = new Float32Array(n), at = 0;
        all.forEach(function (b) { v.set(b, at); at += b.length; });
        arm = { verts: v, floats: n, quads: n / (H3.FLOATS_PER_VERTEX * H3.VERTS_PER_QUAD) };
      }
    }
    var maps = m0 ? [MR.quad(m, -7, 135, 0, light, MR.image(m0.id, m0.state, stack.t, false, p))] : null;
    return { verts: null, floats: 0, quads: 0, arm: arm, maps: maps };
  };

  /** The stored state of the map an item frame holds, or null (then the frame draws the item). */
  MR.frameState = function (e) {
    var It = NS.Items, t = e && e.item && e.item.t;
    if (!t || t.map === undefined || !NS.MapState || !It) return null;
    return NS.MapState.maps[t.map] || null;
  };

  /** ItemFrameEntityRenderer's chain for a map, camera-relative: entity, block centre, yaw, out to the wall, rotation. */
  MR.framePose = function (e, camX, camY, camZ) {
    var M = NS.Hand3D._m, ER = NS.EntityRender, m = M.ident(new Float32Array(16)), f = e.facing & 3;
    M.translate(m, e.x - camX + ER.FRAME_DX[f] * 0.46875, e.y - camY, e.z - camZ + ER.FRAME_DZ[f] * 0.46875);
    M.rotY(m, 180 - f * 90);
    M.translate(m, 0, 0, e.invisible ? 0.5 : 0.4375);
    M.rotZ(m, (e.rotation | 0) % 4 * 90 + 180);
    M.scale(m, 0.0078125, 0.0078125, 0.0078125);
    M.translate(m, -64, -64, -1);
    return m;
  };

  MR.renderFrames = function (G, cam) {
    var list = NS.EntityList && NS.EntityList.list, B = G.backend, W = NS.World;
    MR.framesDrawn = 0;
    if (!list || !B || !B.drawHand) return;
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (!e || e.removed || (e.type !== 'item_frame' && e.type !== 'glow_item_frame') || !(e.facing >= 0 && e.facing < 4)) continue;
      var st = MR.frameState(e);
      if (!st) continue;
      var dx = e.x - cam.x, dy = e.y - cam.y, dz = e.z - cam.z;
      if (dx * dx + dy * dy + dz * dz > 64 * 64) continue;
      var light = 1;   // glow frame: 15728850
      if (e.type === 'item_frame' && W && W.getLight) {
        var l = W.getLight(Math.floor(e.x), Math.floor(e.y), Math.floor(e.z)) | 0;
        var lv = Math.max((l >> 4) * (G.skyDarken !== undefined ? G.skyDarken : 1), l & 15) / 15;
        light = G.SHADE.AMBIENT + (1 - G.SHADE.AMBIENT) * (lv / (4 - 3 * lv));
      }
      var frame = MR.quad(MR.framePose(e, cam.x, cam.y, cam.z), 0, 128, -0.01, light, MR.image(e.item.t.map, st, e.item.t, true, null));
      frame.proj = cam.viewProj; frame.keepDepth = true;
      B.drawHand(frame);
      MR.framesDrawn++;
    }
  };
})(MCL);
