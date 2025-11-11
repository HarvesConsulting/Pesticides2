import React from 'react';
import { NewProductIcon } from './icons/NewProductIcon';
import { ListItemMarkerIcon } from './icons/ListItemMarkerIcon';
import { FungicideIcon } from './icons/FungicideIcon';
import { InsecticideIcon } from './icons/InsecticideIcon';
import { HerbicideIcon } from './icons/HerbicideIcon';
import { useTranslation } from '../contexts/LanguageContext';

interface ProductCardProps {
    title: string;
    products: { name: string, url?: string }[];
    gradient: string;
    textColor: string;
    icon: React.ReactNode;
}

const ProductCard: React.FC<ProductCardProps> = ({ title, products, gradient, textColor, icon }) => {
    const { t } = useTranslation();

    const handleFindPrice = (product: { name: string, url?: string }) => {
        if (product.url) {
            window.open(product.url, '_blank', 'noopener,noreferrer');
        } else {
            const query = encodeURIComponent(`${product.name} ціна купити`);
            window.open(`https://www.google.com/search?q=${query}`, '_blank', 'noopener,noreferrer');
        }
    };

    return (
        <div className={`${gradient} p-6 rounded-xl shadow-lg transition-transform duration-300 hover:scale-105 hover:shadow-xl h-full flex flex-col`}>
            <div className={`flex items-center mb-4 ${textColor}`}>
                {icon}
                <h2 className="text-2xl font-bold">{title}</h2>
            </div>
            <ul className="space-y-2">
                {products.map((product) => (
                    <li 
                        key={product.name}
                        onClick={() => handleFindPrice(product)}
                        className="flex justify-between items-center bg-white/60 p-3 rounded-lg cursor-pointer hover:bg-white/90 transition-colors group"
                    >
                        <div className="flex items-center">
                            <ListItemMarkerIcon className={`w-5 h-5 mr-3 ${textColor}`} />
                            <span className={`font-semibold ${textColor}`}>{product.name}</span>
                        </div>
                        <span className="text-xs font-medium bg-white/80 text-gray-600 px-3 py-1 rounded-full group-hover:bg-white shadow-sm transition-colors">
                            {t('findPrice')}
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
};

const LandingPage: React.FC = () => {
  const { t } = useTranslation();
  
  const topFungicides = [
    { name: 'Зорвек Інкантія' },
    { name: 'Ридоміл Голд Р' },
    { name: 'Сігнум' },
    { name: 'Квадріс' },
    { name: 'Медян Екстра' },
  ];

  const topInsecticides = [
    { name: 'Белт' },
    { name: 'Радіант' },
    { name: 'Проклейм' },
    { name: 'Мовенто' },
    { name: 'Кораген' },
  ];

  const topHerbicides = [
    { name: 'Зенкор' },
    { name: 'Тітус' },
    { name: 'Челендж' },
    { name: 'Фузілад Форте' },
    { name: 'Гезагард' },
  ];

  const topNewProducts = [
    { name: 'Камбаліо® Смарт', url: 'https://www.cropscience.bayer.ua/Products/Fungicides/KambalioSmart' },
    { name: 'Акваті', url: 'https://www.syngenta.ua/akvati-800-ec-ke-novynka-vid-synhenta' },
    { name: 'Ріджбек', url: 'https://www.corteva.com.ua/products-and-solutions/crop-protection/ridgeback.html' },
    { name: 'Вантакор', url: 'https://fmc.com/ua/uk/products/insecticides/vantacor/' },
    { name: 'Міравіс® Нео', url: 'https://www.syngenta.ua/sites/g/files/kgtney1466/files/media/document/2023/12/22/%D0%BA%D0%B0%D1%82%D0%B0%D0%BB%D0%BE%D0%B3_%D0%BD%D0%BE%D0%B2%D0%B8%D0%BD%D0%BE%D0%BA_%D0%BA.pdf' },
  ];

  const cards = [
    { title: t('resultsFungicides').replace(':', ' ТОП 5'), products: topFungicides, gradient: "bg-gradient-to-br from-blue-50 to-blue-100", textColor: "text-blue-900", icon: <FungicideIcon /> },
    { title: t('resultsPestcides').replace(':', ' ТОП 5'), products: topInsecticides, gradient: "bg-gradient-to-br from-red-50 to-red-100", textColor: "text-red-900", icon: <InsecticideIcon /> },
    { title: t('resultsHerbicides').replace(':', ' ТОП 5'), products: topHerbicides, gradient: "bg-gradient-to-br from-yellow-50 to-yellow-100", textColor: "text-yellow-900", icon: <HerbicideIcon /> },
    { title: t('top5NewProducts'), products: topNewProducts, gradient: "bg-gradient-to-br from-purple-50 to-purple-100", textColor: "text-purple-900", icon: <NewProductIcon /> },
  ];

  return (
    <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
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