const EARTH_RADIUS_M = 6371000;

export function haversineDistanceMeters(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_M * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function evaluateGeofence(location, geofence) {
  const hasCoords =
    location &&
    typeof location.lat === 'number' &&
    typeof location.lng === 'number' &&
    Number.isFinite(location.lat) &&
    Number.isFinite(location.lng);

  if (!geofence?.enabled) {
    return {
      checked: false,
      inside: true,
      distanceMeters: hasCoords && typeof geofence?.lat === 'number'
        ? Math.round(haversineDistanceMeters(location.lat, location.lng, geofence.lat, geofence.lng))
        : null,
      radiusMeters: geofence?.radiusMeters || 200,
      officeName: geofence?.officeName || 'Office',
      label: hasCoords ? 'GPS Logged' : 'Location Unavailable',
    };
  }

  if (!hasCoords) {
    return {
      checked: true,
      inside: false,
      distanceMeters: null,
      radiusMeters: geofence.radiusMeters || 200,
      officeName: geofence.officeName || 'Office',
      label: 'GPS Required',
    };
  }

  const dist = Math.round(
    haversineDistanceMeters(location.lat, location.lng, geofence.lat, geofence.lng)
  );
  const radius = Number(geofence.radiusMeters) || 200;
  const inside = dist <= radius;

  return {
    checked: true,
    inside,
    distanceMeters: dist,
    radiusMeters: radius,
    officeName: geofence.officeName || 'Office',
    label: inside
      ? `${geofence.officeName || 'Office'} (${dist}m)`
      : `Outside Geofence (${dist}m)`,
  };
}
