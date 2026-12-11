import { Matrix4, Vector3 } from 'three';

// Draw the same Three.js scene on computers where a WebGL context is unavailable.
export class SoftwareCityRenderer {
  constructor() {
    this.domElement = document.createElement('canvas');
    this.context = this.domElement.getContext('2d');
    if (!this.context) throw Error('2D canvas is unavailable');
    this.lastFrame = -Infinity;
  }

  setSize(width, height) {
    const scale = Math.min(1, 820 / width);
    this.domElement.width = Math.round(width * scale);
    this.domElement.height = Math.round(height * scale);
  }

  render(scene, camera) {
    const now = performance.now();
    if (now - this.lastFrame < 34) return;
    this.lastFrame = now;
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    const ctx = this.context;
    const { width, height } = this.domElement;
    const viewProjection = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const transform = new Matrix4();
    const point = new Vector3();
    const polygons = [];
    const routes = [];
    const reach = 105;
    const toScreen = (position, index) => {
      point.fromBufferAttribute(position, index).applyMatrix4(transform);
      return [(point.x + 1) * width / 2, (1 - point.y) * height / 2, point.z];
    };

    scene.traverseVisible(item => {
      if ((!item.isMesh && !item.isLine) || item.userData.skipSoftware) return;
      const { geometry, material } = item;
      const position = geometry.getAttribute('position');
      const index = geometry.getIndex();
      transform.multiplyMatrices(viewProjection, item.matrixWorld);
      if (item.isLine) {
        routes.push(Array.from({ length: position.count }, (_, i) => toScreen(position, i)));
        return;
      }
      const count = index?.count ?? position.count;
      const normal = geometry.getAttribute('normal');
      const color = material.color?.getHex() ?? 0xffffff;
      const layer = item.userData.softwareLayer ?? 3;
      const vertex = offset => index ? index.getX(offset) : offset;
      const translation = item.matrixWorld.elements;
      for (let i = 0; i < count; i += 3) {
        const first = vertex(i), second = vertex(i + 1), third = vertex(i + 2);
        if (Math.abs(position.getX(first) + translation[12] - camera.position.x) > reach ||
            Math.abs(position.getZ(first) + translation[14] - camera.position.z) > reach) continue;
        const a = toScreen(position, first), b = toScreen(position, second), c = toScreen(position, third);
        if (a[2] < -1 || a[2] > 1 || b[2] < -1 || b[2] > 1 || c[2] < -1 || c[2] > 1) continue;
        if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) >= 0) continue;
        if (Math.max(a[0], b[0], c[0]) < 0 || Math.min(a[0], b[0], c[0]) > width ||
            Math.max(a[1], b[1], c[1]) < 0 || Math.min(a[1], b[1], c[1]) > height) continue;
        const shade = normal ? .82 + Math.max(0, normal.getY(first)) * .17 - normal.getZ(first) * .07 : 1;
        const r = Math.min(255, Math.round((color >> 16) * shade));
        const g = Math.min(255, Math.round(((color >> 8) & 255) * shade));
        const bColor = Math.min(255, Math.round((color & 255) * shade));
        polygons.push({ a, b, c, layer, depth: (a[2] + b[2] + c[2]) / 3, color: 'rgb(' + r + ',' + g + ',' + bColor + ')' });
      }
    });
    // Roads and the guide are painted before vertical scenery and characters.
    for (const route of routes) {
      for (let i = 1; i < route.length; i++) {
        const a = route[i - 1], b = route[i];
        if (a[2] < -1 || a[2] > 1 || b[2] < -1 || b[2] > 1) continue;
        polygons.push({ a, b, layer: 2, depth: (a[2] + b[2]) / 2, color: '#ffd579' });
      }
    }
    polygons.sort((a, b) => a.layer - b.layer || b.depth - a.depth);
    const horizon = height * .33;
    ctx.fillStyle = '#b9d7db';
    ctx.fillRect(0, 0, width, horizon);
    ctx.fillStyle = '#a9b699';
    ctx.fillRect(0, horizon, width, height - horizon);
    ctx.lineWidth = .65;
    for (const { a, b, c, color } of polygons) {
      ctx.fillStyle = ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      if (c) {
        ctx.lineTo(c[0], c[1]);
        ctx.closePath();
        ctx.fill();
      }
      ctx.stroke();
    }
  }
}
