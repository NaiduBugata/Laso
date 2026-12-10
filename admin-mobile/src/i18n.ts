export type AdminLocale = 'en' | 'dz' | 'ne' | 'hi' | 'bn' | 'te';

export const ADMIN_LANGUAGES: Array<{ code: AdminLocale; label: string; nativeLabel: string }> = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'dz', label: 'Dzongkha', nativeLabel: 'རྫོང་ཁ' },
  { code: 'ne', label: 'Nepali', nativeLabel: 'नेपाली' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు' },
];

type TranslationDict = {
  portalTitle: string;
  signIn: string;
  email: string;
  password: string;
  mfaCode: string;
  dashboard: string;
  operations: string;
  approvals: string;
  finance: string;
  more: string;
  logout: string;
  themeMode: string;
  language: string;
  liveConnected: string;
  refresh: string;
  totalRiders: string;
  totalDrivers: string;
  pendingKyc: string;
  activeRides: string;
  activeParcels: string;
  activeSos: string;
  approve: string;
  reject: string;
};

export const TRANSLATIONS: Record<AdminLocale, TranslationDict> = {
  en: {
    portalTitle: 'LaSO Admin Mobile',
    signIn: 'Sign In',
    email: 'Administrator Email',
    password: 'Password',
    mfaCode: 'MFA Code (if enabled)',
    dashboard: 'Dashboard',
    operations: 'Operations',
    approvals: 'Approvals',
    finance: 'Finance',
    more: 'More',
    logout: 'Logout',
    themeMode: 'Dark Theme',
    language: 'Language',
    liveConnected: 'Live Ops Socket',
    refresh: 'Refresh',
    totalRiders: 'Riders',
    totalDrivers: 'Drivers',
    pendingKyc: 'Pending KYC',
    activeRides: 'Active Rides',
    activeParcels: 'Active Parcels',
    activeSos: 'SOS Alerts',
    approve: 'Approve',
    reject: 'Reject',
  },
  dz: {
    portalTitle: 'LaSO བདག་སྐྱོང་འགྲུལ་འཕྲིན།',
    signIn: 'ནང་འཛུལ།',
    email: 'གློག་འཕྲིན་ཁ་བྱང་།',
    password: 'གསང་ཚིག',
    mfaCode: 'MFA ཨང་གྲངས།',
    dashboard: 'མདུན་ཤོག',
    operations: 'ལག་ལེན།',
    approvals: 'ཆོག་མཆན།',
    finance: 'དངུལ་རྩིས།',
    more: 'ཁ་གསལ།',
    logout: 'ཕྱིར་ཐོན།',
    themeMode: 'མུན་ནག་རྣམ་པ།',
    language: 'སྐད་ཡིག',
    liveConnected: 'ཐད་ཀར་འབྲེལ་མཐུད།',
    refresh: 'བསྐྱར་གསོ།',
    totalRiders: 'འགྲུལ་པ།',
    totalDrivers: 'ཁ་ལོ་པ།',
    pendingKyc: 'སྒུག་བཞིན་པའི་ KYC',
    activeRides: 'ད་ལྟའི་འགྲུལ་བསྐྱོད།',
    activeParcels: 'ཐུམ་སྒྲིལ།',
    activeSos: 'ཉེན་བརྡ།',
    approve: 'ངོས་ལེན།',
    reject: 'ངོས་མི་ལེན།',
  },
  ne: {
    portalTitle: 'LaSO एडमिन मोबाइल',
    signIn: 'साइन इन',
    email: 'प्रशासक इमेल',
    password: 'पासवर्ड',
    mfaCode: 'MFA कोड',
    dashboard: 'ड्यासबोर्ड',
    operations: 'सञ्चालन',
    approvals: 'स्वीकृति',
    finance: 'वित्त',
    more: 'थप',
    logout: 'लग आउट',
    themeMode: 'डार्क थिम',
    language: 'भाषा',
    liveConnected: 'लाइभ सकेट',
    refresh: 'ताजा गर्नुहोस्',
    totalRiders: 'यात्रीहरू',
    totalDrivers: 'चालकहरू',
    pendingKyc: 'पेन्डिङ KYC',
    activeRides: 'सक्रिय सवारी',
    activeParcels: 'पार्सलहरू',
    activeSos: 'SOS अलर्ट',
    approve: 'स्वीकृत',
    reject: 'अस्वीकृत',
  },
  hi: {
    portalTitle: 'LaSO एडमिन मोबाइल',
    signIn: 'साइन इन करें',
    email: 'एडमिन ईमेल',
    password: 'पासवर्ड',
    mfaCode: 'MFA कोड',
    dashboard: 'डैशबोर्ड',
    operations: 'ऑपरेशंस',
    approvals: 'स्वीकृतियां',
    finance: 'वित्त',
    more: 'अधिक',
    logout: 'लॉगआउट',
    themeMode: 'डार्क थीम',
    language: 'भाषा',
    liveConnected: 'लाइव सॉकेट',
    refresh: 'रिफ्रेश',
    totalRiders: 'राइडर्स',
    totalDrivers: 'ड्राइवर',
    pendingKyc: 'लंबित KYC',
    activeRides: 'सक्रिय राइड्स',
    activeParcels: 'पार्सल',
    activeSos: 'SOS अलर्ट',
    approve: 'स्वीकृत करें',
    reject: 'अस्वीकार करें',
  },
  bn: {
    portalTitle: 'LaSO অ্যাডমিন মোবাইল',
    signIn: 'সাইন ইন',
    email: 'অ্যাডমিন ইমেইল',
    password: 'পাসওয়ার্ড',
    mfaCode: 'MFA কোড',
    dashboard: 'ড্যাশবোর্ড',
    operations: 'অপারেশনস',
    approvals: 'অনুমোদন',
    finance: 'অর্থ',
    more: 'আরও',
    logout: 'লগআউট',
    themeMode: 'ডার্ক থিম',
    language: 'ভাষা',
    liveConnected: 'লাইভ সকেট',
    refresh: 'রিফ্রেশ',
    totalRiders: 'রাইডার',
    totalDrivers: 'ড্রাইভার',
    pendingKyc: 'অপেক্ষমান KYC',
    activeRides: 'সক্রিয় রাইড',
    activeParcels: 'পার্সেল',
    activeSos: 'SOS সতর্কতা',
    approve: 'অনুমোদন',
    reject: 'প্রত্যাখ্যান',
  },
  te: {
    portalTitle: 'LaSO అడ్మిన్ మొబైల్',
    signIn: 'సైన్ ఇన్',
    email: 'అడ్మిన్ ఇమెయిల్',
    password: 'పాస్‌వర్డ్',
    mfaCode: 'MFA కోడ్',
    dashboard: 'డ్యాష్‌బోర్డ్',
    operations: 'ఆపరేషన్స్',
    approvals: 'ఆమోదాలు',
    finance: 'ఫైనాన్స్',
    more: 'మరిన్ని',
    logout: 'లాగౌట్',
    themeMode: 'డార్క్ థీమ్',
    language: 'భాష',
    liveConnected: 'లైవ్ సాకెట్',
    refresh: 'రిఫ్రెష్',
    totalRiders: 'రైడర్లు',
    totalDrivers: 'డ్రైవర్లు',
    pendingKyc: 'పెండింగ్ KYC',
    activeRides: 'యాక్టివ్ రైడ్స్',
    activeParcels: 'పార్సెల్స్',
    activeSos: 'SOS అలర్ట్',
    approve: 'ఆమోదించు',
    reject: 'తిరస్కరించు',
  },
};
