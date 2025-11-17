import { CropData, CropType } from '../types';
import { tomatoHerbicides, tomatoFungicides, tomatoInsecticides } from './tomatoData';
import { pepperHerbicides, pepperFungicides, pepperInsecticides } from './pepperData';
import { cabbageHerbicides, cabbageFungicides, cabbageInsecticides } from './cabbageData';
import { onionHerbicides, onionFungicides, onionInsecticides } from './onionData';
import { carrotHerbicides, carrotFungicides, carrotInsecticides } from './carrotData';
import { pumpkinHerbicides, pumpkinFungicides, pumpkinInsecticides } from './pumpkinData';
import { eggplantHerbicides, eggplantFungicides, eggplantInsecticides } from './eggplantData';
import { beetHerbicides, beetFungicides, beetInsecticides } from './beetData';
import { celeryHerbicides, celeryFungicides, celeryInsecticides } from './celeryData';
import { leekHerbicides, leekFungicides, leekInsecticides } from './leekData';
import { daikonHerbicides, daikonFungicides, daikonInsecticides } from './daikonData';
import { garlicHerbicides, garlicFungicides, garlicInsecticides } from './garlicData';

export const cropData: { [key in CropType]: CropData } = {
  [CropType.Tomato]: { herbicides: tomatoHerbicides, fungicides: tomatoFungicides, insecticides: tomatoInsecticides },
  [CropType.Pepper]: { herbicides: pepperHerbicides, fungicides: pepperFungicides, insecticides: pepperInsecticides },
  [CropType.Cabbage]: { herbicides: cabbageHerbicides, fungicides: cabbageFungicides, insecticides: cabbageInsecticides },
  [CropType.Onion]: { herbicides: onionHerbicides, fungicides: onionFungicides, insecticides: onionInsecticides },
  [CropType.Carrot]: { herbicides: carrotHerbicides, fungicides: carrotFungicides, insecticides: carrotInsecticides },
  [CropType.Pumpkin]: { herbicides: pumpkinHerbicides, fungicides: pumpkinFungicides, insecticides: pumpkinInsecticides },
  [CropType.Eggplant]: { herbicides: eggplantHerbicides, fungicides: eggplantFungicides, insecticides: eggplantInsecticides },
  [CropType.Beet]: { herbicides: beetHerbicides, fungicides: beetFungicides, insecticides: beetInsecticides },
  [CropType.Celery]: { herbicides: celeryHerbicides, fungicides: celeryFungicides, insecticides: celeryInsecticides },
  [CropType.Leek]: { herbicides: leekHerbicides, fungicides: leekFungicides, insecticides: leekInsecticides },
  [CropType.Daikon]: { herbicides: daikonHerbicides, fungicides: daikonFungicides, insecticides: daikonInsecticides },
  [CropType.Garlic]: { herbicides: garlicHerbicides, fungicides: garlicFungicides, insecticides: garlicInsecticides },
};
