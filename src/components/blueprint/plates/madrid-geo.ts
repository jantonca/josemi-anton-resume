// Madrid as the Madrid plate draws it: every place at its true bearing from
// Kilómetro Cero, the plaque in the Puerta del Sol that Spain's radial roads
// are measured from, and at the square root of its distance, so the old town
// has room and Carabanchel still fits. The plate, the map extract
// (scripts/extract-madrid-map.mjs) and the tests share this one projection.
import type { Pt } from './plate-marks.ts'

export interface LatLng {
  lat: number
  lng: number
}

/** Kilómetro Cero, where the site places it (src/lib/geo.ts in its repository). */
export const KM_ZERO: LatLng = { lat: 40.4166, lng: -3.7038 }

/** Plate units for the square root of a kilometre. */
export const ROOT_KM = 76
/** How far from Km 0 the map is drawn, in km. */
export const MAP_KM = 7

const KM_PER_DEG = 111.19
const SHRINK = Math.cos((KM_ZERO.lat * Math.PI) / 180)

/** Kilometres east and north of Km 0. */
export function kmFromKm0({ lat, lng }: LatLng): Pt {
  return [(lng - KM_ZERO.lng) * SHRINK * KM_PER_DEG, (lat - KM_ZERO.lat) * KM_PER_DEG]
}

/** The radius on the plate of a circle `km` from Km 0. */
export const radiusOf = (km: number) => ROOT_KM * Math.sqrt(km)

/** A point `east` and `north` km from Km 0, in plate units from Km 0 (y down). */
export function projectKm([east, north]: Pt): Pt {
  const km = Math.hypot(east, north)
  if (!km) return [0, 0]
  const scale = radiusOf(km) / km
  return [east * scale, -north * scale]
}

/** Where a place lies on the plate, in plate units from Km 0. */
export const project = (place: LatLng): Pt => projectKm(kmFromKm0(place))

/** The bearing from Km 0 to a far city, in degrees clockwise from north. */
export function bearing({ lat, lng }: LatLng): number {
  const mid = (((lat + KM_ZERO.lat) / 2) * Math.PI) / 180
  return ((Math.atan2((lng - KM_ZERO.lng) * Math.cos(mid), lat - KM_ZERO.lat) * 180) / Math.PI + 360) % 360
}
