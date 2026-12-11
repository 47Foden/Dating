import * as THREE from 'three';
import { mergeGeometries } from './BufferGeometryUtils.js';
import { SoftwareCityRenderer } from './software-city.js';
import { meters } from './course.js';
import { areaFor, intersects, loadWorld } from './world-data.js';

const palette = {
  grass: 0x71a785, water: 0x73aabd, asphalt: 0x667077, footway: 0xcbbcaf,
  cream: 0xe5d1b6, brick: 0xca9983, stone: 0xc0c6bd, mauve: 0xbba7aa,
  window: 0x536b75, leaf: 0x558b63, trunk: 0x765d4d, route: 0xffd579,
};
const buildingColors = ['cream', 'brick', 'stone', 'mauve'];
const roadWidth = [2.3, 5.5, 8, 11, 17];

function solid(geometry, color) {
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: .85 }));
}

function block(width, height, depth, color, x = 0, y = 0, z = 0) {
  const mesh = solid(new THREE.BoxGeometry(width, height, depth), color);
  mesh.position.set(x, y, z);
  return mesh;
}

function avatar(coat, hair) {
  const root = new THREE.Group();
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(.34, 20), new THREE.MeshBasicMaterial({
    color: 0x334452, transparent: true, opacity: .25, depthWrite: false,
  }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = .072;
  root.add(shadow);
  const torso = new THREE.Group();
  torso.position.y = .92;
  root.add(torso);
  const skin = 0xd9a283;
  const jacket = solid(new THREE.CapsuleGeometry(.23, .35, 4, 9), coat);
  jacket.position.y = .28;
  torso.add(jacket);
  const head = solid(new THREE.SphereGeometry(.185, 14, 10), skin);
  head.position.set(0, .76, .015);
  const cap = solid(new THREE.SphereGeometry(.19, 14, 10, 0, Math.PI * 2, 0, Math.PI * .62), hair);
  cap.position.set(0, .795, -.018);
  torso.add(head, cap);

  const limbs = [-1, 1].map(side => {
    const hip = new THREE.Group();
    const knee = new THREE.Group();
    const arm = new THREE.Group();
    hip.position.x = side * .12;
    knee.position.y = -.39;
    arm.position.set(side * .27, .46, 0);
    hip.add(block(.15, .4, .17, 0x35394c, 0, -.19), knee);
    knee.add(block(.135, .36, .14, 0x35394c, 0, -.16), block(.165, .105, .25, 0xf6eee3, 0, -.40, .055));
    arm.add(block(.115, .32, .125, coat, 0, -.14), block(.09, .12, .1, skin, 0, -.34));
    torso.add(hip, arm);
    return { hip, knee, arm };
  });
  return {
    root,
    pose(phase, gait, seat) {
      torso.position.y = .92 - .42 * seat + Math.abs(Math.sin(phase)) * .04 * gait;
      for (const [index, { hip, knee, arm }] of limbs.entries()) {
        const stride = Math.sin(phase + Math.PI * index) * gait;
        hip.rotation.x = -1.5 * seat + stride * .72;
        knee.rotation.x = 1.48 * seat + Math.max(0, -stride) * .7;
        arm.rotation.x = -stride * .51 - seat * .39;
      }
    },
  };
}

function benchMesh() {
  const bench = new THREE.Group();
  const wood = 0xa66f52;
  bench.add(block(2.25, .12, .48, wood, 0, .48, 0),
    block(2.25, .36, .085, wood, 0, .76, -.24),
    block(.13, .51, .48, 0x526063, -.82, .25),
    block(.13, .51, .48, 0x526063, .82, .25));
  return bench;
}

function stationMesh() {
  const gate = new THREE.Group();
  const teal = 0x459483;
  gate.add(block(3.5, .15, 2.3, teal, 0, 2.52),
    block(.17, 2.52, .18, teal, -1.56, 1.26), block(.17, 2.52, .18, teal, 1.56, 1.26),
    block(3.1, .55, .12, 0x275b58, 0, 2.23, 1.07));
  for (let i = 0; i < 4; i++) gate.add(block(2.65, .12, .5, 0x747b7c, 0, .06 + i * .105, .75 - i * .39));
  const sign = document.createElement('canvas');
  sign.width = 256;
  sign.height = 54;
  const ctx = sign.getContext('2d');
  ctx.fillStyle = '#275b58';
  ctx.fillRect(0, 0, 256, 54);
  ctx.font = 'bold 31px system-ui';
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.fillText('지하철 입구', 128, 38);
  const texture = new THREE.CanvasTexture(sign);
  texture.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(2.95, .49), new THREE.MeshBasicMaterial({ map: texture }));
  label.position.set(0, 2.23, 1.14);
  gate.add(label);
  return gate;
}

function contains(points, x, z) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i], b = points[j];
    if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

function dispose(group) {
  group.traverse(item => {
    item.geometry?.dispose();
    item.material?.map?.dispose();
    item.material?.dispose();
  });
  group.clear();
}

export class CityScene {
  constructor(container, minimap, label) {
    this.label = label;
    this.minimap = minimap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xb9d7db);
    this.scene.fog = new THREE.Fog(0xbdced0, 50, 175);
    this.camera = new THREE.PerspectiveCamera(59, 1, .1, 230);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2', { antialias: true });
    this.software = !context;
    this.renderer = context ? new THREE.WebGLRenderer({ canvas, context, antialias: true }) : new SoftwareCityRenderer();
    if (context) this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    container.append(this.renderer.domElement);
    new ResizeObserver(() => {
      if (!container.clientWidth || !container.clientHeight) return;
      this.renderer.setSize(container.clientWidth, container.clientHeight);
      this.camera.aspect = container.clientWidth / container.clientHeight;
      this.camera.updateProjectionMatrix();
    }).observe(container);
    this.scene.add(new THREE.HemisphereLight(0xf4f9ff, 0x928072, 2.1));
    const sun = new THREE.DirectionalLight(0xffedcc, 2.2);
    sun.position.set(-32, 54, -16);
    this.scene.add(sun);
    this.city = new THREE.Group();
    this.props = new THREE.Group();
    this.guide = new THREE.Group();
    this.scene.add(this.city, this.props, this.guide);
    this.terrain = block(500, .1, 500, 0xa9b699, 0, -.09);
    this.terrain.userData.skipSoftware = true;
    this.scene.add(this.terrain);
    this.players = [avatar(0xbe7ca9, 0x473039), avatar(0x6d88ad, 0x382f35)];
    for (const player of this.players) this.scene.add(player.root);
    this.direction = 0;
    this.phase = this.seat = this.gait = 0;
    this.follow = new THREE.Vector3();
    this.features = [];
    this.obstacles = [];
    this.paths = [];
    this.tokens = [];
  }

  project(position) {
    return new THREE.Vector3((position.lng - this.origin.lng) * this.longitudeScale, 0,
      (this.origin.lat - position.lat) * 111195);
  }

  async prepare(position, area = areaFor(position)) {
    const features = await loadWorld(area);
    this.features = features;
    this.origin = position;
    this.longitudeScale = Math.cos(position.lat * Math.PI / 180) * 111195;
    this.tileCenter = null;
    this.position = position;
    this.label.textContent = this.software ? 'OpenStreetMap 3D · 호환 모드' : 'OpenStreetMap 기반 3D';
    this.rebuild(position);
    this.follow.set(0, 0, 0);
    this.direction = 0;
    this.firstFrame = true;
  }

  rebuild(position) {
    dispose(this.city);
    this.tileCenter = position;
    const section = this.features.filter(feature => intersects(feature, position, .00155, .002));
    this.visibleFeatures = section;
    this.obstacles = [];
    const buckets = new Map();
    function queue(key, geometry) {
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(geometry.toNonIndexed ? (geometry.index ? geometry.toNonIndexed() : geometry) : geometry);
      if (geometry.index) geometry.dispose();
    }
    for (const feature of section) {
      const points = feature.points.map(p => this.project(p));
      if (feature.kind === 1 || feature.kind === 4) {
        if (feature.kind === 4) continue;
        for (let i = 1; i < points.length; i++) {
          const a = points[i - 1], b = points[i];
          const length = a.distanceTo(b);
          if (length < .1) continue;
          const width = roadWidth[feature.rank] || 3;
          const road = new THREE.BoxGeometry(width, .04, length + width * .45);
          road.rotateY(Math.atan2(b.x - a.x, b.z - a.z));
          road.translate((a.x + b.x) / 2, feature.rank ? .005 : .038, (a.z + b.z) / 2);
          queue(feature.rank ? 'asphalt' : 'footway', road);
        }
      } else if (feature.closed && points.length >= 4 && [2, 3, 5].includes(feature.kind)) {
        const shape = new THREE.Shape(points.map(p => new THREE.Vector2(p.x, -p.z)));
        const building = feature.kind === 2;
        const water = feature.kind === 3;
        const center = points[0];
        const seed = Math.abs(Math.round(center.x * 17 + center.z * 31));
        const height = 4.3 + seed % 6 * 2.25;
        const geometry = building ? new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false }) : new THREE.ShapeGeometry(shape);
        geometry.rotateX(-Math.PI / 2);
        if (!building) geometry.translate(0, -.02, 0);
        queue(building ? buildingColors[seed % 4] : water ? 'water' : 'grass', geometry);
        if (building || water) this.obstacles.push({ feature, points });
        if (building && intersects(feature, position, this.software ? .00034 : .00075, this.software ? .00045 : .00095)) {
          for (let i = 1; i < points.length; i++) {
            const a = points[i - 1], b = points[i];
            const length = a.distanceTo(b);
            const floors = Math.floor((height - .8) / 2.25);
            const columns = Math.min(12, Math.floor(length / 2.1));
            for (let col = 1; col <= columns; col++) {
              const ratio = col / (columns + 1);
              for (let floor = 0; floor < floors; floor++) {
                const window = new THREE.BoxGeometry(.83, .92, .14);
                window.rotateY(Math.atan2(a.z - b.z, b.x - a.x));
                window.translate(THREE.MathUtils.lerp(a.x, b.x, ratio), 1.45 + floor * 2.25, THREE.MathUtils.lerp(a.z, b.z, ratio));
                queue('window', window);
              }
            }
          }
        }
        if (feature.kind === 5) {
          const nearby = this.project(position);
          for (let i = 1; i < points.length; i++) {
            const a = points[i - 1], b = points[i];
            const count = Math.max(1, Math.floor(a.distanceTo(b) / 12));
            for (let index = 0; index < count; index++) {
              const p = a.clone().lerp(b, (index + .5) / count);
              if (p.distanceTo(nearby) > 155) continue;
              queue('trunk', new THREE.CylinderGeometry(.12, .22, 2.25, 6).translate(p.x, 1.15, p.z));
              queue('leaf', new THREE.IcosahedronGeometry(1.52, 1).translate(p.x, 2.9 + (i % 3) * .3, p.z));
            }
          }
        }
      }
    }
    for (const [name, geometries] of buckets) {
      const batch = mergeGeometries(geometries);
      if (batch) {
        const mesh = solid(batch, palette[name]);
        if (name === 'grass' || name === 'water') mesh.userData.softwareLayer = 0;
        if (name === 'asphalt' || name === 'footway') mesh.userData.softwareLayer = 1;
        this.city.add(mesh);
      }
      for (const geometry of geometries) geometry.dispose();
    }
    this.terrain.position.set(this.project(position).x, -.09, this.project(position).z);
    this.drawMinimap();
  }

  inPark(position) {
    const { x, z } = this.project(position);
    return this.features.some(feature => feature.kind === 5 && feature.closed &&
      intersects(feature, position, 0, 0) && contains(feature.points.map(point => this.project(point)), x, z));
  }

  blocked(position, checkDistance = true) {
    if (!this.tileCenter || (checkDistance && meters(position, this.origin) > 2600)) return true;
    const { x, z } = this.project(position);
    return this.obstacles.some(({ feature, points }) =>
      intersects(feature, position, .000003, .000004) &&
      [[0, 0], [.24, 0], [-.24, 0], [0, .24], [0, -.24]].some(([dx, dz]) => contains(points, x + dx, z + dz)));
  }

  setCourse(legs) {
    this.paths = legs;
    this.setGuide(null);
  }

  setGuide(leg) {
    dispose(this.guide);
    if (!leg || leg.transit) return;
    const points = leg.path.points.map(position => this.project(position).setY(.085));
    this.guide.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: palette.route })));
  }

  setProps(stations, benches) {
    dispose(this.props);
    for (const station of stations) {
      if (meters(station.location, this.position) > 600) continue;
      const gate = stationMesh();
      gate.position.copy(this.project(station.location));
      this.props.add(gate);
    }
    for (const bench of benches) {
      if (meters(bench.location, this.position) > 600) continue;
      const mesh = benchMesh();
      mesh.position.copy(this.project(bench.location));
      mesh.rotation.y = Math.PI - bench.heading * Math.PI / 180;
      this.props.add(mesh);
    }
    this.tokens = [...stations, ...benches];
    this.drawMinimap();
  }

  update(position, heading, walking, bench) {
    this.position = position;
    this.heading = heading;
    this.walking = walking;
    this.bench = bench;
    if (meters(this.tileCenter, position) > 80) this.rebuild(position);
  }

  drawMinimap() {
    if (!this.position || !this.visibleFeatures) return;
    const ctx = this.minimap.getContext('2d');
    const { width, height } = this.minimap;
    ctx.fillStyle = '#e9e6d9';
    ctx.fillRect(0, 0, width, height);
    const center = this.project(this.position);
    const scale = .75;
    const draw = (points, color, weight, fill) => {
      ctx.beginPath();
      points.forEach((position, index) => {
        const p = this.project(position);
        const x = width / 2 + (p.x - center.x) * scale;
        const y = height / 2 + (p.z - center.z) * scale;
        if (index) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.strokeStyle = ctx.fillStyle = color;
      ctx.lineWidth = weight;
      if (fill) ctx.fill();
      else ctx.stroke();
    };
    for (const feature of this.visibleFeatures) {
      if (feature.kind === 5) draw(feature.points, '#a5c2a4', 1, true);
      if (feature.kind === 1) draw(feature.points, '#fcfbf4', feature.rank ? 3 : 1.4, false);
    }
    for (const leg of this.paths) if (!leg.transit) draw(leg.path.points, '#9262a7', 2.7, false);
    for (const item of this.tokens) {
      const p = this.project(item.location);
      ctx.fillStyle = item.heading === undefined ? '#23776d' : '#a47040';
      ctx.fillRect(width / 2 + (p.x - center.x) * scale - 2, height / 2 + (p.z - center.z) * scale - 2, 5, 5);
    }
    ctx.fillStyle = '#b54d82';
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  render(dt) {
    if (!this.position || this.renderer.domElement.clientWidth === 0) return;
    this.gait = THREE.MathUtils.damp(this.gait, this.walking ? 1 : 0, 12, dt);
    this.seat = THREE.MathUtils.damp(this.seat, this.bench ? 1 : 0, 9, dt);
    this.phase += dt * 10;
    const position = this.project(this.bench?.location || this.position);
    const angle = (this.bench?.heading ?? this.heading ?? 0) * Math.PI / 180;
    const angleDelta = Math.atan2(Math.sin(angle - this.direction), Math.cos(angle - this.direction));
    this.direction += angleDelta * Math.min(1, dt * 10);
    const forward = new THREE.Vector3(Math.sin(this.direction), 0, -Math.cos(this.direction));
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    for (const [i, actor] of this.players.entries()) {
      actor.root.position.copy(position).addScaledVector(right, i ? .72 : -.52).addScaledVector(forward, i ? -.55 * (1 - this.seat) : 0);
      actor.root.rotation.y = Math.PI - this.direction;
      actor.pose(this.phase + i, this.gait * (1 - this.seat), this.seat);
    }
    if (this.firstFrame) {
      this.follow.copy(position);
      this.firstFrame = false;
    }
    this.follow.lerp(position, Math.min(1, dt * 9));
    this.camera.position.copy(this.follow).addScaledVector(forward, -5.6).addScaledVector(right, 1.2);
    // Pull the camera toward the actors if the follow view crosses a building footprint.
    for (let i = 0; i < 4; i++) {
      const { x, z } = this.camera.position;
      const point = { lat: this.origin.lat - z / 111195, lng: this.origin.lng + x / this.longitudeScale };
      if (!this.obstacles.some(({ feature, points }) =>
        feature.kind === 2 && intersects(feature, point, .000003, .000004) && contains(points, x, z))) break;
      this.camera.position.lerp(this.follow, .25);
    }
    this.camera.position.y = 3.45;
    this.camera.lookAt(this.follow.clone().addScaledVector(forward, 4).setY(1.25));
    this.renderer.render(this.scene, this.camera);
  }
}
