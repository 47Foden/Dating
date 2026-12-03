import { pointAt } from './course.js';

const buildings = [
  ['#564561', '#806079', '#362e4b'],
  ['#5a586e', '#817894', '#393751'],
  ['#72485e', '#a46d78', '#48334e'],
  ['#5b647b', '#8394a2', '#373d56'],
];
const lit = ['#edb984', '#8e9cb3', '#be98bd'];

function polygon(ctx, color, ...points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fill();
}

function avatar(ctx, x, y, stride, woman, selected) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#221c3c80';
  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.strokeStyle = woman ? '#69558a' : '#323553';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(side * 7, -29);
    ctx.lineTo(side * 9, -7 - stride * side);
    ctx.stroke();
    ctx.strokeStyle = '#f5dfe0';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(side * 10, -5 - stride * side);
    ctx.lineTo(side * 14, -4 - stride * side);
    ctx.stroke();
  }
  const coat = ctx.createLinearGradient(-17, 0, 16, 0);
  coat.addColorStop(0, woman ? '#db9cd8' : '#a6afd9');
  coat.addColorStop(1, woman ? '#8d5e9f' : '#5c6899');
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.roundRect(-17, -66, 34, 41, [12, 12, 7, 7]);
  ctx.fill();
  ctx.fillStyle = '#e0a890';
  ctx.fillRect(-5, -71, 10, 8);
  ctx.fillStyle = woman ? '#362537' : '#302334';
  ctx.beginPath();
  ctx.roundRect(-13, -93, 26, woman ? 33 : 23, [12, 12, 6, 6]);
  ctx.fill();
  ctx.fillStyle = selected ? '#f4ceff' : '#efd7ba';
  ctx.beginPath();
  ctx.arc(0, -102, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawStreet(canvas, path, distance, walking, player, label) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d');
  const horizon = height * .36;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon + 90);
  sky.addColorStop(0, '#62648e');
  sky.addColorStop(.72, '#d79cac');
  sky.addColorStop(1, '#fac191');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  for (const [color, offset] of [['#82718f', 0], ['#6c5d7c', 12]]) {
    const ridge = Array.from({ length: 24 }, (_, i) => [i * width / 23,
      horizon + offset - (Math.sin(i * .45 + offset) + Math.cos(i * .74)) * 14]);
    polygon(ctx, color, ...ridge, [width, horizon + 65], [0, horizon + 65]);
  }
  ctx.fillStyle = '#504759';
  ctx.fillRect(0, horizon + 20, width, height);
  const eye = pointAt(path, distance);
  const before = pointAt(path, Math.max(0, distance - 9));
  const after = pointAt(path, Math.min(path.length, distance + 12));
  const longitudeScale = Math.cos(eye.lat * Math.PI / 180) * 111195;
  const heading = Math.atan2((after.lng - before.lng) * longitudeScale, (after.lat - before.lat) * 111195);
  const view = (position) => {
    const east = (position.lng - eye.lng) * longitudeScale;
    const north = (position.lat - eye.lat) * 111195;
    return [east * Math.cos(heading) - north * Math.sin(heading),
      east * Math.sin(heading) + north * Math.cos(heading)];
  };
  const project = (x, z, y = 0) => {
    const scale = Math.min(width, height) * .85 / Math.max(2, z + 13);
    return [width / 2 + x * scale, horizon + (7 - y) * scale];
  };
  const first = Math.max(0, Math.floor((distance - 11) / 7));
  const nodes = [];
  for (let i = first; i <= first + 22; i++) {
    const step = i * 7;
    // Extend the last street visually past the destination.
    const [x, z] = view(pointAt(path, Math.min(step, path.length)));
    nodes.push([x, z + Math.max(0, step - path.length), i]);
  }
  for (let i = nodes.length - 2; i >= 0; i--) {
    const [x, z] = nodes[i];
    const [nx, nz] = nodes[i + 1];
    if (z < -12 || nz < -12) continue;
    polygon(ctx, '#867285', project(x - 8, z), project(x + 8, z), project(nx + 8, nz), project(nx - 8, nz));
    polygon(ctx, '#40394e', project(x - 4.8, z), project(x + 4.8, z), project(nx + 4.8, nz), project(nx - 4.8, nz));
    polygon(ctx, '#e5b5a6', project(x - .13, z), project(x + .13, z), project((x + nx) / 2 + .13, (z + nz) / 2), project((x + nx) / 2 - .13, (z + nz) / 2));
  }
  for (const [x, z, i] of [...nodes].sort((a, b) => b[1] - a[1])) {
    if (z < -6) continue;
    for (const side of [-1, 1]) {
      const outer = x + side * 18;
      const inner = x + side * 8.5;
      const roof = 8 + (i * 11 + side + 16) % 13;
      const [front, top, wall] = buildings[(i + (side === 1 ? 2 : 0)) % buildings.length];
      polygon(ctx, wall, project(inner, z), project(inner, z + 6), project(inner, z + 6, roof), project(inner, z, roof));
      polygon(ctx, front, project(inner, z), project(outer, z), project(outer, z, roof), project(inner, z, roof));
      polygon(ctx, top, project(inner, z, roof), project(outer, z, roof), project(outer, z + 6, roof), project(inner, z + 6, roof));
      for (let floor = 3; floor < roof - 1; floor += 3) {
        for (let col = 1; col <= 7; col += 3) {
          const left = inner + side * col;
          const right = left + side * 1.25;
          polygon(ctx, lit[(i + floor + col) % 3], project(left, z, floor), project(right, z, floor), project(right, z, floor + 1.3), project(left, z, floor + 1.3));
        }
      }
      if (i % 3 === 0) {
        polygon(ctx, '#ba7792', project(inner, z, 2.7), project(outer, z, 2.7), project(outer, z - .4, 1.8), project(inner, z - .4, 1.8));
      }
    }
  }
  if (label) {
    ctx.font = 'bold 13px system-ui';
    ctx.textAlign = 'center';
    const signWidth = Math.min(width - 32, ctx.measureText(label).width + 24);
    const y = height * .53;
    ctx.fillStyle = '#342746eb';
    ctx.beginPath();
    ctx.roundRect(width / 2 - signWidth / 2, y - 18, signWidth, 27, 6);
    ctx.fill();
    ctx.fillStyle = '#ffdfba';
    ctx.fillText(label, width / 2, y, signWidth - 14);
  }
  const stride = walking ? Math.sin(distance * 1.05) * 5 : 0;
  avatar(ctx, width / 2 - 26, height * .77, stride, true, player === 'woman');
  avatar(ctx, width / 2 + 26, height * .77, -stride, false, player === 'man');
}
