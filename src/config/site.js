export const SITE = {
  name: 'PDFora',
  tagline: 'Free Online PDF Tools',
  url: 'https://pdfora.pages.dev',
  defaultLocale: 'en',
  locales: ['en', 'hi'],
  author: 'PDFora',
  themeColor: '#ffffff',
  contactEmail: 'hello@pdfora.pages.dev',
};

/**
 * Generates an absolute URL with a consistent trailing slash.
 * @param {string} path
 * @returns {string}
 */
export function absoluteUrl(path = '/') {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const withSlash = cleanPath.endsWith('/') ? cleanPath : `${cleanPath}/`;
  return new URL(withSlash, SITE.url).toString();
}