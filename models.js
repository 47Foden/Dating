const PI = Math.PI;
const cream = '#efe1d1';
const roof = '#394352';
const brick = '#b66d65';
const green = '#61a084';
const water = '#73b6c8';

function mesh() {
  const faces = [];
  const face = (v, color, glow = false) => {
    const [a,b,c] = v;
    const u = b.map((value,i)=>value-a[i]);
    const w = c.map((value,i)=>value-a[i]);
    const n = [u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
    const size = Math.hypot(...n) || 1;
    faces.push({ v, color, n:n.map(value=>value/size), glow });
  };

  function stack(x, z, rings, color, sides = 20) {
    const rows = rings.map(([y, rx, rz = rx]) => Array.from({ length: sides }, (_, i) => {
      const a = 2 * PI * (i + .5) / sides;
      return [x + Math.cos(a) * rx, y, z + Math.sin(a) * rz];
    }));
    for (let r = 1; r < rows.length; r++) {
      for (let i = 0; i < sides; i++) {
        const next = (i + 1) % sides;
        face([rows[r - 1][next], rows[r - 1][i], rows[r][i], rows[r][next]], Array.isArray(color) ? color[(i + r*3) % color.length] : color);
      }
    }
    face(rows.at(-1).slice().reverse(), Array.isArray(color) ? color[0] : color);
  }

  function box(x, y, z, w, h, d, color) {
    const bottom = [[x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2]];
    const top = bottom.map(([a,b,c]) => [a,b+h,c]);
    for (let i = 0; i < 4; i++) face([bottom[(i+1)%4], bottom[i], top[i], top[(i+1)%4]], color);
    face(top.slice().reverse(), color);
  }

  function roofed(x, y, z, w, d, h, color = roof) {
    const row = (height, width, depth) => [
      [x-width/2,height,z-depth/2], [x+width/2,height,z-depth/2],
      [x+width/2,height,z+depth/2], [x-width/2,height,z+depth/2],
    ];
    const rows = [row(y,w,d), row(y+h*.12,w*.91,d*.89), row(y+h*.39,w*.82,d*.68),
      row(y+h*.74,w*.69,d*.42), row(y+h,w*.57,d*.13)];
    for (let r = 1; r < rows.length; r++) {
      for (let i = 0; i < 4; i++) {
        const j = (i+1)%4;
        face([rows[r-1][j], rows[r-1][i], rows[r][i], rows[r][j]], r === 1 ? '#7b929e' : color);
      }
    }
    face(rows[2].slice().reverse(), color);
  }

  function facade(x, y, z, width, height, depth, columns, floors, palette) {
    const pitch = width / columns;
    const rise = height / floors;
    for (const side of [-1,1]) {
      const front = z + side*(depth/2 + .009);
      for (let floor=0;floor<floors;floor++) for (let i=0;i<columns;i++) {
        const x0=x-width/2+pitch*(i+.15), x1=x0+pitch*.67;
        const y0=y+(floor+.26)*rise, y1=y0+.53*rise;
        const panel=[[x0,y0,front],[x1,y0,front],[x1,y1,front],[x0,y1,front]];
        const index=(i*13+floor*7+(side>0?1:6))%palette.length;
        face(side>0?panel:panel.reverse(),palette[index],index===0);
      }
    }
  }

  function balcony(x,z,y,r,count,color) {
    for (let i=0;i<count;i++) {
      const a=i*PI*2/count;
      box(x+r*Math.cos(a),y,z+r*Math.sin(a),.044,.22,.044,color);
    }
    stack(x,z,[[y+.2,r+.025],[y+.24,r+.025]],color,count);
  }

  function house(x, y, z, w, d, floors = 1) {
    box(x,y,z,w,.13,d,cream);
    for (let f = 0; f < floors; f++) {
      const scale = 1 - f*.23;
      const level = y + .13 + f*.84;
      box(x,level,z,w*.84*scale,.58,d*.8*scale,f ? cream : brick);
      for (const side of [-1, 1]) {
        for (let i = -1; i < 2; i++) box(x+i*w*.22*scale,level+.08,z+side*d*.402*scale,.09,.43,.035,'#5d3e40');
      }
      facade(x,level+.06,z,w*.79*scale,.43,d*.8*scale,5,1,['#f4d9a0','#553548','#ac6670','#744359']);
      box(x,level+.47,z,w*.94*scale,.085,d*.92*scale,'#83a395');
      roofed(x,level+.54,z,w*scale,d*scale,.47);
    }
  }

  function tree(x, z, h = 1.15, y = .03) {
    box(x,y,z,.11,h*.57,.11,'#9a7059');
    const evergreen=['#4d8e7b','#5ea597','#346b67','#a0c9c8'];
    for (let i=0;i<3;i++) {
      const base=y+h*(.28+i*.19);
      const radius=h*(.38-i*.085);
      stack(x,z,[[base,radius],[base+.08*h,radius*.93],[base+.39*h,.025]],evergreen,9);
    }
  }

  function dome(x,y,z,w,h,d,color) {
    const levels = Array.from({length:8}, (_,i) => {
      const a = i * PI / 14;
      return [y + Math.sin(a)*h, Math.max(.018, Math.cos(a)*w), Math.max(.018, Math.cos(a)*d)];
    });
    const gradient = color === '#ccd1ea' ? [color,'#adb9dd','#c9d6e6','#9ba9cc','#e0e7f1'] :
      [color,'#a6b2d2','#8592ba','#c5c8e6'];
    stack(x,z,levels,gradient,36);
  }

  return { faces, face, stack, box, roofed, house, tree, dome, facade, balcony };
}

function tower(mesh, id) {
  const { box, stack, balcony, facade } = mesh;
  if (id === 'namsan') {
    box(0,0,0,2.65,.14,1.7,cream);
    stack(0,0,[[.13,.41],[.55,.30],[3.44,.23]],'#b9aac3',16);
    stack(0,0,[[3.28,.22],[3.51,.63],[3.73,.69],[4.02,.66],[4.16,.45]],cream,24);
    stack(0,0,[[3.68,.702],[3.86,.707]],['#424760','#f5cc96','#778eb0','#bfdef2','#596784'],32);
    stack(0,0,[[3.51,.657],[3.55,.664]],'#eef3ea',28);
    balcony(0,0,3.86,.66,24,'#b9d4d9');
    balcony(0,0,3.2,.34,12,'#82b2c5');
    for (let i=0;i<6;i++) stack(0,0,[[.57+i*.43,.285-i*.01],[.61+i*.43,.285-i*.01]],'#d1c9dd',16);
    box(-1.03,.14,.14,.67,.31,.66,'#bd9ea5');
    box(1.01,.14,-.19,.57,.53,.52,'#dfc4ac');
    facade(1.01,.24,-.19,.48,.34,.52,3,2,['#f8dba0','#607187','#9a7b77']);
    stack(0,0,[[4.02,.23],[4.48,.21],[4.68,.13],[5.23,.046],[5.64,.026]],brick,12);
    stack(0,0,[[4.64,.145],[4.76,.145]],cream,12);
    return;
  }
  if (id === '63') {
    box(0,0,0,2.5,.27,1.9,cream);
    box(0,.19,0,1.57,4.65,.91,'#d6a65c');
    box(0,4.82,0,1.39,.26,.86,'#f2d6a1');
    facade(0,.26,0,1.55,4.49,.91,8,23,['#fff0a5','#a57843','#dfb46e','#4d4d63','#f8cf85']);
    for (const x of [-.77,.77]) box(x,.19,0,.048,4.58,.95,'#f2c98e');
    return;
  }
  box(0,0,0,2.6,.23,2.0,cream);
  stack(0,0,[[.2,.78,.76],[1,.73],[2.1,.65,.67],[3.05,.56],[4,.41],[4.78,.27],[5.38,.14],[5.65,.035]],['#91a8c7','#b4cfea','#899dbc','#dbedff','#97a7d1'],18);
  for (let i=1;i<17;i++) {
    const y = .33+i*.29;
    const r = .78 - .09*y - .006*y*y;
    if (r > .22) stack(0,0,[[y,r],[y+.035,r]],'#d3e2f3',12);
  }
}

function complex(mesh, id) {
  const { box, house, tree, roofed, dome, stack, facade, balcony } = mesh;
  switch (id) {
    case 'ddp':
      box(0,0,0,4.55,.12,2.95,'#4c5276');
      dome(-.61,.1,-.12,1.88,1.19,1.20,'#ccd1ea');
      dome(1.02,.1,.21,1.34,.79,.90,'#9ea6d1');
      dome(-1.21,.13,.60,.91,.35,.68,'#777da9');
      for (let i=0;i<7;i++) box(-1.67+i*.43,.13,1.12,.25,.16,.09,'#eaf0f9');
      break;
    case 'bukchon':
      box(0,0,0,4.55,.13,2.85,'#a19fae');
      for (let i=0;i<12;i++) box(-1.93+i*.35,.136,.03,.17,.019,.28,cream);
      for (const [x,y,z] of [[-1.4,0,.73],[.03,.11,.63],[1.46,.24,.53],[-1.26,.24,-.65],[.14,.4,-.72],[1.57,.53,-.78]]) {
        house(x,y,z,1.28,1);
        if (x < 0) tree(x-.65,z,.66,y);
      }
      break;
    case 'gwanghwamun':
      box(0,0,0,4.45,.58,1.42,'#d4bec5');
      for (let i=-1;i<=1;i++) {
        box(i*1.14,.04,.711,.52,.39,.055,'#473e60');
        for (let step=0;step<4;step++) {
          box(i*1.14,.38+step*.04,.715,.55-step*.095,.043,.057,'#473e60');
        }
      }
      for (const x of [-2.22,2.22]) box(x,.22,-.29,.48,.32,1.22,'#ceb8be');
      for (let i=0;i<9;i++) box(-1.96+i*.49,.49,0,.235,.18,1.44,'#e3d7ca');
      house(0,.58,0,3.33,1.78,2);
      break;
    case 'gyeongbokgung':
      box(0,0,0,4.48,.13,3.03,'#ddc9c8');
      house(0,.15,-.28,2.92,1.57,2);
      house(-1.5,.12,.75,1.03,.9);
      house(1.51,.12,.75,1.03,.9);
      for (let i=0;i<4;i++) box(0,.12+i*.06,.92-i*.12,1.45,.069,.34,cream);
      for(const x of [-2.03,2.03]) for (const z of [-1.18,.0,1.15]) tree(x,z,.64,.1);
      break;
    case 'myeongdong':
      box(0,0,-.36,1.63,1.55,2.18,'#bd807d');
      roofed(0,1.49,-.36,1.81,2.32,.63,'#545471');
      box(0,0,.75,.99,2.62,1.02,brick);
      facade(0,.35,.75,.88,2.11,1.02,3,5,['#ffd997','#934c5c','#4a526d','#a97079']);
      box(0,.09,1.28,.26,.58,.022,'#3f3956');
      for(let i=0;i<3;i++) {
        for(const x of [-.79,.79]) box(x,.085,-.92+i*.68,.16,1.18,.18,'#e0a897');
      }
      stack(0,.75,[[2.56,.72],[2.8,.54],[3.87,.035]],roof,4);
      box(0,3.82,.75,.06,.41,.06,cream);
      box(0,4.02,.75,.31,.06,.06,cream);
      break;
    case 'cheonggyecheon':
      box(0,.005,0,4.65,.075,1.1,water);
      for (const z of [-.88,.88]) {
        box(0,0,z,4.75,.27,.59,cream);
        for (const x of [-1.86,-.95,1.05,1.94]) tree(x,z,.69,.27);
      }
      box(.46,.31,0,.61,.12,2.19,'#876f9d');
      for(const x of [.19,.73]) for (let i=0;i<9;i++) box(x,.39,-.93+i*.23,.041,.18,.045,cream);
      for(let i=0;i<14;i++) box(-1.95+i*.295,.09,.29,.16,.015,.029,'#ceebef');
      for (let i=0;i<10;i++) box(-1.91+i*.39,.083,0,.21,.016,.54,'#bbddea');
      break;
    case 'lotte-world':
      box(0,0,0,2.92,.18,2.26,'#dcb5d4');
      box(0,.12,0,1.65,1.75,1.23,'#d7a8c8');
      for (const [x,z,h] of [[-.81,-.48,2.59],[.84,-.48,2.31],[-.84,.52,1.81],[.84,.52,1.76],[0,0,3.13]]) {
        stack(x,z,[[.13,.31],[h-.39,.29]],cream,12);
        balcony(x,z,h-.65,.32,10,'#9e76a4');
        stack(x,z,[[h-.45,.46],[h-.37,.48],[h+.27,.025]],['#8a78b3','#997dc2','#5f6395','#bca3d7'],14);
        box(x,h+.24,z,.04,.32,.04,'#eee6df');
      }
      box(0,.18,.63,.42,.65,.05,'#795e8b');
      break;
    case 'museum':
      box(0,0,0,4.38,.21,2.42,'#bba6af');
      for (const x of [-1.26,1.26]) {
        box(x,.2,0,1.75,1.14,1.97,'#ddc3af');
        facade(x,.27,0,1.67,.91,1.97,8,3,['#f8dbab','#776a7d','#444c6b','#baaab0']);
        box(x,1.28,0,1.78,.065,2.0,cream);
      }
      box(0,1.07,-.08,1.02,.27,1.82,'#dac2ad');
      for (let i=0;i<5;i++) box(0,.04+i*.045,1.37-i*.09,1.16,.05,.23,cream);
      break;
    case 'stadium':
      stack(0,0,[[0,2.12,1.54],[.22,2.20,1.59],[.77,2.27,1.65]],'#9c9cb5',34);
      stack(0,0,[[.78,2.25,1.61],[.89,2.11,1.46],[.97,1.87,1.22]],'#5c6895',34);
      stack(0,0,[[1.01,1.86,1.21],[1.04,1.86,1.21]],'#71ab9b',34);
      box(0,1.045,0,.92,.025,.92,'#ce987d');
      stack(0,0,[[.48,2.25,1.61],[.53,2.26,1.62]],'#adc5d7',34);
      stack(0,0,[[.88,2.22,1.55],[.93,2.15,1.48]],'#a0b6dd',34);
      for (const x of [-1.76,1.76]) {
        box(x,.81,0,.08,1.29,.08,'#aeb6d2');
        box(x,2.06,0,.46,.22,.13,cream);
      }
      break;
    case 'banpo':
      box(0,0,0,5.4,.09,2.85,water);
      for (const x of [-1.9,-.65,.65,1.9]) box(x,.08,.02,.18,.71,.4,'#8c85a1');
      box(0,.75,0,5.2,.15,.8,'#bab2ca');
      for (const z of [-.37,.37]) box(0,.92,z,5.13,.075,.06,cream);
      for(let i=0;i<19;i++) box(-2.48+i*.276,.84,0,.08,.012,.051,cream);
      for(let i=0;i<14;i++) {
        const x=-2.4+i*.36;
        box(x,.52,.57,.045,.31,.06,'#c6e6ed');
        box(x,.35,.77,.033,.27,.06,'#a9cbed');
      }
      break;
    case 'forest':
      stack(0,0,[[0,2.34,1.71],[.15,2.34,1.71]],'#91b7a7',28);
      for (const [x,z,h] of [[-1.45,.56,1.12],[-1.32,-.62,1.52],[-.5,-.99,1.73],[.48,-.59,1.38],[1.55,.12,1.52],[.89,.93,.96],[-.18,.99,1.26]]) tree(x,z,h,.14);
      stack(-.27,.25,[[.161,.65,.47],[.17,.65,.47]],water,22);
      break;
    case 'nodeul':
      stack(0,0,[[0,2.57,1.54],[.105,2.57,1.54]],water,28);
      stack(0,0,[[.12,1.88,.99],[.25,1.79,.94]],'#94b8a1',28);
      box(.29,.25,-.01,1.35,.67,.88,'#dccaad');
      box(.47,.91,-.03,1.76,.12,1.07,'#797593');
      facade(.29,.35,-.01,1.29,.51,.88,6,2,['#f6d7a4','#496178','#7493ac','#735876']);
      for (let i=0;i<8;i++) box(-.97+i*.24,.266,.72,.14,.025,.19,cream);
      for(const [x,z] of [[-1.12,.41],[-1.36,-.15],[1.13,.42]]) tree(x,z,.91,.25);
      break;
  }
}

const models = new Map();
const heights = new Map();
export function modelFor(id) {
  if (!models.has(id)) {
    const shape = mesh();
    if (['namsan','lotte-tower','63'].includes(id)) tower(shape,id);
    else complex(shape,id);
    models.set(id, shape.faces);
    heights.set(id, shape.faces.reduce((highest, face) =>
      face.v.reduce((max, point) => Math.max(max, point[1]), highest), 1));
  }
  return models.get(id);
}

function rgb(hex) {
  return [1,3,5].map(i => parseInt(hex.slice(i,i+2),16));
}

const colors = new Map();
function lit(color, light) {
  if (!colors.has(color)) colors.set(color,rgb(color));
  const [r,g,b] = colors.get(color).map((value,i)=>Math.min(255,Math.round(value*light + [1,4,11][i]*(1-light))));
  return `rgb(${r},${g},${b})`;
}

export function paintModel(context, place, width, height, angle, dark = false) {
  const faces = modelFor(place.id);
  const highest = heights.get(place.id);
  const scale = Math.min(width/5.8, height/(highest + .76));
  const c = Math.cos(angle), s = Math.sin(angle);
  const tilt = highest > 3.4 ? .31 : .41;
  const mid = highest/2;
  const project = ([x,y,z]) => {
    const rx = x*c-z*s, rz=x*s+z*c;
    const py = (y-mid)*Math.cos(tilt)-rz*Math.sin(tilt);
    const depth = rz*Math.cos(tilt)+(y-mid)*Math.sin(tilt);
    return { x: width/2+rx*scale, y: height/2-py*scale, d: depth };
  };
  const ordered = [];
  for (const face of faces) {
    const [nx,ny,nz] = face.n;
    const rx = nx*c-nz*s, rz = nx*s+nz*c;
    if (rz*Math.cos(tilt)+ny*Math.sin(tilt) < -.025) continue;
    const key = Math.max(0,-rx*.57+ny*.71+rz*.4);
    const rim = Math.max(0,rx*.84+ny*.22-rz*.49);
    const light = face.glow ? 1.02 : .47 + .46*key + .21*rim;
    const points = face.v.map(project);
    ordered.push({ points, depth: points.reduce((sum,p)=>sum+p.d,0)/points.length, color: lit(face.color,light) });
  }
  ordered.sort((a,b)=>a.depth-b.depth);
  context.clearRect(0,0,width,height);
  if (!dark) {
    context.save();
    context.globalAlpha=.18;
    context.fillStyle=place.color;
    context.beginPath();
    context.ellipse(width*.51,height*.77,scale*2.15,scale*.36,0,0,PI*2);
    context.fill();
    context.restore();
  }
  for (const { points, color } of ordered) {
    context.beginPath();
    context.moveTo(points[0].x,points[0].y);
    for (const p of points.slice(1)) context.lineTo(p.x,p.y);
    context.closePath();
    context.fillStyle=color;
    context.fill();
    context.strokeStyle=color;
    context.lineWidth=.48;
    context.stroke();
  }
}

export function landmarkImage(place, size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paintModel(canvas.getContext('2d'), place, size, size, -.55);
  return canvas.toDataURL();
}
