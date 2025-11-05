import React, { useState, useCallback, useRef } from 'react';
import { IdentificationResult, CropType, ProblemType, PlotType } from '../types';
import { CameraIcon, UploadIcon } from './icons';
import BackButton from './BackButton';
import { cropData } from '../data/cropData';
import FungicideCard from './FungicideCard';
import InsecticideCard from './InsecticideCard';


const ConfidenceMeter: React.FC<{ confidence: number }> = ({ confidence }) => {
    const percentage = Math.round(confidence * 100);
    let colorClass = 'bg-red-500';
    if (percentage > 50) colorClass = 'bg-yellow-500';
    if (percentage > 75) colorClass = 'bg-green-500';

    return (
        <div>
            <div className="flex justify-between mb-1">
                <span className="text-base font-medium text-gray-700">Впевненість</span>
                <span className={`text-sm font-medium ${colorClass.replace('bg', 'text')}`}>{percentage}%</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2.5">
                <div className={`${colorClass} h-2.5 rounded-full`} style={{ width: `${percentage}%` }}></div>
            </div>
        </div>
    );
};


interface StandaloneIdentifierPageProps {
  onBackToLanding: () => void;
  onNavigateToBuilder: (crop: CropType, problem: ProblemType) => void;
  onStartAnalysis: (blob: Blob) => Promise<IdentificationResult | null>;
  isReady: boolean;
  initError: string | null;
}

const StandaloneIdentifierPage: React.FC<StandaloneIdentifierPageProps> = ({ onBackToLanding, onNavigateToBuilder, onStartAnalysis, isReady, initError }) => {
  const [image, setImage] = useState<{ url: string; blob: Blob } | null>(null);
  const [result, setResult] = useState<IdentificationResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSolutions, setShowSolutions] = useState(false);
  const [plotType, setPlotType] = useState<PlotType>('home');
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const resetState = useCallback(() => {
    setImage(null);
    setResult(null);
    setIsLoading(false);
    setError(null);
    setShowSolutions(false);
    setPlotType('home');
    if(cameraInputRef.current) {
        cameraInputRef.current.value = '';
    }
    if(galleryInputRef.current) {
        galleryInputRef.current.value = '';
    }
  }, []);
  
  const handleBack = () => {
    if (showSolutions) {
        setShowSolutions(false);
    } else if (result || image) {
        resetState();
    } else {
        onBackToLanding();
    }
  }

  const processFile = (file: File) => {
    if (file) {
      resetState();
      const url = URL.createObjectURL(file);
      setImage({ url, blob: file });
      handleAnalysis(file);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) processFile(file);
  };
  
  const handleAnalysis = async (blob: Blob) => {
    setIsLoading(true);
    setError(null);
    setResult(null);

    const analysisResult = await onStartAnalysis(blob);

    if (analysisResult) {
        setResult(analysisResult);
    } else {
        setError("Не вдалося розпізнати проблему. Можливо, проблема з API ключем або мережею. Спробуйте зробити більш чітке фото або завантажити інше.");
    }
    setIsLoading(false);
  };
  
  const handleFindSolution = () => {
    if (result && result.crop !== 'unknown' && result.type !== 'unknown') {
        setShowSolutions(true);
    }
  }
  
  const triggerCamera = () => cameraInputRef.current?.click();
  const triggerGallery = () => galleryInputRef.current?.click();

  const renderSolutions = () => {
    if (!result || result.crop === 'unknown' || result.type === 'unknown') return null;
    
    const data = cropData[result.crop as CropType];
    let products: any[] = [];
    
    if (result.type === 'disease') {
        products = data.fungicides.filter(f => plotType === 'home' ? f.rateHome : f.rateField);
    } else if (result.type === 'pest') {
        products = data.insecticides.filter(i => plotType === 'home' ? i.rateHome : i.rateField);
    }
    
    return (
      <div className="animate-fade-in">
        <div className="mb-4">
          <p className="font-semibold text-gray-700 mb-2">Оберіть тип ділянки для перегляду норм:</p>
          <div className="flex rounded-md shadow-sm">
            <button
              onClick={() => setPlotType('home')}
              className={`flex-1 px-4 py-2 text-sm font-semibold rounded-l-md transition-colors ${
                plotType === 'home' ? 'bg-green-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'
              }`}
            >
              Присадибна
            </button>
            <button
              onClick={() => setPlotType('field')}
              className={`flex-1 px-4 py-2 text-sm font-semibold rounded-r-md transition-colors border-l border-gray-200 ${
                plotType === 'field' ? 'bg-green-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'
              }`}
            >
              Поле
            </button>
          </div>
        </div>

        <div className="space-y-4 max-h-[22rem] overflow-y-auto pr-2 -mr-2">
          {products.length === 0 && <p className="text-center text-gray-500 py-4">Немає рекомендованих препаратів для цієї культури.</p>}
          {result.type === 'disease' && products.map((f, i) => <FungicideCard key={i} fungicide={f} plotType={plotType} />)}
          {result.type === 'pest' && products.map((i, idx) => <InsecticideCard key={idx} insecticide={i} plotType={plotType} />)}
        </div>
      </div>
    );
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
        <BackButton onClick={handleBack} />
        
        {!image && (
             <div className="text-center p-8 animate-fade-in">
                 <h2 className="text-2xl md:text-3xl font-bold text-gray-800 mb-4">Визначити проблему за фото</h2>
                 <p className="text-gray-600 mb-8 max-w-2xl mx-auto">Зробіть фото або завантажте зображення ураженої рослини, і наш ШІ-агроном спробує визначити проблему.</p>
                 
                 {isReady ? (
                    <div className="flex flex-col sm:flex-row gap-4 justify-center items-center max-w-lg mx-auto">
                        <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            ref={cameraInputRef}
                            onChange={handleFileChange}
                        />
                        <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            ref={galleryInputRef}
                            onChange={handleFileChange}
                        />
                        
                        <button
                            onClick={triggerCamera}
                            className="w-full sm:w-auto flex items-center justify-center gap-3 px-6 py-4 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 transition-transform transform hover:scale-105 shadow-lg"
                        >
                            <CameraIcon className="h-6 w-6" />
                            <span>Зробити фото</span>
                        </button>
                        <button
                            onClick={triggerGallery}
                            className="w-full sm:w-auto flex items-center justify-center gap-3 px-6 py-4 bg-white text-gray-700 font-bold rounded-lg hover:bg-gray-100 transition-colors border border-gray-300 shadow-md"
                        >
                            <UploadIcon className="h-6 w-6" />
                            <span>Обрати з галереї</span>
                        </button>
                    </div>
                 ) : (
                    <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4 max-w-lg mx-auto" role="alert">
                      <p className="font-bold">Сервіс розпізнавання недоступний</p>
                      <p>{initError || 'Не вдалося завантажити ШІ-модель. Перевірте з\'єднання або спробуйте пізніше.'}</p>
                    </div>
                 )}
                 {isReady && <p className="text-xs text-gray-500 mt-4">Для найкращих результатів робіть чіткі знімки при денному світлі.</p>}
             </div>
        )}

        {image && (
            <div className="mt-6 animate-fade-in">
                 <h2 className="text-2xl font-bold text-gray-800 mb-4 text-center">
                    {showSolutions && result ? `Рекомендовані препарати для: ${result.name}` : 'Результати аналізу'}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="flex flex-col items-center">
                        <img src={image.url} alt="Uploaded for analysis" className="rounded-lg shadow-lg max-h-96 w-auto object-contain" />
                    </div>
                    
                    <div className="bg-white p-6 rounded-lg shadow-lg border">
                        {isLoading && (
                            <div className="flex flex-col items-center justify-center h-full">
                                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600"></div>
                                <p className="mt-4 text-gray-600">Аналізуємо зображення...</p>
                            </div>
                        )}
                        {error && <p className="text-red-500 text-center">{error}</p>}
                        
                        {result && !showSolutions && (
                            <div className="space-y-4 animate-fade-in">
                                <div>
                                    <p className="text-sm font-semibold text-gray-500">Культура</p>
                                    <p className="text-2xl font-bold text-green-700">{result.crop !== 'unknown' ? result.crop : 'Не визначено'}</p>
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-gray-500">Виявлена проблема</p>
                                    <p className="text-2xl font-bold text-gray-800">{result.name}</p>
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-gray-500">Опис</p>
                                    <p className="text-gray-700">{result.description}</p>
                                </div>
                                <div className="pt-2">
                                    <ConfidenceMeter confidence={result.confidence} />
                                </div>
                                {result.crop !== 'unknown' && result.type !== 'unknown' && (
                                     <button 
                                        onClick={handleFindSolution}
                                        className="w-full mt-6 bg-green-600 text-white font-bold py-3 px-6 rounded-lg hover:bg-green-700 transition-transform transform hover:scale-105"
                                     >
                                         Знайти рішення
                                     </button>
                                )}
                            </div>
                        )}

                        {result && showSolutions && renderSolutions()}
                    </div>
                </div>
            </div>
        )}
    </div>
  );
};

export default StandaloneIdentifierPage;