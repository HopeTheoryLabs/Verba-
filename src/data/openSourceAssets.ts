export interface OpenSourcePhotoAsset {
  id: string;
  title: string;
  location: string;
  localPath: string;
  alt: string;
  author: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
  sourceName: 'Wikimedia Commons';
}

export interface OpenSourceLibraryCredit {
  name: string;
  category: 'Vector Flags' | 'Iconography' | 'Typography';
  license: string;
  author: string;
  url: string;
  usage: string;
}

export { getLanguageFlagPath, LANGUAGE_FLAG_COUNTRY } from './languageFlags';

export const EDITORIAL_PHOTOS: Record<'business' | 'transit' | 'aviation', OpenSourcePhotoAsset> = {
  business: {
    id: 'business',
    title: 'Palace of Nations — Assembly Building',
    location: 'Geneva, Switzerland',
    localPath: '/assets/open-source/photos/business.jpg',
    alt: 'Palace of Nations architectural façade in Geneva representing multilingual executive and diplomatic meetings',
    author: 'Mourad Ben Abdallah',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:UN_Building_A_Southern_Lawn.jpg',
    sourceName: 'Wikimedia Commons',
  },
  transit: {
    id: 'transit',
    title: 'Tokyo Station Marunouchi Facade & Skyline',
    location: 'Tokyo, Japan',
    localPath: '/assets/open-source/photos/transit.jpg',
    alt: 'Tokyo Station Marunouchi concourse and surrounding towers representing cross-border transit and hospitality',
    author: 'MaedaAkihiko',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Tokyo-STA_Marunouchi-Entrance_2023.jpg',
    sourceName: 'Wikimedia Commons',
  },
  aviation: {
    id: 'aviation',
    title: 'Zurich International Airport Aerial View',
    location: 'Zurich, Switzerland',
    localPath: '/assets/open-source/photos/aviation.jpg',
    alt: 'Aerial view of Zurich International Airport runways and terminals representing offline flight and roaming-free readiness',
    author: 'Henry Töpel',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Aerial_view_of_the_Zurich_Airport,_April_2019.jpg',
    sourceName: 'Wikimedia Commons',
  },
};

export const REGIONAL_PACK_PHOTOS: Record<string, OpenSourcePhotoAsset> = {
  bn: {
    id: 'bn',
    title: 'Jatiya Sangsad Bhaban (National Parliament)',
    location: 'Dhaka, Bangladesh',
    localPath: '/assets/open-source/photos/bn.jpg',
    alt: 'Jatiya Sangsad Bhaban architectural landmark in Dhaka, Bangladesh',
    author: 'Saiful Aopu & Nahid Sultan',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:National_Assembly_of_Bangladesh_(10).jpg',
    sourceName: 'Wikimedia Commons',
  },
  ja: {
    id: 'ja',
    title: 'Shibuya Crossing Aerial Twilight',
    location: 'Tokyo, Japan',
    localPath: '/assets/open-source/photos/ja.jpg',
    alt: 'Aerial view of Shibuya Crossing at dusk in Tokyo, Japan',
    author: 'David Kernan',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Shibuya_Crossing,_Aerial.jpg',
    sourceName: 'Wikimedia Commons',
  },
  zh: {
    id: 'zh',
    title: 'Lujiazui Skyline across Huangpu River',
    location: 'Shanghai, China',
    localPath: '/assets/open-source/photos/zh.jpg',
    alt: 'Shanghai Lujiazui financial district skyline along the Huangpu River',
    author: 'xiquinhosilva',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Huangpu_Park_20124-Shanghai_(32208802494).jpg',
    sourceName: 'Wikimedia Commons',
  },
  ar: {
    id: 'ar',
    title: 'Dubai Marina Architectural Skyline',
    location: 'Dubai, UAE',
    localPath: '/assets/open-source/photos/ar.jpg',
    alt: 'Dubai Marina architectural skyline at twilight',
    author: 'Norlando Pobre',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Dubai_Marina_Skyline.jpg',
    sourceName: 'Wikimedia Commons',
  },
  fr: {
    id: 'fr',
    title: 'Pont Alexandre III on the Seine',
    location: 'Paris, France',
    localPath: '/assets/open-source/photos/fr.jpg',
    alt: 'Pont Alexandre III spanning the Seine River in Paris, France',
    author: 'Jebulon',
    license: 'CC0 1.0 Public Domain',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Pont_Alexandre_III_depuis_pont_de_la_Concorde_Paris.jpg',
    sourceName: 'Wikimedia Commons',
  },
  es: {
    id: 'es',
    title: 'Gran Vía Architectural Boulevard',
    location: 'Madrid, Spain',
    localPath: '/assets/open-source/photos/es.jpg',
    alt: 'Gran Vía historic boulevard and skyline in Madrid, Spain',
    author: 'Felipe Gabaldón',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Gran_V%C3%ADa_(Madrid)_1.jpg',
    sourceName: 'Wikimedia Commons',
  },
  ko: {
    id: 'ko',
    title: 'Junghwajeon Hall at Deoksugung Palace',
    location: 'Seoul, South Korea',
    localPath: '/assets/open-source/photos/ko.jpg',
    alt: 'Junghwajeon Hall courtyard architecture in central Seoul, South Korea',
    author: 'Eunmi Park',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:%EC%A4%91%ED%99%94%EC%A0%84%EC%9D%98_%EB%82%AE.jpg',
    sourceName: 'Wikimedia Commons',
  },
  de: {
    id: 'de',
    title: 'Berlin Hauptbahnhof Glass Pavilion',
    location: 'Berlin, Germany',
    localPath: '/assets/open-source/photos/de.jpg',
    alt: 'Berlin Hauptbahnhof steel and glass station reflected on the Spree river',
    author: 'Ansgar Koreng',
    license: 'CC BY 3.0 DE',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/de/deed.en',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Berlin_Hauptbahnhof_Ostseite_HDR.jpg',
    sourceName: 'Wikimedia Commons',
  },
  it: {
    id: 'it',
    title: 'Ponte Vecchio over the Arno River',
    location: 'Florence, Italy',
    localPath: '/assets/open-source/photos/it.jpg',
    alt: 'Ponte Vecchio medieval stone arch bridge reflected in the Arno River in Florence, Italy',
    author: 'Ingo Mehling',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Ponte_Vecchio_from_Ponte_alle_Grazie.jpg',
    sourceName: 'Wikimedia Commons',
  },
};

export function getRegionalPackPhoto(langCode: string): OpenSourcePhotoAsset {
  const normalized = langCode.trim().toLowerCase().split('-')[0];
  return REGIONAL_PACK_PHOTOS[normalized] ?? EDITORIAL_PHOTOS.transit;
}

export const ALL_OPEN_SOURCE_PHOTOS: OpenSourcePhotoAsset[] = [
  ...Object.values(EDITORIAL_PHOTOS),
  ...Object.values(REGIONAL_PACK_PHOTOS),
];

export const OPEN_SOURCE_LIBRARIES: OpenSourceLibraryCredit[] = [
  {
    name: 'flag-icons',
    category: 'Vector Flags',
    license: 'MIT License',
    author: 'Panayiotis Lipiridis & Contributors',
    url: 'https://github.com/lipis/flag-icons',
    usage: '4:3 crisp vector country flags bundled locally for all 19 supported languages',
  },
  {
    name: 'Lucide Icons',
    category: 'Iconography',
    license: 'ISC License',
    author: 'Lucide Contributors',
    url: 'https://lucide.dev',
    usage: 'Precision stroke interface icons across voice, playback, and navigation controls',
  },
  {
    name: 'Plus Jakarta Sans, DM Sans, IBM Plex Mono & Google Noto',
    category: 'Typography',
    license: 'SIL Open Font License 1.1',
    author: 'Tokotype, Colophon Foundry, IBM & Google',
    url: 'https://fonts.google.com',
    usage: 'Display, editorial body, tabular numerals, and native Bengali, Arabic, Japanese & Chinese scripts',
  },
];
