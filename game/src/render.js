// Pseudo-3D chase/cockpit renderer on plain canvas: dusk archipelago,
// dense harbor towns, lit runways, sky-rings and storm lanes.
import { groundHeight } from './world.js';

export function makeCamera(state, mode) {
  const back = mode === 'cockpit' ? 0 : 118;
  const up = mode === 'cockpit' ? 7 : 34;
  return {
    x: state.x - Math.sin(state.heading) * back,
    z: state.z - Math.cos(state.heading) * back,
    y: state.y + up,
    heading: state.heading,
    pitch: state.pitch,
  };
}

export function projector(cam, width, height) {
  const fx = Math.sin(cam.heading);
  const fz = Math.cos(cam.heading);
  const rx = Math.cos(cam.heading);
  const rz = -Math.sin(cam.heading);
  const focal = height * 1.02;
  const horizon = height * (0.5 + cam.pitch * 0.34);
  return (x, y, z) => {
    const dx = x - cam.x;
    const dz = z - cam.z;
    const cz = dx * fx + dz * fz;
    if (cz < 12) return null;
    const cx = dx * rx + dz * rz;
    const cy = y - cam.y;
    return {
      x: width / 2 + (cx / cz) * focal,
      y: horizon - (cy / cz) * focal,
      z: cz,
      scale: focal / cz,
    };
  };
}

function poly(ctx, points, fill) {
  if (points.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawScene(ctx, world, state, mode, time) {
  const { width: W, height: H } = ctx.canvas;
  const cam = makeCamera(state, mode);
  const project = projector(cam, W, H);
  const horizon = H * (0.5 + state.pitch * 0.34);
  const stormy = state.inStorm;

  // Sky: monsoon dusk, amber west melting into teal.
  const sky = ctx.createLinearGradient(0, 0, 0, horizon * 1.25);
  if (stormy) {
    sky.addColorStop(0, '#26343f'); sky.addColorStop(0.55, '#4a5a60'); sky.addColorStop(1, '#8a7a63');
  } else {
    sky.addColorStop(0, '#1d3a5f'); sky.addColorStop(0.42, '#3d6a8a');
    sky.addColorStop(0.72, '#d98a4b'); sky.addColorStop(1, '#f6c177');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Sun low over the water, ahead-left.
  const sun = project(state.x + Math.sin(state.heading - 0.5) * 9000, 240, state.z + Math.cos(state.heading - 0.5) * 9000);
  if (sun && !stormy) {
    const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, H * 0.42);
    glow.addColorStop(0, 'rgba(255,214,150,0.95)');
    glow.addColorStop(0.18, 'rgba(255,170,90,0.55)');
    glow.addColorStop(1, 'rgba(255,150,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.beginPath(); ctx.arc(sun.x, sun.y, H * 0.045, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe3ae'; ctx.fill();
  }

  drawClouds(ctx, world, project, time, stormy);

  // Sea with a sun glitter lane.
  const sea = ctx.createLinearGradient(0, horizon, 0, H);
  if (stormy) { sea.addColorStop(0, '#33505a'); sea.addColorStop(1, '#16262e'); }
  else { sea.addColorStop(0, '#2e7d8c'); sea.addColorStop(0.4, '#1f5f74'); sea.addColorStop(1, '#123c52'); }
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizon, W, H - horizon);
  ctx.save();
  ctx.globalAlpha = stormy ? 0.08 : 0.28;
  ctx.fillStyle = '#ffd9a0';
  for (let i = 0; i < 46; i++) {
    const yy = horizon + 6 + i * i * 0.55;
    if (yy > H) break;
    const wob = Math.sin(time * 2 + i * 1.7) * (10 + i);
    const w = 26 + i * 7;
    ctx.fillRect(W * 0.4 + wob - w / 2, yy, w, 2.2);
  }
  ctx.restore();

  // Islands far to near.
  const towns = [...world.towns].sort((a, b) =>
    Math.hypot(b.x - cam.x, b.z - cam.z) - Math.hypot(a.x - cam.x, a.z - cam.z));
  for (const town of towns) drawIsland(ctx, town, project, time);

  drawBoats(ctx, world, project, time);
  drawTownDetail(ctx, world, state, project);
  drawRunways(ctx, world, project, time);
  drawLighthouses(ctx, world, project, time);
  drawRings(ctx, world, state, project, time);
  drawBeacon(ctx, world, project, time);
  drawBirds(ctx, world, project, time);

  if (mode === 'cockpit') drawCockpit(ctx, state, time);
  else drawPlane(ctx, state, time);

  if (stormy) drawRain(ctx, time);
  drawVignette(ctx);
}

function drawClouds(ctx, world, project, time, stormy) {
  const items = [];
  for (const cloud of world.clouds) {
    const p = project(cloud.x + Math.sin(time * 0.02 + cloud.seed) * 60, cloud.y, cloud.z);
    if (p && p.z < 12000) items.push({ cloud, p });
  }
  items.sort((a, b) => b.p.z - a.p.z);
  for (const { cloud, p } of items.slice(0, 60)) {
    const r = cloud.r * p.scale * 0.55;
    if (r < 3) continue;
    ctx.fillStyle = stormy ? 'rgba(70,84,92,0.82)' : 'rgba(255,226,196,0.78)';
    for (let i = 0; i < cloud.puffs; i++) {
      const ox = (i - cloud.puffs / 2) * r * 0.62;
      const oy = Math.sin(cloud.seed + i * 2.1) * r * 0.16;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, r * (0.72 - Math.abs(i - cloud.puffs / 2) * 0.08), r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = stormy ? 'rgba(40,52,60,0.5)' : 'rgba(214,140,96,0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + r * 0.22, r * 1.25, r * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function islandDisc(town, project, radiusScale, y) {
  const points = [];
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    const wob = 1 + Math.sin(a * 3 + town.id * 2.4) * 0.09 + Math.cos(a * 5 + town.id) * 0.05;
    const p = project(town.x + Math.cos(a) * town.radius * radiusScale * wob, y,
      town.z + Math.sin(a) * town.radius * radiusScale * wob);
    if (!p) return null;
    points.push(p);
  }
  return points;
}

function drawIsland(ctx, town, project, time) {
  const shore = islandDisc(town, project, 1.04, 1.5);
  if (shore) poly(ctx, shore, '#e8cf9a');
  const foam = islandDisc(town, project, 1.1, 0.6);
  if (foam) {
    ctx.beginPath();
    foam.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = `rgba(255,246,220,${0.35 + Math.sin(time * 1.6 + town.id) * 0.14})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  const low = islandDisc(town, project, 0.92, town.peak * 0.22);
  if (low) poly(ctx, low, '#4d7d4a');
  const mid = islandDisc(town, project, 0.68, town.peak * 0.52);
  if (mid) poly(ctx, mid, '#3c6b42');
  const top = islandDisc(town, project, 0.4, town.peak * 0.88);
  if (top) poly(ctx, top, '#2f5c3a');
  const label = project(town.x, town.peak + 66, town.z);
  if (label && label.z < 5200) {
    ctx.font = `600 ${Math.max(11, Math.min(19, 9000 / label.z))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,24,32,0.55)';
    const w = ctx.measureText(town.name).width + 16;
    ctx.beginPath(); ctx.roundRect(label.x - w / 2, label.y - 15, w, 22, 11); ctx.fill();
    ctx.fillStyle = '#ffe9c4';
    ctx.fillText(town.name, label.x, label.y);
  }
}

function drawRunways(ctx, world, project, time) {
  for (const town of world.towns) {
    const r = town.runway;
    const sx = Math.sin(r.angle); const sz = Math.cos(r.angle);
    const px = Math.cos(r.angle); const pz = -Math.sin(r.angle);
    const y = groundHeight(world.towns, r.x, r.z) + 3;
    const corner = (along, across) => project(
      r.x + sx * along + px * across, y, r.z + sz * along + pz * across);
    const pts = [corner(-r.length / 2, -r.width / 2), corner(r.length / 2, -r.width / 2),
      corner(r.length / 2, r.width / 2), corner(-r.length / 2, r.width / 2)];
    if (pts.some((p) => !p)) continue;
    poly(ctx, pts, '#2c3138');
    // Centerline dashes + threshold bars.
    ctx.fillStyle = '#f4ead2';
    for (let i = -4; i <= 4; i++) {
      const a = corner(i * 48 - 13, -1.6); const b = corner(i * 48 + 13, 1.6);
      if (a && b) ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y),
        Math.max(2, Math.abs(b.x - a.x)), Math.max(1.4, Math.abs(b.y - a.y)));
    }
    // Edge lights blink in sequence toward the threshold.
    for (let i = 0; i <= 10; i++) {
      const along = -r.length / 2 + (i / 10) * r.length;
      for (const side of [-1, 1]) {
        const p = corner(along, side * (r.width / 2 + 3));
        if (!p) continue;
        const on = Math.sin(time * 4 - i * 0.8) > -0.2;
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, 260 / p.z), 0, Math.PI * 2);
        ctx.fillStyle = on ? '#ffd166' : '#8a6a35'; ctx.fill();
      }
    }
  }
}

function drawTownDetail(ctx, world, state, project) {
  const items = [];
  for (const house of world.houses) {
    const d = Math.hypot(house.x - state.x, house.z - state.z);
    if (d < 3400) items.push({ kind: 'house', item: house, d });
  }
  for (const tree of world.trees) {
    const d = Math.hypot(tree.x - state.x, tree.z - state.z);
    if (d < 2600) items.push({ kind: 'tree', item: tree, d });
  }
  items.sort((a, b) => b.d - a.d);
  for (const { kind, item } of items.slice(0, 780)) {
    const base = project(item.x, item.y, item.z);
    if (!base) continue;
    const s = base.scale;
    if (kind === 'house') {
      const w = Math.max(2, item.w * s);
      const h = Math.max(2, item.h * s);
      ctx.fillStyle = item.wall;
      ctx.fillRect(base.x - w / 2, base.y - h, w, h);
      ctx.fillStyle = item.roof;
      ctx.beginPath();
      ctx.moveTo(base.x - w * 0.62, base.y - h);
      ctx.lineTo(base.x, base.y - h - w * 0.42);
      ctx.lineTo(base.x + w * 0.62, base.y - h);
      ctx.closePath(); ctx.fill();
      if (item.lit && w > 7) {
        ctx.fillStyle = '#ffd98a';
        ctx.fillRect(base.x - w * 0.28, base.y - h * 0.62, w * 0.18, h * 0.24);
        ctx.fillRect(base.x + w * 0.12, base.y - h * 0.62, w * 0.18, h * 0.24);
      }
    } else {
      const h = Math.max(2, item.h * s);
      ctx.strokeStyle = '#5a4230';
      ctx.lineWidth = Math.max(1, 2.2 * s);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(base.x, base.y - h); ctx.stroke();
      ctx.fillStyle = item.palm ? '#2e7d4f' : '#356b3d';
      if (item.palm) {
        ctx.strokeStyle = '#2e7d4f';
        ctx.lineWidth = Math.max(1, 2.6 * s);
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI * (0.08 + i * 0.21);
          ctx.beginPath();
          ctx.moveTo(base.x, base.y - h);
          ctx.quadraticCurveTo(base.x + Math.cos(a) * h * 0.55, base.y - h + Math.sin(a) * h * 0.4 - h * 0.16,
            base.x + Math.cos(a) * h * 0.85, base.y - h + Math.sin(a) * h * 0.55 + h * 0.12);
          ctx.stroke();
        }
      } else {
        ctx.beginPath();
        ctx.moveTo(base.x - h * 0.34, base.y - h * 0.35);
        ctx.lineTo(base.x, base.y - h * 1.25);
        ctx.lineTo(base.x + h * 0.34, base.y - h * 0.35);
        ctx.closePath(); ctx.fill();
      }
    }
  }
}

function drawBoats(ctx, world, project, time) {
  for (const boat of world.boats) {
    boat.x += Math.sin(boat.angle) * boat.speed * 0.016;
    boat.z += Math.cos(boat.angle) * boat.speed * 0.016;
    const p = project(boat.x, 2 + Math.sin(time * 1.8 + boat.x) * 1.2, boat.z);
    if (!p || p.z > 5200) continue;
    const s = Math.max(1.5, 26 * p.scale);
    ctx.fillStyle = '#4a3428';
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y); ctx.lineTo(p.x + s, p.y); ctx.lineTo(p.x + s * 0.6, p.y + s * 0.34);
    ctx.lineTo(p.x - s * 0.6, p.y + s * 0.34); ctx.closePath(); ctx.fill();
    if (boat.sail) {
      ctx.fillStyle = boat.hue;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - s * 1.7); ctx.lineTo(p.x, p.y); ctx.lineTo(p.x + s * 0.85, p.y);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,244,214,0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(p.x - s * 1.5, p.y + s * 0.42); ctx.lineTo(p.x + s * 1.5, p.y + s * 0.42); ctx.stroke();
  }
}

function drawLighthouses(ctx, world, project, time) {
  for (const town of world.towns) {
    const lh = town.lighthouse;
    const baseY = groundHeight(world.towns, lh.x, lh.z);
    const base = project(lh.x, baseY, lh.z);
    const top = project(lh.x, baseY + lh.h, lh.z);
    if (!base || !top) continue;
    const w = Math.max(2, 13 * base.scale);
    for (let i = 0; i < 4; i++) {
      const y0 = base.y - (base.y - top.y) * (i / 4);
      const y1 = base.y - (base.y - top.y) * ((i + 1) / 4);
      ctx.fillStyle = i % 2 ? '#f2e8d2' : '#c94f42';
      ctx.fillRect(base.x - w / 2, y1, w, y0 - y1);
    }
    const sweep = Math.sin(time * 0.9 + town.id * 2) * 0.9;
    const grad = ctx.createRadialGradient(top.x, top.y, 1, top.x, top.y, Math.max(26, 340 * base.scale));
    grad.addColorStop(0, 'rgba(255,230,160,0.85)');
    grad.addColorStop(1, 'rgba(255,230,160,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.arc(top.x, top.y, Math.max(26, 340 * base.scale), sweep - 0.16, sweep + 0.16);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(2, 6 * base.scale), 0, Math.PI * 2);
    ctx.fillStyle = '#ffe9a8'; ctx.fill();
  }
}

function drawRings(ctx, world, state, project, time) {
  const sorted = world.rings
    .map((ring, i) => ({ ring, i, d: Math.hypot(ring.x - state.x, ring.z - state.z) }))
    .sort((a, b) => b.d - a.d);
  for (const { ring, i } of sorted) {
    const p = project(ring.x, ring.y, ring.z);
    if (!p || p.z > 9000) continue;
    const next = i === state.ringsDone;
    const r = Math.max(3, ring.radius * p.scale);
    const pulse = next ? 1 + Math.sin(time * 4) * 0.045 : 1;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * pulse, r * 0.92 * pulse, 0, 0, Math.PI * 2);
    ctx.strokeStyle = ring.passed ? 'rgba(120,220,160,0.5)' : next ? '#ffb703' : 'rgba(255,183,3,0.42)';
    ctx.lineWidth = Math.max(2, (next ? 9 : 5) * p.scale);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * pulse, r * 0.92 * pulse, 0, 0, Math.PI * 2);
    ctx.strokeStyle = next ? 'rgba(255,240,200,0.95)' : 'rgba(255,230,180,0.35)';
    ctx.lineWidth = Math.max(1, 2.4 * p.scale);
    ctx.stroke();
    // Chevron studs around the next ring so it reads at a glance.
    if (next) {
      ctx.fillStyle = '#fff3d6';
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + time * 0.7;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * r * pulse, p.y + Math.sin(a) * r * 0.92 * pulse,
          Math.max(1.8, 5 * p.scale), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.font = `700 ${Math.max(12, Math.min(24, 15000 / p.z))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe9b8';
      ctx.fillText(`RING ${i + 1}`, p.x, p.y - r - 12);
    }
  }
}

function drawBeacon(ctx, world, project, time) {
  const storm = world.storms.find((s) => s.beacon);
  if (!storm) return;
  const base = project(storm.x, 0, storm.z);
  const top = project(storm.x, 400, storm.z);
  if (!base || !top) return;
  const grad = ctx.createLinearGradient(0, top.y, 0, base.y);
  grad.addColorStop(0, 'rgba(255,90,80,0)');
  grad.addColorStop(1, `rgba(255,90,80,${0.34 + Math.sin(time * 3) * 0.14})`);
  ctx.fillStyle = grad;
  const w = Math.max(3, 30 * base.scale);
  ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb3ab';
  if (base.z < 7000) ctx.fillText('RESCUE BEACON', base.x, top.y - 8);
}

function drawBirds(ctx, world, project, time) {
  ctx.strokeStyle = 'rgba(20,34,44,0.75)';
  ctx.lineWidth = 1.8;
  for (const bird of world.birds) {
    bird.x += Math.sin(bird.phase) * bird.speed * 0.016;
    bird.z += Math.cos(bird.phase) * bird.speed * 0.016;
    const p = project(bird.x, bird.y + Math.sin(time * 2 + bird.phase) * 6, bird.z);
    if (!p || p.z > 2600) continue;
    const s = Math.max(2, 9 * p.scale);
    const flap = Math.sin(time * 9 + bird.phase) * s * 0.5;
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - flap);
    ctx.quadraticCurveTo(p.x, p.y + s * 0.3, p.x + s, p.y - flap);
    ctx.stroke();
  }
}

export function drawPlane(ctx, state, time) {
  const { width: W, height: H } = ctx.canvas;
  const cx = W / 2;
  const cy = H * 0.66 + Math.sin(time * 2.2) * 3;
  const s = H / 720;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.roll * 0.72);
  ctx.scale(s, s);

  // Shadow of the wing on nothing — a soft glow keeps the plane readable.
  ctx.fillStyle = 'rgba(8,20,28,0.28)';
  ctx.beginPath(); ctx.ellipse(0, 88, 215, 26, 0, 0, Math.PI * 2); ctx.fill();

  // Main wing (high wing floatplane) with amber tips.
  const wingGrad = ctx.createLinearGradient(-260, 0, 260, 0);
  wingGrad.addColorStop(0, '#c94f42'); wingGrad.addColorStop(0.14, '#e8e0cc');
  wingGrad.addColorStop(0.5, '#f6efdc'); wingGrad.addColorStop(0.86, '#e8e0cc');
  wingGrad.addColorStop(1, '#c94f42');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-268, -38); ctx.quadraticCurveTo(0, -62, 268, -38);
  ctx.lineTo(252, -8); ctx.quadraticCurveTo(0, -28, -252, -8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(70,50,30,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  // Aileron lines + nav lights.
  ctx.strokeStyle = 'rgba(90,70,50,0.5)';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 150, -42); ctx.lineTo(side * 150, -16); ctx.stroke();
    ctx.beginPath(); ctx.arc(side * 262, -30, 6, 0, Math.PI * 2);
    ctx.fillStyle = side < 0 ? '#ff5a4e' : '#4ade80'; ctx.fill();
  }

  // Fuselage.
  const body = ctx.createLinearGradient(0, -58, 0, 66);
  body.addColorStop(0, '#f8f1de'); body.addColorStop(0.55, '#e6d9bd'); body.addColorStop(1, '#b9a37e');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -64);
  ctx.quadraticCurveTo(44, -52, 48, 4);
  ctx.quadraticCurveTo(46, 52, 22, 68);
  ctx.lineTo(-22, 68);
  ctx.quadraticCurveTo(-46, 52, -48, 4);
  ctx.quadraticCurveTo(-44, -52, 0, -64);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(70,50,30,0.5)'; ctx.stroke();
  // Cheatline stripe.
  ctx.fillStyle = '#c94f42';
  ctx.fillRect(-47, 22, 94, 11);
  ctx.fillStyle = '#e9a13b';
  ctx.fillRect(-47, 33, 94, 5);

  // Canopy glass with sky reflection.
  const glass = ctx.createLinearGradient(-30, -58, 30, -6);
  glass.addColorStop(0, '#bfe6f2'); glass.addColorStop(0.5, '#4d87a3'); glass.addColorStop(1, '#274b63');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-31, -12);
  ctx.quadraticCurveTo(-30, -52, 0, -56);
  ctx.quadraticCurveTo(30, -52, 31, -12);
  ctx.quadraticCurveTo(0, -2, -31, -12);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3a2c1e'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -56); ctx.lineTo(0, -6); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.ellipse(-13, -38, 9, 15, -0.4, 0, Math.PI * 2); ctx.fill();

  // Tail fin + stabilizer behind the fuselage.
  ctx.fillStyle = '#c94f42';
  ctx.beginPath();
  ctx.moveTo(-9, 58); ctx.lineTo(0, 22); ctx.lineTo(9, 58); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8e0cc';
  ctx.beginPath();
  ctx.moveTo(-86, 66); ctx.quadraticCurveTo(0, 54, 86, 66); ctx.lineTo(78, 80);
  ctx.quadraticCurveTo(0, 70, -78, 80); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(70,50,30,0.4)'; ctx.stroke();

  // Floats and struts.
  ctx.strokeStyle = '#5a4a38'; ctx.lineWidth = 5;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 26, 44); ctx.lineTo(side * 62, 96); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 40, 30); ctx.lineTo(side * 62, 96); ctx.stroke();
    const floatGrad = ctx.createLinearGradient(0, 88, 0, 116);
    floatGrad.addColorStop(0, '#f0e6cf'); floatGrad.addColorStop(1, '#a98f68');
    ctx.fillStyle = floatGrad;
    ctx.beginPath();
    ctx.ellipse(side * 64, 104, 20, 13, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.strokeStyle = 'rgba(70,50,30,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#c94f42';
    ctx.fillRect(side * 64 - 20, 100, 40, 5);
  }

  // Propeller blur disc at the nose.
  ctx.save();
  ctx.translate(0, -66);
  ctx.fillStyle = 'rgba(30,30,34,0.20)';
  ctx.beginPath(); ctx.ellipse(0, 0, 74, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(30,30,34,0.55)'; ctx.lineWidth = 3;
  const a = time * 46;
  for (let i = 0; i < 3; i++) {
    const ang = a + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * -68, Math.sin(ang) * -11);
    ctx.lineTo(Math.cos(ang) * 68, Math.sin(ang) * 11);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#8a2f26'; ctx.fill();
  ctx.restore();

  ctx.restore();
}

function drawCockpit(ctx, state, time) {
  const { width: W, height: H } = ctx.canvas;
  const s = H / 720;
  // Nose cowling.
  ctx.fillStyle = '#e6d9bd';
  ctx.beginPath();
  ctx.moveTo(W * 0.36, H);
  ctx.quadraticCurveTo(W * 0.5, H * 0.66, W * 0.64, H);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c94f42';
  ctx.fillRect(W * 0.465, H * 0.8, W * 0.07, H * 0.2);
  // Prop blur.
  ctx.fillStyle = 'rgba(30,30,34,0.16)';
  ctx.beginPath(); ctx.ellipse(W / 2, H * 0.72, W * 0.19, H * 0.035, 0, 0, Math.PI * 2); ctx.fill();
  // Dashboard.
  const dashY = H * 0.8;
  const dash = ctx.createLinearGradient(0, dashY, 0, H);
  dash.addColorStop(0, '#2b2118'); dash.addColorStop(1, '#171008');
  ctx.fillStyle = dash;
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, dashY + 26 * s);
  ctx.quadraticCurveTo(W / 2, dashY - 34 * s, W, dashY + 26 * s);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, dashY + 26 * s);
  ctx.quadraticCurveTo(W / 2, dashY - 34 * s, W, dashY + 26 * s);
  ctx.stroke();
  // Lit round gauges.
  const gauges = [
    ['ALT', state.y / 10], ['SPD', state.speed], ['HDG', 0],
    ['FUEL', state.fuel], ['HULL', state.hull], ['RPM', state.throttle * 100],
  ];
  gauges.forEach(([label, value], i) => {
    const gx = W * (0.14 + i * 0.145);
    const gy = H * 0.905;
    const r = 44 * s;
    ctx.beginPath(); ctx.arc(gx, gy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#101820'; ctx.fill();
    ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 3; ctx.stroke();
    for (let k = 0; k <= 8; k++) {
      const a = Math.PI * 0.75 + (k / 8) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(gx + Math.cos(a) * r * 0.78, gy + Math.sin(a) * r * 0.78);
      ctx.lineTo(gx + Math.cos(a) * r * 0.92, gy + Math.sin(a) * r * 0.92);
      ctx.strokeStyle = '#ffe9c4'; ctx.lineWidth = 2; ctx.stroke();
    }
    const frac = Math.max(0, Math.min(1, value / 100));
    const na = Math.PI * 0.75 + frac * Math.PI * 1.5;
    ctx.beginPath(); ctx.moveTo(gx, gy);
    ctx.lineTo(gx + Math.cos(na) * r * 0.74, gy + Math.sin(na) * r * 0.74);
    ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 4; ctx.stroke();
    ctx.font = `700 ${15 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9c4';
    ctx.fillText(label, gx, gy + r * 0.52);
  });
  // Windshield frame + rivets.
  ctx.strokeStyle = '#241a10'; ctx.lineWidth = 16 * s;
  ctx.beginPath(); ctx.moveTo(W * 0.06, H * 0.82); ctx.lineTo(W * 0.2, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W * 0.94, H * 0.82); ctx.lineTo(W * 0.8, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W / 2, H * 0.78); ctx.lineTo(W / 2, 0); ctx.lineWidth = 8 * s; ctx.stroke();
  ctx.fillStyle = 'rgba(255,233,196,0.8)';
  for (let i = 0; i < 9; i++) {
    ctx.beginPath(); ctx.arc(W * (0.08 + i * 0.105), dashY + 8 * s - Math.sin((i / 8) * Math.PI) * 20 * s, 3 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  void time;
}

function drawRain(ctx, time) {
  const { width: W, height: H } = ctx.canvas;
  ctx.strokeStyle = 'rgba(210,230,240,0.5)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 190; i++) {
    const x = ((i * 173 + time * 620) % (W + 120)) - 60;
    const y = ((i * 271 + time * 980) % (H + 80)) - 40;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 9, y + 30);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(30,44,54,0.22)';
  ctx.fillRect(0, 0, W, H);
}

function drawVignette(ctx) {
  const { width: W, height: H } = ctx.canvas;
  const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(6,14,20,0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
}
