import type { JobsContent } from '@/types/components'

export const jobsContent: JobsContent = {
  jobs: [
    {
      id: 'rotor',
      company: 'Rotor Studios',
      title: 'Senior Frontend Engineer',
      url: 'https://www.rotorstudios.com/',
      start: '2023-11',
      points: [
        'Responsible for the frontend architecture of React and TypeScript vehicle configurators covering 40+ models across Toyota, Lexus and Nissan, delivered to web, in-dealership kiosks and tablets',
        'Worked on Toyota Showroom 360, the Lexus Asia Video Configurator, Toyota For You, and Toyota and Lexus asset preparation across Australian, Asian and Japanese markets',
        'Responsible for governanceinstitute.com.au, an e-commerce and membership platform with thousands of members running on Azure, WordPress and a connected CRM, including maintenance, new features, plugins and redesigns',
        'Build the internal packages other teams use: a CMS data layer, a shared 3D rendering engine and UI libraries',
        'Set the component patterns and conventions the team works to in Next.js and Astro, lead code reviews and mentor engineers on the team',
        'Write tests with Vitest and Playwright, and maintain CI/CD in GitHub Actions and Bitbucket Pipelines',
        'Build interactive WebGL and XR features with design and backend specialists',
      ],
    },
    {
      id: 'bobelia',
      company: 'BobeliaDesign',
      title: 'Senior Frontend Engineer — Freelance',
      url: 'https://bobeliadesign.com/',
      start: '2012-11',
      alongside: true,
      points: [
        'Independent client work alongside full-time roles: design, build, deployment and maintenance for small business and author sites',
        'Recent sites in Astro, TypeScript and Tailwind on Cloudflare, including lindajaivin.com.au and bobeliadesign.com',
        'Built a reusable Cloudflare R2 asset pipeline producing responsive WebP/AVIF variants served through a caching Worker',
      ],
    },
    {
      id: 'pedestrian',
      company: 'Pedestrian Group',
      title: 'Senior Web Developer',
      url: 'https://pedestriangroup.com.au/',
      start: '2022-01',
      end: '2023-11',
      points: [
        "Looked after the web properties for the group — Pedestrian.TV, Lifehacker, Gizmodo, Kotaku, Business Insider AU, Refinery29 and Vice",
        'Migrated Pedestrian.TV, Lifehacker, Gizmodo and Kotaku off an AWS EC2 multisite onto WordPress VIP',
        'Moved those four from old themes to Gutenberg with custom React blocks',
        'Proposed the frontend and platform architecture',
        'Built sponsored-content landing pages in React and Next.js',
        'Mentored engineers and took part in technical hiring',
      ],
    },
    {
      id: 'intermedia',
      company: 'The Intermedia Group',
      title: 'Web Developer',
      url: 'https://intermedia.com.au/',
      start: '2018-08',
      end: '2021-12',
      points: [
        'Worked full-stack across 40+ B2B WordPress installations, moving classic PHP themes to Gutenberg with custom React blocks — where my React work started, in 2018',
        'Designed and built blocks for articles, ads and sponsored content, and trained the journalists using them',
        'Looked after performance across the sites, connected HubSpot as CRM and EDM, and ran the AWS hosting',
        'Mentored junior developers and put architectural proposals to the managing team',
      ],
    },
    {
      id: 'made',
      company: 'Made Agency',
      title: 'Web Developer',
      url: 'https://madeagency.com.au/',
      start: '2016-11',
      end: '2018-07',
      points: [
        'Developed custom WordPress websites from high-fidelity designs in a design-led agency environment',
        'Built custom themes and plugins for a varied client portfolio',
      ],
    },
  ],
}
