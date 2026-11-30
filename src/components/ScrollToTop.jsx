import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronUp } from 'lucide-react';

const ScrollToTop = ({ children }) => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const toggleVisibility = () => {
      if (window.pageYOffset > 300) {
        setIsVisible(true);
      } else {
        setIsVisible(false);
      }
    };

    toggleVisibility();
    window.addEventListener('scroll', toggleVisibility, { passive: true });
    window.addEventListener('pageshow', toggleVisibility);
    return () => {
      window.removeEventListener('scroll', toggleVisibility);
      window.removeEventListener('pageshow', toggleVisibility);
    };
  }, []);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
  };

  return (
    <div className={`pointer-events-none fixed z-[45] flex flex-col items-end gap-3 ${isVisible ? 'bottom-[calc(6rem+env(safe-area-inset-bottom))] right-4 md:bottom-8 md:right-8' : 'bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-3 md:bottom-5 md:right-5'}`}>
      {children}
      <AnimatePresence initial={false}>
      {isVisible && (
        <motion.button
          initial={{ opacity: 0, scale: 0 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0 }}
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.9 }}
          type="button"
          aria-label="Voltar ao topo"
          title="Voltar ao topo"
          onClick={scrollToTop}
          className="pointer-events-auto shrink-0 p-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-full shadow-lg hover:shadow-xl transition-all duration-300 pulse-glow"
        >
          <ChevronUp className="w-6 h-6" />
        </motion.button>
      )}
      </AnimatePresence>
    </div>
  );
};

export default ScrollToTop;