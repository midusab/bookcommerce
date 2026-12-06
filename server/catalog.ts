export type ServerBookFormat = 'epub' | 'pdf';

export interface ServerBookEdition {
  format: ServerBookFormat;
  label: string;
  kesPrice: number;
  isbn: string;
  sku: string;
  fileSize: string;
}

export interface ServerBook {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  author: string;
  category: string;
  publishedYear: number;
  publisher: string;
  pages: number;
  language: string;
  coverImage: string;
  description: string;
  tableOfContents: string[];
  excerpt: string;
  editions: Record<ServerBookFormat, ServerBookEdition>;
}

export const SERVER_CATALOG: ServerBook[] = [
  {
    id: 'silent-tides',
    slug: 'silent-tides',
    title: 'Silent Tides',
    subtitle: 'A Novel of Memory & Coastal Solitude',
    author: 'Elara Vance',
    category: 'Fiction',
    publishedYear: 2026,
    publisher: 'MeLibrary Press',
    pages: 344,
    language: 'English',
    coverImage: '/src/assets/images/book_quiet_meridian_1795784402546.jpg',
    description:
      'Set on a windswept North Atlantic peninsula in the winter of 1968, Silent Tides follows Claire Mercer as she catalogs the estate of a lighthouse keeper who vanished forty years prior. Between weathered logbooks and tidal charts, she uncovers an unspoken correspondence that reshapes her understanding of her own family.',
    tableOfContents: [
      'Part I — The Low-Water Mark',
      'Part II — Letters in the Salt Drawer',
      'Part III — Meridian Crossing',
      'Part IV — Spring Tide',
    ],
    excerpt:
      'At four in the afternoon the light went the color of pewter, and the sea stopped sounding like water and began to sound like stone shifting under felt. Claire turned the brass latch of the chart cabinet, letting the smell of cedar and old iron ink rise into the cold room.',
    editions: {
      epub: {
        format: 'epub',
        label: 'EPUB',
        kesPrice: 60,
        isbn: '978-1-958420-13-8',
        sku: 'ML-ST-EPUB',
        fileSize: '2.4 MB',
      },
      pdf: {
        format: 'pdf',
        label: 'PDF',
        kesPrice: 80,
        isbn: '978-1-958420-11-4',
        sku: 'ML-ST-PDF',
        fileSize: '8.6 MB',
      },
    },
  },
  {
    id: 'brutal-architectures',
    slug: 'brutal-architectures',
    title: 'Brutal Architectures',
    subtitle: 'A Survey of Contemporary Concrete Masterpieces',
    author: 'Eliza Knight',
    category: 'Architecture',
    publishedYear: 2026,
    publisher: 'MeLibrary Press',
    pages: 416,
    language: 'English',
    coverImage: '/src/assets/images/book_forms_of_stone_1795784404705.jpg',
    description:
      'Featuring 180 large-format duotone plates and measured architectural drawings, Brutal Architectures examines forty-two civic libraries, chapels, and coastal observatories built between 1954 and 2024. Preface by Tadashi Ogi.',
    tableOfContents: [
      'Preface by Tadashi Ogi',
      '01. Mass & Civic Gravity',
      '02. Light Through Board-Formed Concrete',
      '03. Alpine & Coastal Sanctuaries',
      '04. Measured Plans & Archival Index',
    ],
    excerpt:
      'Concrete is often misread as silent, yet when struck by late-afternoon winter sun it registers every millimeter of timber grain from the scaffolding that once held it upright.',
    editions: {
      epub: {
        format: 'epub',
        label: 'EPUB',
        kesPrice: 95,
        isbn: '978-1-958420-23-7',
        sku: 'ML-BA-EPUB',
        fileSize: '18.2 MB',
      },
      pdf: {
        format: 'pdf',
        label: 'PDF',
        kesPrice: 120,
        isbn: '978-1-958420-21-3',
        sku: 'ML-BA-PDF',
        fileSize: '42.0 MB',
      },
    },
  },
  {
    id: 'ferns-of-the-ancient-wood',
    slug: 'ferns-of-the-ancient-wood',
    title: 'Ferns of the Ancient Wood',
    subtitle: 'A Natural History of Pteridophytes',
    author: 'Julian Smith',
    category: 'Natural History',
    publishedYear: 2025,
    publisher: 'MeLibrary Press',
    pages: 288,
    language: 'English',
    coverImage: '/src/assets/images/book_botanical_atlas_1795784403787.jpg',
    description:
      'An authoritative yet deeply lyrical field study of woodland pteridophytes. Combining nineteenth-century copperplate taxonomy with modern microscopic spore studies, Julian Smith reveals how ancient fern lineages shaped temperate forest ecosystems.',
    tableOfContents: [
      'Introduction — Before the Flowering Earth',
      '01. Anatomy of the Frond & Rhizome',
      '02. Temperate Rainforests of the Atlantic Rim',
      '03. Plate Folio: Osmunda to Asplenium',
      'Glossary & Herbarium Notes',
    ],
    excerpt:
      'Before petals or bees existed to bargain for light, the fiddlehead uncurled in damp Permian ravines—a coiled geometric promise that still keeps the exact proportions of a logarithmic spiral.',
    editions: {
      epub: {
        format: 'epub',
        label: 'EPUB',
        kesPrice: 75,
        isbn: '978-1-958420-33-6',
        sku: 'ML-FAW-EPUB',
        fileSize: '11.4 MB',
      },
      pdf: {
        format: 'pdf',
        label: 'PDF',
        kesPrice: 100,
        isbn: '978-1-958420-31-2',
        sku: 'ML-FAW-PDF',
        fileSize: '29.5 MB',
      },
    },
  },
  {
    id: 'mediterranean-harvest',
    slug: 'mediterranean-harvest',
    title: 'Mediterranean Harvest',
    subtitle: 'Recipes, Journeys & the Flavors of the Sun',
    author: 'Sarah Jenkins',
    category: 'Culinary',
    publishedYear: 2026,
    publisher: 'MeLibrary Press',
    pages: 320,
    language: 'English',
    coverImage: '/src/assets/images/book_coastal_table_1795784404322.jpg',
    description:
      'More than a cookbook, Mediterranean Harvest is an intimate record of small stone mills, salt pans, clay-oven bakers, and terraced groves. Features 90 foundational recipes organized by harvest month rather than course.',
    tableOfContents: [
      'The Pantry of Stone & Sea',
      'Spring — Wild Greens, Broad Beans & Curds',
      'Summer — Sun-Cured Figs, Tomatoes & Sea Bream',
      'Autumn — First-Press Olive Oil & Chestnuts',
      'Winter — Citrus, Bitter Roots & Slow Braises',
    ],
    excerpt:
      'Good olive oil is never neutral; it arrives on warm bread carrying the exact weather of the hillside—dry limestone, wild fennel, and the sudden October rain that saved the crop.',
    editions: {
      epub: {
        format: 'epub',
        label: 'EPUB',
        kesPrice: 70,
        isbn: '978-1-958420-43-5',
        sku: 'ML-MH-EPUB',
        fileSize: '9.8 MB',
      },
      pdf: {
        format: 'pdf',
        label: 'PDF',
        kesPrice: 90,
        isbn: '978-1-958420-41-1',
        sku: 'ML-MH-PDF',
        fileSize: '24.6 MB',
      },
    },
  },
  {
    id: 'the-echoes-we-carry',
    slug: 'the-echoes-we-carry',
    title: 'The Echoes We Carry',
    subtitle: 'Reflections on Language, Memory & the Human Voice',
    author: 'Eliza Reed',
    category: 'Essays',
    publishedYear: 2025,
    publisher: 'MeLibrary Press',
    pages: 224,
    language: 'English',
    coverImage: '/src/assets/images/book_letters_of_winter_1795784405272.jpg',
    description:
      'With a foreword by Leo Chen, Eliza Reed investigates how a single untranslatable word can hold an entire landscape—from Japanese rain vocabularies to the acoustic memory of family kitchens.',
    tableOfContents: [
      'Foreword by Leo Chen',
      'I. The Weight of Untranslated Nouns',
      'II. Margin Notes in Secondhand Books',
      'III. Listening to Old Tape Recordings',
      'IV. What Remains Spoken',
    ],
    excerpt:
      'Every secondhand book arrives with an invisible tenant: the pencil underline beside a sentence someone needed to remember at twenty-three, and the faint crease where a railway ticket once marked the page.',
    editions: {
      epub: {
        format: 'epub',
        label: 'EPUB',
        kesPrice: 60,
        isbn: '978-1-958420-53-4',
        sku: 'ML-EWC-EPUB',
        fileSize: '1.6 MB',
      },
      pdf: {
        format: 'pdf',
        label: 'PDF',
        kesPrice: 75,
        isbn: '978-1-958420-51-0',
        sku: 'ML-EWC-PDF',
        fileSize: '4.2 MB',
      },
    },
  },
  {
    id: 'celestial-navigation',
    slug: 'celestial-navigation',
    title: 'Celestial Navigation',
    subtitle: 'The Cosmos Unveiled',
    author: 'Alexander Vance',
    category: 'Science',
    publishedYear: 2026,
    publisher: 'MeLibrary Press',
    pages: 376,
    language: 'English',
    coverImage: '/src/assets/images/book_meridian_stars_1795784404895.jpg',
    description:
      'A richly illustrated chronicle of how humanity learned to measure its place in the dark. Alexander Vance pairs practical explanations of spherical trigonometry and sextant sightings with the human stories of early navigators and modern radio astronomers.',
    tableOfContents: [
      '01. Reading the Zenith',
      '02. The Brass Astrolabe & Islamic Observatories',
      '03. Longitude at Sea',
      '04. Mapping Pulsars & Deep-Field Horizons',
    ],
    excerpt:
      'To hold an astrolabe in your palm is to hold a flat mechanical universe—one whose rete rotates smoothly over brass plates engraved for the exact latitude of your home.',
    editions: {
      epub: {
        format: 'epub',
        label: 'EPUB',
        kesPrice: 85,
        isbn: '978-1-958420-63-3',
        sku: 'ML-CN-EPUB',
        fileSize: '7.4 MB',
      },
      pdf: {
        format: 'pdf',
        label: 'PDF',
        kesPrice: 110,
        isbn: '978-1-958420-61-9',
        sku: 'ML-CN-PDF',
        fileSize: '21.8 MB',
      },
    },
  },
];

export interface ServerFlashDeal {
  bookId: string;
  format: ServerBookFormat;
  discountPercent: number;
  flashKesPrice: number;
}

export const SERVER_FLASH_SALES: ServerFlashDeal[] = [
  { bookId: 'silent-tides', format: 'epub', discountPercent: 25, flashKesPrice: 45 },
  { bookId: 'brutal-architectures', format: 'pdf', discountPercent: 25, flashKesPrice: 90 },
  { bookId: 'ferns-of-the-ancient-wood', format: 'epub', discountPercent: 20, flashKesPrice: 60 },
  { bookId: 'mediterranean-harvest', format: 'pdf', discountPercent: 20, flashKesPrice: 72 },
  { bookId: 'celestial-navigation', format: 'epub', discountPercent: 20, flashKesPrice: 68 },
];

export function getServerFlashDeal(
  bookId: string,
  format: ServerBookFormat
): ServerFlashDeal | undefined {
  return SERVER_FLASH_SALES.find((d) => d.bookId === bookId && d.format === format);
}

export function getEffectiveServerKesPrice(
  bookId: string,
  format: ServerBookFormat
): number {
  const book = getServerBookById(bookId);
  if (!book) return 0;
  const flash = getServerFlashDeal(bookId, format);
  return flash ? flash.flashKesPrice : book.editions[format].kesPrice;
}

export function getServerBookById(id: string): ServerBook | undefined {
  return SERVER_CATALOG.find((b) => b.id === id);
}

export function normalizeServerFormat(raw: unknown): ServerBookFormat {
  return raw === 'pdf' ? 'pdf' : 'epub';
}
