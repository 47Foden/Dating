// A distant winter village made of terminal glyphs, behind the spinning landmark.
const MONO = '"DejaVu Sans Mono", monospace';
const roofs = ['#bab0b1', '#e6d9d2', '#93878b'];
const windows = ['#ffce87', '#f7ae65', '#ffe0a3'];

function glyph(ctx, char, x, y, size, color) {
  ctx.font = `700 ${size}px ${MONO}`;
  ctx.fillStyle = color;
  ctx.fillText(char, x, y);
}

function cabin(ctx, lights, x, y, scale, index) {
  const cell = scale * 10;
  const rows = 5 + index % 2;
  const width = 10 + index % 3;
  const left = x - width * cell / 2;
  const roofBase = y - rows * cell;
  for (let row = 0; row < 6; row++) {
    const half = (6 - row) * cell;
    for (let i = -6 + row; i <= 6 - row; i++) {
      glyph(ctx, row === 0 ? '_' : i === -6 + row ? '/' : i === 6 - row ? '\\' : i % 2 ? '=' : '-',
        x + i * cell, roofBase - row * cell, scale * 16, roofs[(row + index) % roofs.length]);
    }
    if (row === 0) {
      glyph(ctx, '/', x-half-cell, roofBase, scale*16, '#e5d8cb');
      glyph(ctx, '\\', x+half+cell, roofBase, scale*16, '#e5d8cb');
    }
  }
  glyph(ctx, '|', x+2*cell, roofBase-4*cell, scale*15, '#b6a5b7');
  glyph(ctx, '.', x+2.65*cell, roofBase-6*cell, scale*15, '#b6a1a0');
  for (let row = 1; row <= rows; row++) {
    for (let col = 0; col <= width; col++) {
      const lit = (col === 2 || col === 4 || col === width-3) && (row === 2 || row === 3);
      const edge = col === 0 || col === width;
      const char = edge ? '|' : lit ? (row === 2 ? '+' : '#') : row === rows ? '_' : col % 3 ? ':' : '.';
      const px = left + col * cell;
      const py = roofBase + row * cell;
      glyph(ctx, char, px, py, scale * 15, lit ? '#8d5a43' : edge ? '#aa8a81' : '#765e5d');
      if (lit) lights.push({ x:px, y:py, size:scale*15, char,
        color:windows[(index+col)%windows.length], phase:index*1.63+col*.81, speed:.6+index%3*.16 });
    }
  }
}

function pine(ctx, lights, x, y, scale, index) {
  const step = 8 * scale;
  for (let tier = 0; tier < 3; tier++) {
    const crown = y - (25 - tier * 6) * step;
    for (let row = 0; row <= 9; row++) {
      const spread = Math.floor(row * (.44 + tier*.11));
      for (let column = -spread; column <= spread; column++) {
        const edge = row === 9 || Math.abs(column) === spread;
        const sparkle = (row * 13 + column * 7 + index * 5) % 17 === 0;
        const px = x + column * step;
        const py = crown + row * step;
        glyph(ctx, sparkle ? '*' : edge ? '/' : row % 2 ? ':' : '+', px, py, scale*12,
          sparkle ? '#876454' : edge ? '#b3b7a9' : '#55786b');
        if (sparkle) lights.push({ x:px, y:py, size:scale*13, char:'*',
          color:index%2 ? '#ffd58d' : '#fff0b9', phase:index*1.92+tier*.7+row*.98, speed:.8+row%3*.15 });
      }
    }
  }
  glyph(ctx, '|', x, y, scale*13, '#9a8493');
}

export function paintVillage(ctx, width) {
  const lights = [];
  ctx.save();
  ctx.textAlign = 'center';
  for (const [x, y, radius] of [[150, 1575, 185], [925, 1610, 194], [445, 1700, 160], [684, 1690, 143]]) {
    const light = ctx.createRadialGradient(x, y, 4, x, y, radius);
    light.addColorStop(0, '#c17b4333');
    light.addColorStop(.58, '#985d3318');
    light.addColorStop(1, '#985d3300');
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  const layers = [
    { y:1120, cell:15, color:'#493d48', height:228 },
    { y:1250, cell:18, color:'#65545c', height:151 },
  ];
  for (const [index, layer] of layers.entries()) {
    for (let x = 58; x < width-48; x += layer.cell) {
      const ridge = Math.abs(Math.sin(x*.006 + index*.7))*.75 + Math.abs(Math.sin(x*.012 + .1))*.24;
      const y = layer.y - ridge * layer.height;
      glyph(ctx, x%5===0 ? '^' : '.', x, y, 18, layer.color);
      for (let row=1;row<6;row++) {
        if ((row*7+x)%4) glyph(ctx, row%2===0 ? ':' : '.', x, y+row*14, 13, layer.color);
      }
    }
  }
  for (const [i,[x,y,scale]] of [[145,1549,1.03],[288,1508,.70],[770,1518,.71],[933,1578,1.08],[430,1669,.62],[654,1658,.66]].entries()) {
    cabin(ctx,lights,x,y,scale,i);
  }
  for (const [i,[x,y,scale]] of [[80,1636,.82],[219,1617,.68],[341,1612,.74],[846,1642,.78],[999,1650,.88],[531,1675,.57]].entries()) {
    pine(ctx,lights,x,y,scale,i);
  }
  for (let y=1693; y<1839; y+=17) {
    const scale = 99+(y-1693)*1.7;
    for (let i=-13; i<=13; i++) {
      const x=width/2+i*scale/12;
      glyph(ctx,i%5===0?'+':'.',x,y,13,i%5===0 ? '#b79b87' : '#796970');
    }
  }
  ctx.restore();
  return lights;
}

export function paintVillageLights(ctx, lights, time) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = '#f6a259';
  for (const light of lights) {
    const pulse = .5 + .5 * Math.sin(time * light.speed * Math.PI * 2 + light.phase);
    const glow = pulse * pulse;
    ctx.globalAlpha = .21 + .76 * glow;
    ctx.shadowBlur = 4 + 10 * glow;
    glyph(ctx, light.char, light.x, light.y, light.size, light.color);
  }
  ctx.restore();
}
