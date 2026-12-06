import type { Book, BookCategory, BookFormat, CurrencyCode, ReviewItem } from '../types/bookstore';

export const HERO_BOOKSTORE_IMAGE = '/src/assets/images/hero_bookstore_showcase_1795784402579.jpg';
export const ATELIER_CRAFT_IMAGE = '/src/assets/images/craft_binding_atelier_1795784402606.jpg';

export const KES_PER_USD = 130;

export const DEFAULT_FX_RATES: Record<CurrencyCode, number> = {
  KES: 1,
  USD: 1 / 130,
  GBP: 1 / 165,
  EUR: 1 / 141,
};

export function kesToUsd(kes: number): number {
  return Math.round((kes / KES_PER_USD) * 100) / 100;
}

export function usdToKes(usd: number): number {
  return Math.round(usd * KES_PER_USD);
}

export function convertKesWithRates(
  kesAmount: number,
  targetCurrency: CurrencyCode,
  rates: Record<CurrencyCode, number> = DEFAULT_FX_RATES,
  roundingStep = 0.01
): number {
  if (targetCurrency === 'KES') {
    return Math.round(kesAmount);
  }
  const rate = rates[targetCurrency] || DEFAULT_FX_RATES[targetCurrency];
  const raw = kesAmount * rate;
  const rounded = Math.round(raw / roundingStep) * roundingStep;
  return Math.max(roundingStep, Math.round(rounded * 100) / 100);
}

export function formatUSD(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatKES(amount: number): string {
  return `KES ${Math.round(amount).toLocaleString('en-KE')}`;
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  if (currency === 'KES') {
    return formatKES(amount);
  }
  const locale = currency === 'GBP' ? 'en-GB' : currency === 'EUR' ? 'de-DE' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function normalizeBookFormat(raw: unknown): BookFormat {
  if (raw === 'pdf' || raw === 'hardcover') return 'pdf';
  return 'epub';
}

export const BOOK_CATEGORIES: BookCategory[] = [
  'Fiction',
  'Architecture',
  'Natural History',
  'Culinary',
  'Essays',
  'Science',
];

export const BOOKS: Book[] = [
  {
    id: 'silent-tides',
    slug: 'silent-tides',
    title: 'Silent Tides',
    subtitle: 'A Novel of Memory & Coastal Solitude',
    author: 'Elara Vance',
    authorBio:
      'Elara Vance is a novelist and former maritime archivist whose prose explores coastal communities, cartography, and the quiet endurance of memory.',
    category: 'Fiction',
    publishedYear: 2026,
    publisher: 'MeLibrary Press',
    pages: 344,
    language: 'English',
    coverImage: '/src/assets/images/book_quiet_meridian_1795784402546.jpg',
    tagline: 'A luminous meditation on absence, tides, and the letters left behind.',
    description:
      'Set on a windswept North Atlantic peninsula in the winter of 1968, Silent Tides follows Claire Mercer as she catalogs the estate of a lighthouse keeper who vanished forty years prior. Between weathered logbooks and tidal charts, she uncovers an unspoken correspondence that reshapes her understanding of her own family.',
    editorialNotes:
      'Typeset for screen legibility with clean semantic chapters, footnotes, and archival typography preserved in both reflowable EPUB and fixed-layout PDF.',
    curatorialNote:
      'We selected Silent Tides for our flagship fiction list because Elara Vance treats maritime archival work with rare patience—letting weather, salt-stained ledgers, and unspoken letters carry the emotional weight of an entire century.',
    tableOfContents: [
      'Part I — The Low-Water Mark',
      'Part II — Letters in the Salt Drawer',
      'Part III — Meridian Crossing',
      'Part IV — Spring Tide',
    ],
    excerpt:
      'At four in the afternoon the light went the color of pewter, and the sea stopped sounding like water and began to sound like stone shifting under felt. Claire turned the brass latch of the chart cabinet, letting the smell of cedar and old iron ink rise into the cold room.',
    featured: true,
    trending: true,
    newArrival: true,
    editions: {
      epub: {
        format: 'epub',
        label: 'EPUB',
        kesPrice: 60,
        price: kesToUsd(60),
        isbn: '978-1-958420-13-8',
        sku: 'ML-ST-EPUB',
        fileSize: '2.4 MB',
        deliveryNote: 'Instant DRM-free EPUB 3.0 download unlocked in your library right after checkout.',
        specs: 'Reflowable EPUB 3.0, embedded serif typography, compatible with all e-readers & apps',
      },
      pdf: {
        format: 'pdf',
        label: 'PDF',
        kesPrice: 80,
        price: kesToUsd(80),
        isbn: '978-1-958420-11-4',
        sku: 'ML-ST-PDF',
        fileSize: '8.6 MB',
        deliveryNote: 'Instant high-resolution PDF download with bookmarked chapters and margin notes.',
        specs: 'Fixed-layout archival PDF, searchable text, desktop & tablet annotation ready',
      },
    },
  },
  {
    id: 'brutal-architectures',
    slug: 'brutal-architectures',
    title: 'Brutal Architectures',
    subtitle: 'A Survey of Contemporary Concrete Masterpieces',
    author: 'Eliza Knight',
    authorBio:
      'Eliza Knight teaches architectural history in Zurich and has spent twelve years photographing post-war civic monuments across Europe and Japan.',
    category: 'Architecture',
    publishedYear: 2026,
    publisher: 'MeLibrary Press',
    pages: 416,
    language: 'English',
    coverImage: '/src/assets/images/book_forms_of_stone_1795784404705.jpg',
    tagline: 'Monolithic form, cast shadow, and the poetry of raw poured stone.',
    description:
      'Featuring 180 large-format duotone plates and measured architectural drawings, Brutal Architectures examines forty-two civic libraries, chapels, and coastal observatories built between 1954 and 2024. Preface by Tadashi Ogi.',
    editorialNotes:
      'Mastered with 300 DPI duotone plates and crisp architectural line drawings so every formwork grain holds full shadow detail on retina displays.',
    curatorialNote:
      'Most architectural surveys flatten concrete monuments into cold geometry. Our editors championed Eliza Knight’s monograph because her winter duotone photography reveals how board-formed stone softens and ages alongside human memory.',
    tableOfContents: [
      'Preface by Tadashi Ogi',
      '01. Mass & Civic Gravity',
      '02. Light Through Board-Formed Concrete',
      '03. Alpine & Coastal Sanctuaries',
      '04. Measured Plans & Archival Index',
    ],
    excerpt:
      'Concrete is often misread as silent, yet when struck by late-afternoon winter sun it registers every millimeter of timber grain from the scaffolding that once held it upright.',
    featured: true,
    trending: true,
    newArrival: false,
    editions: {
      epub: {
        format: 'epub',
        label: 'EPUB',
        kesPrice: 95,
        price: kesToUsd(95),
        isbn: '978-1-958420-23-7',
        sku: 'ML-BA-EPUB',
        fileSize: '18.2 MB',
        deliveryNote: 'Instant DRM-free EPUB download with high-contrast plate captions.',
        specs: 'Reflowable EPUB 3.0 with zoomable plate gallery',
      },
      pdf: {
        format: 'pdf',
        label: 'PDF',
        kesPrice: 120,
        price: kesToUsd(120),
        isbn: '978-1-958420-21-3',
        sku: 'ML-BA-PDF',
        fileSize: '42.0 MB',
        deliveryNote: 'Instant 300 DPI spread-ready PDF with vector architectural plans.',
        specs: '300 DPI fixed-layout monograph PDF, spread view & vector line drawings',
      },
    },
  },
  {
    id: 'ferns-of-the-ancient-wood',
    slug: 'ferns-of-the-ancient-wood',
    title: 'Ferns of the Ancient Wood',
    subtitle: 'A Natural History of Pteridophytes',
    author: 'Julian Smith',
    authorBio:
      'Julian Smith is a field botanist and botanical illustrator affiliated with the Royal Botanic Collections, documenting temperate rainforest flora.',
    category: 'Natural History',
    publishedYear: 2025,
    publisher: 'MeLibrary Press',
    pages: 288,
    language: 'English',
    coverImage: '/src/assets/images/book_botanical_atlas_1795784403787.jpg',
    tagline: 'Ninety-four botanical plates tracing three hundred million years of shade.',
    description:
      'An authoritative yet deeply lyrical field study of woodland pteridophytes. Combining nineteenth-century copperplate taxonomy with modern microscopic spore studies, Julian Smith reveals how ancient fern lineages shaped temperate forest ecosystems.',
    editorialNotes:
      'Digitized from high-resolution botanical plates with hyperlinked Latin taxonomy, herbarium indexes, and zoomable spore illustrations.',
    curatorialNote:
      'Chosen for readers who value slow field observation over hurried summaries. Julian Smith bridges classical nineteenth-century botanical engraving with contemporary rainforest ecology, making every plate worthy of prolonged study.',
    tableOfContents: [
      'Introduction — Before the Flowering Earth',
      '01. Anatomy of the Frond & Rhizome',
      '02. Temperate Rainforests of the Atlantic Rim',
      '03. Plate Folio: Osmunda to Asplenium',
      'Glossary & Herbarium Notes',
    ],
    excerpt:
      'Before petals or bees existed to bargain for light, the fiddlehead uncurled in damp Permian ravines—a coiled geometric promise that still keeps the exact proportions of a logarithmic spiral.',
    featured: true,
    trending: false,
    newArrival: true,
    editions: {
      epub: {
        format: 'epub',
        label: 'EPUB',
        kesPrice: 75,
        price: kesToUsd(75),
        isbn: '978-1-958420-33-6',
        sku: 'ML-FAW-EPUB',
        fileSize: '11.4 MB',
        deliveryNote: 'Instant DRM-free EPUB download for field tablets and e-readers.',
        specs: 'DRM-free EPUB 3.0 with hyperlinked species glossary',
      },
      pdf: {
        format: 'pdf',
        label: 'PDF',
        kesPrice: 100,
        price: kesToUsd(100),
        isbn: '978-1-958420-31-2',
        sku: 'ML-FAW-PDF',
        fileSize: '29.5 MB',
        deliveryNote: 'Instant print-grade PDF folio with 94 zoomable botanical plates.',
        specs: 'Print-grade botanical plate PDF, 300 DPI illustrations & field index',
      },
    },
  },
  {
    id: 'mediterranean-harvest',
    slug: 'mediterranean-harvest',
    title: 'Mediterranean Harvest',
    subtitle: 'Recipes, Journeys & the Flavors of the Sun',
    author: 'Sarah Jenkins',
    authorBio:
      'Sarah Jenkins is a culinary historian and olive oil producer splitting her year between Liguria, Crete, and coastal Andalusia.',
    category: 'Culinary',
    publishedYear: 2026,
    publisher: 'MeLibrary Press',
    pages: 320,
    language: 'English',
    coverImage: '/src/assets/images/book_coastal_table_1795784404322.jpg',
    tagline: 'Ninety seasonal table essays and kitchen-tested coastal recipes.',
    description:
      'More than a cookbook, Mediterranean Harvest is an intimate record of small stone mills, salt pans, clay-oven bakers, and terraced groves. Features 90 foundational recipes organized by harvest month rather than course.',
    editorialNotes:
      'Structured for effortless kitchen tablet reading with cross-linked ingredient indexes, seasonal navigation, and crisp recipe typography.',
    curatorialNote:
      'We added Mediterranean Harvest not as a seasonal trend piece, but as a kitchen workhorse rooted in agrarian craft—organized by harvest month so cooks reach for it the way farmers read an almanac.',
    tableOfContents: [
      'The Pantry of Stone & Sea',
      'Spring — Wild Greens, Broad Beans & Curds',
      'Summer — Sun-Cured Figs, Tomatoes & Sea Bream',
      'Autumn — First-Press Olive Oil & Chestnuts',
      'Winter — Citrus, Bitter Roots & Slow Braises',
    ],
    excerpt:
      'Good olive oil is never neutral; it arrives on warm bread carrying the exact weather of the hillside—dry limestone, wild fennel, and the sudden October rain that saved the crop.',
    featured: false,
    trending: true,
    newArrival: true,
    editions: {
      epub: {
        format: 'epub',
        label: 'EPUB',
        kesPrice: 70,
        price: kesToUsd(70),
        isbn: '978-1-958420-43-5',
        sku: 'ML-MH-EPUB',
        fileSize: '9.8 MB',
        deliveryNote: 'Instant DRM-free EPUB download with linked seasonal index.',
        specs: 'DRM-free EPUB 3.0 with cross-referenced ingredient & season links',
      },
      pdf: {
        format: 'pdf',
        label: 'PDF',
        kesPrice: 90,
        price: kesToUsd(90),
        isbn: '978-1-958420-41-1',
        sku: 'ML-MH-PDF',
        fileSize: '24.6 MB',
        deliveryNote: 'Instant tablet-formatted recipe PDF ready for immediate download.',
        specs: 'Tablet-optimized recipe PDF, single-page step layouts & photography',
      },
    },
  },
  {
    id: 'the-echoes-we-carry',
    slug: 'the-echoes-we-carry',
    title: 'The Echoes We Carry',
    subtitle: 'Reflections on Language, Memory & the Human Voice',
    author: 'Eliza Reed',
    authorBio:
      'Eliza Reed is an essayist and translator whose criticism appears regularly in literary quarterlies across London, New York, and Kyoto.',
    category: 'Essays',
    publishedYear: 2025,
    publisher: 'MeLibrary Press',
    pages: 224,
    language: 'English',
    coverImage: '/src/assets/images/book_letters_of_winter_1795784405272.jpg',
    tagline: 'Twelve linked essays on translation, vanishing dialects, and quiet attention.',
    description:
      'With a foreword by Leo Chen, Eliza Reed investigates how a single untranslatable word can hold an entire landscape—from Japanese rain vocabularies to the acoustic memory of family kitchens.',
    editorialNotes:
      'Cleanly mastered for focused distraction-free reading with endnotes, bilingual lexical glosses, and crisp typographic spacing.',
    curatorialNote:
      'Eliza Reed writes essays meant to be carried everywhere and read twice. Our editors paired her reflections on vanishing vocabularies with clean digital typesetting built for quiet transit and margin highlights.',
    tableOfContents: [
      'Foreword by Leo Chen',
      'I. The Weight of Untranslated Nouns',
      'II. Margin Notes in Secondhand Books',
      'III. Listening to Old Tape Recordings',
      'IV. What Remains Spoken',
    ],
    excerpt:
      'Every secondhand book arrives with an invisible tenant: the pencil underline beside a sentence someone needed to remember at twenty-three, and the faint crease where a railway ticket once marked the page.',
    featured: false,
    trending: false,
    newArrival: true,
    editions: {
      epub: {
        format: 'epub',
        label: 'EPUB',
        kesPrice: 60,
        price: kesToUsd(60),
        isbn: '978-1-958420-53-4',
        sku: 'ML-EWC-EPUB',
        fileSize: '1.6 MB',
        deliveryNote: 'Instant DRM-free EPUB 3.0 download for every e-reader and phone.',
        specs: 'DRM-free EPUB 3.0 with interactive footnotes and highlight support',
      },
      pdf: {
        format: 'pdf',
        label: 'PDF',
        kesPrice: 75,
        price: kesToUsd(75),
        isbn: '978-1-958420-51-0',
        sku: 'ML-EWC-PDF',
        fileSize: '4.2 MB',
        deliveryNote: 'Instant typeset PDF with wide reading margins for digital annotation.',
        specs: 'Typeset editorial PDF with generous annotation margins',
      },
    },
  },
  {
    id: 'celestial-navigation',
    slug: 'celestial-navigation',
    title: 'Celestial Navigation',
    subtitle: 'The Cosmos Unveiled',
    author: 'Alexander Vance',
    authorBio:
      'Alexander Vance is an astrophysicist and historian of scientific instruments who curates early brass astrolabes and star charts.',
    category: 'Science',
    publishedYear: 2026,
    publisher: 'MeLibrary Press',
    pages: 376,
    language: 'English',
    coverImage: '/src/assets/images/book_meridian_stars_1795784404895.jpg',
    tagline: 'From Persian brass astrolabes to deep-space optical interferometry.',
    description:
      'A richly illustrated chronicle of how humanity learned to measure its place in the dark. Alexander Vance pairs practical explanations of spherical trigonometry and sextant sightings with the human stories of early navigators and modern radio astronomers.',
    editorialNotes:
      'Includes crisp vector star charts, mathematical appendices, and astrolabe diagrams rendered cleanly in both EPUB and high-resolution PDF.',
    curatorialNote:
      'Selected for the intersection of instrument craft and pure wonder. Alexander Vance refuses to simplify the mathematics of the sextant, yet frames every calculation as a deeply human longing to know where we stand under the sky.',
    tableOfContents: [
      '01. Reading the Zenith',
      '02. The Brass Astrolabe & Islamic Observatories',
      '03. Longitude at Sea',
      '04. Mapping Pulsars & Deep-Field Horizons',
    ],
    excerpt:
      'To hold an astrolabe in your palm is to hold a flat mechanical universe—one whose rete rotates smoothly over brass plates engraved for the exact latitude of your home.',
    featured: true,
    trending: true,
    newArrival: false,
    editions: {
      epub: {
        format: 'epub',
        label: 'EPUB',
        kesPrice: 85,
        price: kesToUsd(85),
        isbn: '978-1-958420-63-3',
        sku: 'ML-CN-EPUB',
        fileSize: '7.4 MB',
        deliveryNote: 'Instant DRM-free EPUB download with SVG celestial diagrams.',
        specs: 'DRM-free EPUB 3.0 with scalable vector star diagrams',
      },
      pdf: {
        format: 'pdf',
        label: 'PDF',
        kesPrice: 110,
        price: kesToUsd(110),
        isbn: '978-1-958420-61-9',
        sku: 'ML-CN-PDF',
        fileSize: '21.8 MB',
        deliveryNote: 'Instant high-resolution PDF with fold-out star plates and equations.',
        specs: 'Vector-diagram PDF with star maps & mathematical appendices',
      },
    },
  },
];

export const EDITORIAL_REVIEWS: ReviewItem[] = [
  {
    id: 'ed-rev-1',
    bookId: 'silent-tides',
    userId: 'editorial',
    authorName: 'Claire Thornton',
    rating: 5,
    format: 'epub',
    title: 'Prose with the quiet permanence of sea glass',
    comment:
      'The EPUB typography feels crisp on every page, and Vance writes coastal solitude better than anyone publishing today. Every sentence earns its pause.',
    isPublished: true,
    createdAtMs: Date.UTC(2026, 9, 14),
    isEditorial: true,
  },
  {
    id: 'ed-rev-2',
    bookId: 'brutal-architectures',
    userId: 'editorial',
    authorName: 'Henrik Lindqvist',
    rating: 5,
    format: 'pdf',
    title: 'Museum-grade plates and extraordinary visual detail',
    comment:
      'Downloaded the 300 DPI PDF monograph for our studio reference library. Zooming into the architectural plans preserves every nuance of shadow inside the concrete vaults.',
    isPublished: true,
    createdAtMs: Date.UTC(2026, 9, 28),
    isEditorial: true,
  },
  {
    id: 'ed-rev-3',
    bookId: 'ferns-of-the-ancient-wood',
    userId: 'editorial',
    authorName: 'Miriam K. Patel',
    rating: 5,
    format: 'pdf',
    title: 'A digital field companion I bring on every trail',
    comment:
      'Kept the PDF folio on my tablet through the Pacific Northwest trails—the high-resolution botanical plates and linked glossary make identifying species effortless.',
    isPublished: true,
    createdAtMs: Date.UTC(2026, 10, 4),
    isEditorial: true,
  },
  {
    id: 'ed-rev-4',
    bookId: 'mediterranean-harvest',
    userId: 'editorial',
    authorName: 'David Alvarez',
    rating: 5,
    format: 'epub',
    title: 'Seamless recipe navigation on tablet and phone',
    comment:
      'The autumn fig and braised fennel dishes are already staples in our home. Equally rewarding to read on an e-reader in bed as it is to cook from.',
    isPublished: true,
    createdAtMs: Date.UTC(2026, 10, 9),
    isEditorial: true,
  },
  {
    id: 'ed-rev-5',
    bookId: 'the-echoes-we-carry',
    userId: 'editorial',
    authorName: 'Sora Takahashi',
    rating: 5,
    format: 'epub',
    title: 'Read in one sitting on a rainy train north',
    comment:
      'Downloaded the DRM-free EPUB immediately after checkout. Essay III on old tape recordings stayed with me for days.',
    isPublished: true,
    createdAtMs: Date.UTC(2026, 10, 12),
    isEditorial: true,
  },
  {
    id: 'ed-rev-6',
    bookId: 'celestial-navigation',
    userId: 'editorial',
    authorName: 'Dr. Arthur Penn',
    rating: 5,
    format: 'pdf',
    title: 'Rare clarity without sacrificing technical rigor',
    comment:
      'The vector star charts in the PDF edition stay razor sharp at any zoom level, and Vance explains spherical projection with astonishing grace.',
    isPublished: true,
    createdAtMs: Date.UTC(2026, 10, 18),
    isEditorial: true,
  },
];

export interface FlashSaleDeal {
  bookId: string;
  format: BookFormat;
  discountPercent: number;
  flashKesPrice: number;
  itemsLeft: number;
  totalAllocation: number;
}

export const FLASH_SALE_DEALS: FlashSaleDeal[] = [
  {
    bookId: 'silent-tides',
    format: 'epub',
    discountPercent: 25,
    flashKesPrice: 45,
    itemsLeft: 7,
    totalAllocation: 30,
  },
  {
    bookId: 'brutal-architectures',
    format: 'pdf',
    discountPercent: 25,
    flashKesPrice: 90,
    itemsLeft: 4,
    totalAllocation: 25,
  },
  {
    bookId: 'ferns-of-the-ancient-wood',
    format: 'epub',
    discountPercent: 20,
    flashKesPrice: 60,
    itemsLeft: 9,
    totalAllocation: 28,
  },
  {
    bookId: 'mediterranean-harvest',
    format: 'pdf',
    discountPercent: 20,
    flashKesPrice: 72,
    itemsLeft: 5,
    totalAllocation: 25,
  },
  {
    bookId: 'celestial-navigation',
    format: 'epub',
    discountPercent: 20,
    flashKesPrice: 68,
    itemsLeft: 8,
    totalAllocation: 28,
  },
];

export function getFlashSaleDeal(bookId: string, format: BookFormat): FlashSaleDeal | undefined {
  return FLASH_SALE_DEALS.find((deal) => deal.bookId === bookId && deal.format === format);
}

export function getEffectiveKesPrice(book: Book, format: BookFormat): number {
  const flash = getFlashSaleDeal(book.id, format);
  return flash ? flash.flashKesPrice : book.editions[format].kesPrice;
}

export function getBookById(id: string): Book | undefined {
  return BOOKS.find((b) => b.id === id);
}

export function getBookStartingPrice(book: Book): number {
  return Math.min(book.editions.epub.price, book.editions.pdf.price);
}
