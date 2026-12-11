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

  function stack(x, z, rings, color, sides = 20, cap = true, inside = false) {
    const rows = rings.map(([y, rx, rz = rx]) => Array.from({ length: sides }, (_, i) => {
      const a = 2 * PI * (i + .5) / sides;
      return [x + Math.cos(a) * rx, y, z + Math.sin(a) * rz];
    }));
    for (let r = 1; r < rows.length; r++) {
      for (let i = 0; i < sides; i++) {
        const next = (i + 1) % sides;
        const panel=[rows[r - 1][next], rows[r - 1][i], rows[r][i], rows[r][next]];
        face(inside ? panel.reverse() : panel, Array.isArray(color) ? color[(i + r*3) % color.length] : color);
      }
    }
    if (cap) face(rows.at(-1).slice().reverse(), Array.isArray(color) ? color[0] : color);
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
    face(rows.at(-1).slice().reverse(), '#a3afb8');
    box(x,y+h-.018,z,w*.64,.053,d*.135,'#b5c0c7');
    for (const side of [-1,1]) {
      for (let i=-5;i<=5;i++) {
        const ratio=i/6;
        const startX=x+ratio*w*.47;
        const finishX=x+ratio*w*.275;
        const tile=[
          [startX-.014,y+h*.09,z+side*d*.461], [startX+.014,y+h*.09,z+side*d*.461],
          [finishX+.014,y+h*.95,z+side*d*.066], [finishX-.014,y+h*.95,z+side*d*.066],
        ];
        face(side>0?tile:tile.reverse(),'#66778a');
      }
    }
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
    stack(x,z,[[y+.2,r+.025],[y+.24,r+.025]],color,count,false);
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
    const gradient = color === '#ccd1ea' ? [color,'#adb9dd','#c9d6e6','#939fbd','#e0e7f1'] :
      [color,'#a6b2d2','#8592ba','#c5c8e6'];
    stack(x,z,levels,gradient,36);
    for (let i=1;i<7;i++) {
      const [height,rx,rz]=levels[i];
      stack(x,z,[[height-.017,rx*1.025,rz*1.025],[height+.008,rx*1.011,rz*1.011]],
        i%3===0?'#6b829e':'#b7c8e3',36,false);
    }
  }

  return { faces, face, stack, box, roofed, house, tree, dome, facade, balcony };
}

function tower(mesh, id) {
  const { box, stack, balcony, facade } = mesh;
  if (id === 'namsan') {
    box(0,0,0,2.65,.14,1.7,cream);
    for (let i=0;i<5;i++) box(0,i*.035,.88+i*.078,1.1,.04,.34,'#dac7c8');
    for (const x of [-1.28,1.28]) {
      box(x,.18,0,.06,.21,1.63,'#6c8697');
      for (let i=0;i<8;i++) box(x,.13,-.72+i*.20,.08,.26,.05,'#a5bfca');
    }
    stack(0,0,[[.13,.41],[.55,.30],[3.44,.23]],'#b9aac3',16);
    stack(0,0,[[3.28,.22],[3.51,.63],[3.73,.69],[4.02,.66],[4.16,.45]],cream,24);
    stack(0,0,[[3.68,.702],[3.86,.707]],['#424760','#f5cc96','#778eb0','#bfdef2','#596784'],32);
    stack(0,0,[[3.51,.657],[3.55,.664]],'#eef3ea',28,false);
    stack(0,0,[[3.45,.564],[3.49,.609]],'#7491a6',28,false);
    stack(0,0,[[3.88,.696],[3.94,.693]],'#e2f1f0',32,false);
    stack(0,0,[[4.06,.61],[4.10,.57]],'#8da9be',28,false);
    balcony(0,0,3.86,.66,24,'#b9d4d9');
    balcony(0,0,3.2,.34,12,'#82b2c5');
    for (let i=0;i<6;i++) stack(0,0,[[.57+i*.43,.285-i*.01],[.61+i*.43,.285-i*.01]],'#d1c9dd',16);
    box(-1.03,.14,.14,.67,.31,.66,'#bd9ea5');
    box(1.01,.14,-.19,.57,.53,.52,'#dfc4ac');
    facade(1.01,.24,-.19,.48,.34,.52,3,2,['#f8dba0','#607187','#9a7b77']);
    stack(0,0,[[4.02,.23],[4.48,.21],[4.68,.13],[5.23,.046],[5.64,.026]],brick,12);
    for (const [y,r] of [[4.61,.157],[4.86,.12],[5.06,.09],[5.27,.053]]) {
      stack(0,0,[[y,r],[y+.09,r*.85]],cream,12,false);
    }
    stack(0,0,[[5.60,.055],[5.67,.055],[5.712,.012]],'#ff8580',8);
    return;
  }
  if (id === '63') {
    box(0,0,0,2.5,.27,1.9,cream);
    box(0,.19,0,1.57,4.65,.91,'#d6a65c');
    box(0,4.82,0,1.39,.26,.86,'#f2d6a1');
    facade(0,.26,0,1.55,4.49,.91,8,23,['#fff0a5','#a57843','#dfb46e','#4d4d63','#f8cf85']);
    for (const x of [-.77,.77]) box(x,.19,0,.048,4.58,.95,'#f2c98e');
    for (let floor=0;floor<16;floor++) {
      for (const x of [-.793,.793]) box(x,.28+floor*.27,0,.014,.041,.81,floor%2?'#c5995d':'#f2d8a1');
    }
    box(0,5.08,0,.82,.16,.44,'#d3a56a');
    return;
  }
  box(0,0,0,2.6,.23,2.0,cream);
  const profile=[[.2,.78,.76],[1,.73,.73],[2.1,.65,.67],[3.05,.56,.56],
    [4,.41,.41],[4.78,.27,.27],[5.38,.14,.14],[5.65,.035,.035]];
  stack(0,0,profile,['#91a8c7','#b4cfea','#899dbc','#dbedff','#97a7d1'],22);
  for (let i=1;i<27;i++) {
    const y=.27+i*.19;
    const end=profile.findIndex(point=>point[0]>y);
    if (end<1) continue;
    const [bottom,r1,z1]=profile[end-1], [top,r2,z2]=profile[end];
    const t=(y-bottom)/(top-bottom);
    const r=r1+(r2-r1)*t+.011, z=z1+(z2-z1)*t+.011;
    stack(0,0,[[y,r,z],[y+.022,r,z]],i%5===0?'#eff2ed':'#7498b5',22,false);
  }
  box(0,.23,.66,.50,.35,.31,'#536e91');
  facade(0,.29,.66,.42,.23,.31,4,1,['#ffdba7','#abc9d3','#677f9f']);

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
      box(.28,.13,1.08,1.46,.23,.37,'#4c607f');
      facade(.28,.15,1.08,1.41,.19,.37,11,2,['#e1eae7','#93afce','#5d7299']);
      for (let i=0;i<8;i++) box(-1.64+i*.44,.123,1.35,.29,.019,.15,'#e4c4a8');
      break;
    case 'bukchon':
      box(0,0,0,4.55,.13,2.85,'#a19fae');
      for (let i=0;i<12;i++) {
        box(-1.93+i*.35,.136,.03,.17,.019,.28,cream);
        for (const z of [-.33,.35]) box(-2.03+i*.35,.13+i*.031,z,.28,.14,.11,i%2?'#b49f9d':'#877b88');
      }
      for (let i=0;i<6;i++) box(1.58,.15+i*.031,1.22-i*.1,.73,.035,.20,'#c3b8b4');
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
      for (const side of [-1,1]) for(let i=0;i<5;i++) {
        box(-1.34+i*.67,.77,side*.693,.10,.40,.08,'#983f48');
      }
      box(0,1.35,.794,.59,.18,.043,'#b69765');
      break;
    case 'gyeongbokgung':
      box(0,0,0,4.48,.13,3.03,'#ddc9c8');
      house(0,.15,-.28,2.92,1.57,2);
      house(-1.5,.12,.75,1.03,.9);
      house(1.51,.12,.75,1.03,.9);
      for (let i=0;i<4;i++) box(0,.12+i*.06,.92-i*.12,1.45,.069,.34,cream);
      for(const x of [-2.03,2.03]) for (const z of [-1.18,.0,1.15]) tree(x,z,.64,.1);
      for(const side of [-1,1]) {
        for(let i=0;i<9;i++) box(side*(.82+i*.113),.19,.62,.055,.26,.067,'#d6c2c1');
        box(side*1.26,.44,.62,1.02,.049,.09,'#e3cdca');
      }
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
      for (const x of [-.51,.51]) {
        stack(x,1.09,[[.27,.09],[2.19,.09],[2.43,.027]],'#d99c86',8);
        for (let i=0;i<4;i++) box(x,.72+i*.36,1.19,.14,.055,.11,'#e6b19c');
      }
      facade(0,.29,-.36,1.59,.94,2.18,5,2,['#f1ce9d','#703e54','#8992ab']);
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
      for(let i=0;i<14;i++) {
        box(-1.95+i*.295,.09,.29,.16,.015,.029,'#ceebef');
        for(const side of [-1,1]) box(-1.97+i*.30,.17,side*.59,.20,.07,.065,'#939cb2');
      }
      for(const x of [-1.70,-.58,1.52]) {
        box(x,.27,.87,.045,.44,.045,'#5d6c8c');
        box(x,.68,.87,.13,.12,.13,'#ffdba8');
      }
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
      facade(0,.48,0,1.58,1.09,1.23,5,2,['#ffe0ae','#8d689f','#b98fac']);
      for(const x of [-.7,.7]) {
        box(x,.25,.66,.12,.84,.15,'#e5c6cf');
        box(x,.91,.66,.25,.12,.23,'#e5c6cf');
      }
      break;
    case 'museum':
      box(0,0,0,4.38,.21,2.42,'#bba6af');
      for (const x of [-1.26,1.26]) {
        box(x,.2,0,1.75,1.14,1.97,'#ddc3af');
        facade(x,.27,0,1.67,.91,1.97,8,3,['#f8dbab','#776a7d','#444c6b','#baaab0']);
        box(x,1.28,0,1.78,.065,2.0,cream);
      }
      box(0,1.07,-.08,1.02,.27,1.82,'#dac2ad');
      for(const x of [-1.95,-1.63,-.9,.9,1.63,1.95]) box(x,.20,1.06,.09,1.08,.14,'#e7cfb6');
      box(0,.19,.22,.72,.052,1.65,'#8f9bb9');
      for (let i=0;i<5;i++) box(0,.04+i*.045,1.37-i*.09,1.16,.05,.23,cream);
      break;
    case 'stadium':
      stack(0,0,[[0,2.12,1.54],[.18,2.20,1.59],[.78,2.27,1.65]],'#9c9cb5',38,false);
      const rows = Array.from({length:8}, (_,i)=>[.24+.078*i,1.23+.145*i,.83+.115*i]);
      stack(0,0,rows,['#657ca7','#8da8c1','#63759f','#c8d6e5'],38,false,true);
      stack(0,0,[[.77,2.26,1.64],[.83,2.28,1.66]],'#ced9e6',38,false);
      stack(0,0,[[.20,1.24,.85],[.23,1.24,.85]],'#71ab9b',30);
      stack(0,.1,[[.237,.70,.56],[.252,.70,.56]],'#c49172',4);
      stack(0,.07,[[.254,.42,.34],[.261,.42,.34]],'#75a793',4);
      for (const x of [-.31,.31]) box(x,.26,.07,.065,.018,.065,'#fbf3df');
      stack(0,0,[[.48,2.25,1.61],[.53,2.26,1.62]],'#adc5d7',34);
      stack(0,0,[[.88,2.22,1.55],[.93,2.15,1.48]],'#a0b6dd',34);
      for (const x of [-1.76,1.76]) {
        box(x,.81,0,.08,1.29,.08,'#aeb6d2');
        box(x,2.06,0,.46,.22,.13,cream);
        facade(x,2.075,0,.42,.18,.13,5,2,['#fff1bc','#b3bdd2']);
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
        for(let j=0;j<4;j++) {
          const z=.46+j*.18;
          box(x,.72-j*.17+j*(3-j)*.04,z,.047,.20,.055,['#9fd9e1','#a9bdeb','#bac7e6','#7199c7'][j]);
        }
      }
      break;
    case 'forest':
      stack(0,0,[[0,2.34,1.71],[.15,2.34,1.71]],'#91b7a7',28);
      for (const [x,z,h] of [[-1.45,.56,1.12],[-1.32,-.62,1.52],[-.5,-.99,1.73],[.48,-.59,1.38],[1.55,.12,1.52],[.89,.93,.96],[-.18,.99,1.26]]) tree(x,z,h,.14);
      stack(-.27,.25,[[.161,.65,.47],[.17,.65,.47]],water,22);
      for (let i=0;i<12;i++) box(-1.28+i*.21,.157,-.18+Math.sin(i*.43)*.58,.17,.026,.21,'#dcc5a2');
      box(.85,.18,-.46,.56,.08,.24,'#b58d70');
      box(.85,.21,-.57,.56,.23,.07,'#ad816d');
      break;
    case 'nodeul':
      stack(0,0,[[0,2.57,1.54],[.105,2.57,1.54]],water,28);
      stack(0,0,[[.12,1.88,.99],[.25,1.79,.94]],'#94b8a1',28);
      box(.29,.25,-.01,1.35,.67,.88,'#dccaad');
      box(.47,.91,-.03,1.76,.12,1.07,'#797593');
      facade(.29,.35,-.01,1.29,.51,.88,6,2,['#f6d7a4','#496178','#7493ac','#735876']);
      for (let i=0;i<8;i++) box(-.97+i*.24,.266,.72,.14,.025,.19,cream);
      for(const [x,z] of [[-1.12,.41],[-1.36,-.15],[1.13,.42]]) tree(x,z,.91,.25);
      for(let i=0;i<5;i++) box(.26,.26+i*.052,.77-i*.076,.96,.055,.22,'#d9cbb2');
      for(const x of [-.62,1.06]) {
        box(x,.25,0,.053,.75,.053,'#aca9b5');
        box(x,.96,0,.16,.13,.13,'#edc991');
      }
      break;
  }
}

const models = new Map();
const bounds = new Map();
export function modelFor(id) {
  if (!models.has(id)) {
    const shape = mesh();
    if (['namsan','lotte-tower','63'].includes(id)) tower(shape,id);
    else complex(shape,id);
    models.set(id, shape.faces);
    let height=1, radius=0;
    for (const face of shape.faces) for (const [x,y,z] of face.v) {
      height=Math.max(height,y);
      radius=Math.max(radius,Math.hypot(x,z));
    }
    bounds.set(id,{height,radius});
  }
  return models.get(id);
}

function rgb(hex) {
  return [1,3,5].map(i => parseInt(hex.slice(i,i+2),16));
}

const colors = new Map();
function lit(color, light) {
  if (!colors.has(color)) colors.set(color,rgb(color));
  return colors.get(color).map((value,i)=>Math.min(255,Math.round(value*light + [1,4,13][i]*(1-light))));
}

const surfaces = new WeakMap();
function surfaceFor(context,width,height) {
  let surface = surfaces.get(context);
  if (!surface || surface.width !== width || surface.height !== height) {
    surface = { width, height, image:context.createImageData(width,height), depth:new Float32Array(width*height) };
    surfaces.set(context,surface);
  }
  surface.image.data.fill(0);
  surface.depth.fill(-Infinity);
  return surface;
}

function triangle(surface,a,b,c,color) {
  const area=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);
  if (Math.abs(area)<.001) return;
  const {width,height,depth,image} = surface;
  const left=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x)));
  const right=Math.min(width-1,Math.ceil(Math.max(a.x,b.x,c.x)));
  const top=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y)));
  const bottom=Math.min(height-1,Math.ceil(Math.max(a.y,b.y,c.y)));
  const dA=(b.y-c.y)/area, dB=(c.y-a.y)/area;
  const data=image.data;
  for (let y=top;y<=bottom;y++) {
    const dy=y+.5-c.y;
    let wA=((b.y-c.y)*(left+.5-c.x)+(c.x-b.x)*dy)/area;
    let wB=((c.y-a.y)*(left+.5-c.x)+(a.x-c.x)*dy)/area;
    for (let x=left;x<=right;x++,wA+=dA,wB+=dB) {
      const wC=1-wA-wB;
      if (wA<-.00001 || wB<-.00001 || wC<-.00001) continue;
      const index=y*width+x;
      const z=wA*a.d+wB*b.d+wC*c.d;
      if (z<=depth[index]) continue;
      depth[index]=z;
      const pixel=index*4;
      data[pixel]=color[0];
      data[pixel+1]=color[1];
      data[pixel+2]=color[2];
      data[pixel+3]=255;
    }
  }
}

export function paintModel(context, place, width, height, angle, dark = false) {
  const faces = modelFor(place.id);
  const {height:modelHeight,radius} = bounds.get(place.id);
  const c = Math.cos(angle), s = Math.sin(angle);
  const tilt = modelHeight > 3.4 ? .29 : .43;
  const cos=Math.cos(tilt), sin=Math.sin(tilt);
  const mid=modelHeight/2;
  const surface=surfaceFor(context,width,height);
  // A fitted camera preserves the larger silhouette across the whole rotation.
  const pointsFor = ([x,y,z]) => {
    const rx=x*c-z*s, rz=x*s+z*c;
    const py=(y-mid)*cos-rz*sin;
    const depth=rz*cos+(y-mid)*sin;
    const perspective=16/(16-depth);
    return { x:rx*perspective, y:-py*perspective, d:perspective };
  };
  const scale=Math.min(width/(Math.max(1.8,radius)*2.21),height/(modelHeight*cos+radius*sin*1.24+.35));
  for (const face of faces) {
    const [nx,ny,nz]=face.n;
    const rx=nx*c-nz*s, rz=nx*s+nz*c;
    if (rz*cos+ny*sin < -.07) continue;
    const key=Math.max(0,-rx*.56+ny*.70+rz*.44);
    const rim=Math.max(0,rx*.81+ny*.24-rz*.54);
    const color=lit(face.color,face.glow?1.08:.44+.51*key+.24*rim);
    const polygon=face.v.map(vertex=>{
      const point=pointsFor(vertex);
      return {x:width/2+point.x*scale,y:height/2+point.y*scale,d:point.d};
    });
    for (let i=2;i<polygon.length;i++) triangle(surface,polygon[0],polygon[i-1],polygon[i],color);
  }
  context.putImageData(surface.image,0,0);
  if (!dark) {
    context.save();
    context.globalCompositeOperation='destination-over';
    context.globalAlpha=.21;
    context.fillStyle=place.color;
    context.beginPath();
    context.ellipse(width*.5,height*.80,Math.min(width*.43,scale*radius*.95),height*.07,0,0,PI*2);
    context.fill();
    context.restore();
  }
}

export function landmarkImage(place, size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paintModel(canvas.getContext('2d'), place, size, size, -.55);
  return canvas.toDataURL();
}
