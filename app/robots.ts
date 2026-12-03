import type { MetadataRoute } from 'next'

// Tells search engines what they may read. Admin and API stay private.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api/'],
    },
    sitemap: 'https://sporkitapp.com/sitemap.xml',
  }
}
