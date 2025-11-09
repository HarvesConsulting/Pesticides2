import React from 'react';

const AnnouncementTicker: React.FC = () => {
  return (
    <a 
      href="https://ovochi.agrotimes.ua" 
      target="_blank" 
      rel="noopener noreferrer" 
      className="block bg-gradient-to-r from-green-600 to-emerald-700 text-white overflow-hidden"
    >
      <div className="marquee whitespace-nowrap py-2">
        <span className="font-semibold mx-12">
          Всеукраїнський практичний форум "Інтенсивне овочівництво" 19 листопада, м.Львів
        </span>
        <span className="font-semibold mx-12">
          Всеукраїнський практичний форум "Інтенсивне овочівництво" 19 листопада, м.Львів
        </span>
      </div>
    </a>
  );
};

export default AnnouncementTicker;