import type { Skills } from '@/types/components'

export const skillsContent: Skills = {
  headingNumber: '04.',
  headingText: 'Skills & Technologies',
  description:
    'The stack I work in, one layer at a time: what I build with, how I keep it right, what it puts on screen and what it runs on.',
  groups: [
    {
      id: 'frontend',
      label: 'Frontend',
      tags: [
        'TypeScript',
        'JavaScript',
        'React',
        'Next.js',
        'Astro',
        'HTML',
        'CSS',
      ],
    },
    {
      id: 'quality',
      label: 'Architecture & Quality',
      tags: [
        'Frontend Architecture',
        'Reusable Component Systems',
        'Engineering Standards',
        'Code Review',
        'Vitest',
        'Jest',
        'Playwright',
        'CI/CD',
        'GitHub Actions',
        'Bitbucket Pipelines',
        'Web Performance',
      ],
    },
    {
      id: 'visual',
      label: '3D & Visual',
      tags: ['WebGL', 'Three.js', 'React Three Fiber', 'XR'],
    },
    {
      id: 'platform',
      label: 'Supporting',
      tags: [
        'Node.js',
        'REST APIs',
        'AWS',
        'Azure',
        'PHP',
        'WordPress',
        'MySQL',
        'Git',
      ],
    },
  ],
}
