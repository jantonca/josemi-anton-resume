import type { SelectedWorkContent } from '@/types/components'

// Only confirmed facts. The configurators are client work delivered as part
// of a team, so they carry no contribution claims. Cortex TMS and the sites
// for Linda Jaivin and her book are wholly owned and can be described
// directly. Each project's id names its drawing (see SelectedWork.astro).
export const selectedWorkContent: SelectedWorkContent = {
  headingNumber: '03.',
  headingText: 'Selected Work',
  description:
    'Open-source tooling I maintain, client sites I built end to end, and live automotive configurators I have worked on. The links open the live products.',
  projects: [
    {
      id: 'cortex',
      title: 'Cortex TMS',
      kind: 'Open source',
      summary: 'Documentation governance for AI coding agents',
      description:
        'Open-source governance tooling for AI coding agents: a tiered documentation model, git-based staleness detection and optional LLM-assisted pattern review. Published on npm, MIT licensed.',
      specs: [
        { term: 'Ships as', value: 'npm CLI' },
        { term: 'Written in', value: 'TypeScript' },
        { term: 'Licence', value: 'MIT' },
      ],
      links: [
        {
          url: 'https://cortex-tms.org/',
          text: 'cortex-tms.org',
          label: 'Open the Cortex TMS site (opens in a new tab)',
        },
      ],
    },
    {
      id: 'jaivin',
      title: 'Linda Jaivin',
      kind: 'Client site',
      summary: 'Website for the Australian author',
      description:
        'Site for the Australian author Linda Jaivin, built and maintained end to end in Astro, TypeScript and Tailwind on Cloudflare.',
      specs: [
        { term: 'Built with', value: 'Astro · TypeScript · Tailwind' },
        { term: 'Hosted on', value: 'Cloudflare' },
        { term: 'Scope', value: 'Built and maintained end to end' },
      ],
      links: [
        {
          url: 'https://lindajaivin.com.au/',
          text: 'lindajaivin.com.au',
          label: 'Open lindajaivin.com.au (opens in a new tab)',
        },
      ],
    },
    {
      id: 'madrid',
      title: 'The Shortest History of Madrid',
      kind: 'Book site',
      summary: 'Landing page for Linda Jaivin’s history of Madrid',
      description:
        'The site for the book is a walk that starts at Kilómetro Cero: the reader crosses a pinned map of the city by scrolling, stop by stop, and each of the seven stops opens a page of its own.',
      specs: [
        { term: 'Built with', value: 'Astro · Tailwind · GSAP' },
        { term: 'Hosted on', value: 'Cloudflare Workers · R2' },
        { term: 'Launched', value: '2026' },
      ],
      links: [
        {
          url: 'https://theshortesthistoryofmadrid.com/',
          text: 'theshortesthistoryofmadrid.com',
          label: 'Open The Shortest History of Madrid site (opens in a new tab)',
        },
      ],
    },
    {
      id: 'configurators',
      title: 'Vehicle configurators',
      kind: 'Client work · team delivery',
      summary: 'Lexus Crafted NX and Toyota For You HiLux',
      description:
        'Live configurators for the Lexus NX, published on the Lexus Australia website, and for the Toyota HiLux, published on a Toyota dealer website.',
      specs: [
        { term: 'Lexus', value: 'Crafted NX' },
        { term: 'Toyota', value: 'For You — HiLux' },
      ],
      links: [
        {
          url: 'https://crafted.lexus.com.au/nx/?materialCode=2M00560B2LB433T5&ep=2M00560B2_ep',
          text: 'Lexus Crafted NX',
          label: 'Open the live Lexus Crafted NX configurator (opens in a new tab)',
        },
        {
          url: 'https://sydneycitytoyota.dealer.toyota.com.au/toyota-for-you/home?vehicle=hilux&SC=37425',
          text: 'Toyota For You HiLux',
          label: 'Open the live Toyota For You HiLux configurator (opens in a new tab)',
        },
      ],
    },
  ],
}
