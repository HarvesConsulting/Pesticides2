
import React, { useRef } from 'react';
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
import { WatermelonIcon } from './icons/WatermelonIcon';
import { MelonIcon } from './icons/MelonIcon';
import { PotatoIcon } from './icons/PotatoIcon';
import { LettuceIcon } from './icons/LettuceIcon';
import { CornIcon } from './icons/CornIcon';

interface CropSelectorProps {
  selectedCrop: CropType | null;
  onSelectCrop: (crop: CropType) => void;
  onShowAllProducts: () => void;
  onImportFromFile: (file: File) => void;
  onOpenTemplates?: () => void;
  templatesCount?: number;
}

const CropSelector: React.FC<CropSelectorProps> = ({ selectedCrop, onSelectCrop, onShowAllProducts, onImportFromFile, onOpenTemplates, templatesCount = 0 }) => {
  const { t, language } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    { type: CropType.Potato, label: t(CropType.Potato), icon: <PotatoIcon />, disabled: false },
    { type: CropType.Corn, label: t(CropType.Corn), icon: <CornIcon />, disabled: false },
    { type: CropType.Watermelon, label: t(CropType.Watermelon), icon: <WatermelonIcon />, disabled: true },
    { type: CropType.Melon, label: t(CropType.Melon), icon: <MelonIcon />, disabled: true },
    { type: CropType.IcebergLettuce, label: t(CropType.IcebergLettuce), icon: <LettuceIcon />, disabled: true },
    { type: CropType.Leek, label: t(CropType.Leek), icon: <LeekIcon />, disabled: true },
    { type: CropType.Daikon, label: t(CropType.Daikon), icon: <DaikonIcon />, disabled: true },
    { type: CropType.Garlic, label: t(CropType.Garlic), icon: <GarlicIcon />, disabled: true },
  ];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onImportFromFile(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="agro-landscape-compact-section animate-fade-in">
        <h2 className="agro-landscape-compact-title text-xl md:text-2xl font-bold text-gray-800 mb-6 text-center">{t('cropSelectorTitle')}</h2>
        <div
            data-tour="builder-crop-grid"
            className="agro-landscape-grid-4 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 sm:gap-4"
        >
        {options.map((option) => (
            <button
            key={option.type}
            onClick={() => onSelectCrop(option.type)}
            disabled={option.disabled}
            className={`agro-landscape-compact-card relative p-3 sm:p-4 rounded-xl shadow-sm border-2 transition-all duration-200 ease-in-out transform flex flex-col items-center justify-center text-center h-28 sm:h-32
                ${selectedCrop === option.type
                ? 'bg-green-50 border-green-500 scale-105 ring-2 ring-green-200'
                : 'bg-white border-gray-100 hover:border-green-300 hover:bg-gray-50'
                }
                ${option.disabled
                ? 'opacity-50 cursor-not-allowed bg-gray-50'
                : 'hover:-translate-y-1 hover:shadow-md'
                }`}
            >
            {option.disabled && <span className="absolute top-2 right-2 text-[10px] bg-gray-400 text-white px-2 py-0.5 rounded-full font-bold">{t('soon')}</span>}
            <div className="w-10 h-10 sm:w-12 sm:h-12 mb-2 sm:mb-3 transition-transform duration-300 group-hover:scale-110">{option.icon}</div>
            <span className={`text-sm font-bold leading-tight ${selectedCrop === option.type ? 'text-green-700' : 'text-gray-700'}`}>{option.label}</span>
            </button>
        ))}
        </div>
        
        <div className="agro-landscape-row mt-8 sm:mt-10 flex flex-col sm:flex-row flex-wrap justify-center items-center gap-3 sm:gap-4">
            {language === 'uk' && (
                <button
                    onClick={onShowAllProducts}
                    className="inline-flex items-center gap-2 px-6 py-2.5 bg-white text-gray-700 font-semibold rounded-full hover:bg-gray-50 hover:text-green-600 transition-all border border-gray-300 shadow-sm hover:shadow-md text-sm"
                >
                    <ListIcon className="h-5 w-5 text-blue-500" />
                    <span>{t('productList')}</span>
                </button>
            )}

            <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                accept=".json" 
                className="hidden" 
            />
            <button
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-indigo-50 text-indigo-700 font-bold rounded-full hover:bg-indigo-100 transition-all border-2 border-indigo-200 shadow-sm hover:shadow-md text-sm"
            >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                <span>{t('importFromFile')}</span>
            </button>

            {onOpenTemplates && (
                <button
                    type="button"
                    onClick={onOpenTemplates}
                    className="inline-flex items-center gap-2 px-6 py-2.5 bg-violet-50 text-violet-700 font-bold rounded-full hover:bg-violet-100 transition-all border-2 border-violet-200 shadow-sm hover:shadow-md text-sm"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                    </svg>
                    <span>{t('loadFromTemplatesBtn', { count: templatesCount })}</span>
                </button>
            )}
        </div>
    </div>
  );
};

export default CropSelector;
