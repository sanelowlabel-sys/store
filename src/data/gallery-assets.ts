import { GALLERY_ITEMS, type GalleryItem } from './gallery-data';

import look01Grid from '../assets/images/gallery_look_01_rev_1796835628827_grid.webp';
import look02Grid from '../assets/images/gallery_look_02_rev_1796816303767_grid.webp';
import look03Grid from '../assets/images/gallery_look_03_rev_1796835629795_grid.webp';
import look04Grid from '../assets/images/gallery_look_04_rev_1796834404335_grid.webp';
import look05Grid from '../assets/images/gallery_look_05_rev_1796835630637_grid.webp';
import look06Grid from '../assets/images/gallery_look_06_rev_1796835631370_grid.webp';
import look07Grid from '../assets/images/gallery_look_07_rev_1796834406559_grid.webp';
import look08Grid from '../assets/images/gallery_look_08_rev_1796835631232_grid.webp';
import look09Grid from '../assets/images/gallery_look_09_rev_1796816304752_grid.webp';
import look10Grid from '../assets/images/gallery_look_10_rev_1796836058657_grid.webp';
import look11Grid from '../assets/images/gallery_look_11_rev_1796836058982_grid.webp';
import look12Grid from '../assets/images/gallery_look_12_rev_1796836060116_grid.webp';
import look13Grid from '../assets/images/gallery_look_13_rev_1796836062268_grid.webp';
import look14Grid from '../assets/images/gallery_look_14_rev_v2b_1796946704318_grid.webp';
import look15Grid from '../assets/images/gallery_look_15_rev_v2a_1796946705593_grid.webp';
import look16Grid from '../assets/images/gallery_look_16_rev_1796816305309_grid.webp';
import look17Grid from '../assets/images/gallery_look_17_rev_1796836435345_grid.webp';
import look19Grid from '../assets/images/gallery_look_19_rev_1796834407303_grid.webp';
import look20Grid from '../assets/images/gallery_look_20_rev_1796836435730_grid.webp';
import look21Grid from '../assets/images/gallery_look_21_rev_1796836436150_grid.webp';
import look22Grid from '../assets/images/gallery_look_22_rev_1796834408577_grid.webp';
import look23Grid from '../assets/images/gallery_look_23_rev_1796816305197_grid.webp';
import look24Grid from '../assets/images/gallery_look_24_rev_v2b_1796946708149_grid.webp';

export const GALLERY_ASSET_URLS: Record<string, string> = {
  'gallery_look_01_rev_1796835628827_grid.webp': look01Grid,
  'gallery_look_02_rev_1796816303767_grid.webp': look02Grid,
  'gallery_look_03_rev_1796835629795_grid.webp': look03Grid,
  'gallery_look_04_rev_1796834404335_grid.webp': look04Grid,
  'gallery_look_05_rev_1796835630637_grid.webp': look05Grid,
  'gallery_look_06_rev_1796835631370_grid.webp': look06Grid,
  'gallery_look_07_rev_1796834406559_grid.webp': look07Grid,
  'gallery_look_08_rev_1796835631232_grid.webp': look08Grid,
  'gallery_look_09_rev_1796816304752_grid.webp': look09Grid,
  'gallery_look_10_rev_1796836058657_grid.webp': look10Grid,
  'gallery_look_11_rev_1796836058982_grid.webp': look11Grid,
  'gallery_look_12_rev_1796836060116_grid.webp': look12Grid,
  'gallery_look_13_rev_1796836062268_grid.webp': look13Grid,
  'gallery_look_14_rev_v2b_1796946704318_grid.webp': look14Grid,
  'gallery_look_15_rev_v2a_1796946705593_grid.webp': look15Grid,
  'gallery_look_16_rev_1796816305309_grid.webp': look16Grid,
  'gallery_look_17_rev_1796836435345_grid.webp': look17Grid,
  'gallery_look_19_rev_1796834407303_grid.webp': look19Grid,
  'gallery_look_20_rev_1796836435730_grid.webp': look20Grid,
  'gallery_look_21_rev_1796836436150_grid.webp': look21Grid,
  'gallery_look_22_rev_1796834408577_grid.webp': look22Grid,
  'gallery_look_23_rev_1796816305197_grid.webp': look23Grid,
  'gallery_look_24_rev_v2b_1796946708149_grid.webp': look24Grid,
};

export function getGalleryAssetUrl(
  itemOrFilename: Pick<GalleryItem, 'derivativeFilename'> | string,
  assetMap: Record<string, string> = GALLERY_ASSET_URLS
): string {
  const filename =
    typeof itemOrFilename === 'string'
      ? itemOrFilename
      : itemOrFilename.derivativeFilename;
  const resolved = Object.prototype.hasOwnProperty.call(assetMap, filename)
    ? assetMap[filename]
    : undefined;
  if (!resolved) {
    throw new Error(`Missing Gallery asset mapping for "${filename}"`);
  }
  return resolved;
}

export function getMissingGalleryAssets(
  assetMap: Record<string, string> = GALLERY_ASSET_URLS
): string[] {
  return GALLERY_ITEMS.map((item) => item.derivativeFilename).filter(
    (name) => !Object.prototype.hasOwnProperty.call(assetMap, name) || !assetMap[name]
  );
}
