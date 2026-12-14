import type { EducationContent } from '@/types/components'

export const educationContent: EducationContent = {
  headingNumber: '05.',
  headingText: 'Education',
  description:
    'I started in IT in Bilbao in 2003, moved into web development there, and finished my studies in Sydney. I work in English and Spanish.',
  items: [
    {
      degree: 'Advanced Diploma of Information Technology',
      institution: 'Salesianos Deusto College',
      year: '2003',
      place: 'bilbao',
    },
    {
      degree: 'Advanced Diploma of Website Development',
      institution: 'CIPSA',
      year: '2013',
      place: 'bilbao',
    },
    {
      degree: 'Diploma of Information Technology',
      institution: 'Academies Australasia Polytechnic',
      year: '2016',
      place: 'sydney',
      detail: 'Front-end and web development',
    },
  ],
  languages: [
    { name: 'English', level: 'fluent', lang: 'en' },
    { name: 'Español', level: 'nativo', lang: 'es' },
  ],
  citizenship: ['Spanish', 'Australian'],
}
