export const TOOL_CATEGORIES = [
  { id: 'organize', label: 'Organize PDF' },
  { id: 'optimize', label: 'Optimize PDF' },
  { id: 'convert', label: 'Convert PDF' },
  { id: 'edit', label: 'Edit PDF' },
];

export const TOOLS = [
  // CONVERT PDF
  {
    id: 'jpg-to-pdf',
    slug: '/jpg-to-pdf/',
    title: 'JPG to PDF',
    shortDesc: 'Convert JPG and PNG images into a single PDF with A4 sizing and optional KB limits.',
    category: 'convert',
    icon: 'image-to-pdf',
    popular: true,
    showInTopNav: true,
    implemented: true, // Step 5 mein real working engine lagayenge
    keywords: ['jpg', 'jpeg', 'png', 'photo', 'image', 'a4', '200kb', '100kb', 'convert', 'document'],
  },
  // Baaki tools jaise-jaise real working engine ke saath build honge, implemented: true hoga:
  {
    id: 'merge-pdf',
    slug: '/merge-pdf/',
    title: 'Merge PDF',
    shortDesc: 'Combine multiple PDF files into one document in the order you choose.',
    category: 'organize',
    icon: 'merge',
    popular: true,
    showInTopNav: true,
    implemented: false,
    keywords: ['merge', 'combine', 'join', 'pdf'],
  },
  {
    id: 'split-pdf',
    slug: '/split-pdf/',
    title: 'Split PDF',
    shortDesc: 'Separate pages or extract specific page ranges from a PDF file.',
    category: 'organize',
    icon: 'split',
    popular: true,
    showInTopNav: true,
    implemented: false,
    keywords: ['split', 'extract', 'pages', 'separate'],
  },
  {
    id: 'compress-pdf',
    slug: '/compress-pdf/',
    title: 'Compress PDF',
    shortDesc: 'Reduce PDF file size to 50 KB, 100 KB, 200 KB, or 500 KB for easier sharing and uploads.',
    category: 'optimize',
    icon: 'compress',
    popular: true,
    showInTopNav: true,
    implemented: false,
    keywords: ['compress', 'reduce', 'size', '50kb', '100kb', '200kb', '500kb', 'shrink'],
  },
  {
    id: 'pdf-to-jpg',
    slug: '/pdf-to-jpg/',
    title: 'PDF to JPG',
    shortDesc: 'Convert each page of a PDF document into downloadable JPG images.',
    category: 'convert',
    icon: 'pdf-to-image',
    popular: true,
    showInTopNav: false,
    implemented: false,
    keywords: ['pdf to jpg', 'image', 'export', 'pages'],
  },
  {
    id: 'rotate-pdf',
    slug: '/rotate-pdf/',
    title: 'Rotate PDF',
    shortDesc: 'Rotate individual or all PDF pages permanently.',
    category: 'organize',
    icon: 'rotate',
    popular: false,
    showInTopNav: false,
    implemented: false,
    keywords: ['rotate', 'turn', 'orientation'],
  },
  {
    id: 'add-page-numbers',
    slug: '/add-page-numbers/',
    title: 'Add Page Numbers',
    shortDesc: 'Insert page numbers onto PDF pages with clean margin placement.',
    category: 'edit',
    icon: 'hash',
    popular: false,
    showInTopNav: false,
    implemented: false,
    keywords: ['page numbers', 'number', 'footer', 'header'],
  },
];

export function getImplementedTools() {
  return TOOLS.filter((t) => t.implemented);
}

export function getNavTools() {
  return TOOLS.filter((t) => t.implemented && t.showInTopNav);
}

export function getPopularTools() {
  return TOOLS.filter((t) => t.implemented && t.popular);
}

export function getToolsByCategory() {
  return TOOL_CATEGORIES.map((cat) => ({
    ...cat,
    tools: TOOLS.filter((t) => t.implemented && t.category === cat.id),
  })).filter((group) => group.tools.length > 0);
}