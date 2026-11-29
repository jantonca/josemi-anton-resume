export interface NavProps {
  class?: string
}

export interface ThemeToggleProps {
  class?: string
}

export interface HeroContent {
  greeting: string
  name: string
  tagline: string
  description: string
  currentWork: {
    company: string
    url: string
    role: string
  }
  /** Where I live: shown as the location plan on the blueprint hero. */
  location: {
    city: string
    country: string
    /** IANA time zone for the live local time. */
    timeZone: string
    latitude: number
    longitude: number
  }
}

export interface HeroProps {
  content?: HeroContent
  class?: string
}

export interface InnerGlowCardProps {
  class?: string
  variant?: 'default' | 'subtle' | 'prominent'
  animation?: 'default' | 'none'
  children: any
}

export interface InteractiveBackgroundProps {
  class?: string
  sensitivity?: number
  colors?: {
    primary: string
    secondary: string
    tertiary: string
    quaternary: string
    quinary: string
  }
  blur?: number
  opacity?: number
}

export interface AboutContent {
  skills: string[]
  description: string[]
  /** What the description says I do, in the order it says them. */
  capabilities: string[]
  profileImage: {
    alt: string
  }
  currentWork: {
    company: string
    url: string
  }
  previousWork: {
    company: string
    url: string
  }[]
}

export interface JobContent {
  /** Short slug, used for the job's anchor and to pick its drawing. */
  id: string
  company: string
  title: string
  url: string
  /** First month, as YYYY-MM. */
  start: string
  /** Last month, as YYYY-MM; absent while the job is current. */
  end?: string
  /** Ran alongside the other jobs rather than between them, as freelance work does. */
  alongside?: boolean
  points: string[]
}

export interface JobsContent {
  jobs: JobContent[]
}

export interface SkillGroup {
  /** Names the group's drawing in the Skills sheet. */
  id: string
  label: string
  tags: string[]
}

export interface Skills {
  headingNumber: string
  headingText: string
  description: string
  groups: SkillGroup[]
}

export interface EducationItem {
  degree: string
  institution: string
  year: string
  /** Where it was studied, as a place on the Education chart. */
  place: 'bilbao' | 'sydney'
  detail?: string
}

/** A language, named and graded in itself. */
export interface Language {
  name: string
  level: string
  /** Its BCP 47 tag, so it is read in its own language. */
  lang: string
}

export interface EducationContent {
  headingNumber: string
  headingText: string
  description: string
  /** In the order they were finished. */
  items: EducationItem[]
  languages: Language[]
  citizenship: string[]
}

export interface Contact {
  headingNumber: string
  headingText: string
  subheading: string
  description: string
  /** The address in its two parts, never written whole in the page. */
  email: { user: string; domain: string }
  /** This site's own source. */
  source: string
}

export interface socialLink {
  /** The icon's name. */
  name: string
  label: string
  /** The profile's name on the site, as shown. */
  handle: string
  url: string
}

export interface SocialLinks {
  socialLinks: socialLink[]
}

export interface SelectedWorkLink {
  url: string
  /** The link's visible text. */
  text: string
  /** What the link opens, for assistive tech. */
  label: string
}

export interface SelectedWorkSpec {
  term: string
  value: string
}

export interface SelectedWorkProject {
  /** Names the project's drawing (its plate id) and its sheet's anchor. */
  id: string
  title: string
  /** The kind of work, set small above the title. */
  kind: string
  /** One line under the title. */
  summary: string
  description: string
  specs: SelectedWorkSpec[]
  links: SelectedWorkLink[]
}

export interface SelectedWorkContent {
  headingNumber: string
  headingText: string
  description: string
  projects: SelectedWorkProject[]
}
