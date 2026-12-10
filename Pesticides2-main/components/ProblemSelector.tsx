
import React, { useRef } from 'react';
import { ProblemType, CropType, CropData } from '../types';
import { cropData } from '../data/cropData';
import { useTranslation } from '../contexts/LanguageContext';
import { ListIcon } from './icons/ListIcon';

const WeedsIcon = () => <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2h10a2 2 0 002-2v-1a2 2 0 012-2h1.945M7.757 16.243l1.414 1.414a1 1 0 01-1.414 1.414l-1.414-1.414a1 1 0 011.414-1.414zM16.243 7.757l1.414 1.414a1 1 0 01-1.414 1.414l-1.414-1.414a1 1 0 011.414-1.414z" /><path strokeLinecap="round" strokeLinejoin="round" d="M12 18a6 6 0 100-12 6 6 0 000 12z" /></svg>;
const DiseasesIcon = () => <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9 9 0 009-9h-9V3A9 9 0 003 12h9v9z" /><path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 00-9-9" /></svg>;
const PestsIcon = () => <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M19 11V7a2 2 0 00-2-2H7a2 2 0 00-2 2v4m14 0a2 2 0 012 2v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4a2 2 0 012-2m14 0H5" /></svg>;
const IntegratedIcon = () => <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>;


interface ProblemSelectorProps {
  selectedCrop: CropType;
  onSelectProblem: (problem: ProblemType) => void;
  onShowCropProducts: () => void;
  onImportFromFile: (file: File) => void;
  onOpenTemplates?: () => void;
  cropTemplatesCount?: number;
  customCropData?: Record<CropType, CropData>;
}

const ProblemSelector: React.FC<ProblemSelectorProps> = ({ selectedCrop, onSelectProblem, onShowCropProducts, onImportFromFile, onOpenTemplates, cropTemplatesCount = 0, customCropData }) => {
    const { t, language } = useTranslation();
    const cropInfo = (customCropData || cropData)[selectedCrop];
    const fileInputRef = useRef<HTMLInputElement>(null);

    const options = [
        { type: ProblemType.Weeds, label: t('problemWeeds'), icon: <WeedsIcon />, disabled: cropInfo.herbicides.length === 0, color: 'yellow' },
        { type: ProblemType.Diseases, label: t('problemDiseases'), icon: <DiseasesIcon />, disabled: cropInfo.fungicides.length === 0, color: 'blue' },
        { type: ProblemType.Pests, label: t('problemPests'), icon: <PestsIcon />, disabled: cropInfo.insecticides.length === 0, color: 'red' },
        { type: ProblemType.Integrated, label: t('problemIntegrated'), icon: <IntegratedIcon />, disabled: false, color: 'green' },
    ];

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) onImportFromFile(file);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

  return (
    <div className="agro-landscape-compact-section flex flex-col items-center justify-center p-4 animate-fade-in">
        <h2 className="agro-landscape-compact-title text-xl md:text-2xl font-bold text-gray-800 mb-6 text-center">{t('problemSelectorTitle')}</h2>
        <div className="agro-landscape-grid-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 w-full max-w-5xl">
            {options.map(option => (
                <button
                    key={option.type}
                    data-tour={option.type === ProblemType.Integrated ? 'builder-problem-integrated' : undefined}
                    onClick={() => onSelectProblem(option.type)}
                    disabled={option.disabled}
                    className={`agro-landscape-compact-card relative p-5 sm:p-6 rounded-xl shadow-md border-2 transition-all duration-200 ease-in-out transform hover:-translate-y-1 bg-white flex flex-col items-center justify-center text-center group h-28 sm:h-32
                        ${option.disabled 
                            ? 'opacity-50 cursor-not-allowed bg-gray-50 border-gray-100'
                            : `hover:border-${option.color}-400 border-gray-100 hover:shadow-lg`
                        }
                    `}
                >
                    <div className={`text-${option.color}-600 transition-transform duration-300 group-hover:scale-110`}>{option.icon}</div>
                    <span className="text-base sm:text-lg font-bold text-gray-800">{option.label}</span>
                    {option.disabled && <p className="text-xs text-gray-400 mt-1">{t('problemNoData')} "{t(selectedCrop)}"</p>}
                </button>
            ))}
        </div>
        
        <div className="agro-landscape-row mt-6 sm:mt-8 flex flex-col sm:flex-row flex-wrap gap-3 sm:gap-4 items-center justify-center">
            {language === 'uk' && (
                <button
                    onClick={onShowCropProducts}
                    className="inline-flex items-center gap-2 px-6 py-2.5 bg-white text-gray-700 font-semibold rounded-full hover:bg-gray-50 hover:text-green-600 transition-all border border-gray-300 shadow-sm hover:shadow-md text-sm"
                >
                    <ListIcon className="h-5 w-5 text-blue-500" />
                    <span>{t('productsForCrop', { crop: t(selectedCrop) })}</span>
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
                className="inline-flex items-center gap-2 px-6 py-2.5 bg-indigo-50 text-indigo-700 font-bold rounded-full hover:bg-indigo-100 transition-all border-2 border-indigo-100 shadow-sm hover:shadow-md text-sm"
            >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                <span>{t('loadExistingSystemForCrop', { crop: t(selectedCrop) })}</span>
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
                    <span>{t('loadFromTemplateForCrop', { crop: t(selectedCrop), count: cropTemplatesCount })}</span>
                </button>
            )}
        </div>
    </div>
  );
};

export default ProblemSelector;
