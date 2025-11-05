
import React from 'react';
import { CloseIcon } from './icons';
import { HomeIcon } from './icons/HomeIcon';
import { BuildIcon } from './icons/BuildIcon';
import { IdentifyIcon } from './icons/IdentifyIcon';
import { QuestionIcon } from './icons/QuestionIcon';
import { InfoIcon } from './icons/InfoIcon';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (page: 'landing' | 'builder' | 'identifier') => void;
  onShowAbout: () => void;
  onShowHelp: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose, onNavigate, onShowAbout, onShowHelp }) => {
  const handleNavigation = (page: 'landing' | 'builder' | 'identifier') => {
    onNavigate(page);
    onClose();
  };

  const handleShowAbout = () => {
    onShowAbout();
    onClose();
  };

  const handleShowHelp = () => {
    onShowHelp();
    onClose();
  };

  return (
    <>
      <div
        className={`fixed inset-0 bg-black bg-opacity-60 z-50 transition-opacity duration-300 ${
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`fixed top-0 right-0 h-full w-72 bg-white shadow-xl z-50 transform transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
        role="dialog"
        aria-modal="true"
      >
        <div className="p-4 flex justify-between items-center border-b">
          <h2 className="font-bold text-lg text-gray-800">Меню</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-full hover:bg-gray-100"
            aria-label="Закрити меню"
          >
            <CloseIcon className="w-6 h-6 text-gray-600" />
          </button>
        </div>
        <nav className="p-4">
          <ul>
            <li className="mb-2">
              <button
                onClick={() => handleNavigation('landing')}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors group"
              >
                <HomeIcon />
                <span className="font-semibold">Головна</span>
              </button>
            </li>
            <li className="mb-2">
              <button
                onClick={() => handleNavigation('builder')}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors group"
              >
                <BuildIcon />
                <span className="font-semibold">Побудувати систему</span>
              </button>
            </li>
            <li className="mb-2">
              <button
                onClick={() => handleNavigation('identifier')}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors group"
              >
                <IdentifyIcon />
                <span className="font-semibold">Визначити по фото</span>
              </button>
            </li>
             <li className="mb-2">
              <button
                onClick={handleShowHelp}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors group"
              >
                <QuestionIcon />
                <span className="font-semibold">Довідка / Запитання</span>
              </button>
            </li>
            <li className="mt-4 pt-4 border-t">
              <button
                onClick={handleShowAbout}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors group"
              >
                <InfoIcon />
                <span className="font-semibold">Про програму</span>
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </>
  );
};

export default Sidebar;