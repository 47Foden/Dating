import { SEOUL, meters, pointAt } from './course.js';

export function offsetPosition(position, east, north) {
  const metersPerDegree = 6371000 * Math.PI / 180;
  const lat = Math.max(-85, Math.min(85, position.lat + north / metersPerDegree));
  const lng = position.lng + east / (metersPerDegree * Math.cos(lat * Math.PI / 180));
  return { lat, lng: ((lng + 540) % 360) - 180 };
}

export function headingBetween(from, to) {
  const north = to.lat - from.lat;
  const east = (to.lng - from.lng) * Math.cos(from.lat * Math.PI / 180);
  return (Math.atan2(east, north) * 180 / Math.PI + 360) % 360;
}

export function closestRouteDistance(path, position) {
  const longitudeScale = Math.cos(position.lat * Math.PI / 180);
  let nearest = Infinity;
  let distance = 0;
  for (let index = 1; index < path.points.length; index++) {
    const a = path.points[index - 1];
    const b = path.points[index];
    const x = (b.lng - a.lng) * longitudeScale;
    const y = b.lat - a.lat;
    const lengthSquared = x * x + y * y;
    if (!lengthSquared) continue;
    const projection = ((position.lng - a.lng) * longitudeScale * x + (position.lat - a.lat) * y) / lengthSquared;
    const ratio = Math.min(1, Math.max(0, projection));
    const candidate = path.offsets[index - 1] + ratio * (path.offsets[index] - path.offsets[index - 1]);
    const separation = meters(position, pointAt(path, candidate));
    if (separation < nearest) {
      nearest = separation;
      distance = candidate;
    }
  }
  return distance;
}

const panoramaRadius = 25;
const locationUpdateDistance = 12;

export class StreetScene {
  constructor(api, background, streetView, label, onViewChange) {
    this.label = label;
    this.element = streetView;
    this.onViewChange = onViewChange;
    this.satellite = new api.Map(background, {
      center: SEOUL, zoom: 19, mapTypeId: 'hybrid',
      gestureHandling: 'none', keyboardShortcuts: false, disableDefaultUI: true,
      clickableIcons: false,
    });
    this.panorama = new api.StreetViewPanorama(streetView, {
      visible: false, disableDefaultUI: true, clickToGo: false, linksControl: false,
      keyboardShortcuts: false, scrollwheel: false, motionTracking: false,
    });
    this.service = new api.StreetViewService();
    this.outdoor = api.StreetViewSource.OUTDOOR;
    this.preferSatellite = false;
    this.panorama.addListener('status_changed', () => {
      if (this.panorama.getStatus() !== 'OK') this.showSatellite();
      else if (this.panorama.getVisible()) this.showPanorama();
    });
    this.showSatellite();
  }

  showSatellite() {
    if (this.panorama.getVisible()) this.panorama.setVisible(false);
    this.element.removeAttribute('data-visible');
    this.label.textContent = '실제 위성 지도';
    this.onViewChange();
  }

  showPanorama() {
    this.element.setAttribute('data-visible', '');
    this.label.textContent = '실제 거리뷰 · 촬영 위치 기준';
    this.onViewChange();
  }

  setSatellitePreference(enabled) {
    this.preferSatellite = enabled;
    if (enabled) this.showSatellite();
    else {
      this.requestPosition = null;
      if (this.position) this.update(this.position, this.heading);
    }
  }

  update(position, heading) {
    this.position = position;
    this.heading = heading;
    this.satellite.setCenter(position);
    if (this.preferSatellite) return;
    if (this.capture && meters(position, this.capture) <= panoramaRadius && this.panorama.getVisible()) {
      this.panorama.setPov({ heading, pitch: 0 });
    } else if (this.panorama.getVisible()) {
      this.showSatellite();
    }
    if (this.requestPosition && meters(position, this.requestPosition) < locationUpdateDistance) return;
    if (this.pending) return;
    void this.lookup(position);
  }

  async lookup(position) {
    this.pending = true;
    this.requestPosition = position;
    try {
      const { data } = await this.service.getPanorama({
        location: position, radius: panoramaRadius, sources: [this.outdoor],
      });
      if (this.preferSatellite) return;
      const capture = data.location?.latLng?.toJSON();
      if (!capture || meters(this.position, capture) > panoramaRadius) {
        this.showSatellite();
        return;
      }
      this.capture = capture;
      if (this.panorama.getPano() !== data.location.pano) {
        this.showSatellite();
        this.panorama.setPano(data.location.pano);
      }
      this.panorama.setPov({ heading: this.heading, pitch: 0 });
      this.panorama.setVisible(true);
      if (this.panorama.getStatus() === 'OK') this.showPanorama();
    } catch {
      this.showSatellite();
    } finally {
      this.pending = false;
      if (!this.preferSatellite && meters(position, this.position) >= locationUpdateDistance) void this.lookup(this.position);
    }
  }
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

export function drawCharacters(canvas, step, walking, player, aerial) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  const stride = walking ? Math.sin(step * 1.4) * 5 : 0;
  const y = height * (aerial ? .56 : .78);
  avatar(ctx, width / 2 - 26, y, stride, true, player === 'woman');
  avatar(ctx, width / 2 + 26, y, -stride, false, player === 'man');
}
