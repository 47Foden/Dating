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

export function linkInDirection(links, heading, tolerance = 65) {
  let best = null;
  for (const link of links || []) {
    if (!link.pano || !Number.isFinite(link.heading)) continue;
    const difference = Math.abs(((link.heading - heading + 540) % 360) - 180);
    if (difference < tolerance) {
      best = link;
      tolerance = difference;
    }
  }
  return best;
}

export class StreetScene {
  constructor(api, background, streetView, label) {
    this.label = label;
    this.element = streetView;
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
    this.revision = 0;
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
  }

  showPanorama() {
    this.element.setAttribute('data-visible', '');
    this.label.textContent = 'Google 거리뷰 · 1인칭';
  }

  setSatellitePreference(enabled) {
    this.preferSatellite = enabled;
    this.revision++;
    if (enabled) this.showSatellite();
    else {
      this.requestPosition = null;
      if (this.position) this.update(this.position, this.heading, this.manual);
    }
  }

  stopWalking() {
    if (!this.manual) return;
    this.manual = false;
    this.requestPosition = null;
    this.revision++;
  }

  get isStreetView() {
    return this.element.hasAttribute('data-visible');
  }

  look(heading) {
    this.heading = heading;
    if (this.isStreetView) this.panorama.setPov({ heading, pitch: this.panorama.getPov().pitch });
  }

  currentHeading() {
    return this.isStreetView ? this.panorama.getPov().heading : this.heading;
  }

  update(position, heading, manual = false) {
    if (manual !== this.manual) this.revision++;
    this.manual = manual;
    this.position = position;
    this.heading = heading;
    this.satellite.setCenter(position);
    if (this.preferSatellite || (manual && this.isStreetView)) return;
    if (this.capture && meters(position, this.capture) <= panoramaRadius && this.isStreetView) {
      this.panorama.setPov({ heading, pitch: 0 });
    } else if (this.panorama.getVisible()) {
      this.showSatellite();
    }
    if (this.requestPosition && meters(position, this.requestPosition) < locationUpdateDistance) return;
    if (this.pending) return;
    void this.lookup(position);
  }

  displayCapture(data, heading) {
    this.capture = data.location.latLng.toJSON();
    this.links = data.links;
    const changed = this.panorama.getPano() !== data.location.pano;
    if (changed) this.panorama.setPano(data.location.pano);
    this.panorama.setPov({ heading, pitch: 0 });
    this.panorama.setVisible(true);
    if (this.panorama.getStatus() === 'OK') this.showPanorama();
  }

  availableLinks() {
    return this.links || this.panorama.getLinks();
  }

  async step(direction, onArrival) {
    if (this.pending || !this.isStreetView) return null;
    const heading = this.currentHeading();
    const link = linkInDirection(this.availableLinks(), (heading + (direction < 0 ? 180 : 0)) % 360);
    if (!link) return false;
    const revision = this.revision;
    this.pending = true;
    try {
      const { data } = await this.service.getPanorama({ pano: link.pano });
      if (revision !== this.revision || !data.location?.latLng) return null;
      const next = data.location.latLng.toJSON();
      const view = this.currentHeading();
      this.displayCapture(data, view);
      this.requestPosition = next;
      onArrival(next, view);
      return true;
    } catch {
      return revision === this.revision ? false : null;
    } finally {
      this.pending = false;
      if (revision !== this.revision && !this.preferSatellite) {
        this.update(this.position, this.heading, this.manual);
      }
    }
  }

  async lookup(position) {
    this.pending = true;
    this.requestPosition = position;
    const revision = this.revision;
    try {
      const { data } = await this.service.getPanorama({
        location: position, radius: panoramaRadius, sources: [this.outdoor],
      });
      if (this.preferSatellite || revision !== this.revision) return;
      const capture = data.location?.latLng?.toJSON();
      if (!capture || meters(this.position, capture) > panoramaRadius) {
        this.showSatellite();
        return;
      }
      const heading = this.manual ? linkInDirection(data.links, this.heading, 181)?.heading ?? this.heading : this.heading;
      this.displayCapture(data, heading);
      if (this.manual) this.onManualCapture?.(capture, heading);
    } catch {
      if (revision === this.revision) this.showSatellite();
    } finally {
      this.pending = false;
      if (!this.preferSatellite && (revision !== this.revision || meters(position, this.position) >= locationUpdateDistance)) {
        this.requestPosition = null;
        this.update(this.position, this.heading, this.manual);
      }
    }
  }
}
