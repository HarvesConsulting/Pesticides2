
import { CropData, CropType } from '../types';
import { 
  tomatoHerbicides, tomatoFungicides, tomatoInsecticides,
  pepperHerbicides, pepperFungicides, pepperInsecticides,
  cabbageHerbicides, cabbageFungicides, cabbageInsecticides,
  onionHerbicides, onionFungicides, onionInsecticides
} from './cropDataPart1';
import {
  carrotHerbicides, carrotFungicides, carrotInsecticides,
  pumpkinHerbicides, pumpkinFungicides, pumpkinInsecticides,
  eggplantHerbicides, eggplantFungicides, eggplantInsecticides
} from './cropDataPart2';
import {
  beetHerbicides, beetFungicides, beetInsecticides,
  celeryHerbicides, celeryFungicides, celeryInsecticides,
  leekHerbicides, leekFungicides, leekInsecticides,
  daikonHerbicides, daikonFungicides, daikonInsecticides,
  garlicHerbicides, garlicFungicides, garlicInsecticides,
  watermelonHerbicides, watermelonFungicides, watermelonInsecticides,
  melonHerbicides, melonFungicides, melonInsecticides,
  potatoHerbicides, potatoFungicides, potatoInsecticides,
  lettuceHerbicides, lettuceFungicides, lettuceInsecticides,
  cornHerbicides, cornFungicides, cornInsecticides
} from './cropDataPart3';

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
  [CropType.Watermelon]: { herbicides: watermelonHerbicides, fungicides: watermelonFungicides, insecticides: watermelonInsecticides },
  [CropType.Melon]: { herbicides: melonHerbicides, fungicides: melonFungicides, insecticides: melonInsecticides },
  [CropType.Potato]: { herbicides: potatoHerbicides, fungicides: potatoFungicides, insecticides: potatoInsecticides },
  [CropType.IcebergLettuce]: { herbicides: lettuceHerbicides, fungicides: lettuceFungicides, insecticides: lettuceInsecticides },
  [CropType.Corn]: { herbicides: cornHerbicides, fungicides: cornFungicides, insecticides: cornInsecticides },
};
