export interface GalleryCopyConfig {
  pageTitle: string;
  heading: string;
  subtitle: string;
  discreetNote: string;
  metaDescription: string;
}

export const GALLERY_COPY: GalleryCopyConfig = {
  pageTitle: 'Gallery — Styling concepts | Sanelow Merchant Store',
  heading: 'Styling concepts',
  subtitle: 'Music-inspired merchandise, styled your way.',
  discreetNote: 'Illustrative styling. Refer to product photos for garment details.',
  metaDescription:
    'Styling concepts featuring music-inspired merchandise from Sanelow. Illustrative styling; refer to product photos for garment details.',
};

export interface GalleryExclusionEntry {
  lookNumber?: number;
  filename: string;
  reason: string;
}

export const GALLERY_EXCLUDED_LOOKS: GalleryExclusionEntry[] = [
  {
    lookNumber: 18,
    filename: 'gallery_look_18_1796504341336.jpg',
    reason: 'Held out: supplied reference image did not match the described red jacket.',
  },
  {
    filename: 'gallery_look_*_1796504*.jpg',
    reason: 'Superseded first-pass and _v2 Gallery assets replaced by the 23 full-length revised model images.',
  },
  {
    lookNumber: 14,
    filename: 'gallery_look_14_rev_1796836063771.jpg',
    reason: 'Superseded Batch 3 asset (unverified shorts rear pocket and back-right print placement); replaced by gallery_look_14_rev_v2b_1796946704318.jpg.',
  },
  {
    lookNumber: 14,
    filename: 'gallery_look_14_rev_corr_1796837792193.jpg',
    reason: 'Superseded correction candidate (crossed jacket hands graphic); replaced by gallery_look_14_rev_v2b_1796946704318.jpg.',
  },
  {
    lookNumber: 14,
    filename: 'gallery_look_14_rev_v2a_1796946702794.jpg',
    reason: 'Alternate correction candidate not selected; gallery_look_14_rev_v2b_1796946704318.jpg selected.',
  },
  {
    lookNumber: 15,
    filename: 'gallery_look_15_rev_1796836434099.jpg',
    reason: 'Superseded Batch 4 asset (hem cinch toggle placed on wearer-left); replaced by gallery_look_15_rev_v2a_1796946705593.jpg.',
  },
  {
    lookNumber: 15,
    filename: 'gallery_look_15_rev_corr_1796837793063.jpg',
    reason: 'Superseded correction candidate (hem toggle remained on wearer-left); replaced by gallery_look_15_rev_v2a_1796946705593.jpg.',
  },
  {
    lookNumber: 15,
    filename: 'gallery_look_15_rev_v2b_1796946706383.jpg',
    reason: 'Alternate correction candidate not selected; gallery_look_15_rev_v2a_1796946705593.jpg selected.',
  },
  {
    lookNumber: 24,
    filename: 'gallery_look_24_rev_1796834410665.jpg',
    reason: 'Superseded Batch 1 asset (shorts graphic placed on wearer-left leg); replaced by gallery_look_24_rev_v2b_1796946708149.jpg.',
  },
  {
    lookNumber: 24,
    filename: 'gallery_look_24_rev_corr_1796837794740.jpg',
    reason: 'Superseded correction candidate (shorts graphic remained on wearer-left leg); replaced by gallery_look_24_rev_v2b_1796946708149.jpg.',
  },
  {
    lookNumber: 24,
    filename: 'gallery_look_24_rev_v2a_1796946709983.jpg',
    reason: 'Alternate correction candidate not selected; gallery_look_24_rev_v2b_1796946708149.jpg selected.',
  },
  {
    filename: 'house_friends_mockup_1793575567412.jpg',
    reason: 'Legacy extra asset excluded from numbered Gallery styling concepts pass.',
  },
  {
    filename: 'sanelow_merch_one_1792052950533.jpg',
    reason: 'Legacy extra asset excluded from numbered Gallery styling concepts pass.',
  },
  {
    filename: 'sanelow_merch_two_1792052967801.jpg',
    reason: 'Legacy extra asset excluded from numbered Gallery styling concepts pass.',
  },
  {
    filename: 'yellow_hands_*',
    reason: 'Legacy yellow-hands extras and grid derivatives excluded from numbered Gallery styling concepts pass.',
  },
];

export type GalleryCategory =
  | 'hoodies-fleece'
  | 'graphic-tees'
  | 'outerwear'
  | 'bottoms';

export type GalleryCompositionType = 'model' | 'flat-lay';

export type GalleryGarmentRole = 'top' | 'base-layer' | 'bottom';

export interface GalleryGarmentReference {
  role: GalleryGarmentRole;
  roleLabel: 'Top' | 'Base layer' | 'Bottom';
  handle: string;
  title: string;
  colourway: string;
  referenceUrl: string;
  referenceUrls: string[];
}

export interface GalleryItem {
  id: string;
  lookNumber: number;
  title: string;
  category: GalleryCategory;
  compositionType: GalleryCompositionType;
  aspectRatio: 'portrait';
  originalFilename: string;
  derivativeFilename: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  derivativeBytes: number;
  altText: string;
  productHandle: string;
  productTitle: string;
  referenceUrl: string;
  garments: GalleryGarmentReference[];
  limitations: string;
}

export const GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'look-01',
    lookNumber: 1,
    title: 'Look 01',
    category: 'hoodies-fleece',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_01_rev_1796835628827.jpg',
    derivativeFilename: 'gallery_look_01_rev_1796835628827_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 20622,
    altText:
      'Full-length portrait of a model in a neutral studio styling a white colorful graffiti piano-key pullover hoodie together with black Lion Heart joggers and white sneakers.',
    productHandle: 'hoodie-colorful-graffiti-piano-key-graphic-pullover',
    productTitle: 'Sanelow Label Hoodie — Colorful Graffiti Graphic Pullover',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/3859951365059307699_4096_dcf225cd-217b-4e0b-b039-9f772cf83b3f.jpg?v=1792094181',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'hoodie-colorful-graffiti-piano-key-graphic-pullover',
        title: 'Sanelow Label Hoodie — Colorful Graffiti Graphic Pullover',
        colourway: 'White',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/3859951365059307699_4096_dcf225cd-217b-4e0b-b039-9f772cf83b3f.jpg?v=1792094181',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/3859951365059307699_4096_dcf225cd-217b-4e0b-b039-9f772cf83b3f.jpg?v=1792094181',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-lion-heart-joggers-patriotic-lion-graphic-sweatpants',
        title: 'Embroidered Lion Heart Joggers — Patriotic Lion Graphic Sweatpants',
        colourway: 'Black',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/3531606878280635257_2048.jpg?v=1791842236',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/3531606878280635257_2048.jpg?v=1791842236',
        ],
      },
    ],
    limitations:
      'Minor outer paint-splatter droplet edge simplification at full-body scale.',
  },
  {
    id: 'look-02',
    lookNumber: 2,
    title: 'Look 02',
    category: 'hoodies-fleece',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_02_rev_1796816303767.jpg',
    derivativeFilename: 'gallery_look_02_rev_1796816303767_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 22184,
    altText:
      'Full-length studio portrait of a model styling a white colorful piano-splash pullover hoodie with a red sleeve mark together with Pepper embroidered rose joggers and cream sneakers.',
    productHandle:
      'music-keyboard-hoodie-colorful-piano-splash-graphic-hooded-sweatshirt',
    productTitle:
      'Sanelow Label Hoodie — Colorful Piano Splash Graphic Hooded Sweatshirt',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/8662159910403454193_4096.jpg?v=1792095555',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle:
          'music-keyboard-hoodie-colorful-piano-splash-graphic-hooded-sweatshirt',
        title:
          'Sanelow Label Hoodie — Colorful Piano Splash Graphic Hooded Sweatshirt',
        colourway: 'White',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/8662159910403454193_4096.jpg?v=1792095555',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/8662159910403454193_4096.jpg?v=1792095555',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-rose-joggers-garment-dyed-fleece-sweatpants',
        title:
          'Me and Music Digital Embroidered Rose Joggers — Garment-Dyed Fleece Sweatpants',
        colourway: 'Pepper',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16531997627372028341_2048.jpg?v=1792101690',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16531997627372028341_2048.jpg?v=1792101690',
        ],
      },
    ],
    limitations:
      'Fine red cuff-keyboard linework and small jogger thigh-emblem details soften slightly at full-length framing.',
  },
  {
    id: 'look-03',
    lookNumber: 3,
    title: 'Look 03',
    category: 'hoodies-fleece',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_03_rev_1796835629795.jpg',
    derivativeFilename: 'gallery_look_03_rev_1796835629795_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 47548,
    altText:
      'Full-length architectural portrait of a model styling a black full-zip hoodie with a red-boxed vinyl emblem together with Athletic Heather Lion Heart joggers and off-white sneakers.',
    productHandle: 'me-and-music-digital-full-zip-hooded-sweatshirt',
    productTitle: 'Me and Music Digital Full-Zip Hooded Sweatshirt',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/14029878706354447602_2048.jpg?v=1792091037',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'me-and-music-digital-full-zip-hooded-sweatshirt',
        title: 'Me and Music Digital Full-Zip Hooded Sweatshirt',
        colourway: 'Black',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/14029878706354447602_2048.jpg?v=1792091037',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/14029878706354447602_2048.jpg?v=1792091037',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-lion-heart-joggers-patriotic-lion-graphic-sweatpants',
        title: 'Embroidered Lion Heart Joggers — Patriotic Lion Graphic Sweatpants',
        colourway: 'Athletic Heather',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/9973377733182755424_2048.jpg?v=1791842227',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/9973377733182755424_2048.jpg?v=1791842227',
        ],
      },
    ],
    limitations:
      'Hood drawstrings rest along the upper red graphic edge; small thigh splash speckles simplify at full-body scale.',
  },
  {
    id: 'look-04',
    lookNumber: 4,
    title: 'Look 04',
    category: 'hoodies-fleece',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_04_rev_1796834404335.jpg',
    derivativeFilename: 'gallery_look_04_rev_1796834404335_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 23168,
    altText:
      'Full-length studio portrait of a model styling a white Me & Music Digital pullover hoodie with left-cuff mark together with J. Navy Lion Heart joggers and white sneakers.',
    productHandle: 'hoodie-me-music-digital-logo-pullover',
    productTitle: 'Me & Music Digital Logo Pullover Hoodie',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/15954383703267069431_4096.jpg?v=1792097459',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'hoodie-me-music-digital-logo-pullover',
        title: 'Me & Music Digital Logo Pullover Hoodie',
        colourway: 'White',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/15954383703267069431_4096.jpg?v=1792097459',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/15954383703267069431_4096.jpg?v=1792097459',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-lion-heart-joggers-patriotic-lion-graphic-sweatpants',
        title: 'Embroidered Lion Heart Joggers — Patriotic Lion Graphic Sweatpants',
        colourway: 'J. Navy',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/6318778464040000047_2048.jpg?v=1791842231',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/6318778464040000047_2048.jpg?v=1791842231',
        ],
      },
    ],
    limitations:
      'Micro-scale lettering inside the lower-left sleeve cuff emblem softens at full-length distance.',
  },
  {
    id: 'look-05',
    lookNumber: 5,
    title: 'Look 05',
    category: 'hoodies-fleece',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_05_rev_1796835630637.jpg',
    derivativeFilename: 'gallery_look_05_rev_1796835630637_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 25616,
    altText:
      'Full-length portrait beside a concrete wall of a model styling a black Retro Sunset Hands zip hoodie together with Pepper embroidered rose joggers and cream sneakers.',
    productHandle: 'zip-hoodie-retro-sunset-hands-graphic',
    productTitle: 'House Friends Records Zip Hoodie • Retro Sunset Hands Graphic',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/14918310902893474581_2048.jpg?v=1792097545',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'zip-hoodie-retro-sunset-hands-graphic',
        title: 'House Friends Records Zip Hoodie • Retro Sunset Hands Graphic',
        colourway: 'Black',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/14918310902893474581_2048.jpg?v=1792097545',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/14918310902893474581_2048.jpg?v=1792097545',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-rose-joggers-garment-dyed-fleece-sweatpants',
        title:
          'Me and Music Digital Embroidered Rose Joggers — Garment-Dyed Fleece Sweatpants',
        colourway: 'Pepper',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16531997627372028341_2048.jpg?v=1792101690',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16531997627372028341_2048.jpg?v=1792101690',
        ],
      },
    ],
    limitations:
      'Fine arched typography around the small left-chest sunset badge softens at full-body framing.',
  },
  {
    id: 'look-06',
    lookNumber: 6,
    title: 'Look 06',
    category: 'hoodies-fleece',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_06_rev_1796835631370.jpg',
    derivativeFilename: 'gallery_look_06_rev_1796835631370_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 17732,
    altText:
      'Full-length studio portrait of a model styling a charcoal Nighthaze Groove Records hoodie together with Pepper clapping-hands fleece sweat shorts and white sneakers.',
    productHandle: 'nighthaze-groove-records-music-hoodie',
    productTitle: 'Nighthaze Groove Records Music Hoodie',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/10577562286598485661_2048.jpg?v=1791925666',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'nighthaze-groove-records-music-hoodie',
        title: 'Nighthaze Groove Records Music Hoodie',
        colourway: 'Charcoal',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/10577562286598485661_2048.jpg?v=1791925666',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/10577562286598485661_2048.jpg?v=1791925666',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'fleece-sweat-shorts-blue-clapping-hands-graphic',
        title: 'Fleece Sweat Shorts — Blue Clapping Hands Graphic',
        colourway: 'Pepper',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/4493960640817547080_2048.jpg?v=1791835369',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/4493960640817547080_2048.jpg?v=1791835369',
        ],
      },
    ],
    limitations:
      'Hoodie drawstrings drape vertically across edges of several chest letters, partially obscuring single-letter strokes.',
  },
  {
    id: 'look-07',
    lookNumber: 7,
    title: 'Look 07',
    category: 'hoodies-fleece',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_07_rev_1796834406559.jpg',
    derivativeFilename: 'gallery_look_07_rev_1796834406559_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 41086,
    altText:
      'Full-length portrait beside a concrete column of a model styling a black Nighthat Groove Records hoodie with yellow chest and cuff prints together with Espresso embroidered rose joggers.',
    productHandle: 'nighthat-groove-records-hoodie-retro-dj-logo-pullover',
    productTitle: 'Nighthat Groove Records Hoodie — Retro DJ Logo Pullover',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/14375650307698826237_2048.jpg?v=1791838605',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'nighthat-groove-records-hoodie-retro-dj-logo-pullover',
        title: 'Nighthat Groove Records Hoodie — Retro DJ Logo Pullover',
        colourway: 'Black',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/14375650307698826237_2048.jpg?v=1791838605',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/14375650307698826237_2048.jpg?v=1791838605',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-rose-joggers-garment-dyed-fleece-sweatpants',
        title:
          'Me and Music Digital Embroidered Rose Joggers — Garment-Dyed Fleece Sweatpants',
        colourway: 'Espresso',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/1647074858810806618_2048.jpg?v=1792101702',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/1647074858810806618_2048.jpg?v=1792101702',
        ],
      },
    ],
    limitations:
      'Small curved yellow cuff lettering from the v2 sleeve reference softens at full-body portrait distance.',
  },
  {
    id: 'look-08',
    lookNumber: 8,
    title: 'Look 08',
    category: 'hoodies-fleece',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_08_rev_1796835631232.jpg',
    derivativeFilename: 'gallery_look_08_rev_1796835631232_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 20256,
    altText:
      'Full-length studio portrait of a model styling a black Me & Music Digital record-player crewneck sweatshirt together with Blue Jean Steal Your Face fleece joggers and white sneakers.',
    productHandle: 'me-music-digital-record-player-crewneck-sweatshirt',
    productTitle: 'Me & Music Digital Record Player Crewneck Sweatshirt',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/14268447424495283523_2048.jpg?v=1792094569',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'me-music-digital-record-player-crewneck-sweatshirt',
        title: 'Me & Music Digital Record Player Crewneck Sweatshirt',
        colourway: 'Black',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/14268447424495283523_2048.jpg?v=1792094569',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/14268447424495283523_2048.jpg?v=1792094569',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle:
          'grateful-dead-steal-your-face-sweatpants-retro-skate-fleece-joggers',
        title:
          'Grateful Dead Steal Your Face Sweatpants — Retro Skate Fleece Joggers',
        colourway: 'Blue Jean',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/6266650507960943578_2048.jpg?v=1791834236',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/6266650507960943578_2048.jpg?v=1791834236',
        ],
      },
    ],
    limitations:
      'Tiny white lettering inside the gradient thigh square on the Blue Jean joggers softens into illegible micro-strokes at full-body scale.',
  },
  {
    id: 'look-09',
    lookNumber: 9,
    title: 'Look 09',
    category: 'hoodies-fleece',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_09_rev_1796816304752.jpg',
    derivativeFilename: 'gallery_look_09_rev_1796816304752_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 29654,
    altText:
      'Full-length architectural corridor portrait of a model styling a Sand Me & Music Digital crewneck sweatshirt with sleeve cuff badge together with Pepper Steal Your Face joggers and cream sneakers.',
    productHandle: 'me-music-digital-crewneck-sweatshirt',
    productTitle: 'Me & Music Digital Crewneck Sweatshirt',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/13952954455065188140_2048.jpg?v=1792095558',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'me-music-digital-crewneck-sweatshirt',
        title: 'Me & Music Digital Crewneck Sweatshirt',
        colourway: 'Sand',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/13952954455065188140_2048.jpg?v=1792095558',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/13952954455065188140_2048.jpg?v=1792095558',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle:
          'grateful-dead-steal-your-face-sweatpants-retro-skate-fleece-joggers',
        title:
          'Grateful Dead Steal Your Face Sweatpants — Retro Skate Fleece Joggers',
        colourway: 'Pepper',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/3661289106800197731_2048.jpg?v=1791834209',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/3661289106800197731_2048.jpg?v=1791834209',
        ],
      },
    ],
    limitations:
      'Micro-lettering on the lower-left cuff mark and inside the gradient thigh badge on the Pepper joggers softens at full-length scale.',
  },
  {
    id: 'look-10',
    lookNumber: 10,
    title: 'Look 10',
    category: 'hoodies-fleece',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_10_rev_1796836058657.jpg',
    derivativeFilename: 'gallery_look_10_rev_1796836058657_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 78948,
    altText:
      'Full-length portrait in a brick archway of a model styling a white vintage double-hands badge crewneck sweatshirt together with Espresso embroidered rose joggers and cream sneakers.',
    productHandle: 'crewneck-sweatshirt-vintage-double-hands-badge-design',
    productTitle:
      'House Friends Records Crewneck Sweatshirt — Vintage Double-Hands Badge Design',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/9516834509018304512_2048.jpg?v=1792095570',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'crewneck-sweatshirt-vintage-double-hands-badge-design',
        title:
          'House Friends Records Crewneck Sweatshirt — Vintage Double-Hands Badge Design',
        colourway: 'White',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/9516834509018304512_2048.jpg?v=1792095570',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/9516834509018304512_2048.jpg?v=1792095570',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-rose-joggers-garment-dyed-fleece-sweatpants',
        title:
          'Me and Music Digital Embroidered Rose Joggers — Garment-Dyed Fleece Sweatpants',
        colourway: 'Espresso',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/1647074858810806618_2048.jpg?v=1792101702',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/1647074858810806618_2048.jpg?v=1792101702',
        ],
      },
    ],
    limitations:
      'Ultra-fine vintage crosshatch lines on the gloved chest emblem and left cuff badge soften gently at full-body scale.',
  },
  {
    id: 'look-11',
    lookNumber: 11,
    title: 'Look 11',
    category: 'hoodies-fleece',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_11_rev_1796836058982.jpg',
    derivativeFilename: 'gallery_look_11_rev_1796836058982_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 21696,
    altText:
      'Full-length studio portrait of a model styling a white Target Mind optical-art crewneck sweatshirt together with Black Heather Lion Heart joggers and white sneakers.',
    productHandle:
      'target-mind-crewneck-sweatshirt-minimalist-optical-art-design',
    productTitle:
      'Target Mind Crewneck Sweatshirt — Minimalist Optical Art Design',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/17591454431043285732_2048.jpg?v=1791829764',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'target-mind-crewneck-sweatshirt-minimalist-optical-art-design',
        title: 'Target Mind Crewneck Sweatshirt — Minimalist Optical Art Design',
        colourway: 'White',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/17591454431043285732_2048.jpg?v=1791829764',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/17591454431043285732_2048.jpg?v=1791829764',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-lion-heart-joggers-patriotic-lion-graphic-sweatpants',
        title: 'Embroidered Lion Heart Joggers — Patriotic Lion Graphic Sweatpants',
        colourway: 'Black Heather',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/7290515577506704832_2048.jpg?v=1791842221',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/7290515577506704832_2048.jpg?v=1791842221',
        ],
      },
    ],
    limitations:
      'Innermost micro-halftone target dots compress mildly at full-length distance.',
  },
  {
    id: 'look-12',
    lookNumber: 12,
    title: 'Look 12',
    category: 'hoodies-fleece',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_12_rev_1796836060116.jpg',
    derivativeFilename: 'gallery_look_12_rev_1796836060116_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 29236,
    altText:
      'Full-length concrete rooftop portrait of a model styling a black half-zip floral-crest fleece pullover with wearer-right cuff emblem together with Blue Jean embroidered rose joggers and white sneakers.',
    productHandle: 'embroidered-floral-crest-pullover-half-zip-fleece',
    productTitle: 'Embroidered Floral Crest Pullover — Half-Zip Fleece',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/11340071636675105065_2048.jpg?v=1791836148',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'embroidered-floral-crest-pullover-half-zip-fleece',
        title: 'Embroidered Floral Crest Pullover — Half-Zip Fleece',
        colourway: 'Black',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/11340071636675105065_2048.jpg?v=1791836148',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/11340071636675105065_2048.jpg?v=1791836148',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-rose-joggers-garment-dyed-fleece-sweatpants',
        title:
          'Me and Music Digital Embroidered Rose Joggers — Garment-Dyed Fleece Sweatpants',
        colourway: 'Blue Jean',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/3037578482448975946_2048.jpg?v=1792101712',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/3037578482448975946_2048.jpg?v=1792101712',
        ],
      },
    ],
    limitations:
      'Small wearer-right sleeve cuff embroidery simplifies slightly at full-length framing.',
  },
  {
    id: 'look-13',
    lookNumber: 13,
    title: 'Look 13',
    category: 'outerwear',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_13_rev_1796836062268.jpg',
    derivativeFilename: 'gallery_look_13_rev_1796836062268_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 21084,
    altText:
      'Full-length studio portrait of a model styling a Jet Black and Arctic White varsity letterman jacket with high-five chest and cuff patches together with black Lion Heart joggers and black-and-white sneakers.',
    productHandle: 'letterman-jacket-colorful-high-five-patch-varsity-jacket',
    productTitle:
      'House Friends Records Letterman Jacket — Colorful High-Five Patch Varsity Jacket',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/17835989571654246625_2048.jpg?v=1792101558',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'letterman-jacket-colorful-high-five-patch-varsity-jacket',
        title:
          'House Friends Records Letterman Jacket — Colorful High-Five Patch Varsity Jacket',
        colourway: 'Jet Black/Arctic White',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/17835989571654246625_2048.jpg?v=1792101558',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/17835989571654246625_2048.jpg?v=1792101558',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-lion-heart-joggers-patriotic-lion-graphic-sweatpants',
        title: 'Embroidered Lion Heart Joggers — Patriotic Lion Graphic Sweatpants',
        colourway: 'Black',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/3531606878280635257_2048.jpg?v=1791842236',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/3531606878280635257_2048.jpg?v=1791842236',
        ],
      },
    ],
    limitations:
      'Small chenille patch edge textures simplify mildly at full-length portrait distance.',
  },
  {
    id: 'look-14',
    lookNumber: 14,
    title: 'Look 14',
    category: 'outerwear',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_14_rev_v2b_1796946704318.jpg',
    derivativeFilename: 'gallery_look_14_rev_v2b_1796946704318_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 48264,
    altText:
      'Full-length rear three-quarter portrait in a concrete corridor of a model styling a Medium Denim Wash jacket with cyan clapping-hands back graphic together with plain Pepper embroidered rose joggers and cream sneakers.',
    productHandle: 'denim-jacket-retro-clapping-hands-patch-back-graphic',
    productTitle: 'Denim Jacket — Retro Clapping Hands Patch Back Graphic',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/12827811091084177871_2048.jpg?v=1791830368',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'denim-jacket-retro-clapping-hands-patch-back-graphic',
        title: 'Denim Jacket — Retro Clapping Hands Patch Back Graphic',
        colourway: 'Medium Denim Wash',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/12827811091084177871_2048.jpg?v=1791830368',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/12827811091084177871_2048.jpg?v=1791830368',
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/6505050964568853602_2048.jpg?v=1791830365',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-rose-joggers-garment-dyed-fleece-sweatpants',
        title:
          'Me and Music Digital Embroidered Rose Joggers — Garment-Dyed Fleece Sweatpants',
        colourway: 'Pepper',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/5581488547932783118_2048.jpg?v=1792101736',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16531997627372028341_2048.jpg?v=1792101690',
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/5581488547932783118_2048.jpg?v=1792101736',
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/409363421297461606_2048.jpg?v=1792101725',
        ],
      },
    ],
    limitations:
      'Bottoms switched from Pepper sweat shorts (no Shopify rear-view reference) to Pepper embroidered rose joggers verified with rear model and flat-lay references showing no rear pockets or back prints. Rear three-quarter pose leaves front chest pockets/buttons and front jogger drawstring/thigh emblem out of view.',
  },
  {
    id: 'look-15',
    lookNumber: 15,
    title: 'Look 15',
    category: 'outerwear',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_15_rev_v2a_1796946705593.jpg',
    derivativeFilename: 'gallery_look_15_rev_v2a_1796946705593_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 25992,
    altText:
      'Full-length studio portrait of a model styling a Gold anorak jacket with wearer-left white chest emblem, left cuff patch, and wearer-right hem cinch cord together with Pepper embroidered rose joggers and cream sneakers.',
    productHandle: 'orange-anorak-jacket-with-white-floral-emblem',
    productTitle: 'Orange Anorak Jacket with White Floral Emblem',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/10534735481212688560_2048.jpg?v=1791830787',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'orange-anorak-jacket-with-white-floral-emblem',
        title: 'Orange Anorak Jacket with White Floral Emblem',
        colourway: 'Gold',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/10534735481212688560_2048.jpg?v=1791830787',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/10534735481212688560_2048.jpg?v=1791830787',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-rose-joggers-garment-dyed-fleece-sweatpants',
        title:
          'Me and Music Digital Embroidered Rose Joggers — Garment-Dyed Fleece Sweatpants',
        colourway: 'Pepper',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16531997627372028341_2048.jpg?v=1792101690',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16531997627372028341_2048.jpg?v=1792101690',
        ],
      },
    ],
    limitations:
      'Wearer-right bottom-hem cinch cord loop sits close against dark Pepper jogger fabric and cuff shadow, making the tiny toggle hardware subtle.',
  },
  {
    id: 'look-16',
    lookNumber: 16,
    title: 'Look 16',
    category: 'outerwear',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_16_rev_1796816305309.jpg',
    derivativeFilename: 'gallery_look_16_rev_1796816305309_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 28474,
    altText:
      'Full-length architectural portrait of a model styling a black embroidered floral duck-cloth hooded work jacket together with Athletic Heather Lion Heart joggers and white sneakers.',
    productHandle: 'embroidered-floral-duck-cloth-hooded-work-jacket',
    productTitle: 'Embroidered Floral Duck Cloth Hooded Work Jacket',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/6167767392731287894_2048.jpg?v=1791835105',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'embroidered-floral-duck-cloth-hooded-work-jacket',
        title: 'Embroidered Floral Duck Cloth Hooded Work Jacket',
        colourway: 'Black',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/6167767392731287894_2048.jpg?v=1791835105',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/6167767392731287894_2048.jpg?v=1791835105',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-lion-heart-joggers-patriotic-lion-graphic-sweatpants',
        title: 'Embroidered Lion Heart Joggers — Patriotic Lion Graphic Sweatpants',
        colourway: 'Athletic Heather',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/9973377733182755424_2048.jpg?v=1791842227',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/9973377733182755424_2048.jpg?v=1791842227',
        ],
      },
    ],
    limitations:
      'Small embroidered floral work-jacket chest patch simplifies slightly relative to close-up product photography.',
  },
  {
    id: 'look-17',
    lookNumber: 17,
    title: 'Look 17',
    category: 'outerwear',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_17_rev_1796836435345.jpg',
    derivativeFilename: 'gallery_look_17_rev_1796836435345_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 27092,
    altText:
      'Full-length portrait in a stone gallery space of a model styling a Duck Brown washed duck-cloth vest layered over a white colorful-handprint quarter-zip pullover together with black Lion Heart joggers and white sneakers.',
    productHandle:
      'washed-duck-cloth-vest-embroidered-white-floral-moon-chest-patch',
    productTitle:
      'Washed Duck Cloth Vest - Embroidered White Floral Moon Chest Patch',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/5470928005055725898_2048.jpg?v=1791842160',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle:
          'washed-duck-cloth-vest-embroidered-white-floral-moon-chest-patch',
        title:
          'Washed Duck Cloth Vest - Embroidered White Floral Moon Chest Patch',
        colourway: 'Duck Brown',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/5470928005055725898_2048.jpg?v=1791842160',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/5470928005055725898_2048.jpg?v=1791842160',
        ],
      },
      {
        role: 'base-layer',
        roleLabel: 'Base layer',
        handle: 'colorful-handprint-quarter-zip-pullover',
        title: 'Colorful Handprint Quarter-Zip Pullover',
        colourway: 'White',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16269798571994090602_2048.jpg?v=1791922796',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16269798571994090602_2048.jpg?v=1791922796',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-lion-heart-joggers-patriotic-lion-graphic-sweatpants',
        title: 'Embroidered Lion Heart Joggers — Patriotic Lion Graphic Sweatpants',
        colourway: 'Black',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/3531606878280635257_2048.jpg?v=1791842236',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/3531606878280635257_2048.jpg?v=1791842236',
        ],
      },
    ],
    limitations:
      'Zipped vest covers the white quarter-zip base layer chest print, and micro-scale curved lettering on the vest chest patch softens at full-body portrait distance.',
  },
  {
    id: 'look-19',
    lookNumber: 19,
    title: 'Look 19',
    category: 'graphic-tees',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_19_rev_1796834407303.jpg',
    derivativeFilename: 'gallery_look_19_rev_1796834407303_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 34988,
    altText:
      'Full-length loft studio portrait of a model styling a white retro piano pop-art long-sleeve tee together with Blue Jean embroidered rose joggers and white sneakers.',
    productHandle: 'keyboard-cat-graphic-long-sleeve-tee-retro-piano-pop-art',
    productTitle: 'Sanelow Label Graphic Long Sleeve Tee — Retro Piano Pop Art',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/2145285163102879082_2048.jpg?v=1792094755',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'keyboard-cat-graphic-long-sleeve-tee-retro-piano-pop-art',
        title: 'Sanelow Label Graphic Long Sleeve Tee — Retro Piano Pop Art',
        colourway: 'White',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/2145285163102879082_2048.jpg?v=1792094755',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/2145285163102879082_2048.jpg?v=1792094755',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-rose-joggers-garment-dyed-fleece-sweatpants',
        title:
          'Me and Music Digital Embroidered Rose Joggers — Garment-Dyed Fleece Sweatpants',
        colourway: 'Blue Jean',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/3037578482448975946_2048.jpg?v=1792101712',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/3037578482448975946_2048.jpg?v=1792101712',
        ],
      },
    ],
    limitations:
      'Small splash-line details on the chest illustration soften mildly at full-length scale.',
  },
  {
    id: 'look-20',
    lookNumber: 20,
    title: 'Look 20',
    category: 'graphic-tees',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_20_rev_1796836435730.jpg',
    derivativeFilename: 'gallery_look_20_rev_1796836435730_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 18740,
    altText:
      'Full-length studio portrait of a model styling a white Retro Accordion Music long-sleeve tee together with J. Navy Lion Heart joggers and cream sneakers.',
    productHandle: 'retro-accordion-music-long-sleeve-tee',
    productTitle: 'Sanelow Label Retro Accordion Music Long Sleeve Tee',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/12765539321986556589_2048.jpg?v=1792095480',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'retro-accordion-music-long-sleeve-tee',
        title: 'Sanelow Label Retro Accordion Music Long Sleeve Tee',
        colourway: 'White',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/12765539321986556589_2048.jpg?v=1792095480',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/12765539321986556589_2048.jpg?v=1792095480',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-lion-heart-joggers-patriotic-lion-graphic-sweatpants',
        title: 'Embroidered Lion Heart Joggers — Patriotic Lion Graphic Sweatpants',
        colourway: 'J. Navy',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/6318778464040000047_2048.jpg?v=1791842231',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/6318778464040000047_2048.jpg?v=1791842231',
        ],
      },
    ],
    limitations:
      'Top updated from superseded colorful-retro-keyboard-graphic-long-sleeve-tee (White) to retro-accordion-music-long-sleeve-tee (White); fine vinyl groove highlights soften slightly at full-length scale.',
  },
  {
    id: 'look-21',
    lookNumber: 21,
    title: 'Look 21',
    category: 'graphic-tees',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_21_rev_1796836436150.jpg',
    derivativeFilename: 'gallery_look_21_rev_1796836436150_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 34438,
    altText:
      'Full-length concrete studio portrait of a model styling a white Me & Music Digital vinyl-record long-sleeve tee tucked into Pepper embroidered rose joggers with black-and-white sneakers.',
    productHandle: 'me-music-digital-vinyl-record-long-sleeve-t-shirt',
    productTitle: 'Me & Music Digital Vinyl Record Long Sleeve T-Shirt',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/7227452569057073536_2048.jpg?v=1792101410',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'me-music-digital-vinyl-record-long-sleeve-t-shirt',
        title: 'Me & Music Digital Vinyl Record Long Sleeve T-Shirt',
        colourway: 'White',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/7227452569057073536_2048.jpg?v=1792101410',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/7227452569057073536_2048.jpg?v=1792101410',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-rose-joggers-garment-dyed-fleece-sweatpants',
        title:
          'Me and Music Digital Embroidered Rose Joggers — Garment-Dyed Fleece Sweatpants',
        colourway: 'Pepper',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16531997627372028341_2048.jpg?v=1792101690',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16531997627372028341_2048.jpg?v=1792101690',
        ],
      },
    ],
    limitations:
      'White long-sleeve tee hem is tucked into the jogger waistband for styling.',
  },
  {
    id: 'look-22',
    lookNumber: 22,
    title: 'Look 22',
    category: 'bottoms',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_22_rev_1796834408577.jpg',
    derivativeFilename: 'gallery_look_22_rev_1796834408577_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 16666,
    altText:
      'Full-length studio portrait of a model styling a white colorful-handprint quarter-zip pullover together with Pepper embroidered rose joggers and cream sneakers.',
    productHandle: 'embroidered-rose-joggers-garment-dyed-fleece-sweatpants',
    productTitle:
      'Me and Music Digital Embroidered Rose Joggers — Garment-Dyed Fleece Sweatpants',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16531997627372028341_2048.jpg?v=1792101690',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'colorful-handprint-quarter-zip-pullover',
        title: 'Colorful Handprint Quarter-Zip Pullover',
        colourway: 'White',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16269798571994090602_2048.jpg?v=1791922796',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16269798571994090602_2048.jpg?v=1791922796',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-rose-joggers-garment-dyed-fleece-sweatpants',
        title:
          'Me and Music Digital Embroidered Rose Joggers — Garment-Dyed Fleece Sweatpants',
        colourway: 'Pepper',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16531997627372028341_2048.jpg?v=1792101690',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16531997627372028341_2048.jpg?v=1792101690',
        ],
      },
    ],
    limitations:
      'Small chest and thigh emblem details simplify gently at full-length studio distance.',
  },
  {
    id: 'look-23',
    lookNumber: 23,
    title: 'Look 23',
    category: 'bottoms',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_23_rev_1796816305197.jpg',
    derivativeFilename: 'gallery_look_23_rev_1796816305197_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 25388,
    altText:
      'Full-length studio portrait of a model styling a black Relaxed Hoodie with chest and cuff hand graphics together with White embroidered cozy fleece joggers and white-and-black sneakers.',
    productHandle: 'embroidered-chill-skull-sweatpants-cozy-fleece-joggers',
    productTitle: 'Embroidered Chill Skull Sweatpants — Cozy Fleece Joggers',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/12911018402353551419_2048.jpg?v=1791830389',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'relaxed-hoodie',
        title: 'Relaxed Hoodie',
        colourway: 'Black',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16390429602085028108_2048.jpg?v=1791832216',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/16390429602085028108_2048.jpg?v=1791832216',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'embroidered-chill-skull-sweatpants-cozy-fleece-joggers',
        title: 'Embroidered Chill Skull Sweatpants — Cozy Fleece Joggers',
        colourway: 'White',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/12911018402353551419_2048.jpg?v=1791830389',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/12911018402353551419_2048.jpg?v=1791830389',
        ],
      },
    ],
    limitations:
      'Circular trouser-badge micro-lettering on the White joggers is unclear at full-length scale and flagged; not usable as a lettering reference.',
  },
  {
    id: 'look-24',
    lookNumber: 24,
    title: 'Look 24',
    category: 'bottoms',
    compositionType: 'model',
    aspectRatio: 'portrait',
    originalFilename: 'gallery_look_24_rev_v2b_1796946708149.jpg',
    derivativeFilename: 'gallery_look_24_rev_v2b_1796946708149_grid.webp',
    width: 600,
    height: 894,
    originalWidth: 848,
    originalHeight: 1264,
    derivativeBytes: 24636,
    altText:
      'Full-length studio portrait of a model styling a black retro keyboard graphic long-sleeve tee together with Ivory fleece sweat shorts featuring the cyan clapping-hands print on the wearer-right lower hem and cream sneakers.',
    productHandle: 'fleece-sweat-shorts-blue-clapping-hands-graphic',
    productTitle: 'Fleece Sweat Shorts — Blue Clapping Hands Graphic',
    referenceUrl:
      'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/7356861100262077252_2048.jpg?v=1791835361',
    garments: [
      {
        role: 'top',
        roleLabel: 'Top',
        handle: 'colorful-retro-keyboard-graphic-long-sleeve-tee',
        title: 'Sanelow Label Colorful Retro Graphic Long Sleeve Tee',
        colourway: 'Black',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/15366786622928803927_2048.jpg?v=1792095519',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/15366786622928803927_2048.jpg?v=1792095519',
        ],
      },
      {
        role: 'bottom',
        roleLabel: 'Bottom',
        handle: 'fleece-sweat-shorts-blue-clapping-hands-graphic',
        title: 'Fleece Sweat Shorts — Blue Clapping Hands Graphic',
        colourway: 'Ivory',
        referenceUrl:
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/7356861100262077252_2048.jpg?v=1791835361',
        referenceUrls: [
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/7356861100262077252_2048.jpg?v=1791835361',
          'https://cdn.shopify.com/s/files/1/0794/6108/9448/files/12700826837308494332_2048.jpg?v=1791835393',
        ],
      },
    ],
    limitations:
      'Micro-scale outer paint-splatter speckles around the wearer-right shorts graphic soften slightly at full-length portrait distance.',
  },
];

export interface GalleryReviewManifestEntry {
  lookNumber: number;
  id: string;
  compositionType: GalleryCompositionType;
  originalFilename: string;
  derivativeFilename: string;
  width: number;
  height: number;
  derivativeBytes: number;
  productHandle: string;
  productTitle: string;
  referenceUrl: string;
  garments: GalleryGarmentReference[];
  limitations: string;
}

export const GALLERY_REVIEW_MANIFEST = {
  totalActiveEntries: GALLERY_ITEMS.length,
  totalDerivativeBytes: GALLERY_ITEMS.reduce((sum, item) => sum + item.derivativeBytes, 0),
  verificationScopeNote:
    'Contact-sheet review checked overall full-length composition and styling direction only and does not constitute exact artwork verification. Refer to individual product photos for garment details.',
  excludedLooks: GALLERY_EXCLUDED_LOOKS,
  entries: GALLERY_ITEMS.map(
    (item): GalleryReviewManifestEntry => ({
      lookNumber: item.lookNumber,
      id: item.id,
      compositionType: item.compositionType,
      originalFilename: item.originalFilename,
      derivativeFilename: item.derivativeFilename,
      width: item.width,
      height: item.height,
      derivativeBytes: item.derivativeBytes,
      productHandle: item.productHandle,
      productTitle: item.productTitle,
      referenceUrl: item.referenceUrl,
      garments: item.garments,
      limitations: item.limitations,
    })
  ),
};
