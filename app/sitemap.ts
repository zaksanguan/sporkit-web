import type { MetadataRoute } from 'next'

const SITE = 'https://sporkitapp.com'

// The public pages we want Google to find. Video pages are not listed yet.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE}/claim`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE}/terms`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE}/privacy`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE}/delete-account`, changeFrequency: 'yearly', priority: 0.2 },
  ]
}
