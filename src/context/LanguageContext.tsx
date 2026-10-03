import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

export type LanguageCode = 'en' | 'hi' | 'gu';

export interface LanguageContextType {
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: (key: string, fallback?: string) => string;
}

const translations: Record<LanguageCode, Record<string, string>> = {
  en: {
    // Navigation
    'nav.home': 'Home',
    'nav.products': 'Products',
    'nav.categories': 'Categories',
    'nav.about': 'About Us',
    'nav.contact': 'Contact Us',
    'nav.brochure': 'Download Brochure',
    'nav.cart': 'Cart',
    'nav.login': 'Sign In',
    'nav.admin': 'Admin Access',

    // Hero & Highlights
    'hero.badge': 'Architectural & OEM Lighting Solutions',
    'hero.title': 'Engineering Precision Lighting & SKD Housings',
    'hero.subtitle': 'Manufactured in Surat, Gujarat since 2016. High-efficacy luminaires and complete raw knocked-down parts for lighting OEMs across India.',
    'hero.explore': 'Explore All Products',
    'hero.contact': 'Talk to Sales Expert',

    // Common B2B terms
    'supply.finished': 'Finished Luminaire',
    'supply.skd': 'Complete SKD Kit',
    'supply.housing': 'Die-Cast Raw Housing',
    'spec.wattage': 'Wattage',
    'spec.cct': 'Color Temp (CCT)',
    'spec.shape': 'Shape',
    'spec.bodyColor': 'Body Finish',
    'spec.reflector': 'Reflector Finish',
    'spec.driver': 'Driver Option',
    'spec.beamAngle': 'Beam Angle',
    'spec.cri': 'CRI',
    'spec.lumen': 'Luminous Efficacy',
    'spec.outer': 'Outer Diameter',
    'spec.cutout': 'Ceiling Cut-out',
    'spec.height': 'Fixture Height',

    // Actions & Buttons
    'action.addToCart': 'Add to Cart',
    'action.addedToCart': 'Added to Cart',
    'action.inquireWhatsApp': 'Direct WhatsApp RFQ',
    'action.downloadDatasheet': 'Download Technical Datasheet (PDF)',
    'action.downloadCatalogue': 'Download Complete Catalogue (PDF)',
    'action.viewDetails': 'View Specifications',
    'action.filterByCategory': 'Filter by Category',
    'action.searchPlaceholder': 'Search by Model, Name, Wattage, CCT...',
    'action.clearFilters': 'Reset Filters',

    // Cart Drawer
    'cart.title': 'Procurement Cart & RFQ',
    'cart.empty': 'Your procurement cart is empty',
    'cart.emptyDesc': 'Add finished luminaires or SKD kits to compile a structured commercial trade inquiry.',
    'cart.sendWhatsApp': 'Send RFQ to Assigned Sales Rep',
    'cart.copyList': 'Copy Itemized Specification List',
    'cart.totalItems': 'Total Selected Models',

    // Auth & Accounts
    'auth.customer': 'Customer Sign In',
    'auth.rep': 'Sales Representative',
    'auth.admin': 'Administrator',
    'auth.loginTitle': 'B2B Trade Portal Sign In',
    'auth.loginSubtitle': 'Access customized commercial pricing, assigned sales desk & trade spec sheets.',
    'auth.usernameOrMobile': 'Mobile Number or Username',
    'auth.password': 'Password',
    'auth.remember': 'Keep me signed in',
    'auth.backToSite': 'Back to Website',
    'auth.logout': 'Sign Out',

    // Footer
    'footer.worksAddress': 'Office & Works Address',
    'footer.phoneDesk': 'Office Phone Desk',
    'footer.whatsappDesk': 'WhatsApp Direct Desk',
    'footer.emailDesk': 'Official Inquiry Email',
    'footer.timing': 'Plant & Office Hours',
    'footer.copyright': 'All rights reserved.'
  },
  hi: {
    // Navigation
    'nav.home': 'होम',
    'nav.products': 'उत्पाद',
    'nav.categories': 'श्रेणियां',
    'nav.about': 'हमारे बारे में',
    'nav.contact': 'संपर्क करें',
    'nav.brochure': 'कैटलॉग ब्रोशर',
    'nav.cart': 'कार्ट',
    'nav.login': 'लॉगिन करें',
    'nav.admin': 'एडमिन पैनल',

    // Hero & Highlights
    'hero.badge': 'आर्किटेक्चरल एवं OEM लाइटिंग सॉल्यूशंस',
    'hero.title': 'प्रिसिजन लाइटिंग एवं SKD हाउसिंग निर्माण',
    'hero.subtitle': 'सूरत, गुजरात में 2016 से स्थापित। भारत भर के OEM निर्माताओं के लिए फिनिश्ड लाइट्स और उच्च गुणवत्ता वाले SKD कंपोनेंट्स।',
    'hero.explore': 'सभी उत्पाद देखें',
    'hero.contact': 'सेल्स टीम से संपर्क करें',

    // Common B2B terms
    'supply.finished': 'फिनिश्ड लाइट',
    'supply.skd': 'कंप्लीट SKD किट',
    'supply.housing': 'डाई-कास्ट रॉ हाउसिंग',
    'spec.wattage': 'वॉट क्षमता',
    'spec.cct': 'कलर टेम्परेचर (CCT)',
    'spec.shape': 'आकार',
    'spec.bodyColor': 'बॉडी फिनिश',
    'spec.reflector': 'रिफ्लेक्टर कलर',
    'spec.driver': 'ड्राइवर विकल्प',
    'spec.beamAngle': 'बीम एंगल',
    'spec.cri': 'CRI',
    'spec.lumen': 'ल्यूमिनस एफिकेसी',
    'spec.outer': 'आउटर डायमीटर',
    'spec.cutout': 'कट-आउट साइज',
    'spec.height': 'ऊंचाई',

    // Actions & Buttons
    'action.addToCart': 'कार्ट में जोड़ें',
    'action.addedToCart': 'कार्ट में जोड़ा गया',
    'action.inquireWhatsApp': 'व्हाट्सएप पूछताछ भेजें',
    'action.downloadDatasheet': 'टेक्निकल डेटाशीट डाउनलोड (PDF)',
    'action.downloadCatalogue': 'सम्पूर्ण कैटलॉग डाउनलोड (PDF)',
    'action.viewDetails': 'विवरण देखें',
    'action.filterByCategory': 'श्रेणी अनुसार फिल्टर',
    'action.searchPlaceholder': 'मॉडल नंबर, नाम, वॉट, CCT खोजें...',
    'action.clearFilters': 'फिल्टर रीसेट करें',

    // Cart Drawer
    'cart.title': 'प्रोक्योरमेंट कार्ट एवं RFQ',
    'cart.empty': 'आपकी कार्ट खाली है',
    'cart.emptyDesc': 'व्यापारिक पूछताछ तैयार करने के लिए फिनिश्ड या SKD उत्पाद जोड़ें।',
    'cart.sendWhatsApp': 'असाइंड सेल्स प्रतिनिधि को भेजें',
    'cart.copyList': 'आइटम लिस्ट कॉपी करें',
    'cart.totalItems': 'कुल चुने गए उत्पाद',

    // Auth & Accounts
    'auth.customer': 'कस्टमर लॉगिन',
    'auth.rep': 'सेल्स प्रतिनिधि',
    'auth.admin': 'एडमिनिस्ट्रेटर',
    'auth.loginTitle': 'B2B ट्रेड पोर्टल लॉगिन',
    'auth.loginSubtitle': 'कैटलॉग, सेल्स डेस्क और कोटेशन एक्सेस करें।',
    'auth.usernameOrMobile': 'मोबाइल नंबर या यूजरनेम',
    'auth.password': 'पासवर्ड',
    'auth.remember': 'लॉगिन रखें',
    'auth.backToSite': 'वेबसाइट पर वापस जाएं',
    'auth.logout': 'लॉग आउट',

    // Footer
    'footer.worksAddress': 'फैक्ट्री एवं ऑफिस पता',
    'footer.phoneDesk': 'ऑफिस फोन नंबर',
    'footer.whatsappDesk': 'व्हाट्सएप डायरेक्ट हेल्पडेस्क',
    'footer.emailDesk': 'आधिकारिक ईमेल',
    'footer.timing': 'कार्य समय',
    'footer.copyright': 'सर्वाधिकार सुरक्षित।'
  },
  gu: {
    // Navigation
    'nav.home': 'Home',
    'nav.products': 'Products',
    'nav.categories': 'Categories',
    'nav.about': 'About Us',
    'nav.contact': 'Contact Us',
    'nav.brochure': 'Download Brochure',
    'nav.cart': 'Cart',
    'nav.login': 'Sign In',
    'nav.admin': 'Admin Access',

    // Hero & Highlights
    'hero.badge': 'Architectural & OEM Lighting Solutions',
    'hero.title': 'Engineering Precision Lighting & SKD Housings',
    'hero.subtitle': 'Manufactured in Surat, Gujarat since 2016. High-efficacy luminaires and complete raw knocked-down parts for lighting OEMs across India.',
    'hero.explore': 'Explore All Products',
    'hero.contact': 'Talk to Sales Expert',

    // Common B2B terms
    'supply.finished': 'Finished Luminaire',
    'supply.skd': 'Complete SKD Kit',
    'supply.housing': 'Die-Cast Raw Housing',
    'spec.wattage': 'Wattage',
    'spec.cct': 'Color Temp (CCT)',
    'spec.shape': 'Shape',
    'spec.bodyColor': 'Body Finish',
    'spec.reflector': 'Reflector Finish',
    'spec.driver': 'Driver Option',
    'spec.beamAngle': 'Beam Angle',
    'spec.cri': 'CRI',
    'spec.lumen': 'Luminous Efficacy',
    'spec.outer': 'Outer Diameter',
    'spec.cutout': 'Ceiling Cut-out',
    'spec.height': 'Fixture Height',

    // Actions & Buttons
    'action.addToCart': 'Add to Cart',
    'action.addedToCart': 'Added to Cart',
    'action.inquireWhatsApp': 'Direct WhatsApp RFQ',
    'action.downloadDatasheet': 'Download Technical Datasheet (PDF)',
    'action.downloadCatalogue': 'Download Complete Catalogue (PDF)',
    'action.viewDetails': 'View Specifications',
    'action.filterByCategory': 'Filter by Category',
    'action.searchPlaceholder': 'Search by Model, Name, Wattage, CCT...',
    'action.clearFilters': 'Reset Filters',

    // Cart Drawer
    'cart.title': 'Procurement Cart & RFQ',
    'cart.empty': 'Your Cart is Empty',
    'cart.emptyDesc': 'Add finished lights or SKD kits to prepare an RFQ.',
    'cart.sendWhatsApp': 'Send Order to Sales Representative',
    'cart.copyList': 'Copy Item List',
    'cart.totalItems': 'Total Selected Models',

    // Auth & Accounts
    'auth.customer': 'Customer Sign In',
    'auth.rep': 'Sales Representative',
    'auth.admin': 'Administrator',
    'auth.loginTitle': 'B2B Portal Sign In',
    'auth.loginSubtitle': 'Access catalogue, sales desk and datasheets.',
    'auth.usernameOrMobile': 'Mobile Number or Username',
    'auth.password': 'Password',
    'auth.remember': 'Keep Me Logged In',
    'auth.backToSite': 'Return to Website',
    'auth.logout': 'Sign Out',

    // Footer
    'footer.worksAddress': 'Office & Works Address',
    'footer.phoneDesk': 'Office Phone Desk',
    'footer.whatsappDesk': 'WhatsApp Direct Desk',
    'footer.emailDesk': 'Official Email',
    'footer.timing': 'Working Hours',
    'footer.copyright': 'All Rights Reserved.'
  }
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  // Always default to 'en' (Pure English) as strictly required
  const [language, setLanguageState] = useState<LanguageCode>(() => {
    try {
      const stored = localStorage.getItem('hoc_portal_lang');
      if (stored === 'hi' || stored === 'gu' || stored === 'en') {
        return stored;
      }
    } catch (e) {}
    return 'en';
  });

  const setLanguage = (lang: LanguageCode) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('hoc_portal_lang', lang);
    } catch (e) {}
  };

  const t = (key: string, fallback?: string): string => {
    const langDict = translations[language] || translations.en;
    if (langDict && langDict[key]) {
      return langDict[key];
    }
    const defaultDict = translations.en;
    if (defaultDict && defaultDict[key]) {
      return defaultDict[key];
    }
    return fallback || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = (): LanguageContextType => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
