import React from 'react';
import { ProblemType, CropType } from '../types';
import { cropData } from '../data/cropData';
import { useTranslation } from '../contexts/LanguageContext';
import { ListIcon } from './icons/ListIcon';

const WeedsIcon = () => <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 mb-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2h10a2 2 0 002-2v-1a2 2 0 012-2h1.945M7.757 16.243l1.414 1.414a1 1 0 01-1.414 1.414l-1.414-1.414a1 1 0 011.414-1.414zM16.243 7.757l1.414 1.414a1 1 0 01-1.414 1.414l-1.414-1.414a1 1 0 011.414-1.414z" /><path strokeLinecap="round" strokeLinejoin="round" d="M12 18a6 6 0 100-12 6 6 0 000 12z" /></svg>;
const DiseasesIcon = () => <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 mb-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9 9 0 009-9h-9V3A9 9 0 003 12h9v9z" /><path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 00-9-9" /></svg>;
const PestsIcon = () => <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 mb-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M19 11V7a2 2 0 00-2-2H7a2 2 0 00-2 2v4m14 0a2 2 0 012 2v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4a2 2 0 012-2m14 0H5" /></svg>;
const IntegratedIcon = () => <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 mb-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>;


interface ProblemSelectorProps {
  selectedCrop: CropType;
  onSelectProblem: (problem: ProblemType) => void;
  onShowCropProducts: () => void;
}

const ProblemSelector: React.FC<ProblemSelectorProps> = ({ selectedCrop, onSelectProblem, onShowCropProducts }) => {
    const { t, language } = useTranslation();
    const cropInfo = cropData[selectedCrop];

    const options = [
        { type: ProblemType.Weeds, label: t('problemWeeds'), icon: <WeedsIcon />, disabled: cropInfo.herbicides.length === 0, color: 'yellow' },
        { type: ProblemType.Diseases, label: t('problemDiseases'), icon: <DiseasesIcon />, disabled: cropInfo.fungicides.length === 0, color: 'blue' },
        { type: ProblemType.Pests, label: t('problemPests'), icon: <PestsIcon />, disabled: cropInfo.insecticides.length === 0, color: 'red' },
        { type: ProblemType.Integrated, label: t('problemIntegrated'), icon: <IntegratedIcon />, disabled: false, color: 'green' },
    ];

  return (
    <div className="flex flex-col items-center justify-center p-2 animate-fade-in">
        <h2 className="text-lg md:text-xl font-bold text-gray-800 mb-4 text-center">{t('problemSelectorTitle')}</h2>
        <div className="grid grid-cols-2 gap-3 w-full max-w-md">
            {options.map(option => (
                <button
                    key={option.type}
                    onClick={() => onSelectProblem(option.type)}
                    disabled={option.disabled}
                    className={`relative p-3 rounded-lg shadow-sm border transition-all duration-200 ease-in-out transform hover:-translate-y-0.5 bg-white flex flex-col items-center justify-center text-center group
                        ${option.disabled 
                            ? 'opacity-50 cursor-not-allowed bg-gray-50 border-gray-100'
                            : `hover:border-${option.color}-400 border-gray-200`
                        }
                    `}
                >
                    <div className={`text-${option.color}-600`}>{option.icon}</div>
                    <span className="text-sm font-bold text-gray-800">{option.label}</span>
                    {option.disabled && <p className="text-[9px] text-gray-400 mt-0.5 leading-tight">{t('problemNoData')} "{t(selectedCrop)}"</p>}
                </button>
            ))}
        </div>
        {language === 'uk' && (
            <div className="mt-4 text-center">
                <button
                    onClick={onShowCropProducts}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-white text-gray-600 font-semibold rounded-md hover:bg-gray-50 transition-colors border border-gray-200 shadow-sm text-xs"
                >
                    <ListIcon className="h-4 w-4 text-blue-500" />
                    <span>{t('productsForCrop', { crop: t(selectedCrop) })}</span>
                </button>
            </div>
        )}
    </div>
  );
};

export default ProblemSelector;