import type { Book, BookCategory, ReviewItem } from '../types/bookstore';

export const HERO_BOOKSTORE_IMAGE = '/src/assets/images/hero_bookstore_showcase_1795784402579.jpg';
export const ATELIER_CRAFT_IMAGE = '/src/assets/images/craft_binding_atelier_1795784402606.jpg';

export const FREE_SHIPPING_THRESHOLD_KES = 5000;
export const STANDARD_SHIPPING_KES = 450;
export const EXPRESS_SHIPPING_KES = 1200;

export function formatKES(amount: number): string {
  return `KES ${Math.round(amount).toLocaleString('en-KE')}`;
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
    publisher: 'Alder & Folio Press',
    pages: 344,
    language: 'English',
    dimensions: '152 × 228 mm',
    coverImage: '/src/assets/images/book_quiet_meridian_1795784402546.jpg',
    tagline: 'A luminous meditation on absence, tides, and the letters left behind.',
    description:
      'Set on a windswept North Atlantic peninsula in the winter of 1968, Silent Tides follows Claire Mercer as she catalogs the estate of a lighthouse keeper who vanished forty years prior. Between weathered logbooks and tidal charts, she uncovers an unspoken correspondence that reshapes her understanding of her own family.',
    editorialNotes:
      'Bound in Prussian navy European bookcloth with blind-debossed horizon linework and 120gsm Munken Kristall archival paper.',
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
      hardcover: {
        format: 'hardcover',
        label: 'Hardcover',
        price: 4400,
        isbn: '978-1-958420-11-4',
        sku: 'AF-ST-HC',
        stockStatus: 'In Stock',
        stockCount: 42,
        deliveryNote: 'Dispatches within 24 hours in protective archival wrap.',
        specs: 'Smyth-sewn linen cloth binding, ribbon marker, 120gsm uncoated cream stock',
      },
      paperback: {
        format: 'paperback',
        label: 'Paperback',
        price: 2600,
        isbn: '978-1-958420-12-1',
        sku: 'AF-ST-PB',
        stockStatus: 'In Stock',
        stockCount: 85,
        deliveryNote: 'Dispatches within 24 hours.',
        specs: 'French-flap trade paperback, textured 300gsm cover',
      },
      ebook: {
        format: 'ebook',
        label: 'E-Book',
        price: 1550,
        isbn: '978-1-958420-13-8',
        sku: 'AF-ST-EB',
        stockStatus: 'Instant Download',
        stockCount: 999,
        deliveryNote: 'Immediate DRM-free EPUB & PDF download upon checkout.',
        specs: 'DRM-free EPUB 3.0 & typeset PDF, compatible with all e-readers',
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
    publisher: 'Alder & Folio Press',
    pages: 416,
    language: 'English',
    dimensions: '220 × 285 mm',
    coverImage: '/src/assets/images/book_forms_of_stone_1795784404705.jpg',
    tagline: 'Monolithic form, cast shadow, and the poetry of raw poured stone.',
    description:
      'Featuring 180 large-format duotone plates and measured architectural drawings, Brutal Architectures examines forty-two civic libraries, chapels, and coastal observatories built between 1954 and 2024. Preface by Tadashi Ogi.',
    editorialNotes:
      'Printed in Verona using stochastic tritone plates on matte Arctic Volume 150gsm stock so every formwork grain holds crisp shadow detail.',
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
      hardcover: {
        format: 'hardcover',
        label: 'Hardcover',
        price: 8800,
        isbn: '978-1-958420-21-3',
        sku: 'AF-BA-HC',
        stockStatus: 'In Stock',
        stockCount: 19,
        deliveryNote: 'Ships in reinforced double-walled monograph mailer.',
        specs: 'Swiss-bound hardcover monograph, 180 tritone plates, matte jacket',
      },
      paperback: {
        format: 'paperback',
        label: 'Paperback',
        price: 5700,
        isbn: '978-1-958420-22-0',
        sku: 'AF-BA-PB',
        stockStatus: 'Low Stock',
        stockCount: 7,
        deliveryNote: 'Only 7 copies left in current print run.',
        specs: 'Otabind lay-flat softcover, 416 pages',
      },
      ebook: {
        format: 'ebook',
        label: 'E-Book',
        price: 3400,
        isbn: '978-1-958420-23-7',
        sku: 'AF-BA-EB',
        stockStatus: 'Instant Download',
        stockCount: 999,
        deliveryNote: 'High-resolution fixed-layout PDF & EPUB ready immediately.',
        specs: '300 DPI architectural plate PDF & reflowable EPUB',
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
    publisher: 'Alder & Folio Press',
    pages: 288,
    language: 'English',
    dimensions: '175 × 245 mm',
    coverImage: '/src/assets/images/book_botanical_atlas_1795784403787.jpg',
    tagline: 'Ninety-four botanical plates tracing three hundred million years of shade.',
    description:
      'An authoritative yet deeply lyrical field study of woodland pteridophytes. Combining nineteenth-century copperplate taxonomy with modern microscopic spore studies, Julian Smith reveals how ancient fern lineages shaped temperate forest ecosystems.',
    editorialNotes:
      'Cased in sage Belgian buckram with a tipped-in cotton engraving plate and gilded spine titling.',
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
      hardcover: {
        format: 'hardcover',
        label: 'Hardcover',
        price: 6750,
        isbn: '978-1-958420-31-2',
        sku: 'AF-FAW-HC',
        stockStatus: 'In Stock',
        stockCount: 28,
        deliveryNote: 'Dispatches within 24 hours.',
        specs: 'Sage buckram hardcover, tipped-in frontispiece, 94 botanical plates',
      },
      paperback: {
        format: 'paperback',
        label: 'Paperback',
        price: 4150,
        isbn: '978-1-958420-32-9',
        sku: 'AF-FAW-PB',
        stockStatus: 'In Stock',
        stockCount: 54,
        deliveryNote: 'Dispatches within 24 hours.',
        specs: 'Field-ready sewn softcover with waterproof matte laminate',
      },
      ebook: {
        format: 'ebook',
        label: 'E-Book',
        price: 2350,
        isbn: '978-1-958420-33-6',
        sku: 'AF-FAW-EB',
        stockStatus: 'Instant Download',
        stockCount: 999,
        deliveryNote: 'Instant download with zoomable high-res botanical plates.',
        specs: 'DRM-free EPUB & print-grade PDF folio',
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
    publisher: 'Alder & Folio Press',
    pages: 320,
    language: 'English',
    dimensions: '200 × 260 mm',
    coverImage: '/src/assets/images/book_coastal_table_1795784404322.jpg',
    tagline: 'Ninety seasonal table essays and kitchen-tested coastal recipes.',
    description:
      'More than a cookbook, Mediterranean Harvest is an intimate record of small stone mills, salt pans, clay-oven bakers, and terraced groves. Features 90 foundational recipes organized by harvest month rather than course.',
    editorialNotes:
      'Quarter-bound in raw oat linen with grease-resistant uncoated Swedish paper engineered to lie flat beside the cutting board.',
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
      hardcover: {
        format: 'hardcover',
        label: 'Hardcover',
        price: 6200,
        isbn: '978-1-958420-41-1',
        sku: 'AF-MH-HC',
        stockStatus: 'In Stock',
        stockCount: 36,
        deliveryNote: 'Dispatches within 24 hours.',
        specs: 'Quarter-linen hardcover, lay-flat Smyth-sewn binding, gold foil stamp',
      },
      paperback: {
        format: 'paperback',
        label: 'Paperback',
        price: 3900,
        isbn: '978-1-958420-42-8',
        sku: 'AF-MH-PB',
        stockStatus: 'In Stock',
        stockCount: 64,
        deliveryNote: 'Dispatches within 24 hours.',
        specs: 'Flexi-bound softcover with rounded kitchen corners',
      },
      ebook: {
        format: 'ebook',
        label: 'E-Book',
        price: 2100,
        isbn: '978-1-958420-43-5',
        sku: 'AF-MH-EB',
        stockStatus: 'Instant Download',
        stockCount: 999,
        deliveryNote: 'Instant EPUB & tablet-formatted PDF with metric/imperial toggles.',
        specs: 'DRM-free EPUB & interactive recipe PDF',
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
    publisher: 'Alder & Folio Press',
    pages: 224,
    language: 'English',
    dimensions: '135 × 210 mm',
    coverImage: '/src/assets/images/book_letters_of_winter_1795784405272.jpg',
    tagline: 'Twelve linked essays on translation, vanishing dialects, and quiet attention.',
    description:
      'With a foreword by Leo Chen, Eliza Reed investigates how a single untranslatable word can hold an entire landscape—from Japanese rain vocabularies to the acoustic memory of family kitchens.',
    editorialNotes:
      'Letterpress-printed textured cotton wraps with deckled fore-edges on our signature pocket essay trim.',
    curatorialNote:
      'Eliza Reed writes essays meant to be carried in a coat pocket and read twice. Our editors paired her reflections on vanishing vocabularies with a slim, tactile trim designed specifically for quiet transit and margin notes.',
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
      hardcover: {
        format: 'hardcover',
        label: 'Hardcover',
        price: 3750,
        isbn: '978-1-958420-51-0',
        sku: 'AF-EWC-HC',
        stockStatus: 'In Stock',
        stockCount: 24,
        deliveryNote: 'Dispatches within 24 hours.',
        specs: 'Pocket hardcover in ivory linen with woodcut emblem',
      },
      paperback: {
        format: 'paperback',
        label: 'Paperback',
        price: 2350,
        isbn: '978-1-958420-52-7',
        sku: 'AF-EWC-PB',
        stockStatus: 'In Stock',
        stockCount: 92,
        deliveryNote: 'Dispatches within 24 hours.',
        specs: 'Textured cotton trade paperback with French flaps',
      },
      ebook: {
        format: 'ebook',
        label: 'E-Book',
        price: 1300,
        isbn: '978-1-958420-53-4',
        sku: 'AF-EWC-EB',
        stockStatus: 'Instant Download',
        stockCount: 999,
        deliveryNote: 'Instant DRM-free EPUB & PDF download.',
        specs: 'DRM-free EPUB 3.0 & typeset PDF',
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
    publisher: 'Alder & Folio Press',
    pages: 376,
    language: 'English',
    dimensions: '180 × 250 mm',
    coverImage: '/src/assets/images/book_meridian_stars_1795784404895.jpg',
    tagline: 'From Persian brass astrolabes to deep-space optical interferometry.',
    description:
      'A richly illustrated chronicle of how humanity learned to measure its place in the dark. Alexander Vance pairs practical explanations of spherical trigonometry and sextant sightings with the human stories of early navigators and modern radio astronomers.',
    editorialNotes:
      'Collector edition bound in midnight slate cloth stamped with metallic silver celestial linework and fold-out star plates.',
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
      hardcover: {
        format: 'hardcover',
        label: 'Hardcover',
        price: 7250,
        isbn: '978-1-958420-61-9',
        sku: 'AF-CN-HC',
        stockStatus: 'Low Stock',
        stockCount: 9,
        deliveryNote: 'Limited first-edition silver-foil run; ships within 24 hours.',
        specs: 'Silver-stamped midnight slate cloth, 3 fold-out star maps',
      },
      paperback: {
        format: 'paperback',
        label: 'Paperback',
        price: 3650,
        isbn: '978-1-958420-62-6',
        sku: 'AF-CN-PB',
        stockStatus: 'In Stock',
        stockCount: 48,
        deliveryNote: 'Dispatches within 24 hours.',
        specs: 'Sewn trade paperback with gatefold celestial diagram',
      },
      ebook: {
        format: 'ebook',
        label: 'E-Book',
        price: 1950,
        isbn: '978-1-958420-63-3',
        sku: 'AF-CN-EB',
        stockStatus: 'Instant Download',
        stockCount: 999,
        deliveryNote: 'Instant DRM-free EPUB & high-resolution star chart PDF.',
        specs: 'DRM-free EPUB & vector-diagram PDF',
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
    format: 'hardcover',
    title: 'Prose with the quiet permanence of sea glass',
    comment:
      'The Smyth-sewn cloth binding feels remarkable in the hand, and Vance writes coastal solitude better than anyone publishing today. Every sentence earns its pause.',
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
    format: 'hardcover',
    title: 'Museum-grade plates and extraordinary paper weight',
    comment:
      'Ordered the Swiss-bound hardcover for our studio library. The stochastic printing preserves every nuance of shadow inside the concrete vaults.',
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
    format: 'paperback',
    title: 'A field companion I return to every weekend',
    comment:
      'Took the softcover edition through the Pacific Northwest trails—the lay-flat binding and crisp engraving plates make identifying species effortless.',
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
    format: 'hardcover',
    title: 'Stays open flat on the kitchen counter',
    comment:
      'The autumn fig and braised fennel dishes are already staples in our home. Equally rewarding to read in bed as it is to cook from.',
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
    format: 'ebook',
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
    format: 'hardcover',
    title: 'Rare clarity without sacrificing technical rigor',
    comment:
      'The silver-stamped cloth edition is an heirloom object on its own, and Vance explains spherical projection with astonishing grace.',
    isPublished: true,
    createdAtMs: Date.UTC(2026, 10, 18),
    isEditorial: true,
  },
];

export function getBookById(id: string): Book | undefined {
  return BOOKS.find((b) => b.id === id);
}

export function getBookStartingPrice(book: Book): number {
  return Math.min(
    book.editions.ebook.price,
    book.editions.paperback.price,
    book.editions.hardcover.price
  );
}
