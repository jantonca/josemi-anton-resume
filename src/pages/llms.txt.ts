// /llms.txt: the résumé as plain Markdown (https://llmstxt.org/), for AI
// assistants that would otherwise have to dig it out of a page made mostly of
// SVG drawings. Built from the same content modules as the page, so the two
// cannot drift. The email address stays out, as it does in the page's HTML.
import type { APIRoute } from 'astro'
import { formatMonth, parseMonth } from '@/components/blueprint/work-dates'
import { educationContent } from '@/content/education'
import { heroContent } from '@/content/hero'
import { jobsContent } from '@/content/jobs'
import { selectedWorkContent } from '@/content/selectedWork'
import { skillsContent } from '@/content/skills'
import { socialLinksContent } from '@/content/socialLinksContent'
import { contactContent } from '@/content/contact'

const PLACES = { bilbao: 'Bilbao', sydney: 'Sydney' } as const

const span = (start: string, end?: string) =>
  `${formatMonth(parseMonth(start))} – ${end ? formatMonth(parseMonth(end)) : 'present'}`

function sections(site: URL): string[][] {
  const { name, description, location } = heroContent
  const { languages, citizenship, items } = educationContent
  const spoken = languages.map((language) => `${language.name} (${language.level})`).join(', ')

  return [
    [`# ${name}`, `> ${description}`],
    [`Based in ${location.city}, ${location.country}. Languages: ${spoken}. Citizenship: ${citizenship.join(' and ')}.`],
    [
      '## Experience',
      ...jobsContent.jobs.map((job) =>
        [
          `### ${job.title}, ${job.company} (${span(job.start, job.end)})`,
          job.url ? `${job.url}\n` : '',
          ...job.points.map((point) => `- ${point}`),
        ]
          .filter(Boolean)
          .join('\n'),
      ),
    ],
    [
      '## Selected work',
      selectedWorkContent.projects
        .map((project) => {
          const [first, ...more] = project.links
          const title = first ? `[${project.title}](${first.url})` : project.title
          const extra = more.map((link) => ` [${link.text}](${link.url})`).join(',')
          return `- ${title}: ${project.description}${extra ? ` Also:${extra}.` : ''}`
        })
        .join('\n'),
    ],
    ['## Skills', skillsContent.groups.map((group) => `- ${group.label}: ${group.tags.join(', ')}`).join('\n')],
    [
      '## Education',
      items
        .map((item) => {
          const detail = item.detail ? ` (${item.detail})` : ''
          return `- ${item.degree}${detail}, ${item.institution}, ${PLACES[item.place]}, ${item.year}`
        })
        .join('\n'),
    ],
    [
      '## Links',
      [
        `- [Résumé site](${site.href}): the same résumé, with drawings`,
        ...socialLinksContent.socialLinks.map((link) => `- [${link.label}](${link.url}): ${link.handle}`),
        `- [Source of this site](${contactContent.source})`,
      ].join('\n'),
    ],
  ]
}

export const GET: APIRoute = ({ site }) => {
  if (!site) throw new Error('llms.txt needs `site` set in astro.config.mjs')
  const body = sections(site)
    .map((section) => section.join('\n\n'))
    .join('\n\n')
  return new Response(`${body}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
