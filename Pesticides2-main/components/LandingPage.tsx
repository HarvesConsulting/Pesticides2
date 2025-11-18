import React from 'react';
import { NewProductIcon } from './icons/NewProductIcon';
import { ListItemMarkerIcon } from './icons/ListItemMarkerIcon';
import { FungicideIcon } from './icons/FungicideIcon';
import { InsecticideIcon } from './icons/InsecticideIcon';
import { HerbicideIcon } from './icons/HerbicideIcon';
import { useTranslation } from '../contexts/LanguageContext';

interface ProductCardProps {
    title: string;
    products: { name: string, url?: string, activeIngredientEN?: string }[];
    gradient: string;
    textColor: string;
    icon: React.ReactNode;
}

const ProductCard: React.FC<ProductCardProps> = ({ title, products, gradient, textColor, icon }) => {
    const { t, language } = useTranslation();

    const handleFindPrice = (product: { name: string, url?: string }) => {
        if (product.url) {
            window.open(product.url, '_blank', 'noopener,noreferrer');
        } else {
            const query = encodeURIComponent(`${product.name} ціна купити`);
            window.open(`https://www.google.com/search?q=${query}`, '_blank', 'noopener,noreferrer');
        }
    };

    return (
        <div className={`${gradient} p-3 rounded-xl shadow-sm border border-transparent transition-transform duration-300 hover:scale-[1.02] hover:shadow-md h-full flex flex-col`}>
            <div className={`flex items-center mb-2 ${textColor}`}>
                <div className="scale-75 origin-left -mr-1">{icon}</div>
                <h2 className="text-base font-bold">{title}</h2>
            </div>
            <ul className="space-y-0.5">
                {products.map((product) => {
                    const isUkrainian = language === 'uk';
                    const displayName = isUkrainian ? product.name : product.activeIngredientEN;
                    if (!displayName) return null;

                    return (
                        <li 
                            key={product.name}
                            onClick={() => handleFindPrice(product)}
                            className="flex justify-between items-center bg-white/60 p-1.5 rounded-md cursor-pointer hover:bg-white/90 transition-colors group"
                        >
                            <div className="flex items-center">
                                <ListItemMarkerIcon className={`w-3 h-3 mr-1.5 ${textColor}`} />
                                <span className={`font-semibold text-xs ${textColor}`}>{displayName}</span>
                            </div>
                            <span className="text-[9px] font-medium bg-white/80 text-gray-600 px-1.5 py-0.5 rounded-full group-hover:bg-white shadow-sm transition-colors whitespace-nowrap">
                                {t('findPrice')}
                            </span>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
};

const LandingPage: React.FC = () => {
  const { t } = useTranslation();
  
  const topFungicides = [
    { name: 'Зорвек Інкантія', activeIngredientEN: 'oxathiapiprolin + famoxadone' },
    { name: 'Ридоміл Голд Р', activeIngredientEN: 'metalaxyl-m + copper oxychloride' },
    { name: 'Сігнум', activeIngredientEN: 'boscalid + pyraclostrobin' },
    { name: 'Квадріс', activeIngredientEN: 'azoxystrobin' },
    { name: 'Медян Екстра', activeIngredientEN: 'copper oxychloride' },
  ];

  const topInsecticides = [
    { name: 'Белт', activeIngredientEN: 'flubendiamide' },
    { name: 'Радіант', activeIngredientEN: 'spinetoram' },
    { name: 'Проклейм', activeIngredientEN: 'emamectin benzoate' },
    { name: 'Мовенто', activeIngredientEN: 'spirotetramat' },
    { name: 'Кораген', activeIngredientEN: 'chlorantraniliprole' },
  ];

  const topHerbicides = [
    { name: 'Зенкор', activeIngredientEN: 'metribuzin' },
    { name: 'Тітус', activeIngredientEN: 'rimsulfuron' },
    { name: 'Челендж', activeIngredientEN: 'aclonifen' },
    { name: 'Фузілад Форте', activeIngredientEN: 'fluazifop-P-butyl' },
    { name: 'Гезагард', activeIngredientEN: 'prometryn' },
  ];

  const topNewProducts = [
    { name: 'Камбаліо® Смарт', activeIngredientEN: 'fluxapyroxad + pyraclostrobin', url: 'https://www.cropscience.bayer.ua/Products/Fungicides/KambalioSmart' },
    { name: 'Акваті', activeIngredientEN: 'prosulfocarb', url: 'https://www.syngenta.ua/akvati-800-ec-ke-novynka-vid-synhenta' },
    { name: 'Ріджбек', activeIngredientEN: 'isocycloseram', url: 'https://www.corteva.com.ua/products-and-solutions/crop-protection/ridgeback.html' },
    { name: 'Вантакор', activeIngredientEN: 'chlorantraniliprole', url: 'https://fmc.com/ua/uk/products/insecticides/vantacor/' },
    { name: 'Міравіс® Нео', activeIngredientEN: 'azoxystrobin + pydiflumetofen + propiconazole', url: 'https://www.syngenta.ua/sites/g/files/kgtney1466/files/media/document/2023/12/22/%D0%BA%D0%B0%D1%82%D0%B0%D0%BB%D0%BE%D0%B3_%D0%BD%D0%BE%D0%B2%D0%B8%D0%BD%D0%BE%D0%BA_%D0%BA.pdf' },
  ];

  const cards = [
    { title: t('resultsFungicides').replace(':', ' ТОП 5'), products: topFungicides, gradient: "bg-gradient-to-br from-blue-50 to-blue-100", textColor: "text-blue-900", icon: <FungicideIcon /> },
    { title: t('resultsPestcides').replace(':', ' ТОП 5'), products: topInsecticides, gradient: "bg-gradient-to-br from-red-50 to-red-100", textColor: "text-red-900", icon: <InsecticideIcon /> },
    { title: t('resultsHerbicides').replace(':', ' ТОП 5'), products: topHerbicides, gradient: "bg-gradient-to-br from-yellow-50 to-yellow-100", textColor: "text-yellow-900", icon: <HerbicideIcon /> },
    { title: t('top5NewProducts'), products: topNewProducts, gradient: "bg-gradient-to-br from-purple-50 to-purple-100", textColor: "text-purple-900", icon: <NewProductIcon /> },
  ];

  return (
    <div className="container mx-auto px-2 py-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {cards.map((card, index) => (
                <div key={card.title} className="animate-fade-in-up" style={{ animationDelay: `${index * 100}ms` }}>
                    <ProductCard {...card} />
                </div>
            ))}
        </div>
    </div>
  );
};

export default LandingPage;