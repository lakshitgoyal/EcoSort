import type { LanguageCode, WasteClass } from '../types';

export interface UIMessages {
  navScan: string;
  navHistory: string;
  navAbout: string;
  navSettings: string;
  signIn: string;
  account: string;
  heroTitle: string;
  heroSubtitle: string;
  takePhoto: string;
  uploadImage: string;
  dropHint: string;
  fileSpec: string;
  analyze: string;
  analyzing: string;
  retake: string;
  wrongResult: string;
  lowConfidenceTitle: string;
  lowConfidenceMessage: string;
  topPredictions: string;
  disposalTip: string;
  confidence: string;
  sampleItemsTitle: string;
  classes: Record<WasteClass, string>;
}

const MESSAGES: Record<LanguageCode, UIMessages> = {
  en: {
    navScan: 'Scan',
    navHistory: 'History',
    navAbout: 'About',
    navSettings: 'Settings',
    signIn: 'Sign in',
    account: 'Account',
    heroTitle: 'Know the right bin in seconds',
    heroSubtitle:
      'Snap or upload a photo of a single waste item to identify its material and get clear local recycling guidance.',
    takePhoto: 'Take photo',
    uploadImage: 'Upload image',
    dropHint: 'Or drag and drop an image anywhere in this box',
    fileSpec: 'JPG, PNG, or HEIC up to 10 MB',
    analyze: 'Analyze item',
    analyzing: 'Analyzing material…',
    retake: 'Retake',
    wrongResult: 'Wrong result?',
    lowConfidenceTitle: 'Low confidence prediction',
    lowConfidenceMessage:
      "We're not sure. Please check the label or try a clearer photo",
    topPredictions: 'Top 3 probabilities',
    disposalTip: 'Disposal tip',
    confidence: 'Confidence',
    sampleItemsTitle: 'Try a sample item',
    classes: {
      cardboard: 'Cardboard',
      glass: 'Glass',
      metal: 'Metal',
      paper: 'Paper',
      plastic: 'Plastic',
      trash: 'Trash',
    },
  },
  hi: {
    navScan: 'स्कैन',
    navHistory: 'इतिहास',
    navAbout: 'परिचय',
    navSettings: 'सेटिंग्स',
    signIn: 'साइन इन',
    account: 'खाता',
    heroTitle: 'कुछ ही सेकंड में सही कूड़ेदान जानें',
    heroSubtitle:
      'किसी एक वस्तु की फोटो खींचें या अपलोड करें, उसकी सामग्री पहचानें और सही स्थानीय रीसाइक्लिंग सलाह पाएं।',
    takePhoto: 'फोटो खींचें',
    uploadImage: 'इमेज अपलोड करें',
    dropHint: 'या इस बॉक्स में इमेज को ड्रैग और ड्रॉप करें',
    fileSpec: 'JPG, PNG या HEIC — अधिकतम 10 MB',
    analyze: 'जाँच करें',
    analyzing: 'सामग्री की पहचान हो रही है…',
    retake: 'दोबारा लें',
    wrongResult: 'गलत परिणाम?',
    lowConfidenceTitle: 'कम विश्वसनीयता',
    lowConfidenceMessage:
      "We're not sure. Please check the label or try a clearer photo",
    topPredictions: 'शीर्ष 3 संभावनाएँ',
    disposalTip: 'निस्तारण सुझाव',
    confidence: 'विश्वसनीयता',
    sampleItemsTitle: 'नमूना वस्तु आज़माएँ',
    classes: {
      cardboard: 'गत्ता (Cardboard)',
      glass: 'काँच (Glass)',
      metal: 'धातु (Metal)',
      paper: 'कागज़ (Paper)',
      plastic: 'प्लास्टिक (Plastic)',
      trash: 'सामान्य कचरा (Trash)',
    },
  },
  es: {
    navScan: 'Escanear',
    navHistory: 'Historial',
    navAbout: 'Acerca de',
    navSettings: 'Ajustes',
    signIn: 'Iniciar sesión',
    account: 'Cuenta',
    heroTitle: 'El contenedor correcto en segundos',
    heroSubtitle:
      'Toma o sube una foto de un residuo para identificar su material y recibir una guía clara de reciclaje.',
    takePhoto: 'Tomar foto',
    uploadImage: 'Subir imagen',
    dropHint: 'O arrastra y suelta una imagen aquí',
    fileSpec: 'JPG, PNG o HEIC hasta 10 MB',
    analyze: 'Analizar',
    analyzing: 'Analizando material…',
    retake: 'Repetir',
    wrongResult: '¿Resultado incorrecto?',
    lowConfidenceTitle: 'Confianza baja',
    lowConfidenceMessage:
      "We're not sure. Please check the label or try a clearer photo",
    topPredictions: '3 probabilidades principales',
    disposalTip: 'Consejo de reciclaje',
    confidence: 'Confianza',
    sampleItemsTitle: 'Probar con un ejemplo',
    classes: {
      cardboard: 'Cartón',
      glass: 'Vidrio',
      metal: 'Metal',
      paper: 'Papel',
      plastic: 'Plástico',
      trash: 'Basura',
    },
  },
  fr: {
    navScan: 'Scanner',
    navHistory: 'Historique',
    navAbout: 'À propos',
    navSettings: 'Paramètres',
    signIn: 'Connexion',
    account: 'Compte',
    heroTitle: 'Le bon bac en quelques secondes',
    heroSubtitle:
      "Prenez ou importez la photo d'un déchet pour identifier sa matière et obtenir le bon geste de tri.",
    takePhoto: 'Prendre une photo',
    uploadImage: 'Importer une image',
    dropHint: 'Ou glissez-déposez une image dans cette zone',
    fileSpec: 'JPG, PNG ou HEIC jusqu’à 10 Mo',
    analyze: 'Analyser',
    analyzing: 'Analyse en cours…',
    retake: 'Reprendre',
    wrongResult: 'Résultat incorrect ?',
    lowConfidenceTitle: 'Confiance insuffisante',
    lowConfidenceMessage:
      "We're not sure. Please check the label or try a clearer photo",
    topPredictions: 'Top 3 des probabilités',
    disposalTip: 'Consigne de tri',
    confidence: 'Confiance',
    sampleItemsTitle: 'Tester avec un exemple',
    classes: {
      cardboard: 'Carton',
      glass: 'Verre',
      metal: 'Métal',
      paper: 'Papier',
      plastic: 'Plastique',
      trash: 'Déchets',
    },
  },
  de: {
    navScan: 'Scannen',
    navHistory: 'Verlauf',
    navAbout: 'Über',
    navSettings: 'Einstellungen',
    signIn: 'Anmelden',
    account: 'Konto',
    heroTitle: 'In Sekunden zur richtigen Tonne',
    heroSubtitle:
      'Fotografieren oder laden Sie einen Gegenstand hoch, um das Material zu erkennen und klare Entsorgungstipps zu erhalten.',
    takePhoto: 'Foto aufnehmen',
    uploadImage: 'Bild hochladen',
    dropHint: 'Oder ziehen Sie ein Bild in diesen Bereich',
    fileSpec: 'JPG, PNG oder HEIC bis 10 MB',
    analyze: 'Analysieren',
    analyzing: 'Material wird analysiert…',
    retake: 'Neu aufnehmen',
    wrongResult: 'Falsches Ergebnis?',
    lowConfidenceTitle: 'Geringe Sicherheit',
    lowConfidenceMessage:
      "We're not sure. Please check the label or try a clearer photo",
    topPredictions: 'Top 3 Wahrscheinlichkeiten',
    disposalTip: 'Entsorgungstipp',
    confidence: 'Sicherheit',
    sampleItemsTitle: 'Beispiel testen',
    classes: {
      cardboard: 'Karton',
      glass: 'Glas',
      metal: 'Metall',
      paper: 'Papier',
      plastic: 'Plastik',
      trash: 'Restmüll',
    },
  },
};

export function getMessages(lang: LanguageCode): UIMessages {
  return MESSAGES[lang] || MESSAGES.en;
}
