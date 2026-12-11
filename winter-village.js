// A distant winter village made of terminal glyphs, behind the spinning landmark.
const MONO = '"DejaVu Sans Mono", monospace';
const roofs = ['#a8c3dc', '#c4d8ec', '#8ba5c8'];
const windows = ['#ffce92', '#fac397', '#f9ddb4'];

function glyph(ctx, char, x, y, size, color) {
  ctx.font = `700 ${size}px ${MONO}`;
  ctx.fillStyle = color;
  ctx.fillText(char, x, y);
}

function cabin(ctx, x, y, scale, index) {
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
      glyph(ctx, '/', x-half-cell, roofBase, scale*16, '#d1e1ee');
      glyph(ctx, '\\', x+half+cell, roofBase, scale*16, '#d1e1ee');
    }
  }
  glyph(ctx, '|', x+2*cell, roofBase-4*cell, scale*15, '#b6a5b7');
  glyph(ctx, '.', x+2.65*cell, roofBase-6*cell, scale*15, '#8bacc5');
  for (let row = 1; row <= rows; row++) {
    for (let col = 0; col <= width; col++) {
      const lit = (col === 2 || col === 4 || col === width-3) && (row === 2 || row === 3);
      const edge = col === 0 || col === width;
      const char = edge ? '|' : lit ? (row === 2 ? '+' : '#') : row === rows ? '_' : col % 3 ? ':' : '.';
      glyph(ctx, char, left+col*cell, roofBase+row*cell, scale*15,
        lit ? windows[(index+col)%windows.length] : edge ? '#9d92a7' : '#756d8e');
    }
  }
}

function pine(ctx, x, y, scale, index) {
  const step = 8 * scale;
  for (let tier = 0; tier < 3; tier++) {
    const crown = y - (25 - tier * 6) * step;
    for (let row = 0; row <= 9; row++) {
      const spread = Math.floor(row * (.44 + tier*.11));
      for (let column = -spread; column <= spread; column++) {
        const edge = row === 9 || Math.abs(column) === spread;
        const sparkle = (row * 13 + column * 7 + index * 5) % 17 === 0;
        glyph(ctx, sparkle ? '*' : edge ? '/' : row % 2 ? ':' : '+',
          x+column*step, crown+row*step, scale*12,
          sparkle ? '#f7d3a1' : edge ? '#99c7c8' : '#508785');
      }
    }
  }
  glyph(ctx, '|', x, y, scale*13, '#9a8493');
}

export function paintVillage(ctx, width) {
  ctx.save();
  ctx.textAlign = 'center';
  const layers = [
    { y:1120, cell:15, color:'#425976', height:228 },
    { y:1250, cell:18, color:'#647e9d', height:151 },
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
  for (const [i,[x,y,scale]] of [[127,1500,.82],[288,1466,.61],[760,1470,.65],[941,1515,.86],[413,1578,.52],[652,1585,.57]].entries()) {
    cabin(ctx,x,y,scale,i);
  }
  for (const [i,[x,y,scale]] of [[81,1606,.8],[193,1566,.60],[341,1580,.72],[873,1594,.76],[993,1620,.82],[512,1590,.50]].entries()) {
    pine(ctx,x,y,scale,i);
  }
  for (let y=1618; y<1810; y+=17) {
    const scale = 88+(y-1618)*1.3;
    for (let i=-13; i<=13; i++) {
      const x=width/2+i*scale/12;
      glyph(ctx,i%5===0?'+':'.',x,y,13,'#6c94b7');
    }
  }
  ctx.restore();
}
