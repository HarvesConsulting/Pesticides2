import React from 'react';
import { CropType } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { TomatoIcon } from './icons/TomatoIcon';
import { PepperIcon } from './icons/PepperIcon';
import { CabbageIcon } from './icons/CabbageIcon';
import { OnionIcon } from './icons/OnionIcon';
import { CarrotIcon } from './icons/CarrotIcon';
import { PumpkinIcon } from './icons/PumpkinIcon';
import { EggplantIcon } from './icons/EggplantIcon';
import { BeetIcon } from './icons/BeetIcon';
import { CeleryIcon } from './icons/CeleryIcon';
import { LeekIcon } from './icons/LeekIcon';
import { DaikonIcon } from './icons/DaikonIcon';
import { GarlicIcon } from './icons/GarlicIcon';
import { ListIcon } from './icons/ListIcon';

interface CropSelectorProps {
  selectedCrop: CropType | null;
  onSelectCrop: (crop: CropType) => void;
  onShowAllProducts: () => void;
}

const CropSelector: React.FC<CropSelectorProps> = ({ selectedCrop, onSelectCrop, onShowAllProducts }) => {
  const { t, language } = useTranslation();

  const options = [
    { type: CropType.Tomato, label: t(CropType.Tomato), icon: <TomatoIcon />, disabled: false },
    { type: CropType.Pepper, label: t(CropType.Pepper), icon: <PepperIcon />, disabled: false },
    { type: CropType.Cabbage, label: t(CropType.Cabbage), icon: <CabbageIcon />, disabled: false },
    { type: CropType.Onion, label: t(CropType.Onion), icon: <OnionIcon />, disabled: false },
    { type: CropType.Carrot, label: t(CropType.Carrot), icon: <CarrotIcon />, disabled: false },
    { type: CropType.Pumpkin, label: t(CropType.Pumpkin), icon: <PumpkinIcon />, disabled: false },
    { type: CropType.Eggplant, label: t(CropType.Eggplant), icon: <EggplantIcon />, disabled: false },
    { type: CropType.Beet, label: t(CropType.Beet), icon: <BeetIcon />, disabled: false },
    { type: CropType.Celery, label: t(CropType.Celery), icon: <CeleryIcon />, disabled: false },
    { type: CropType.Leek, label: t(CropType.Leek), icon: <LeekIcon />, disabled: true },
    { type: CropType.Daikon, label: t(CropType.Daikon), icon: <DaikonIcon />, disabled: true },
    { type: CropType.Garlic, label: t(CropType.Garlic), icon: <GarlicIcon />, disabled: true },
  ];

  return (
    <div className="animate-fade-in">
        <h2 className="text-lg md:text-xl font-bold text-gray-800 mb-4 text-center">{t('cropSelectorTitle')}</h2>
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
        {options.map((option) => (
            <button
            key={option.type}
            onClick={() => onSelectCrop(option.type)}
            disabled={option.disabled}
            className={`relative p-2 rounded-lg shadow-sm border transition-all duration-200 ease-in-out transform flex flex-col items-center justify-center text-center
                ${selectedCrop === option.type
                ? 'bg-green-600 text-white border-green-700 scale-105'
                : 'bg-white text-gray-700 border-gray-100 hover:border-green-300'
                }
                ${option.disabled
                ? 'opacity-50 cursor-not-allowed bg-gray-50'
                : 'hover:-translate-y-0.5 hover:shadow-md'
                }`}
            >
            {option.disabled && <span className="absolute top-0.5 right-0.5 text-[8px] bg-gray-400 text-white px-1 py-0 rounded-full">{t('soon')}</span>}
            <div className="w-8 h-8 mb-1">{option.icon}</div>
            <span className="text-xs font-medium leading-tight">{option.label}</span>
            </button>
        ))}
        </div>
        {language === 'uk' && (
            <div className="mt-4 text-center">
                <button
                    onClick={onShowAllProducts}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white text-gray-600 font-semibold rounded-md hover:bg-gray-50 transition-colors border border-gray-200 shadow-sm text-xs"
                >
                    <ListIcon className="h-4 w-4 text-blue-500" />
                    <span>{t('productList')}</span>
                </button>
            </div>
        )}
    </div>
  );
};

export default CropSelector;