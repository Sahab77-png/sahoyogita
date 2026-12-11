import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import as from './locales/as.json';
import en from './locales/en.json';
import hi from './locales/hi.json';
import bn from './locales/bn.json';
import ar from './locales/ar.json';
import ur from './locales/ur.json';
import pt from './locales/pt.json';
import ru from './locales/ru.json';
import fr from './locales/fr.json';
import sv from './locales/sv.json';
import sw from './locales/sw.json';
import es from './locales/es.json';
import ml from './locales/ml.json'; // 1. മലയാളം ഇംപോർട്ട് ചെയ്യുക

i18n.use(initReactI18next).init({
  resources: {
    as: { translation: as },
    en: { translation: en },
    hi: { translation: hi },
    bn: { translation: bn },
    ar: { translation: ar },
    ur: { translation: ur },
    pt: { translation: pt },
    ru: { translation: ru },
    fr: { translation: fr },
    sv: { translation: sv },
    sw: { translation: sw },
    es: { translation: es },
    ml: { translation: ml } // 2. മലയാളം ചേർക്കുക
  },
  lng: "en", 
  fallbackLng: "en",
  interpolation: { escapeValue: false }
});

export default i18n;