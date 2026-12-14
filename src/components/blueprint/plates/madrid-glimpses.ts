// The Shortest History of Madrid's seven glimpses, as the site's content
// collection holds them (src/content/glimpses/*.md in its repository): the
// route's stops in order, each with the page it opens and the shape of its
// photo. And the six radial roads that leave Km 0 (src/data/radial-roads.ts).
import type { LatLng } from './madrid-geo.ts'

export interface Glimpse extends LatLng {
  /** The page's slug: /glimpses/<slug>/. */
  slug: string
  title: string
  /** The neighbourhood, shown as the card's eyebrow. */
  area: string
  orientation: 'portrait' | 'landscape'
}

export const GLIMPSES: Glimpse[] = [
  {
    slug: 'plaza-de-espana',
    title: 'Cervantes and his creations',
    area: 'Plaza de España',
    lat: 40.4231,
    lng: -3.7128,
    orientation: 'portrait',
  },
  {
    slug: 'fiesta-de-los-mayos',
    title: 'A Madrileña celebrating the Festival of the Mayos',
    area: 'Lavapiés',
    lat: 40.4084,
    lng: -3.701,
    orientation: 'portrait',
  },
  {
    slug: 'colonia-de-la-prensa',
    title: 'The gate of the Colonia de la Prensa',
    area: 'Carabanchel',
    lat: 40.3783,
    lng: -3.7479,
    orientation: 'landscape',
  },
  {
    slug: 'justicia-popular',
    title: '‘Justicia popular’',
    area: 'Carabanchel',
    lat: 40.381,
    lng: -3.7549,
    orientation: 'portrait',
  },
  {
    slug: 'palacio-de-cristal',
    title: 'The Crystal Palace',
    area: 'El Retiro',
    lat: 40.4136,
    lng: -3.6821,
    orientation: 'landscape',
  },
  {
    slug: 'palacio-real',
    title: 'A table set for kings and queens',
    area: 'Royal Palace',
    lat: 40.4167,
    lng: -3.7136,
    orientation: 'portrait',
  },
  {
    slug: 'monumento-mauthausen',
    title: 'Monument to the victims of Mauthausen',
    area: 'Centre',
    lat: 40.4143,
    lng: -3.7111,
    orientation: 'landscape',
  },
]

/** The page a glimpse opens. */
export const routeOf = (glimpse: Glimpse) => `/glimpses/${glimpse.slug}/`
/** Where the walk itself lives: a section of the home page. */
export const JOURNEY_ROUTE = '/#glimpses'

/** A stop's number as the site sets it: 01 to 07. */
export const stopNo = (index: number) => String(index + 1).padStart(2, '0')

export interface RadialRoad extends LatLng {
  id: string
  /** Where it ends up. */
  city: string
}

/** The six radial motorways, A-1 to A-6, numbered clockwise from the north. */
export const ROADS: RadialRoad[] = [
  { id: 'A-1', city: 'Burgos', lat: 42.3439, lng: -3.6969 },
  { id: 'A-2', city: 'Barcelona', lat: 41.3851, lng: 2.1734 },
  { id: 'A-3', city: 'Valencia', lat: 39.4699, lng: -0.3763 },
  { id: 'A-4', city: 'Cádiz', lat: 36.5271, lng: -6.2886 },
  { id: 'A-5', city: 'Badajoz', lat: 38.8794, lng: -6.9706 },
  { id: 'A-6', city: 'A Coruña', lat: 43.3623, lng: -8.4115 },
]
