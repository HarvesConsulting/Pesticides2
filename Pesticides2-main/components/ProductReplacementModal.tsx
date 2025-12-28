
import React, { useState, useMemo } from 'react';
import { Product } from '../types';
import { FungicideIcon } from './icons/FungicideIcon';
import { InsecticideIcon } from './icons/InsecticideIcon';
import { HerbicideIcon } from './icons/HerbicideIcon';
import { SearchIcon } from './icons/SearchIcon';
import { useTranslation } from '../contexts/LanguageContext';

interface ProductReplacementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (product: Product) => void;
  allAvailableProducts: Product[];
  currentProductsInMix: Product[];
  isAdding: boolean;
}

type Tab = 'fungicides' | 'insecticides' | 'herbicides';

const ProductReplacementModal: React.FC<ProductReplacementModalProps> = ({
  isOpen,
  onClose,
  onSave,
  allAvailableProducts,
  currentProductsInMix,
  isAdding
}) => {
  const [activeTab, setActiveTab] = useState<Tab>('fungicides');
  const [searchTerm, setSearchTerm] = useState('');
  const { t, language } = useTranslation();

  const filteredProducts = useMemo(() => {
    const currentProductNames = new Set(currentProductsInMix.map(p => p.productName));
    return allAvailableProducts
      .filter(p => !currentProductNames.has(p.productName))
      .filter(p => {
        if (activeTab === 'fungicides') return p.type === 'fungicide';
        if (activeTab === 'insecticides') return p.type === 'insecticide';
        if (activeTab === 'herbicides') return p.type === 'herbicide';
        return false;
      })
      .filter(p => 
        p.productName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.activeIngredient.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (p.activeIngredientEN && p.activeIngredientEN.toLowerCase().includes(searchTerm.toLowerCase()))
      );
  }, [allAvailableProducts, currentProductsInMix, activeTab, searchTerm]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-60 z-50 flex justify-center items-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-lg shadow-xl w-full max-w-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
        style={{ height: '90vh', maxHeight: '700px' }}
      >
        <div className="p-4 border-b">
          <h2 className="text-xl font-bold text-gray-800">
            {isAdding ? t('addPreparation') : t('replacePreparation')}
          </h2>
        </div>

        <div className="p-4 border-b">
          <div className="flex border-b mb-4 overflow-x-auto">
            <button 
              onClick={() => setActiveTab('fungicides')}
              className={`flex items-center gap-2 px-4 py-2 font-semibold text-sm whitespace-nowrap ${activeTab === 'fungicides' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
            >
              <FungicideIcon /> {t('fungicides')}
            </button>
            <button 
              onClick={() => setActiveTab('insecticides')}
              className={`flex items-center gap-2 px-4 py-2 font-semibold text-sm whitespace-nowrap ${activeTab === 'insecticides' ? 'border-b-2 border-red-600 text-red-600' : 'text-gray-500 hover:text-gray-700'}`}
            >
              <InsecticideIcon /> {t('insecticides')}
            </button>
            <button 
              onClick={() => setActiveTab('herbicides')}
              className={`flex items-center gap-2 px-4 py-2 font-semibold text-sm whitespace-nowrap ${activeTab === 'herbicides' ? 'border-b-2 border-yellow-600 text-yellow-600' : 'text-gray-500 hover:text-gray-700'}`}
            >
              <HerbicideIcon /> {t('herbicides')}
            </button>
          </div>
          <div className="relative">
             <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <SearchIcon className="h-5 w-5 text-gray-400" />
            </div>
            <input
              type="text"
              placeholder={t('searchByNameOrAI')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-green-500"
            />
          </div>
        </div>

        <div className="flex-grow overflow-y-auto p-4 space-y-2 bg-gray-50">
          {filteredProducts.length > 0 ? (
            filteredProducts.map(product => {
              const isUkrainian = language === 'uk';
              const displayName = isUkrainian ? product.productName : (product.activeIngredientEN || product.activeIngredient);
              const subHeading = isUkrainian ? product.activeIngredient : '';

              return (
                <button
                  key={product.productName}
                  onClick={() => onSave(product)}
                  className="w-full text-left p-3 bg-white rounded-lg border hover:bg-green-50 hover:border-green-400 transition-colors focus:outline-none focus:ring-2 focus:ring-green-500"
                >
                  <p className="font-bold text-gray-800">
                    {displayName}
                  </p>
                  {subHeading && <p className="text-sm text-gray-600">{subHeading}</p>}
                </button>
              );
            })
          ) : (
            <p className="text-center text-gray-500 pt-8">{t('noAvailableProducts')}</p>
          )}
        </div>

        <div className="p-4 border-t bg-gray-50 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-200 text-gray-800 font-semibold rounded-lg hover:bg-gray-300 transition-colors"
          >
            {t('cancel')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProductReplacementModal;
