export type GuessStoreId = 'haraj' | 'amazon' | 'noon' | 'shein' | 'aliexpress';

export type GuessCategoryId =
  | 'phones'
  | 'electronics'
  | 'gaming'
  | 'cars'
  | 'home'
  | 'fashion'
  | 'watches'
  | 'perfumes'
  | 'furniture'
  | 'sports';

export interface GuessStoreInfo {
  id: GuessStoreId;
  name: string;
  shortName: string;
  badgeClass: string;
  accentHex: string;
  subtitle: string;
  logoSrc?: string;
}

export interface GuessCategoryInfo {
  id: GuessCategoryId;
  name: string;
  shortName: string;
  iconSrc: string;
}

export interface GuessPriceProduct {
  id: string;
  storeId: GuessStoreId;
  categoryId: GuessCategoryId;
  title: string;
  modelKey: string;
  brand: string;
  priceSar: number;
  specs: string[];
  condition: string;
  imageUrl?: string;
  fallbackImageUrl?: string;
  productUrl?: string;
  cityOrSeller?: string;
  isLive?: boolean;
}

export function buildStoreProductUrl(storeId: GuessStoreId, query: string): string {
  const q = encodeURIComponent(query.trim());
  switch (storeId) {
    case 'haraj':
      return `https://haraj.com.sa/search/${q}`;
    case 'noon':
      return `https://www.noon.com/saudi-en/search/?q=${q}`;
    case 'shein':
      return `https://ar.shein.com/pdsearch/${q}/`;
    case 'aliexpress':
      return `https://ar.aliexpress.com/wholesale?SearchText=${q}`;
    case 'amazon':
    default:
      return `https://www.amazon.sa/s?k=${q}`;
  }
}

export const GUESS_STORES: GuessStoreInfo[] = [
  {
    id: 'haraj',
    name: 'حراج',
    shortName: 'حراج',
    badgeClass: 'bg-[#1073C0] text-white',
    accentHex: '#1073C0',
    subtitle: 'عروض مباشرة ومستعملة ونظيفة',
    logoSrc: '/assets/guess_price/store_haraj.png',
  },
  {
    id: 'amazon',
    name: 'أمازون السعودية',
    shortName: 'أمازون',
    badgeClass: 'bg-[#131921] text-[#FF9900]',
    accentHex: '#FF9900',
    subtitle: 'منتجات أصلية بشحن سريع',
    logoSrc: '/assets/guess_price/store_amazon.png',
  },
  {
    id: 'noon',
    name: 'نون',
    shortName: 'نون',
    badgeClass: 'bg-[#FEEE00] text-[#404553]',
    accentHex: '#E0C800',
    subtitle: 'إكسبرس وبائعين معتمدين',
    logoSrc: '/assets/guess_price/store_noon.png',
  },
  {
    id: 'shein',
    name: 'شي إن',
    shortName: 'شي إن',
    badgeClass: 'bg-[#18181B] text-white',
    accentHex: '#18181B',
    subtitle: 'موضة ومنتجات يومية عصرية',
    logoSrc: '/assets/guess_price/store_shein.png',
  },
  {
    id: 'aliexpress',
    name: 'علي إكسبرس',
    shortName: 'علي إكسبرس',
    badgeClass: 'bg-[#E62E04] text-white',
    accentHex: '#E62E04',
    subtitle: 'منتجات عالمية بأسعار الجملة',
  },
];

export const GUESS_CATEGORIES: GuessCategoryInfo[] = [
  { id: 'phones', name: 'الجوالات والأجهزة الذكية', shortName: 'الجوالات', iconSrc: '/assets/guess_price/cat_phones.png' },
  { id: 'electronics', name: 'اللابتوبات والتقنية', shortName: 'التقنية', iconSrc: '/assets/guess_price/cat_electronics.png' },
  { id: 'gaming', name: 'الألعاب والكونسول', shortName: 'الألعاب', iconSrc: '/assets/guess_price/cat_gaming.png' },
  { id: 'cars', name: 'السيارات ومستلزماتها', shortName: 'السيارات', iconSrc: '/assets/guess_price/cat_cars.png' },
  { id: 'home', name: 'الأجهزة المنزلية', shortName: 'المنزل', iconSrc: '/assets/guess_price/cat_home.png' },
  { id: 'fashion', name: 'الملابس والأزياء', shortName: 'الأزياء', iconSrc: '/assets/guess_price/cat_fashion.png' },
  { id: 'watches', name: 'الساعات والإكسسوارات', shortName: 'الساعات', iconSrc: '/assets/guess_price/cat_watches.png' },
  { id: 'perfumes', name: 'العطور والجمال', shortName: 'العطور', iconSrc: '/assets/guess_price/cat_perfumes.png' },
  { id: 'furniture', name: 'الأثاث والديكور', shortName: 'الأثاث', iconSrc: '/assets/guess_price/cat_furniture.png' },
  { id: 'sports', name: 'الرياضة واللياقة', shortName: 'الرياضة', iconSrc: '/assets/guess_price/cat_sports.png' },
];

export const GUESS_STORE_MAP: Record<GuessStoreId, GuessStoreInfo> = Object.fromEntries(
  GUESS_STORES.map((s) => [s.id, s])
) as Record<GuessStoreId, GuessStoreInfo>;

export const GUESS_CATEGORY_MAP: Record<GuessCategoryId, GuessCategoryInfo> = Object.fromEntries(
  GUESS_CATEGORIES.map((c) => [c.id, c])
) as Record<GuessCategoryId, GuessCategoryInfo>;

const SAUDI_CITIES = ['الرياض', 'جدة', 'الدمام', 'مكة المكرمة', 'المدينة المنورة', 'الخبر', 'أبها', 'تبوك', 'بريدة', 'الطائف'];

interface BaseModelSpec {
  brand: string;
  model: string;
  basePrice: number;
  variants: [string, string, string, string];
  colors: [string, string];
  specs: string[];
}

// 10 categories × 25 distinct real-world models each = 250 distinct base products.
// Multiplied by 5 stores × 4 variants × 2 finishes = 10,000 unique listings.
const CATEGORY_SEED_DATA: Record<GuessCategoryId, BaseModelSpec[]> = {
  phones: [
    { brand: 'Apple', model: 'iPhone 16 Pro Max', basePrice: 5499, variants: ['256 جيجا', '512 جيجا', '1 تيرابايت', '256 جيجا - ضمان حاسبات العرب'], colors: ['تيتانيوم صحراوي', 'تيتانيوم أسود'], specs: ['شاشة OLED 6.9 إنش 120Hz', 'معالج A18 Pro', 'كاميرا 48MP مع تقريب بصري 5x'] },
    { brand: 'Apple', model: 'iPhone 16 Pro', basePrice: 4699, variants: ['128 جيجا', '256 جيجا', '512 جيجا', '1 تيرابايت'], colors: ['تيتانيوم طبيعي', 'تيتانيوم أبيض'], specs: ['شاشة 6.3 إنش ProMotion', 'زر تحكم بالكاميرا', 'تصوير فيديو 4K 120fps'] },
    { brand: 'Apple', model: 'iPhone 16', basePrice: 3699, variants: ['128 جيجا', '256 جيجا', '512 جيجا', '256 جيجا - شريحتين'], colors: ['أزرق فائق', 'أخضر مائي'], specs: ['شريحة A18 السريعة', 'زر الإجراءات Action Button', 'شحن MagSafe لاسلكي'] },
    { brand: 'Apple', model: 'iPhone 15 Pro', basePrice: 4199, variants: ['128 جيجا', '256 جيجا', '512 جيجا', '256 جيجا - ضمان الوكيل'], colors: ['تيتانيوم أزرق', 'تيتانيوم رمادي'], specs: ['هيكل تيتانيوم خفيف', 'معالج A17 Pro', 'منفذ USB-C سريع'] },
    { brand: 'Apple', model: 'iPhone 14', basePrice: 2799, variants: ['128 جيجا', '256 جيجا', '512 جيجا', '128 جيجا - نسخة الشرق الأوسط'], colors: ['أسود منتصف الليل', 'ضوء النجوم'], specs: ['شاشة Super Retina XDR 6.1 إنش', 'كاميرا مزدوجة 12MP', 'مقاومة ماء IP68'] },
    { brand: 'Apple', model: 'iPhone 13 Mini', basePrice: 2299, variants: ['128 جيجا', '256 جيجا', '512 جيجا', '128 جيجا - بطارية ممتازة'], colors: ['أخضر داكن', 'أحمر'], specs: ['حجم مدمج 5.4 إنش', 'معالج A15 Bionic', 'ميزة السينمائي في الفيديو'] },
    { brand: 'Samsung', model: 'Galaxy S25 Ultra', basePrice: 5399, variants: ['256 جيجا / 12 رام', '512 جيجا / 12 رام', '1 تيرابايت / 12 رام', '512 جيجا - ضمان السعودية'], colors: ['تيتانيوم فضي أزرق', 'تيتانيوم أسود'], specs: ['معالج Snapdragon 8 Elite', 'كاميرا 200MP مع S Pen', 'مزايا Galaxy AI المتكاملة'] },
    { brand: 'Samsung', model: 'Galaxy S24 Ultra', basePrice: 4399, variants: ['256 جيجا / 12 رام', '512 جيجا / 12 رام', '1 تيرابايت / 12 رام', '256 جيجا - مع كفر أصلي'], colors: ['رمادي تيتانيوم', 'بنفسجي تيتانيوم'], specs: ['شاشة Dynamic AMOLED 2X 6.8 إنش', 'زجاج مقاوم للانعكاس', 'بطارية 5000mAh'] },
    { brand: 'Samsung', model: 'Galaxy Z Fold 6', basePrice: 6699, variants: ['256 جيجا', '512 جيجا', '1 تيرابايت', '512 جيجا - 5G'], colors: ['فضي ظلي', 'كحلي داكن'], specs: ['شاشة قابلة للطي 7.6 إنش', 'مقاومة ماء IP48', 'ذاكرة عشوائية 12 جيجا'] },
    { brand: 'Samsung', model: 'Galaxy Z Flip 6', basePrice: 3899, variants: ['256 جيجا', '512 جيجا', '256 جيجا - مع حافظة', '512 جيجا - ضمان الوكيل'], colors: ['أزرق فاتح', 'أصفر باستيل'], specs: ['شاشة خارجية FlexWindow 3.4 إنش', 'كاميرا رئيسية 50MP', 'بطارية 4000mAh'] },
    { brand: 'Samsung', model: 'Galaxy S24 FE', basePrice: 2399, variants: ['128 جيجا / 8 رام', '256 جيجا / 8 رام', '256 جيجا - شريحتين', '128 جيجا - ضمان الوكيل'], colors: ['أزرق ناعم', 'جرافيت'], specs: ['شاشة AMOLED 6.7 إنش 120Hz', 'معالج Exynos 2400e', 'تصوير ليلي محسّن'] },
    { brand: 'Samsung', model: 'Galaxy A55 5G', basePrice: 1499, variants: ['128 جيجا / 8 رام', '256 جيجا / 8 رام', '256 جيجا / 12 رام', '256 جيجا - شريحتين'], colors: ['كحلي جليدي', 'أرجواني ليلكي'], specs: ['إطار ألمنيوم IP67', 'شاشة Super AMOLED 6.6 إنش', 'مثبت بصري OIS'] },
    { brand: 'Samsung', model: 'Galaxy A35 5G', basePrice: 1099, variants: ['128 جيجا / 8 رام', '256 جيجا / 8 رام', '128 جيجا / 6 رام', '256 جيجا - نسخة محلية'], colors: ['أزرق سماوي', 'أسود لامع'], specs: ['بطارية 5000mAh', 'كاميرا ثلاثية 50MP', 'تحديثات 4 سنوات'] },
    { brand: 'Xiaomi', model: 'Xiaomi 14 Ultra', basePrice: 4299, variants: ['512 جيجا / 16 رام', '1 تيرابايت / 16 رام', '512 جيجا مع طقم التصوير', '512 جيجا - عالمي'], colors: ['أسود جلد', 'أبيض كلاسيكي'], specs: ['عدسات Leica رباعية 50MP', 'شحن سريع 90W', 'شاشة AMOLED 2K'] },
    { brand: 'Xiaomi', model: 'Redmi Note 13 Pro+', basePrice: 1399, variants: ['256 جيجا / 8 رام', '512 جيجا / 12 رام', '512 جيجا - شاحن 120W', '256 جيجا - 5G'], colors: ['بنفسجي أورورا', 'أسود ليلي'], specs: ['كاميرا 200MP بدقة فائقة', 'شحن خارق 120W', 'مقاومة ماء IP68'] },
    { brand: 'Xiaomi', model: 'POCO F6 Pro', basePrice: 1899, variants: ['256 جيجا / 12 رام', '512 جيجا / 12 رام', '1 تيرابايت / 16 رام', '512 جيجا - إصدار الألعاب'], colors: ['أسود فحمي', 'أبيض رملي'], specs: ['معالج Snapdragon 8 Gen 2', 'شاشة 120Hz WQHD+', 'شحن 120W'] },
    { brand: 'Honor', model: 'Magic 6 Pro', basePrice: 3699, variants: ['512 جيجا / 12 رام', '512 جيجا - ضمان أكسيوم', '256 جيجا / 12 رام', '512 جيجا - 5G'], colors: ['أخضر إبي', 'أسود لامع'], specs: ['بطارية 5600mAh', 'كاميرا بيرسكوب 180MP', 'شاشة منحنية 120Hz'] },
    { brand: 'Honor', model: 'Honor 200 Pro', basePrice: 2399, variants: ['512 جيجا / 12 رام', '512 جيجا - مع سماعات', '256 جيجا / 12 رام', '512 جيجا - نسخة رسمية'], colors: ['أبيض قمر', 'أزرق محيطي'], specs: ['وضع بورتريه Studio Harcourt', 'شحن سريع 100W', 'شاشة مريحة للعين'] },
    { brand: 'Honor', model: 'Magic V3 Foldable', basePrice: 6499, variants: ['512 جيجا / 12 رام', '512 جيجا - مع قلم', '512 جيجا - نسخة السعودية', '1 تيرابايت / 16 رام'], colors: ['بني محمر', 'أسود كربوني'], specs: ['أنحف هاتف قابل للطي 9.2 ملم', 'بطارية سيليكون 5150mAh', 'مقاوم للماء IPX8'] },
    { brand: 'Google', model: 'Pixel 9 Pro XL', basePrice: 4499, variants: ['128 جيجا', '256 جيجا', '512 جيجا', '256 جيجا - مفتوح الشبكات'], colors: ['أبيض خزفي', 'أسود أوبسيديان'], specs: ['معالج Tensor G4', 'شاشة Super Actua 6.8 إنش', 'تحديثات 7 سنوات'] },
    { brand: 'Google', model: 'Pixel 8a', basePrice: 1999, variants: ['128 جيجا', '256 جيجا', '128 جيجا - ضمان عالمي', '256 جيجا - مفتوح'], colors: ['أزرق خليج', 'أخضر نعناعي'], specs: ['تصوير ليلي مذهل', 'مزايا تحرير الصور الذكية', 'شاشة 120Hz Actua'] },
    { brand: 'Huawei', model: 'Pura 70 Ultra', basePrice: 4599, variants: ['512 جيجا / 16 رام', '1 تيرابايت / 16 رام', '512 جيجا - ضمان الوكيل', '512 جيجا - شريحتين'], colors: ['أخضر زمردي', 'بني فاخر'], specs: ['عدسة 1 إنش قابلة للتمدد', 'شحن سلكي 100W', 'زجاج Kunlun مقاوم للكسر'] },
    { brand: 'OnePlus', model: 'OnePlus 12', basePrice: 3199, variants: ['256 جيجا / 12 رام', '512 جيجا / 16 رام', '512 جيجا - عالمي', '512 جيجا - شاحن 100W'], colors: ['أخضر رخامي', 'أسود حريري'], specs: ['كاميرات Hasselblad', 'بطارية 5400mAh', 'سطوع 4500 شمعة'] },
    { brand: 'Nothing', model: 'Nothing Phone (2a)', basePrice: 1299, variants: ['128 جيجا / 8 رام', '256 جيجا / 12 رام', '256 جيجا - Special Edition', '128 جيجا - شفاف'], colors: ['أسود شفاف', 'أبيض حليبي'], specs: ['إضاءة Glyph خلفية', 'شاشة AMOLED 120Hz', 'واجهة Nothing OS نظيفة'] },
    { brand: 'ASUS', model: 'ROG Phone 8 Pro', basePrice: 4499, variants: ['512 جيجا / 16 رام', '1 تيرابايت / 24 رام', '512 جيجا مع مروحة تبريد', '1 تيرابايت - إصدار الألعاب'], colors: ['أسود فانتوم', 'رمادي معدني'], specs: ['شاشة 165Hz LTPO', 'أزرار لمس جانبية AirTrigger', 'شاشة AniMe Vision خلفية'] },
  ],
  electronics: [
    { brand: 'Apple', model: 'MacBook Air 15" M3', basePrice: 5499, variants: ['256 جيجا / 8 رام', '512 جيجا / 16 رام', '1 تيرابايت / 16 رام', '512 جيجا - كيبورد عربي'], colors: ['منتصف الليل', 'ضوء النجوم'], specs: ['شريحة Apple M3', 'بطارية 18 ساعة', 'شاشة Liquid Retina 15.3 إنش'] },
    { brand: 'Apple', model: 'MacBook Pro 14" M4 Pro', basePrice: 8799, variants: ['512 جيجا / 24 رام', '1 تيرابايت / 24 رام', '1 تيرابايت / 36 رام', '512 جيجا - كيبورد عربي'], colors: ['أسود فلكي', 'فضي'], specs: ['شاشة XDR 120Hz', 'منافذ Thunderbolt 5', 'أداء احترافي للمونتاج والبرمجة'] },
    { brand: 'Apple', model: 'iPad Pro 13" M4', basePrice: 5399, variants: ['256 جيجا Wi-Fi', '512 جيجا Wi-Fi', '512 جيجا 5G', '1 تيرابايت Wi-Fi'], colors: ['أسود فلكي', 'فضي'], specs: ['شاشة Tandem OLED', 'سمك 5.1 ملم فائق النحافة', 'معالج Apple M4'] },
    { brand: 'Apple', model: 'iPad Air 11" M2', basePrice: 2599, variants: ['128 جيجا Wi-Fi', '256 جيجا Wi-Fi', '256 جيجا 5G', '512 جيجا Wi-Fi'], colors: ['أزرق سماوي', 'رمادي فلكي'], specs: ['دعم Apple Pencil Pro', 'شريحة M2 السريعة', 'كاميرا أمامية عرضية'] },
    { brand: 'Apple', model: 'AirPods Max USB-C', basePrice: 2399, variants: ['نسخة قياسية', 'ضمان حاسبات العرب', 'مع حافظة حماية إضافية', 'نسخة الشرق الأوسط'], colors: ['منتصف الليل', 'برتقالي/بيج'], specs: ['صوت مكاني مع تتبع الرأس', 'إلغاء ضوضاء نشط متقدم', 'هيكل ألمنيوم فاخر'] },
    { brand: 'Dell', model: 'XPS 15 OLED', basePrice: 7299, variants: ['512 جيجا / 16 رام', '1 تيرابايت / 32 رام', '1 تيرابايت / RTX 4060', '2 تيرابايت / 32 رام'], colors: ['فضي بلاتيني', 'جرافيتي داكن'], specs: ['شاشة 3.5K OLED باللمس', 'هيكل ألمنيوم منحوت', 'صوت رباعي السماعات'] },
    { brand: 'Dell', model: 'Inspiron 14 2-in-1', basePrice: 3199, variants: ['512 جيجا / Core i5', '512 جيجا / Core i7', '1 تيرابايت / 16 رام', '512 جيجا مع قلم'], colors: ['فضي ثلجي', 'أزرق رمادي'], specs: ['دوران 360 درجة', 'قارئ بصمة مدمج', 'شحن سريع ExpressCharge'] },
    { brand: 'Lenovo', model: 'ThinkPad X1 Carbon Gen 12', basePrice: 6899, variants: ['512 جيجا / 16 رام', '1 تيرابايت / 32 رام', '1 تيرابايت / Ultra 7', '2 تيرابايت / 32 رام'], colors: ['أسود كربون', 'رمادي معدني'], specs: ['وزن 1.09 كجم', 'معالج Intel Core Ultra', 'متانة عسكرية MIL-STD'] },
    { brand: 'Lenovo', model: 'Yoga Slim 7x Snapdragon', basePrice: 4899, variants: ['512 جيجا / 16 رام', '1 تيرابايت / 16 رام', '1 تيرابايت / 32 رام', '1 تيرابايت - عربي'], colors: ['أزرق كوزميك', 'رمادي فضي'], specs: ['شاشة OLED 14.5 إنش 90Hz', 'بطارية تدوم يوماً كاملاً', 'معالج Snapdragon X Elite'] },
    { brand: 'HP', model: 'Spectre x360 14', basePrice: 5799, variants: ['1 تيرابايت / 16 رام', '1 تيرابايت / 32 رام', '512 جيجا / 16 رام', '2 تيرابايت / OLED'], colors: ['أسود ليلي', 'أزرق رمادي'], specs: ['شاشة OLED 2.8K دوارة', 'كاميرا 9MP ذكية', 'صوت Bang & Olufsen'] },
    { brand: 'ASUS', model: 'Zenbook 14 OLED', basePrice: 4499, variants: ['512 جيجا / Ultra 5', '1 تيرابايت / Ultra 7', '1 تيرابايت / 32 رام', '1 تيرابايت - حقيبة أصلية'], colors: ['أزرق بوندير', 'فضي ضبابي'], specs: ['سمك 14.9 ملم', 'بطارية 75Wh', 'شاشة 120Hz OLED'] },
    { brand: 'Sony', model: 'WH-1000XM5 Headphones', basePrice: 1399, variants: ['إصدار قياسي', 'مع حافظة سفر', 'نسخة الشرق الأوسط', 'بضمان سنتين'], colors: ['أسود مطفي', 'فضي بلاتيني'], specs: ['أقوى عزل ضوضاء', 'بطارية 30 ساعة', 'دعم LDAC وMultipoint'] },
    { brand: 'Sony', model: 'Alpha A7 IV Camera', basePrice: 9499, variants: ['بودي فقط', 'مع عدسة 28-70mm', 'مع عدسة 24-70mm', 'مع بطارية إضافية'], colors: ['أسود احترافي', 'أسود - ضمان الوكيل'], specs: ['مستشعر Full-Frame 33MP', 'فيديو 4K 60p 10-bit', 'فوكس تتبع عين فوري'] },
    { brand: 'Bose', model: 'QuietComfort Ultra', basePrice: 1649, variants: ['نسخة قياسية', 'نسخة السفر', 'مع كيبل صوت', 'ضمان محلي'], colors: ['أبيض دخاني', 'أسود كلاسيكي'], specs: ['صوت مكاني غامر', 'عزل ضوضاء ثلاثي الأوضاع', 'وسائد فاخرة مريحة'] },
    { brand: 'LG', model: 'OLED C4 Smart TV 65"', basePrice: 6499, variants: ['مقاس 55 بوصة', 'مقاس 65 بوصة', 'مقاس 77 بوصة', '65 بوصة مع حامل'], colors: ['أسود نحيف', 'رمادي تيتانيوم'], specs: ['دقة 4K OLED 144Hz', 'معالج Alpha 9 Gen 7', '4 منافذ HDMI 2.1'] },
    { brand: 'Samsung', model: 'Odyssey G9 OLED 49"', basePrice: 5499, variants: ['نسخة G93SC', 'نسخة G95SC الذكية', '240Hz - ضمان سنتين', 'مع ذراع تثبيت'], colors: ['فضي معدني', 'أبيض وأسود'], specs: ['شاشة منحنية فائقة العرض', 'استجابة 0.03ms', 'دقة Dual QHD'] },
    { brand: 'DJI', model: 'Osmo Pocket 3', basePrice: 2499, variants: ['النسخة الأساسية', 'حزمة Creator Combo', 'مع ذاكرة 256GB', 'مع فلتر ND'], colors: ['أسود فحمي', 'رمادي مطفي'], specs: ['حساس CMOS مقاس 1 إنش', 'تصوير 4K 120 إطار', 'شاشة دوارة باللمس'] },
    { brand: 'DJI', model: 'Mini 4 Pro Drone', basePrice: 3699, variants: ['مع ريموت RC-N2', 'مع ريموت RC 2 بشاشة', 'Fly More Combo', 'Fly More Plus'], colors: ['رمادي خفيف', 'رمادي مع شنطة'], specs: ['وزن تحت 249 جرام', 'حساسات تفادي عوائق 360°', 'تصوير عمودي 4K HDR'] },
    { brand: 'GoPro', model: 'HERO 13 Black', basePrice: 1699, variants: ['الكاميرا فقط', 'Creator Edition', 'مع بطاريتين إضافيتين', 'مع عصا تثبيت'], colors: ['أسود أكشن', 'أسود مطفي'], specs: ['تثبيت فيديو HyperSmooth 6.0', 'مقاومة ماء حتى 10 متر', 'عدسات HB-Series القابلة للتبديل'] },
    { brand: 'Canon', model: 'EOS R6 Mark II', basePrice: 8999, variants: ['بودي فقط', 'مع عدسة 24-105mm', 'مع عدسة 50mm f/1.8', 'عدة تصوير كاملة'], colors: ['أسود احترافي', 'أسود - ضمان جرير'], specs: ['حساس 24.2MP Full-Frame', 'فيديو 4K 60p بدون قص', 'تثبيت داخلي 8 وقفات'] },
    { brand: 'Anker', model: 'Prime Power Bank 27650mAh', basePrice: 649, variants: ['250W شحن سريع', 'مع قاعدة شحن', 'نسخة السفر المعتمدة', 'مع كيبل USB-C 240W'], colors: ['رمادي فضائي', 'أسود معدني'], specs: ['قدرة 250 واط إجمالية', 'شاشة رقمية ذكية', 'يشحن اللابتوب والجوال معاً'] },
    { brand: 'Logitech', model: 'MX Master 3S Mouse', basePrice: 419, variants: ['نسخة قياسية', 'نسخة Mac', 'مع حقيبة حمل', 'مع ماوس باد'], colors: ['جرافيتي', 'رمادي فاتح'], specs: ['حساس 8000 DPI يعمل على الزجاج', 'عجلة MagSpeed مغناطيسية', 'نقرات هادئة جداً'] },
    { brand: 'Kindle', model: 'Paperwhite Signature', basePrice: 799, variants: ['32 جيجا بدون إعلانات', '16 جيجا قياسي', 'مع غلاف مغناطيسي', 'نسخة 2024'], colors: ['أسود', 'أخضر ميتاليك'], specs: ['شاشة 7 إنش بدون وهج', 'إضاءة دافئة تلقائية', 'شحن لاسلكي ومقاوم للماء'] },
    { brand: 'Keychron', model: 'Q1 Max Mechanical Keyboard', basePrice: 899, variants: ['سويتش بني', 'سويتش أحمر', 'سويتش Banana', 'تخطيط 75%'], colors: ['أسود كربون', 'أبيض صخري'], specs: ['هيكل ألمنيوم CNC كامل', 'لاسلكي 2.4GHz وBluetooth', 'دعم Mac وWindows'] },
    { brand: 'Synology', model: 'DiskStation DS224+ NAS', basePrice: 1499, variants: ['بدون هاردسكات', 'مع هاردين 4TB', 'مع هاردين 8TB', 'ترقية رام 6GB'], colors: ['أسود مطفي', 'أسود مع كابلات'], specs: ['منفذي شبكات 1GbE', 'نسخ احتياطي للصور والملفات', 'سحابة منزلية خاصة'] },
  ],
  gaming: [
    { brand: 'Sony', model: 'PlayStation 5 Slim', basePrice: 2099, variants: ['نسخة القرص 1TB', 'نسخة رقمية 1TB', 'مع يد تحكم إضافية', 'حزمة EA FC'], colors: ['أبيض كلاسيكي', 'أسود منتصف الليل'], specs: ['تخزين SSD 1TB', 'دعم 4K حتى 120 إطار', 'صوت ثلاثي الأبعاد'] },
    { brand: 'Sony', model: 'PlayStation 5 Pro', basePrice: 3199, variants: ['تخزين 2TB', 'مع قارئ أقراص', 'مع ستاند عمودي', 'مع يد DualSense Edge'], colors: ['أبيض ناصع', 'نسخة 30th Anniversary'], specs: ['تقنية PSSR لرفع الدقة بالذكاء الاصطناعي', 'تتبع أشعة مضاعف', 'دعم Wi-Fi 7'] },
    { brand: 'Sony', model: 'PlayStation Portal Remote', basePrice: 899, variants: ['إصدار قياسي', 'مع حقيبة حمل', 'مع واقي شاشة', 'نسخة منتصف الليل'], colors: ['أبيض', 'أسود ليلي'], specs: ['شاشة LCD 8 إنش 1080p', 'مزايا يد DualSense كاملة', 'لعب PS5 عبر الواي فاي'] },
    { brand: 'Sony', model: 'DualSense Edge Controller', basePrice: 899, variants: ['إصدار قياسي', 'مع علبة الشحن الصلبة', 'مع أغطية عصي إضافية', 'نسخة رسمية'], colors: ['أبيض وأسود', 'أسود كامل'], specs: ['أزرار خلفية قابلة للبرمجة', 'وحدات عصي قابلة للتبديل', 'حساسيات زناد مخصصة'] },
    { brand: 'Microsoft', model: 'Xbox Series X', basePrice: 2149, variants: ['نسخة 1TB بقرص', 'نسخة 2TB Galaxy', 'مع يد إضافية', 'نسخة رقمية أبيض'], colors: ['أسود كربون', 'أبيض روبوت'], specs: ['قوة 12 تيرافلوبس', 'Quick Resume للألعاب', 'تخزين NVMe سريع'] },
    { brand: 'Microsoft', model: 'Xbox Series S', basePrice: 1199, variants: ['نسخة 512GB أبيض', 'نسخة 1TB أسود', 'مع اشتراك Game Pass', 'مع يد إضافية'], colors: ['أبيض', 'أسود كربوني'], specs: ['حجم صغير مدمج', 'أداء 1440p حتى 120fps', 'اقتصادي ومناسب للتنقل'] },
    { brand: 'Nintendo', model: 'Switch OLED', basePrice: 1349, variants: ['إصدار قياسي 64GB', 'إصدار Zelda الخاص', 'إصدار Mario الأحمر', 'مع ذاكرة 256GB'], colors: ['أبيض ناصع', 'أحمر وأزرق نيون'], specs: ['شاشة OLED زاهية 7 إنش', 'تخزين 64 جيجا', 'ثلاثة أوضاع لعب'] },
    { brand: 'Nintendo', model: 'Switch Lite Handheld', basePrice: 849, variants: ['إصدار قياسي', 'إصدار Hyrule الذهبي', 'مع حقيبة حماية', 'مع كرت 128GB'], colors: ['فيروزي', 'رمادي'], specs: ['مخصص للعب المحمول', 'وزن خفيف جداً', 'مكتبة ألعاب نينتندو'] },
    { brand: 'ASUS', model: 'ROG Ally X Handheld', basePrice: 3299, variants: ['1 تيرابايت / 24 رام', '2 تيرابايت / 24 رام', 'مع حقيبة أصلية', 'مع قاعدة Dock'], colors: ['أسود قتالي', 'أسود مع شاحن'], specs: ['بطارية 80Wh', 'معالج Ryzen Z1 Extreme', 'شاشة 120Hz VRR'] },
    { brand: 'Valve', model: 'Steam Deck OLED', basePrice: 2599, variants: ['512 جيجا', '1 تيرابايت', '1 تيرابايت مضاد للوهج', 'مع كرت 512GB'], colors: ['أسود برتقالي', 'إصدار محدود'], specs: ['شاشة HDR OLED 7.4 إنش', 'معدل تحديث 90Hz', 'Wi-Fi 6E فائق السرعة'] },
    { brand: 'Lenovo', model: 'Legion Go Handheld', basePrice: 2999, variants: ['512 جيجا', '1 تيرابايت', '1 تيرابايت مع حقيبة', 'ضمان محلي'], colors: ['أسود ظلي', 'جرافيت'], specs: ['شاشة كبيرة 8.8 إنش 144Hz', 'أيادي قابلة للفصل', 'مسند مدمج بالخلف'] },
    { brand: 'NVIDIA', model: 'RTX 4080 Super 16GB', basePrice: 4899, variants: ['ASUS TUF Gaming', 'Gigabyte Gaming OC', 'MSI Gaming X Slim', 'ROG Strix White'], colors: ['أسود تيتانيوم', 'أبيض جليدي'], specs: ['ذاكرة 16GB GDDR6X', 'تقنية DLSS 3.5', 'تبريد ثلاثي المراوح'] },
    { brand: 'NVIDIA', model: 'RTX 4070 Ti Super', basePrice: 3799, variants: ['MSI Ventus 3X', 'Gigabyte Windforce', 'ASUS Dual OC', 'Zotac Trinity'], colors: ['أسود', 'أبيض'], specs: ['ذاكرة 16GB GDDR6X', 'مثالي لدقة 1440p و4K', 'دعم تتبع الأشعة'] },
    { brand: 'AMD', model: 'Ryzen 7 9800X3D CPU', basePrice: 2199, variants: ['بوكس رسمي', 'مع مبرد مائي 240mm', 'نسخة Tray', 'مع لوحة أم B650'], colors: ['معدني قياسي', 'علبة برتقالية'], specs: ['أقوى معالج للألعاب', 'تقنية 3D V-Cache', 'مقبس AM5'] },
    { brand: 'Logitech', model: 'G29 Driving Force Wheel', basePrice: 1199, variants: ['عجلة ودواسات', 'مع ناقل Shifter', 'مع ستاند معدني', 'حزمة السباق'], colors: ['أسود جلد مخيّط', 'لمسات زرقاء'], specs: ['مقاومة Force Feedback', 'تغطية جلد طبيعي', 'دواسات ستانلس ستيل'] },
    { brand: 'Logitech', model: 'G Pro X Superlight 2', basePrice: 649, variants: ['إصدار قياسي', 'نسخة Dex مريحة', 'مع ماوس باد G640', 'ضمان سنتين'], colors: ['أسود', 'أبيض'], specs: ['وزن ريشة 60 جرام', 'معدل استجابة 8000Hz', 'حساس HERO 2'] },
    { brand: 'HyperX', model: 'Cloud III Wireless', basePrice: 649, variants: ['PC وPS5', 'مع ستاند سماعة', 'مع مايكروفون إضافي', 'نسخة رسمية'], colors: ['أسود', 'أسود وأحمر'], specs: ['بطارية 120 ساعة', 'مكبرات 53 ملم', 'وسائد ميموري فوم'] },
    { brand: 'SteelSeries', model: 'Arctis Nova Pro Wireless', basePrice: 1499, variants: ['نسخة PC/PS5', 'نسخة Xbox/PC', 'مع بطاريتين قابلتين للتبديل', 'مع غطاء أذن مبرد'], colors: ['أسود مطفي', 'أبيض'], specs: ['محطة صوت GameDAC لاسلكية', 'إلغاء ضوضاء نشط', 'اتصال مزدوج بالبلوتوث'] },
    { brand: 'Meta', model: 'Quest 3 VR Headset', basePrice: 2299, variants: ['128 جيجا', '512 جيجا', 'مع Elite Strap', 'مع قاعدة شحن'], colors: ['أبيض رمادي', 'أبيض مع حقيبة'], specs: ['واقع مختلط ملون', 'عدسات Pancake حادة', 'Snapdragon XR2 Gen 2'] },
    { brand: 'Razer', model: 'Huntsman V3 Pro TKL', basePrice: 999, variants: ['سويتش أنالوج', 'نسخة Mini 60%', 'نسخة Full Size', 'مع مسند معصم'], colors: ['أسود ألمنيوم', 'أبيض زئبقي'], specs: ['تقنية Rapid Trigger', 'هيكل ألمنيوم مصقول', 'تعديل حساسية الضغطة'] },
    { brand: 'Wooting', model: '60HE+ Keyboard', basePrice: 899, variants: ['تخطيط قياسي', 'مع كيس ألمنيوم', 'سويتش Lekker L45', 'مع كيبل ملفوف'], colors: ['أسود', 'أصفر وأسود'], specs: ['المفضل لدى محترفي FPS', 'سرعة استجابة فائقة', 'برمجة عبر المتصفح'] },
    { brand: 'Elgato', model: 'Stream Deck MK.2', basePrice: 649, variants: ['15 زر LCD', '32 زر XL', '6 أزرار Mini', 'نسخة Stream Deck +'], colors: ['أسود', 'أبيض'], specs: ['اختصارات فورية للبث والمونتاج', 'شاشات مخصصة لكل زر', 'توافق مع OBS'] },
    { brand: 'Secretlab', model: 'Titan Evo Gaming Chair', basePrice: 2299, variants: ['مقاس Regular', 'مقاس XL', 'قماش SoftWeave', 'جلد صناعي فاخر'], colors: ['أسود Stealth', 'رمادي فحمي'], specs: ['دعم قطني 4D مدمج', 'وسادة رأس مغناطيسية', 'ضمان 5 سنوات'] },
    { brand: 'Samsung', model: '990 Pro NVMe 2TB', basePrice: 799, variants: ['1 تيرابايت', '2 تيرابايت', '2 تيرابايت مع Heatsink', '4 تيرابايت'], colors: ['أسود وأحمر', 'هيت سينك أسود'], specs: ['سرعة قراءة 7450MB/s', 'متوافق مع PS5 وPC', 'تبريد ذكي متقدم'] },
    { brand: 'Shure', model: 'MV7+ Podcast Mic', basePrice: 1299, variants: ['المايك فقط', 'مع ذراع مكتب', 'مع ستاند ثقيل', 'عدة بودكاست'], colors: ['أسود', 'أبيض'], specs: ['اتصال USB-C وXLR', 'شريط LED باللمس لكتم الصوت', 'عزل صوت ممتاز'] },
  ],
  cars: [
    { brand: 'Toyota', model: 'Camry GLE / Grande', basePrice: 112000, variants: ['موديل 2024 بنزين', 'موديل 2025 هايبرد', 'موديل 2022 نص فل', 'موديل 2023 فل كامل'], colors: ['أبيض لؤلؤي', 'رمادي صخري'], specs: ['محرك 2.5 لتر اقتصادي', 'شاشة Apple CarPlay', 'كاميرا وحساسات'] },
    { brand: 'Toyota', model: 'Land Cruiser GXR', basePrice: 298000, variants: ['2024 توين تيربو', '2023 فتحة وبصمة', '2022 خليجي نظيف', '2025 وكالة'], colors: ['أبيض لؤلؤي', 'أسود ميتاليك'], specs: ['دفع رباعي مع دفلوك', 'نظام زحف ذكي', 'ثلاجة وتبريد مقاعد'] },
    { brand: 'Toyota', model: 'Hilux GLX Double', basePrice: 118000, variants: ['2024 دبل بنزين', '2023 ديزل تيربو', '2022 عادي نظيف', '2025 أوتوماتيك'], colors: ['أبيض', 'فضي معدني'], specs: ['اعتمادية عالية للبر والعمل', 'صندوق تحميل واسع', 'مكيف خلفي قوي'] },
    { brand: 'Toyota', model: 'RAV4 Hybrid Limited', basePrice: 139000, variants: ['2024 دفع رباعي', '2023 نص فل', '2025 فل كامل', '2022 نظيفة'], colors: ['رمادي معدني', 'أبيض'], specs: ['استهلاك وقود ممتاز جداً', 'دفع رباعي ذكي AWD', 'مثبت سرعة رادار'] },
    { brand: 'Toyota', model: 'Prado TXL / Adventure', basePrice: 215000, variants: ['2024 الشكل الجديد', '2023 V6 نظيف', '2025 وكالة', '2022 ديزل'], colors: ['أبيض لؤلؤي', 'بيج رملي'], specs: ['هيكل قوي للصحراء', 'شاشة 12.3 إنش', 'حزمة أمان Safety Sense'] },
    { brand: 'Nissan', model: 'Patrol Titanium / LE', basePrice: 279000, variants: ['2024 تيتانيوم', '2023 بلاتينيوم', '2022 SE V6', '2025 الشكل الجديد'], colors: ['أبيض لؤلؤي', 'أسود'], specs: ['وضعيات رمال وصخور', 'شاشات خلفية', 'تبريد وتسخين مقاعد'] },
    { brand: 'Nissan', model: 'Altima SR / SV', basePrice: 105000, variants: ['2024 SV', '2023 SR تيربو', '2022 نص فل', '2024 ممشى خفيف'], colors: ['رمادي غامق', 'أبيض'], specs: ['مقاعد Zero Gravity مريحة', 'تشغيل عن بُعد', 'كاميرا 360 درجة'] },
    { brand: 'Hyundai', model: 'Elantra Smart / Comfort', basePrice: 86000, variants: ['2024 سمارت', '2025 فل كامل', '2023 كمفورت', '2022 نظيفة'], colors: ['رمادي أملس', 'كحلي'], specs: ['محرك 2.0 لتر اقتصادي', 'فتحة سقف وشاشة ديجيتال', 'تنبيه النقطة العمياء'] },
    { brand: 'Hyundai', model: 'Sonata Premium', basePrice: 124000, variants: ['2024 الشكل الجديد', '2025 فل كامل', '2023 هايبرد', '2022 سمارت بلس'], colors: ['أسود', 'رمادي مطفي'], specs: ['إضاءة أفقية عصرية', 'سقف بانوراما', 'شاشة منحنية مزدوجة'] },
    { brand: 'Hyundai', model: 'Palisade Calligraphy', basePrice: 198000, variants: ['2024 فل كامل', '2023 ممشى قليل', '2025 وكالة', '2022 AWD'], colors: ['كحلي ليلي', 'أبيض كريمي'], specs: ['ثلاث صفوف مقاعد رحبة', 'تبريد مقاعد أمامية وخلفية', 'نظام صوت Infinity'] },
    { brand: 'KIA', model: 'K5 EX / GT-Line', basePrice: 108000, variants: ['2024 نص فل', '2025 فل كامل', '2023 LX', '2022 GT-Line'], colors: ['رمادي ذئبي', 'أبيض'], specs: ['تصميم رياضي جريء', 'شاحن لاسلكي', 'مقاعد كهربائية'] },
    { brand: 'KIA', model: 'Telluride SX', basePrice: 189000, variants: ['2024 AWD', '2023 فل كامل', '2022 نظيفة', '2024 خليجي'], colors: ['أخضر غابي', 'أسود'], specs: ['محرك 3.8 لتر V6', 'شاشات مزدوجة 12.3 إنش', 'نظام تعليق مريح للعائلة'] },
    { brand: 'Lexus', model: 'ES 350 BB / DD', basePrice: 225000, variants: ['2024 فئة CC', '2023 فئة BB', '2022 فئة DD', '2025 وكالة'], colors: ['لؤلؤي أبيض', 'تيتانيوم سونيك'], specs: ['محرك 3.5 V6 ناعم', 'مقاعد جلد وتبريد', 'سقف بانوراما Mark Levinson'] },
    { brand: 'Lexus', model: 'LX 600 Signature', basePrice: 545000, variants: ['2024 VIP', '2023 سبورت', '2022 خليجي', '2024 ممشى قليل'], colors: ['أسود', 'أبيض لؤلؤي'], specs: ['قمة الفخامة الرباعية', 'هيدروليك متكيف', 'مقاعد مساج خلفية'] },
    { brand: 'Ford', model: 'Taurus Titanium', basePrice: 148000, variants: ['2024 تيتانيوم', '2025 ترند', '2023 أمبيانتي', '2024 ضمان الوكيل'], colors: ['أحمر ياقوتي', 'أبيض'], specs: ['محرك 2.0 تيربو إيكوبوست', 'شاشة عرض 13.2 إنش', 'تثبيت مسار ذكي'] },
    { brand: 'Ford', model: 'F-150 XLT / Lariat', basePrice: 218000, variants: ['2024 XLT 4x4', '2023 لاريات', '2022 غمارتين', '2024 تيربو V6'], colors: ['أسود', 'أزرق معدني'], specs: ['قدرة سحب هائلة', 'حوض ألمنيوم مقاوم للصدأ', 'كاميرا ربط المقطورة'] },
    { brand: 'GMC', model: 'Yukon Denali / SLT', basePrice: 315000, variants: ['2024 دينالي', '2023 SLT قصير', '2022 XL طويل', '2024 ممشى قليل'], colors: ['أسود ميتاليك', 'رمادي'], specs: ['محرك 6.2 لتر V8', 'شاشة عرض HUD', 'مساحة عائلية ضخمة'] },
    { brand: 'Cadillac', model: 'Escalade Sport', basePrice: 445000, variants: ['2023 الجميح', '2024 سبورت بلاتينيوم', '2022 ممشى 40 ألف', '2021 نظيف'], colors: ['أسود أوبسيديان', 'أبيض كريستال'], specs: ['شاشة OLED منحنية 38 إنش', 'نظام صوت AKG 36 سماعة', 'نظام Super Cruise'] },
    { brand: 'Mercedes-Benz', model: 'GLE 450 AMG', basePrice: 385000, variants: ['2023 جفالي', '2024 كت AMG', '2022 وارد ألماني', '2024 بانوراما'], colors: ['رمادي سيلينيت', 'أبيض دايموند'], specs: ['تعليق هوائي AIRMATIC', 'إضاءة محيطية 64 لوناً', 'كاميرا 360° 3D'] },
    { brand: 'Mercedes-Benz', model: 'E300 AMG Line', basePrice: 325000, variants: ['2024 الجيل الجديد', '2023 جفالي', '2022 ممشى قليل', '2024 Superscreen'], colors: ['فضي هاي تك', 'أسود'], specs: ['مقصورة فاخرة بشاشة Superscreen', 'عزل صوتي فائق', 'مساعد قيادة شبه ذاتي'] },
    { brand: 'BMW', model: 'X5 xDrive40i', basePrice: 365000, variants: ['2024 M-Sport', '2023 الناغي', '2022 نظيفة', '2024 بانوراما'], colors: ['أزرق معدني', 'أبيض معدني'], specs: ['محرك 6 سلندر تيربو ناعم', 'شاشة BMW Curved Display', 'ثبات رياضي استثنائي'] },
    { brand: 'Honda', model: 'Accord Sport Turbo', basePrice: 132000, variants: ['2024 هايبرد', '2023 تيربو', '2025 فل كامل', '2022 EX'], colors: ['رمادي لؤلؤي', 'أبيض'], specs: ['مساحة خلفية واسعة جداً', 'نظام Honda Sensing', 'هدوء ممتاز بالطريق السريع'] },
    { brand: 'Mazda', model: 'CX-90 Inline-6', basePrice: 185000, variants: ['2024 Signature', '2024 فل كامل', '2024 نص فل', '2025 وكالة'], colors: ['أحمر مايزدا', 'أبيض'], specs: ['محرك 6 سلندر خطي تيربو', 'تشطيبات خشبية يابانية فاخرة', '3 صفوف مقاعد'] },
    { brand: 'Michelin', model: 'طقم كفرات Primacy 4', basePrice: 1850, variants: ['مقاس 17 إنش (4)', 'مقاس 18 إنش (4)', 'مقاس 19 إنش (4)', 'مقاس 20 إنش (4)'], colors: ['أسود قياسي', 'إنتاج حديث مع ترصيص'], specs: ['هدوء فائق بالطريق', 'ثبات ممتاز وقت المطر', 'ضمان 5 سنوات'] },
    { brand: '70mai', model: 'Dash Cam A810 4K', basePrice: 599, variants: ['أمامية فقط', 'أمامية وخلفية', 'مع ذاكرة 128GB', 'مع وصلة 24 ساعة'], colors: ['أسود مطفي', 'أسود مع فلتر CPL'], specs: ['حساس Sony Starvis 2', 'تصوير ليلي 4K', 'GPS مدمج وتنبيه تصادم'] },
  ],
  home: [
    { brand: 'DeLonghi', model: 'Magnifica Evo Espresso', basePrice: 2399, variants: ['عصا تبخير يدوية', 'نظام LatteCrema', 'مع طاحونة مدمجة', 'ضمان سنتين'], colors: ['أسود', 'فضي تيتانيوم'], specs: ['ضغط 15 بار', 'مطحنة حبوب 13 درجة', 'تنظيف تلقائي'] },
    { brand: 'Sage', model: 'Barista Express Impress', basePrice: 3399, variants: ['ستانلس مصقول', 'مع أدوات باريستا', 'مع ميزان رقمي', 'ضمان سنتين'], colors: ['ستانلس ستيل', 'أسود ترافل'], specs: ['كبس ذكي تلقائي', 'مطحنة مخروطية 25 درجة', 'تحكم حراري PID'] },
    { brand: 'Nespresso', model: 'Vertuo Next', basePrice: 749, variants: ['الجهاز فقط', 'مع خفاقة Aeroccino', 'مع علبة كبسولات', 'ضمان رسمي'], colors: ['أسود مطفي', 'رمادي داكن'], specs: ['تقنية Centrifusion', '5 أحجام أكواب', 'تسخين خلال 30 ثانية'] },
    { brand: 'Dyson', model: 'V15 Detect Absolute', basePrice: 3199, variants: ['حزمة Absolute', 'مع قاعدة جدارية', 'رأس Fluffy Optic', 'ضمان سنتين'], colors: ['ذهبي ونيكل', 'فضي وأزرق'], specs: ['ليزر يكشف الغبار الدقيق', 'شاشة LCD للشفط', 'بطارية 60 دقيقة'] },
    { brand: 'Dyson', model: 'Purifier Big+Quiet', basePrice: 4199, variants: ['إصدار Formaldehyde', 'مع فلتر HEPA إضافي', 'تغطية 100 متر', 'ضمان الوكيل'], colors: ['فضي أزرق', 'نيكل وأبيض'], specs: ['تنقية فائقة الهدوء', 'يدفع الهواء النقي 10 أمتار', 'تحكم عبر التطبيق'] },
    { brand: 'Roborock', model: 'S8 Pro Ultra', basePrice: 4499, variants: ['مع محطة تفريغ', 'مع ممسحات إضافية', 'نسخة الشرق الأوسط', 'مع سائل تنظيف'], colors: ['أبيض', 'أسود'], specs: ['شفط 6000Pa', 'مسح بالاهتزاز الصوتي', 'خرائط LiDAR ذكية'] },
    { brand: 'Dreame', model: 'X40 Ultra Robot', basePrice: 4799, variants: ['ذراع ممسحة ممتد', 'مع طقم أكياس غبار', 'ضمان محلي سنتين', 'مع محلول أرضيات'], colors: ['أسود ذهبي', 'أبيض لؤلؤي'], specs: ['شفط جبار 12000Pa', 'تنظيف ذاتي بالماء الساخن', 'يتجاوز العوائق بالذكاء الاصطناعي'] },
    { brand: 'Philips', model: 'Airfryer XXL Connected', basePrice: 999, variants: ['سعة 7.2 لتر', 'سعة 8.3 لتر', 'مع شبك شواء', 'شاشة لمس ذكية'], colors: ['أسود لامع', 'نحاسي وأسود'], specs: ['تقنية Rapid Air بدون زيت', 'سلة آمنة لغسالة الصحون', 'تطبيق وصفات بالعربية'] },
    { brand: 'Ninja', model: 'Creami Deluxe Ice Cream', basePrice: 1199, variants: ['مع 4 عبوات إضافية', 'إصدار 11 برنامج', 'نسخة الشرق الأوسط', 'ضمان رسمي'], colors: ['فضي وأسود', 'كريمي'], specs: ['صنع آيسكريم وميلك شيك بالمنزل', 'قوام كريمي ناعم', 'أجزاء سهلة الفك والغسل'] },
    { brand: 'Ninja', model: 'Foodi Dual Zone Airfryer', basePrice: 899, variants: ['سعة 7.6 لتر', 'سعة 9.5 لتر MAX', 'مع طقم سيليكون', 'لون أسود نحاسي'], colors: ['أسود', 'رمادي معدني'], specs: ['سلتين منفصلتين للطهي المتزامن', 'وظيفة Sync لإنهاء الطبقين معاً', '6 أوضاع تحضير'] },
    { brand: 'KitchenAid', model: 'Artisan Stand Mixer 4.8L', basePrice: 2499, variants: ['وعاء ستانلس', 'مع وعاء زجاجي', 'مع مفرمة لحم', 'مع خفاقة سيليكون'], colors: ['كريمي كلاسيكي', 'أحمر إمبراطوري'], specs: ['هيكل معدني متين', '10 سرعات كوكبية', 'ملحقات عجن وخفق أصلية'] },
    { brand: 'Kenwood', model: 'Titanium Chef Baker', basePrice: 2799, variants: ['سعة 7 لتر XL', 'مع خلاط زجاجي', 'ميزان رقمي مدمج', 'ضمان الوكيل'], colors: ['فضي معدني', 'أبيض لؤلؤي'], specs: ['محرك قوي 1200 واط', 'وزن المكونات داخل الوعاء', 'وعاءين مزدوجين'] },
    { brand: 'LG', model: 'InstaView Fridge 24ft', basePrice: 6899, variants: ['ستانلس ستيل', 'مع صانع ثلج', 'سايد باي سايد', 'ضمان كمبروسر 10 سنوات'], colors: ['فضي مصقول', 'أسود مطفي'], specs: ['باب زجاجي يُضاء بطرقتين', 'كمبروسر Inverter Linear', 'تبريد متوازن DoorCooling+'] },
    { brand: 'Samsung', model: 'Bespoke Smart Fridge', basePrice: 7499, variants: ['أربع أبواب', 'مع شاشة Family Hub', 'سعة 29 قدم', 'ألواح زجاجية'], colors: ['أبيض زجاجي', 'كحلي مطفي'], specs: ['تحكم بالحرارة لكل قسم', 'موزع مياه وثلج داخلي', 'توفير طاقة AI Energy'] },
    { brand: 'Samsung', model: 'WindFree Split AC 18K', basePrice: 3199, variants: ['بارد 18000 وحدة', 'حار/بارد 18000', 'بارد 24000 وحدة', 'شامل التركيب'], colors: ['أبيض كلاسيكي', 'أبيض مطفي'], specs: ['هواء هادئ بدون تيار مباشر', 'تحكم عبر SmartThings', 'تبريد سريع بالصيف'] },
    { brand: 'Gree', model: 'Polar Inverter AC 24K', basePrice: 3099, variants: ['بارد 18000 وحدة', 'بارد 24000 وحدة', 'حار/بارد 24000', 'شامل التركيب'], colors: ['أبيض لامع', 'أبيض مع واي فاي'], specs: ['كمبروسر تروبيكال يتحمل 60°', 'توفير كهرباء عالي', 'دفع هواء رباعي الاتجاهات'] },
    { brand: 'Bosch', model: 'Serie 6 Dishwasher', basePrice: 3299, variants: ['13 مكان ستانلس', '14 مكان بلت إن', 'تجفيف Zeolith', 'برامج تعقيم بخار'], colors: ['فضي مضاد للبصمات', 'أسود مطفي'], specs: ['استهلاك ماء 9.5 لتر', 'تشغيل هادئ 42dB', '3 أرفف مرنة'] },
    { brand: 'LG', model: 'WashTower 17/10kg', basePrice: 8299, variants: ['غسالة ونشافة مدمجة', 'موتور AI DD', 'لون أخضر وأبيض', 'شامل التركيب'], colors: ['أسود معدني', 'أبيض وأسود'], specs: ['تصميم رأسي يوفر المساحة', 'لوحة تحكم بوسط الجهاز', 'تعقيم بالبخار ضد الحساسية'] },
    { brand: 'Tefal', model: 'Pro Express Vision Iron', basePrice: 1199, variants: ['ضغط 8.3 بار', 'مع كشاف LED ذكي', 'خزان 1.2 لتر', 'ضمان سنتين'], colors: ['أزرق وأبيض', 'أسود وذهبي'], specs: ['بخار عمودي قوي للثياب', 'مانعة لاحتراق الأقمشة', 'نظام منع التكلس'] },
    { brand: 'Braun', model: 'Silk-épil 9 Flex', basePrice: 699, variants: ['رأس مرن بالكامل', 'مع ملحقات الحلاقة', 'مقاومة للماء', 'حزمة السفر'], colors: ['أبيض وذهبي', 'أبيض ووردي'], specs: ['تقنية SensoSmart للضغط', 'إزالة شعيرات قصيرة جداً', 'بطارية 50 دقيقة'] },
    { brand: 'Fellow', model: 'Stagg EKG Electric Kettle', basePrice: 699, variants: ['سعة 0.9 لتر', 'مقبض خشب جوز', 'إصدار Pro بشاشة', 'نسخة الشرق الأوسط'], colors: ['أسود مطفي', 'أبيض مع خشب'], specs: ['صنبور مخصص للقهوة المختصة V60', 'تثبيت حرارة دقيق حتى 60 دقيقة', 'تسخين سريع للغاية'] },
    { brand: 'Edison', model: 'قدر ضغط كهربائي 8L', basePrice: 389, variants: ['سعة 6 لتر', 'سعة 8 لتر', 'سعة 10 لتر', 'مع قدر تيفال إضافي'], colors: ['فضي وخشبي', 'أسود ستانلس'], specs: ['برامج جاهزة للكبسة واللحم', 'صمام أمان متكامل', 'توقيت مسبق وحفظ حرارة'] },
    { brand: 'Karcher', model: 'K5 High Pressure Washer', basePrice: 1499, variants: ['إصدار قياسي', 'مع فرشاة سيارات', 'مع منظف أرضيات', 'مع خرطوم 8 متر'], colors: ['أصفر وأسود', 'نسخة Power Control'], specs: ['ضغط ماء قوي 145 بار', 'مثالية لغسل السيارات والأحواش', 'تغيير الضغط من المسدس'] },
    { brand: 'Nest', model: 'Learning Thermostat Gen 4', basePrice: 1149, variants: ['مع حساس حرارة', 'نسخة Matter', 'لون فضي مصقول', 'مع قاعدة جدارية'], colors: ['أسود أوبسيديان', 'ذهبي ناعم'], specs: ['يوفر الكهرباء بالتعلم الذكي', 'شاشة بدون حواف فخمة', 'تحكم كامل من الجوال'] },
    { brand: 'Sonos', model: 'Arc Ultra Soundbar', basePrice: 4199, variants: ['السماعة فقط', 'مع Sub Mini', 'مع حامل جداري', 'ضمان رسمي'], colors: ['أسود مطفي', 'أبيض مطفي'], specs: ['صوت Dolby Atmos 9.1.4', 'تقنية Sound Motion الجديدة', 'اتصال HDMI eARC سهل'] },
  ],
  fashion: [
    { brand: 'Nike', model: 'Air Force 1 Low 07', basePrice: 499, variants: ['مقاس 41', 'مقاس 42', 'مقاس 43', 'مقاس 44'], colors: ['أبيض ناصع', 'أسود كامل'], specs: ['جلد طبيعي متين', 'وسادة هوائية Nike Air', 'نعل مطاطي مريح'] },
    { brand: 'Nike', model: 'Dunk Low Panda', basePrice: 529, variants: ['مقاس 40', 'مقاس 41', 'مقاس 42', 'مقاس 43'], colors: ['أبيض وأسود', 'رمادي ضبابي'], specs: ['تصميم كرة سلة كلاسيكي', 'بطانة كاحل ناعمة', 'مناسب للإطلالات اليومية'] },
    { brand: 'Adidas', model: 'Samba OG Sneakers', basePrice: 549, variants: ['مقاس 40', 'مقاس 41', 'مقاس 42', 'مقاس 43'], colors: ['أبيض بخطوط سوداء', 'أسود بخطوط بيضاء'], specs: ['مقدمة شامواه على شكل T', 'نعل مطاطي عسلي أصلي', 'تصميم أيقوني خفيف'] },
    { brand: 'Adidas', model: 'Gazelle Indoor', basePrice: 579, variants: ['مقاس 39', 'مقاس 40', 'مقاس 41', 'مقاس 42'], colors: ['أزرق ملكي', 'أحمر ناعم'], specs: ['خامة شامواه فاخرة', 'خطوط جانبية بارزة', 'ألوان عصرية مميزة'] },
    { brand: 'New Balance', model: '9060 Suede Mesh', basePrice: 799, variants: ['مقاس 41', 'مقاس 42', 'مقاس 43', 'مقاس 44'], colors: ['رمادي بحري', 'كريمي وبيج'], specs: ['نعل مزدوج ABZORB', 'مزيج شامواه وشبك تهوية', 'راحة استثنائية للمشي'] },
    { brand: 'ASICS', model: 'Gel-Kayano 14', basePrice: 749, variants: ['مقاس 40', 'مقاس 42', 'مقاس 43', 'مقاس 44'], colors: ['فضي وكريمي', 'أبيض ومعدني'], specs: ['تقنية GEL لامتصاص الصدمات', 'طابع ريترو عصري', 'خفيف التهوية'] },
    { brand: 'On Running', model: 'Cloudtilt Loewe / Core', basePrice: 899, variants: ['مقاس 41', 'مقاس 42', 'مقاس 43', 'مقاس 44'], colors: ['أسود بالكامل', 'عاجي رملي'], specs: ['وسائد CloudTec Phase', 'سهل اللبس بدون أربطة', 'مثالي للسفر والمشي الطويل'] },
    { brand: 'Zara', model: 'بليزر كتان طبيعي مقلم', basePrice: 389, variants: ['مقاس S', 'مقاس M', 'مقاس L', 'مقاس XL'], colors: ['بيج رملي', 'كحلي'], specs: ['كتان طبيعي 100%', 'بطانة ناعمة', 'مناسب للصيف والمناسبات'] },
    { brand: 'Zara', model: 'جاكيت جلد صناعي بوكسي', basePrice: 349, variants: ['مقاس S', 'مقاس M', 'مقاس L', 'مقاس XL'], colors: ['أسود مطفي', 'بني داكن'], specs: ['قصة مريحة عصرية', 'سحاب معدني ثقيل', 'جيوب جانبية واسعة'] },
    { brand: 'Polo Ralph Lauren', model: 'قميص أوكسفورد قطني', basePrice: 599, variants: ['مقاس S', 'مقاس M', 'مقاس L', 'مقاس XL'], colors: ['أزرق سماوي', 'أبيض'], specs: ['قطن أوكسفورد طويل التيلة', 'ياقة مثبتة بأزرار', 'شعار الحصان المطرز'] },
    { brand: 'Lacoste', model: 'تيشيرت بولو L.12.12', basePrice: 479, variants: ['مقاس 3 (S)', 'مقاس 4 (M)', 'مقاس 5 (L)', 'مقاس 6 (XL)'], colors: ['أخضر لاكوست', 'كحلي'], specs: ['نسيج بيتي بيكيه الشهير', 'أزرار عرق اللؤلؤ', 'شعار التمساح المطرز'] },
    { brand: 'Tommy Hilfiger', model: 'هودي قطن بشعار مطرز', basePrice: 449, variants: ['مقاس S', 'مقاس M', 'مقاس L', 'مقاس XL'], colors: ['كحلي', 'رمادي ميلانج'], specs: ['قطن عضوي ثقيل', 'جيب أمامي مبطن', 'أطراف مطاطية ثابتة'] },
    { brand: 'Calvin Klein', model: 'بنطلون جينز Straight Fit', basePrice: 429, variants: ['مقاس 30/32', 'مقاس 32/32', 'مقاس 34/32', 'مقاس 36/32'], colors: ['أزرق غامق', 'أزرق مغسول'], specs: ['دينيم قطني مع مرونة', 'خمسة جيوب كلاسيكية', 'مقاوم للبهتان'] },
    { brand: 'The North Face', model: 'جاكيت 1996 Retro Nuptse', basePrice: 1299, variants: ['مقاس S', 'مقاس M', 'مقاس L', 'مقاس XL'], colors: ['أسود', 'زيتوني غامق'], specs: ['حشوة ريش دافئة وخفيفة', 'مقاوم للرياح والرذاذ', 'غطاء رأس قابل للطي'] },
    { brand: 'Carhartt WIP', model: 'جاكيت ديترويت قطني', basePrice: 849, variants: ['مقاس S', 'مقاس M', 'مقاس L', 'مقاس XL'], colors: ['بني هاميلتون', 'أسود فحمي'], specs: ['كانفاس عضوي شديد التحمل', 'ياقة مخملية مضلعة', 'بطانة شتوية مريحة'] },
    { brand: 'Lululemon', model: 'هودي Scuba Oversized', basePrice: 549, variants: ['مقاس XS/S', 'مقاس M/L', 'مقاس XL/XXL', 'نصف سحاب'], colors: ['رمادي دافئ', 'أخضر مريمية'], specs: ['قماش قطني ثقيل فائق النعومة', 'قصة قصيرة عصرية', 'سحاب مخفي بجيب أمامي'] },
    { brand: 'SHEIN Dazy', model: 'طقم رياضي صيفي قطعتين', basePrice: 129, variants: ['مقاس S', 'مقاس M', 'مقاس L', 'مقاس XL'], colors: ['بيج فاتح', 'رمادي'], specs: ['قطن مخلوط ناعم', 'مناسب للراحة اليومية', 'خصر مطاطي مع جيوب'] },
    { brand: 'SHEIN Mod', model: 'فستان ساتان ناعم طويل', basePrice: 149, variants: ['مقاس S', 'مقاس M', 'مقاس L', 'مقاس XL'], colors: ['عنابي داكن', 'شامبين'], specs: ['ملمس حريري أنيق', 'قصة انسيابية للمناسبات', 'سحاب خلفي مخفي'] },
    { brand: 'Massimo Dutti', model: 'معطف صوف طويل مبطن', basePrice: 1199, variants: ['مقاس S', 'مقاس M', 'مقاس L', 'مقاس XL'], colors: ['جملي كمل', 'رمادي غامق'], specs: ['نسبة صوف عالية دافئة', 'خياطة إسبانية راقية', 'ياقة كلاسيكية أنيقة'] },
    { brand: 'Burberry', model: 'وشاح كشمير كاروهات', basePrice: 2299, variants: ['مقاس قياسي 168×30', 'طويل كلاسيك', 'أطراف مهدبة', 'مع علبة هدية'], colors: ['بيج كلاسيك', 'رمادي تشاركل'], specs: ['كشمير اسكتلندي 100%', 'ملمس ناعم جداً ودافئ', 'نقشة كاروهات أيقونية'] },
    { brand: 'Michael Kors', model: 'حقيبة يد جلدية Jet Set', basePrice: 1099, variants: ['مقاس متوسط', 'مقاس كبير', 'مع حزام كروس', 'سحاب علوي'], colors: ['بني مع شعار MK', 'أسود ذهبي'], specs: ['جلد سافيانو مقاوم للخدش', 'جيوب تنظيم داخلية', 'معدنيات مطلية بالذهب'] },
    { brand: 'Coach', model: 'حقيبة Tabby Shoulder 26', basePrice: 1999, variants: ['مقاس 26', 'مقاس 20 ميني', 'مع حزامين قابلين للفك', 'علبة أصلية'], colors: ['عاجي كريمي', 'أسود لامع'], specs: ['جلد طبيعي فاخر', 'قفل حرف C المميز', 'تنفع كروس أو كتف'] },
    { brand: 'Uniqlo', model: 'تيشيرت AIRism Oversized', basePrice: 99, variants: ['مقاس S', 'مقاس M', 'مقاس L', 'مقاس XL'], colors: ['أبيض ناصع', 'أخضر زيتوني'], specs: ['ملمس بارد وجاف بالصيف', 'ياقة ثابتة لا تنكمش', 'الأكثر مبيعاً عالمياً'] },
    { brand: 'Birkenstock', model: 'صندل Boston Suede', basePrice: 699, variants: ['مقاس 40', 'مقاس 41', 'مقاس 42', 'مقاس 43'], colors: ['توب رملي', 'موكا غامق'], specs: ['نعل فلين طبيعي يأخذ شكل القدم', 'جلد شامواه ناعم', 'إبزيم قابل للتعديل'] },
    { brand: 'UGG', model: 'حذاء Tasman Slipper', basePrice: 599, variants: ['مقاس 38', 'مقاس 39', 'مقاس 41', 'مقاس 42'], colors: ['كستنائي', 'رملي فاتح'], specs: ['بطانة صوف غنم طبيعي دافئة', 'حافة مطرزة مميزة', 'نعل خارجي للداخل والخارج'] },
  ],
  watches: [
    { brand: 'Seiko', model: 'Prospex Speedtimer Solar', basePrice: 2899, variants: ['ميناء أبيض باندا', 'ميناء أزرق غامق', 'مقاس 39 ملم', 'مع ضمان الوكيل'], colors: ['فضي وأبيض', 'أسود وذهبي'], specs: ['كرونوغراف بالطاقة الشمسية', 'زجاج ياقوت ضد الخدش', 'مقاومة ماء 100 متر'] },
    { brand: 'Seiko', model: 'Seiko 5 Sports GMT', basePrice: 1799, variants: ['ميناء أزرق', 'ميناء برتقالي', 'ميناء أسود', 'سوار Jubilee'], colors: ['فضي وكحلي', 'فضي وأسود'], specs: ['توقيت مزدوج GMT للسفر', 'ماكينة أوتوماتيك يابانية', 'ظهر شفاف يعرض الحركة'] },
    { brand: 'Tissot', model: 'PRX Powermatic 80', basePrice: 3150, variants: ['مقاس 40 ملم', 'مقاس 35 ملم', 'مع سوار جلد إضافي', 'ميناء أزرق جليدي'], colors: ['أخضر زمردي', 'أزرق كحلي'], specs: ['احتياطي طاقة 80 ساعة', 'صناعة سويسرية أصلية', 'زجاج كريستال سافير'] },
    { brand: 'Tissot', model: 'Gentleman Powermatic', basePrice: 3499, variants: ['ميناء أزرق', 'ميناء فضي', 'ميناء أخضر', 'سوار ستانلس'], colors: ['فضي وأزرق', 'فضي وأخضر'], specs: ['تصميم رسمي أنيق يومي', 'نابض توازن سيليكون', 'مقاوم للمجال المغناطيسي'] },
    { brand: 'Hamilton', model: 'Khaki Field Mechanical', basePrice: 2599, variants: ['مقاس 38 ملم', 'مقاس 42 ملم', 'حزام ناتو أخضر', 'ميناء أبيض'], colors: ['أسود ومطفي', 'أبيض وكاكي'], specs: ['تعبئة يدوية بسحر كلاسيكي', 'احتياطي طاقة 80 ساعة', 'تصميم عسكري سويسري'] },
    { brand: 'Longines', model: 'HydroConquest Ceramic', basePrice: 7499, variants: ['مقاس 41 ملم', 'مقاس 43 ملم', 'إصدار GMT', 'ضمان دولي 5 سنوات'], colors: ['أزرق ملكي', 'أخضر غامق'], specs: ['إطار سيراميك دوار للغوص', 'مقاومة ماء 300 متر', 'ماكينة سويسرية دقيقة'] },
    { brand: 'Oris', model: 'Divers Sixty-Five', basePrice: 8999, variants: ['مقاس 40 ملم', 'ميناء كوتون كاندي', 'حزام جلد بني', 'سوار معدني'], colors: ['أسود وبرونز', 'أزرق بحري'], specs: ['طابع فنتج أنيق من الستينيات', 'زجاج سافير محدب', 'جودة سويسرية مستقلة'] },
    { brand: 'Casio', model: 'G-Shock GA-2100 CasiOak', basePrice: 489, variants: ['نسخة قياسية', 'Solar وBluetooth', 'إطار معدني GM-2100', 'علبة معدنية'], colors: ['أسود مطفي', 'زيتوني'], specs: ['مقاوم للصدمات والماء 200 متر', 'هيكل كربون خفيف', 'إضاءة LED مزدوجة'] },
    { brand: 'Casio', model: 'Edifice Chronograph', basePrice: 649, variants: ['سوار ستانلس', 'ميناء كحلي', 'مع بلوتوث', 'إصدار Slim'], colors: ['فضي وأسود', 'فضي وكحلي'], specs: ['مستوحى من سباقات الفورمولا', 'كرونوغراف دقيق', 'زجاج مقاوم للخدش'] },
    { brand: 'Citizen', model: 'Eco-Drive Tsuyosa', basePrice: 1499, variants: ['ميناء تيفاني', 'ميناء أصفر', 'ميناء أزرق ملكي', 'ميناء أخضر'], colors: ['أزرق سماوي', 'أصفر شمس'], specs: ['ماكينة أوتوماتيك يابانية', 'سوار مدمج فخم', 'عدسة تاريخ مكبرة'] },
    { brand: 'Orient', model: 'Bambino Version 4', basePrice: 899, variants: ['ميناء كريمي', 'ميناء أخضر غامق', 'مقاس 40.5 ملم', 'سوار جلد بني'], colors: ['ذهبي وردي', 'فضي وكريمي'], specs: ['زجاج محدب كلاسيكي', 'حركة ميكانيكية أوتوماتيك', 'ظهر شفاف'] },
    { brand: 'Orient', model: 'Kamasu Diver 200m', basePrice: 1199, variants: ['ميناء أحمر عنابي', 'ميناء أخضر', 'سوار ستانلس', 'ضمان رسمي'], colors: ['فضي وأحمر', 'فضي وأسود'], specs: ['زجاج سافير أصلي', 'مقاومة ماء 200 متر', 'عقارب مضيئة بالظلام'] },
    { brand: 'Moonswatch', model: 'Omega x Swatch Mission', basePrice: 1399, variants: ['Mission to Moon', 'Mission to Mars', 'Mission to Neptune', 'Mission to Earth'], colors: ['رمادي وأسود', 'أبيض وأحمر'], specs: ['مصنوعة من Bioceramic', 'كرونوغراف خفيف الوزن', 'إصدار تعاوني شهير'] },
    { brand: 'Apple', model: 'Watch Ultra 2', basePrice: 3399, variants: ['Trail Loop', 'Alpine Loop', 'Ocean Band', 'تيتانيوم أسود'], colors: ['تيتانيوم طبيعي', 'تيتانيوم أسود'], specs: ['بطارية حتى 36 ساعة', 'سطوع شاشة 3000 شمعة', 'مقاومة غوص 100 متر'] },
    { brand: 'Apple', model: 'Watch Series 10 46mm', basePrice: 1799, variants: ['GPS مقاس 42mm', 'GPS مقاس 46mm', 'Cellular 46mm', 'تيتانيوم مصقول'], colors: ['أسود جت', 'ذهبي وردي'], specs: ['أنحف وأكبر شاشة Apple Watch', 'شحن سريع 80% بنصف ساعة', 'مستشعر عمق وحرارة الماء'] },
    { brand: 'Garmin', model: 'Fenix 8 AMOLED', basePrice: 4499, variants: ['مقاس 47 ملم', 'مقاس 51 ملم', 'شحن شمسي Solar', 'عدسة Sapphire'], colors: ['رمادي كربون', 'تيتانيوم وبرتقالي'], specs: ['مصباح LED ومايكروفون مدمج', 'بطارية حتى 28 يوماً', 'خرائط وملاحة متقدمة'] },
    { brand: 'Huawei', model: 'Watch GT 5 Pro 46mm', basePrice: 1499, variants: ['تيتانيوم', 'سيليكون أسود', 'مع FreeBuds', '42 ملم سيراميك'], colors: ['تيتانيوم فضي', 'أسود مطفي'], specs: ['بطارية 14 يوماً', 'تخطيط قلب ECG', 'خرائط ملاعب وجري'] },
    { brand: 'Samsung', model: 'Galaxy Watch Ultra', basePrice: 2499, variants: ['مقاس 47 ملم LTE', 'حزام Trail', 'حزام Marine', 'ضمان محلي'], colors: ['رمادي برتقالي', 'فضي تيتانيوم'], specs: ['هيكل تيتانيوم درجة 4', 'مقاومة ماء 10ATM', 'زر سريع للمهام والرياضة'] },
    { brand: 'Ray-Ban', model: 'Aviator Classic Polarized', basePrice: 749, variants: ['مقاس 58 ملم', 'مقاس 62 ملم', 'عدسات مستقطبة خضراء', 'عدسات بنية متدرجة'], colors: ['ذهبي / أخضر', 'أسود / رمادي'], specs: ['حماية UV كاملة', 'عدسات زجاجية مقاومة للخدش', 'إطار معدني خفيف'] },
    { brand: 'Ray-Ban', model: 'Meta Wayfarer Smart Glasses', basePrice: 1499, variants: ['عدسات شمسية', 'عدسات شفافة', 'عدسات متلونة Transitions', 'حجم كبير'], colors: ['أسود لامع', 'كراميل شفاف'], specs: ['كاميرا 12MP للتصوير السريع', 'سماعات مدمجة بالمفصل', 'شحن داخل الحافظة الجلدية'] },
    { brand: 'Cartier', model: 'Love Bracelet Classic', basePrice: 27900, variants: ['مقاس 16', 'مقاس 17', 'مقاس 18', 'مع مفك أصلي وعلبة'], colors: ['ذهب أصفر 18k', 'ذهب وردي 18k'], specs: ['تصميم أيقوني بمسمارين', 'صياغة فرنسية فاخرة', 'شهادة أصالة وبوتيك'] },
    { brand: 'Van Cleef', model: 'Alhambra 5 Motifs Bracelet', basePrice: 18900, variants: ['صدف أبيض', 'عقيق أسود أونيكس', 'ملاكيت أخضر', 'عقيق أحمر كارنيليان'], colors: ['ذهب أصفر', 'ذهب وردي'], specs: ['تصميم البرسيم الأيقوني', 'حرفية عالية بالتفاصيل', 'قطعة مجوهرات استثمارية'] },
    { brand: 'Swarovski', model: 'طقم عقد وأقراط كريستال', basePrice: 699, variants: ['تصميم Angelic', 'تصميم Tennis', 'مع علبة هدية', 'إصدار رسمي'], colors: ['روديوم فضي', 'ذهبي وردي'], specs: ['كريستالات مقطوعة بدقة عالية', 'بريق فاخر للمناسبات', 'تغليف بوتيك رسمي'] },
    { brand: 'Montblanc', model: 'قلم Meisterstück Classique', basePrice: 1999, variants: ['حبر جاف Ballpoint', 'حبر سائل Rollerball', 'ريشة ذهب Fountain', 'علبة هدية'], colors: ['أسود وذهبي', 'أسود وبلاتين'], specs: ['راتنج فاخر شديد اللمعان', 'شعار النجمة البيضاء المميز', 'هدية رسمية خالدة'] },
    { brand: 'Bottega Veneta', model: 'محفظة جلد مضفّرة Intrecciato', basePrice: 2199, variants: ['ثنائية الطي 6 بطاقات', 'مع جيب عملات', 'حاملة بطاقات نحيفة', 'مع علبة بوتيك'], colors: ['أسود كلاسيك', 'أخضر باراكيت'], specs: ['جلد عجل إيطالي 100%', 'ضفيرة يدوية شهيرة', 'صناعة إيطالية فاخرة'] },
  ],
  perfumes: [
    { brand: 'Dior', model: 'Sauvage Eau de Parfum', basePrice: 589, variants: ['60 مل', '100 مل', '200 مل', 'Elixir 60 مل'], colors: ['زجاج أزرق داكن', 'طقم هدية فاخر'], specs: ['برغموت كالابريا وفانيلا', 'ثبات وفوحان قوي', 'مناسب للمساء والمناسبات'] },
    { brand: 'Chanel', model: 'Bleu de Chanel EDP', basePrice: 649, variants: ['50 مل', '100 مل', '150 مل', 'نسخة Parfum'], colors: ['زجاج أسود مزرق', 'علبة هدية رسمية'], specs: ['خشب الصندل والحمضيات', 'مناسب لكل الفصول', 'فوحان راقٍ ومتوازن'] },
    { brand: 'Creed', model: 'Aventus EDP', basePrice: 1499, variants: ['50 مل', '100 مل', 'إصدار Absolue', 'نسخة البوتيك'], colors: ['زجاج شفاف وغطاء أسود', 'إصدار خاص'], specs: ['أناناس وتفاح وبرغموت', 'قاعدة مسك وبتولا', 'من أشهر العطور الفاخرة'] },
    { brand: 'Tom Ford', model: 'Oud Wood EDP', basePrice: 1199, variants: ['30 مل', '50 مل', '100 مل', 'Private Blend'], colors: ['زجاج رمادي مدخن', 'علبة بوتيك'], specs: ['عود فاخر مع هيل وفانيلا', 'رائحة خشبية مميزة', 'مناسب للجنسين'] },
    { brand: 'Parfums de Marly', model: 'Althaïr EDP', basePrice: 1199, variants: ['75 مل', '125 مل', 'مع عينة فاخرة', 'علبة هدية'], colors: ['زجاج بني مطفي', 'إصدار رسمي'], specs: ['فانيلا بوربون وقرفة وبرايلين', 'فوحان استثنائي بالشتاء', 'ثبات يتجاوز 12 ساعة'] },
    { brand: 'Maison Francis Kurkdjian', model: 'Baccarat Rouge 540', basePrice: 1499, variants: ['70 مل EDP', '200 مل EDP', '70 مل Extrait', 'طقم سفر'], colors: ['زجاج شفاف', 'زجاج أحمر Extrait'], specs: ['زعفران وعنبر وخشب الأرز', 'أكثر العطور شهرة عالمياً', 'ثبات خارق على الملابس'] },
    { brand: 'Givenchy', model: 'Gentleman Reserve Privée', basePrice: 499, variants: ['60 مل', '100 مل', 'نسخة Boisee', 'نسخة Society'], colors: ['زجاج عنبري داكن', 'زجاج أسود'], specs: ['سوسن وكستناء وأخشاب دافئة', 'رائحة رسمية وأنيقة', 'ممتاز للأمسيات'] },
    { brand: 'YSL', model: 'Y Eau de Parfum', basePrice: 549, variants: ['60 مل', '100 مل', 'Le Parfum', 'Intense'], colors: ['زجاج متدرج أسود', 'طقم هدية'], specs: ['تفاح أخضر ومريمية', 'مثالي للدوام والسفر', 'ثبات عالي جداً'] },
    { brand: 'Giorgio Armani', model: 'Stronger With You Intensely', basePrice: 469, variants: ['50 مل', '100 مل', 'إصدار Absolutely', 'مع علبة هدية'], colors: ['زجاج عنبري', 'زجاج بني داكن'], specs: ['توفي وقرفة وفانيلا', 'ممتاز للشتاء والمناسبات', 'فوحان واضح وجميل'] },
    { brand: 'Guerlain', model: 'L’Homme Idéal EDP', basePrice: 549, variants: ['50 مل', '100 مل', 'نسخة Extreme', 'نسخة Parfum'], colors: ['زجاج أسود وأحمر', 'علبة كلاسيكية'], specs: ['لوز وكرز وفانيلا وجلد', 'توقيع فرنسي راقٍ', 'ثبات ممتاز'] },
    { brand: 'Nishane', model: 'Hacivat Extrait', basePrice: 899, variants: ['50 مل', '100 مل', 'إصدار X', 'علبة نيش فاخرة'], colors: ['زجاج أبيض وذهبي', 'إصدار 2024'], specs: ['أناناس وطحلب البلوط', 'تركيز Extrait قوي', 'أداء صيفي خرافي'] },
    { brand: 'Xerjoff', model: 'Naxos 1861 EDP', basePrice: 999, variants: ['100 مل', 'مع علبة مخملية', 'باركود رسمي', 'نسخة البوتيك'], colors: ['زجاج مصنفر وذهبي', 'إصدار أصلي'], specs: ['عسل وتبغ وفانيلا ولافندر', 'فخامة إيطالية لا تُنسى', 'ثبات وفوحان قويان'] },
    { brand: 'Lattafa', model: 'Khamrah EDP', basePrice: 129, variants: ['100 مل', 'إصدار Qahwa', 'طقم مع معطر', 'علبة كريستال'], colors: ['زجاج عنبري', 'زجاج بني قهوّة'], specs: ['قرفة وتمر وفانيلا', 'قيمة ممتازة مقابل السعر', 'ثبات ممتاز بالشتاء'] },
    { brand: 'Afnan', model: '9PM Eau de Parfum', basePrice: 119, variants: ['100 مل', 'إصدار Rebel', 'مع مزيل عرق', 'علبة هدية'], colors: ['زجاج أسود شفاف', 'إصدار رسمي'], specs: ['فانيلا وتفاح وقرفة', 'أداء شبابي حيوي', 'فوحان قوي للمساء'] },
    { brand: 'Arabian Oud', model: 'عطر كلمات الفاخر', basePrice: 480, variants: ['100 مل', 'طقم مع مبخرة', 'مع عود معطر', 'تركيز عالي'], colors: ['زجاج ذهبي ملكي', 'علبة هدية'], specs: ['توت وعسل وعنبر ومسك', 'حائز على جوائز عالمية', 'ثبات عالي بالمناسبات'] },
    { brand: 'Al Majed Oud', model: 'عطر ريما الفاخر', basePrice: 215, variants: ['100 مل', '75 مل', 'مع معطر جسم', 'باقة هدية'], colors: ['زجاج عنبري ذهبي', 'إصدار خاص'], specs: ['زهور وفانيلا وعنبر شرقي', 'مناسب للجنسين', 'ثبات قوي'] },
    { brand: 'Abdul Samad Al Qurashi', model: 'الخلطة الملكية / مسك الجسم', basePrice: 360, variants: ['ربع تولة دهن', 'نصف تولة', 'عطر 100 مل', 'طقم علبة فاخرة'], colors: ['زجاج كريستال', 'علبة خشبية'], specs: ['عود ومسك أبيض نقي', 'إرث عربي أصيل', 'ثبات يتوارث بالمناسبات'] },
    { brand: 'Assaf', model: 'عطر Wild Colt', basePrice: 249, variants: ['200 مل', '100 مل', 'طقم هدية', 'نسخة Extreme'], colors: ['زجاج أسود مطفي', 'زجاج دخاني'], specs: ['بخور وجلد وأخشاب شرقية', 'الأكثر مبيعاً بالسعودية', 'حجم وافر وثبات ممتاز'] },
    { brand: 'Dyson', model: 'Airwrap Complete Long', basePrice: 2399, variants: ['للشعر الطويل', 'Strawberry Bronze', 'مع فرش إضافية', 'حقيبة فاخرة'], colors: ['نيكل ونحاسي', 'أزرق سماوي'], specs: ['تصفيف بالهواء بدون حرارة عالية', '6 ملحقات للتجعيد والتنعيم', 'ضمان رسمي سنتين'] },
    { brand: 'GHD', model: 'Chronos Hair Styler', basePrice: 1299, variants: ['صفائح قياسية', 'Wide عريض', 'مع حقيبة حرارية', 'ضمان سنتين'], colors: ['أسود لامع', 'أبيض لؤلؤي'], specs: ['حرارة ثابتة مثالية 185°', 'تسريع التصفيف 3 مرات', 'لمعان وحماية للشعر'] },
    { brand: 'La Roche-Posay', model: 'سيروم Hyalu B5 وواقي شمس', basePrice: 219, variants: ['عبوة 30 مل', 'عبوة 50 مل', 'مع واقي Anthelios', 'روتين ترطيب'], colors: ['زجاج أزرق', 'طقم عناية'], specs: ['حمض الهيالورونيك وفيتامين B5', 'مناسب للبشرة الحساسة', 'ترطيب وإشراقة يومية'] },
    { brand: 'Foreo', model: 'LUNA 4 Facial Cleanser', basePrice: 999, variants: ['للبشرة المختلطة', 'للبشرة الحساسة', 'نسخة Mini', 'مع غسول أصلي'], colors: ['وردي فاتح', 'لافندر'], specs: ['نبضات T-Sonic للتنظيف العميق', 'سيليكون طبي ضد البكتيريا', 'تدليك شد للبشرة'] },
    { brand: 'Jo Malone', model: 'Oud & Bergamot Cologne', basePrice: 849, variants: ['50 مل', '100 مل', 'مع شمعة صغيرة', 'علبة شريطة سوداء'], colors: ['زجاج أسود أنيق', 'إصدار Intense'], specs: ['عود نقي مع برغموت منعش', 'مثالي للدمج مع عطور أخرى', 'تغليف بوتيك فاخر'] },
    { brand: 'Penhaligon’s', model: 'Halfeti Eau de Parfum', basePrice: 1149, variants: ['100 مل', 'إصدار Leather', 'إصدار Cedar', 'مع علبة هدية'], colors: ['زجاج داكن وربطة', 'إصدار خاص'], specs: ['ورد وتوابل وعود وفانيلا', 'رائحة شرقية ساحرة', 'ثبات وفوحان ممتازان'] },
    { brand: 'Bakhoor & Mabkhara', model: 'مبخرة ذكية إلكترونية + عود مروكي', basePrice: 299, variants: ['مبخرة شحن + أوقية', 'إصدار السيارة', 'مبخرة خشب فاخر', 'طقم هدية ملكي'], colors: ['أسود وذهبي', 'بني خشبي'], specs: ['تشغيل آمن بدون فحم', 'تبخير فوري للغرف والسيارة', 'مناسبة للمكتب والمنزل'] },
  ],
  furniture: [
    { brand: 'IKEA', model: 'مكتب عمل Bekant / Uppspel', basePrice: 1299, variants: ['160×80 سم', '140×70 سم', 'نظام رفع كهربائي', 'مع منظم أسلاك'], colors: ['بلوط فاتح', 'أسود مطفي'], specs: ['سطح متين مقاوم للخدش', 'شبكة سفلية للأسلاك', 'ضمان 10 سنوات'] },
    { brand: 'IKEA', model: 'كنبة زاوية Friheten مع سرير', basePrice: 2499, variants: ['قماش رمادي', 'قماش بيج', 'مع تخزين سفلي', 'شاملة الوسائد'], colors: ['رمادي فحمي', 'بيج فاتح'], specs: ['تتحول لسرير مزدوج', 'صندوق تخزين واسع', 'تركيب يمين أو يسار'] },
    { brand: 'IKEA', model: 'خزانة ملابس PAX سحاب', basePrice: 2899, variants: ['عرض 150 سم', 'عرض 200 سم', 'أبواب مرايا', 'مع إضاءة LED'], colors: ['أبيض', 'تأثير بلوط'], specs: ['ارتفاع 236 سم', 'أبواب سحاب صامتة', 'تقسيمات قابلة للتعديل'] },
    { brand: 'IKEA', model: 'وحدة أدراج Alex للمكتب', basePrice: 449, variants: ['5 أدراج قياسي', '9 أدراج طويل', 'بعجلات متحركة', 'مكتب كامل مع لوح'], colors: ['أبيض', 'أزرق رمادي'], specs: ['تنظيم مثالي للسيت أب', 'مصدات لمنع خروج الدرج', 'تشطيب سلس وأنيق'] },
    { brand: 'IKEA', model: 'رف كتب Billy المكتبي', basePrice: 349, variants: ['عرض 80 سم', 'مع أبواب زجاجية', 'وحدة مزدوجة', 'مع إضافة علوية'], colors: ['أبيض', 'جوزي بني'], specs: ['أرفف قابلة للتعديل', 'تصميم كلاسيكي عملي', 'تثبيت آمن بالجدار'] },
    { brand: 'Herman Miller', model: 'كرسي مكتبي Aeron', basePrice: 5499, variants: ['مقاس B متوسط', 'مقاس C كبير', 'دعم PostureFit', 'مجدد بحالة ممتازة'], colors: ['جرافيتي داكن', 'أونيكس أسود'], specs: ['شبك Pellicle عالي التهوية', 'تعديل كامل للانحناء', 'الأفضل للعمل الطويل'] },
    { brand: 'Steelcase', model: 'كرسي Leap V2 الطبي', basePrice: 3899, variants: ['قماش قياسي', 'مع مسند رأس', 'مساند ذراع 4D', 'ضمان 5 سنوات'], colors: ['أسود فحمي', 'رمادي معدني'], specs: ['تقنية LiveBack تتبع حركة الظهر', 'دعم فقرات قابل للضبط', 'مريح لساعات العمل المكثف'] },
    { brand: 'Home Centre', model: 'طاولة طعام خشب طبيعي', basePrice: 2999, variants: ['6 مقاعد مع الكراسي', '8 مقاعد مع الكراسي', 'سطح رخام صناعي', 'خشب أكاسيا'], colors: ['جوزي دافئ', 'بلوط طبيعي'], specs: ['تصميم حديث للصالة', 'كراسي مقاومة للبقع', 'أرجل صلبة شديدة الثبات'] },
    { brand: 'Home Centre', model: 'سرير كينج منجد بخزانة', basePrice: 2699, variants: ['مقاس 180×200', 'مقاس 200×200', 'مع هيدروليك تخزين', 'مع كومودينتين'], colors: ['بيج مخملي', 'رمادي دافئ'], specs: ['ظهر سرير مبطن مريح', 'مساحة تخزين سفلية ضخمة', 'هيكل خشبي متين'] },
    { brand: 'Abyat', model: 'كرسي استرخاء Boucle', basePrice: 1399, variants: ['قماش بوكليه', 'مقاس واسع', 'مع وسادة ظهر', 'دوار 360°'], colors: ['كريمي عاجي', 'أخضر مريمية'], specs: ['نسيج بوكليه ناعم وفخم', 'إسفنج عالي الكثافة', 'مثالي لزوايا القراءة'] },
    { brand: 'Abyat', model: 'كنبة ثلاثية مقاعد مودرن', basePrice: 3499, variants: ['قماش كتان', 'قماش مخمل', 'مقاس 240 سم', 'مع وسائد ديكور'], colors: ['أوف وايت', 'زيتوني هادئ'], specs: ['تصميم اسكندنافي عصري', 'قماش قابل للتنظيف بسهولة', 'راحة فائقة للجلوس'] },
    { brand: 'Sleep High', model: 'مرتبة طبية فندقية', basePrice: 2699, variants: ['كينج 200×200', 'كوين 160×200', 'مفرد 120×200', 'طبقة ميموري فوم'], colors: ['أبيض فندقي', 'أبيض بخياطة ذهبية'], specs: ['نوابض منفصلة تمنع الاهتزاز', 'دعم للعمود الفقري', 'غطاء قطني بارد'] },
    { brand: 'West Elm', model: 'طاولة قهوة رخام وجوز', basePrice: 1899, variants: ['دائري 90 سم', 'مستطيل 120 سم', 'مع رف سفلي', 'طاولتين متداخلتين'], colors: ['رخام أبيض / جوز', 'أسود / ذهبي'], specs: ['حواف مشطوفة بدقة', 'هيكل خشب معالج', 'مظهر فاخر للصالات'] },
    { brand: 'Pottery Barn', model: 'طاولة جانبية نحاس وزجاج', basePrice: 999, variants: ['دائرية 50 سم', 'مربعة 55 سم', 'طبقتين زجاج', 'إصدار عتيق'], colors: ['ذهبي معتّق', 'أسود مطفي'], specs: ['تصميم راقٍ غير متكلف', 'ثبات ممتاز وجودة عالية', 'تناسب الأرائك الحديثة'] },
    { brand: 'Philips Hue', model: 'طقم إضاءة ذكية Gradient', basePrice: 1099, variants: ['شريط 2 متر مع Bridge', 'طقم 3 لمبات', 'مصباح Go متنقل', 'مع حساس حركة'], colors: ['أبيض وألوان RGB', 'تشكيلة كاملة'], specs: ['16 مليون لون', 'مزامنة مع التلفاز والموسيقى', 'دعم HomeKit وAlexa'] },
    { brand: 'Govee', model: 'إضاءة جدارية Hexagon LED', basePrice: 699, variants: ['طقم 10 ألواح', 'طقم 15 لوح', 'أعمدة Floor Lamp', 'مزامنة موسيقى'], colors: ['ألوان RGBIC', 'تشطيب أبيض مطفي'], specs: ['تخصيص كامل عبر التطبيق', 'مثالية لغرف الألعاب والسيت أب', 'تركيب سريع بدون حفر'] },
    { brand: 'Boho Living', model: 'سجادة مودرن حياكة يدوية', basePrice: 799, variants: ['160×230 سم', '200×300 سم', '240×340 سم', 'قابلة للغسل'], colors: ['بيج وكريمي', 'تيراكوتا ناعم'], specs: ['ملمس ناعم ودافئ', 'مناسبة لغرف الجلوس', 'مقاومة للوبر والتلف'] },
    { brand: 'Pan Home', model: 'كونسول مدخل رخام ومعدن', basePrice: 1299, variants: ['عرض 120 سم', 'عرض 150 سم', 'مع مرآة مدخل', 'برفين تخزين'], colors: ['رخام أبيض وذهبي', 'أسود ورمادي'], specs: ['يرفع فخامة مدخل البيت', 'سطح مقاوم للخدوش والبقع', 'تركيب سهل ومتين'] },
    { brand: 'La-Z-Boy', model: 'كرسي ريكلاينر جلد طبيعي', basePrice: 3999, variants: ['تحكم يدوي', 'تحكم كهربائي', 'مع منفذ USB', 'مسند رأس قابل للتعديل'], colors: ['بني شوكولاتة', 'رمادي فحمي'], specs: ['استلقاء مريح بزاوية واسعة', 'توسيد قطني داعم للظهر', 'مثالي لغرف السينما المنزلية'] },
    { brand: 'Home Box', model: 'طاولة تلفاز مودرن خشب', basePrice: 899, variants: ['عرض 180 سم', 'عرض 220 سم', 'أبواب مضلعة', 'أدراج إغلاق هادئ'], colors: ['بلوط طبيعي', 'أسود وخشبي'], specs: ['فتحات مخفية للأسلاك', 'تناسب تلفاز حتى 85 بوصة', 'تخزين عملي للريسيفرات'] },
    { brand: 'Alrugaib', model: 'طقم جلسة خارجية راتان', basePrice: 3899, variants: ['4 قطع مع طاولة', 'زاوية 7 أشخاص', 'مع وسائد مقاومة للشمس', 'مع مظلة خارجية'], colors: ['بيج رملي', 'رمادي داكن'], specs: ['مقاوم للحرارة والغبار', 'أقمشة خارجية قابلة للغسل', 'مثالي للحدائق والأسطح'] },
    { brand: 'Umbra', model: 'مرآة جدارية دائرية Hub', basePrice: 549, variants: ['مقاس 61 سم', 'مقاس 94 سم', 'شكل بيضاوي', 'إطار مطاطي أسود'], colors: ['أسود مطفي', 'ذهبي ناعم'], specs: ['تعطي اتساع وإضاءة للمكان', 'إطار متين ضد الرطوبة', 'تثبيت جداري محكم'] },
    { brand: 'Nespresso Bar', model: 'ركن قهوة خشبي متكامل', basePrice: 1099, variants: ['عرض 90 سم', 'عرض 120 سم', 'مع درج كبسولات', 'مع أرفف أكواب'], colors: ['جوزي داكن', 'أبيض وبلوط'], specs: ['سطح مضاد للماء والحرارة', 'مساحة لمكينة الإسبريسو والطاحونة', 'يضيف لمسة كافيه بالمنزل'] },
    { brand: 'Loyalfurn', model: 'خزانة أحذية مخفية مدخل', basePrice: 599, variants: ['3 أرفف قلاب', '4 أرفف مع درج', 'تصميم نحيف 24 سم', 'سعة 18 زوجاً'], colors: ['أبيض', 'بلوط فاتح'], specs: ['توفر مساحة الممر', 'تهوية خلفية ضد الروائح', 'مظهر مرتب وأنيق'] },
    { brand: 'Deko Home', model: 'طقم لوحات جدارية كانفاس', basePrice: 449, variants: ['3 قطع 60×80 سم', '2 قطعة كبيرة', 'إطار خشب عائم', 'طباعة فنية عالية'], colors: ['بيج وترابي', 'أبيض وأسود تجريدي'], specs: ['ألوان ثابتة ضد البهتان', 'جاهزة للتعليق الفوري', 'تنسجم مع الديكور الحديث'] },
  ],
  sports: [
    { brand: 'Garmin', model: 'Forerunner 265 GPS', basePrice: 1999, variants: ['46 ملم', '42 ملم (265S)', 'مع حزام HRM', 'ضمان محلي'], colors: ['أسود وأصفر', 'أزرق سماوي'], specs: ['GPS مزدوج التردد', 'بطارية 13 يوماً', 'مقياس جاهزية التدريب'] },
    { brand: 'Garmin', model: 'Edge 540 Bike Computer', basePrice: 1699, variants: ['النسخة القياسية', 'نسخة Solar', 'مع حساسات سرعة', 'مع حامل دراجة'], colors: ['أسود رياضي', 'أسود مع غلاف'], specs: ['خرائط طرق الدراجين', 'تحليل الصعود والقوة', 'بطارية حتى 26 ساعة'] },
    { brand: 'Bowflex', model: 'دامبل قابل للتعديل 552', basePrice: 1799, variants: ['زوج كامل 24 كجم', 'حبة واحدة 24 كجم', 'مع ستاند تثبيت', 'تعديل قرص دوار'], colors: ['أسود وأحمر', 'أسود بالكامل'], specs: ['يستبدل 15 زوجاً من الأوزان', 'تدرج من 2 إلى 24 كجم', 'يوفر مساحة بالنادي المنزلي'] },
    { brand: 'PowerBlock', model: 'أوزان Sport EXP 50lb', basePrice: 1899, variants: ['زوج 22 كجم', 'مع توسعة 32 كجم', 'مع ستاند معدني', 'مقبض مريح'], colors: ['أسود وفضي', 'أسود وأصفر'], specs: ['تبديل وزن في ثوانٍ', 'هيكل صلب لا يتلف', 'الأفضل للمساحات الصغيرة'] },
    { brand: 'NordicTrack', model: 'سير كهربائي T6.5 قابل للطي', basePrice: 3699, variants: ['محرك 2.6 حصان', 'مع شاشة 10 إنش', 'شامل التركيب', 'انحدار 10%'], colors: ['أسود وفضي', 'أسود مطفي'], specs: ['سرعة حتى 18 كم/ساعة', 'امتصاص صدمات للمفاصل', 'قابل للطي للتخزين'] },
    { brand: 'Concept2', model: 'جهاز تجديف RowErg', basePrice: 4499, variants: ['ارتفاع قياسي', 'ارتفاع عالي Tall', 'مع حامل تابلت', 'ضمان 5 سنوات'], colors: ['أسود بالكامل', 'أسود وأبيض'], specs: ['المعيار العالمي للنوادي الرياضية', 'شاشة PM5 دقيقة للأداء', 'تمرين كامل للجسم'] },
    { brand: 'Therabody', model: 'Theragun Pro Plus', basePrice: 2499, variants: ['إصدار الجيل الخامس', 'مع 5 رؤوس تدليك', 'حقيبة سفر مبطنة', 'ضمان رسمي'], colors: ['أسود مطفي', 'أسود مع حراري'], specs: ['تدليك إيقاعي مع حرارة LED', 'يخفف الشد العضلي بعد التمرين', 'هادئ وقوي'] },
    { brand: 'Nike', model: 'Vaporfly 3 Running', basePrice: 1099, variants: ['مقاس 40', 'مقاس 41', 'مقاس 42', 'مقاس 43'], colors: ['أبيض وبرتقالي', 'فولت أخضر'], specs: ['لوح كربون كامل للسرعة', 'فوم ZoomX خفيف جداً', 'مخصص للماراثون والسباقات'] },
    { brand: 'Nike', model: 'Metcon 9 Training Shoes', basePrice: 649, variants: ['مقاس 41', 'مقاس 42', 'مقاس 43', 'مقاس 44'], colors: ['أسود وأبيض', 'أحمر وأسود'], specs: ['ثبات عالي لرفع الأثقال', 'نعل عريض مسطح', 'مقاوم لتسلق الحبال'] },
    { brand: 'HOKA', model: 'Clifton 9 Running', basePrice: 749, variants: ['مقاس 41', 'مقاس 42', 'مقاس 43', 'مقاس 44'], colors: ['أزرق بحري', 'أسود وأبيض'], specs: ['وسادة ناعمة للمسافات الطويلة', 'وزن خفيف وتنفس ممتاز', 'مثالي للمشي والجري اليومي'] },
    { brand: 'Adidas', model: 'كرة قدم نهائي الأبطال', basePrice: 549, variants: ['حجم 5 Match Pro', 'إصدار Training', 'مع مضخة وإبر', 'علبة هدية'], colors: ['أبيض وأزرق', 'أبيض وذهبي'], specs: ['سطح حراري بدون خياطة', 'تحكم ممتاز في الهواء', 'مقاومة لامتصاص الماء'] },
    { brand: 'Babolat', model: 'مضرب بادل Technical Viper', basePrice: 1149, variants: ['وزن 365 جرام', 'مع حقيبة أصلية', 'مع كرات بادل', 'مع قريب إضافي'], colors: ['أسود وأحمر', 'أبيض وبرتقالي'], specs: ['شكل ألماسي للهجوم القوي', 'سطح كربون 12K خشن', 'تقليل الاهتزازات'] },
    { brand: 'NOX', model: 'مضرب بادل AT10 Genius 18K', basePrice: 1249, variants: ['نسخة Tapia 18K', 'نسخة 12K', 'مع شنطة حرارية', 'واقي إطار شفاف'], colors: ['أسود وفضي', 'أحمر وأسود'], specs: ['توازن مثالي بين القوة والتحكم', 'مضرب المصنف الأول عالمياً', 'مقبض مريح مانع للانزلاق'] },
    { brand: 'Wilson', model: 'مضرب تنس Blade 98 V9', basePrice: 1099, variants: ['مقاس قريب L2', 'مقاس قريب L3', 'مع شد وتر احترافي', 'مع حقيبة تنس'], colors: ['أخضر زمردي', 'أسود وأخضر'], specs: ['إحساس ودقة عالية للضربات', 'تقنية StableFeel الجديدة', 'مفضل لدى لاعبي التنس'] },
    { brand: 'Optimum Nutrition', model: 'Gold Standard Whey 5 lbs', basePrice: 349, variants: ['شوكولاتة غنية', 'فانيلا آيسكريم', 'كوكيز وكريم', 'فراولة وموز'], colors: ['عبوة حمراء وسوداء', 'مع شيكر هدية'], specs: ['24 جم بروتين لكل سكوب', '5.5 جم أحماض BCAA', 'سريع الذوبان والهضم'] },
    { brand: 'Creatine ON', model: 'كرياتين مونوهيدرات ميكرونايزد', basePrice: 149, variants: ['300 جرام', '600 جرام', 'بدون نكهة', 'عبوة اقتصادية'], colors: ['عبوة سوداء', 'مع سكوب قياس'], specs: ['يدعم القوة والتحمل العضلي', 'نقي 100% ومختبر مخبرياً', 'سهل الخلط مع الماء'] },
    { brand: 'Manduka', model: 'سجادة يوغا PRO 6mm', basePrice: 489, variants: ['مقاس قياسي', 'طويل 215 سم', 'مع حزام حمل', 'مع فوطة يوغا'], colors: ['أخضر مريمية', 'رمادي داكن'], specs: ['كثافة عالية تحمي المفاصل', 'سطح مانع للبكتيريا', 'عمر افتراضي طويل جداً'] },
    { brand: 'Coleman', model: 'خيمة تخييم 6 أشخاص', basePrice: 699, variants: ['تركيب سريع دقيقتين', 'مع مظلة شمسية', 'طبقتين للتهوية', 'مع حقيبة عجلات'], colors: ['أخضر ورملي', 'بيج صحراوي'], specs: ['مساحة 3×2.7 متر', 'نوافذ شبكية ضد الحشرات', 'مثالية للرحلات البرية'] },
    { brand: 'YETI', model: 'ثلاجة برية Tundra 45', basePrice: 1499, variants: ['سعة 32', 'سعة 45', 'سعة 65', 'مع سلة ثلج داخلية'], colors: ['أبيض ثلجي', 'رمادي صحراوي'], specs: ['تحفظ الثلج لعدة أيام بالصيف', 'هيكل شديد الصلابة', 'مصممة للرحلات والسفر'] },
    { brand: 'Trek', model: 'دراجة جبلية Marlin 6', basePrice: 2899, variants: ['إطار M', 'إطار L', 'عجلات 29 إنش', 'مع خوذة وقفل'], colors: ['رمادي ميتاليك', 'أزرق بحري'], specs: ['هيكل ألمنيوم خفيف', 'فرامل هيدروليك ديسك', 'ناقل حركة Shimano 10 سرعات'] },
    { brand: 'Specialized', model: 'خوذة دراجات Align II MIPS', basePrice: 289, variants: ['مقاس S/M', 'مقاس M/L', 'مقاس XL', 'نسخة ألوان حديثة'], colors: ['أسود مطفي', 'أبيض لامع'], specs: ['نظام حماية MIPS ضد الصدمات', 'تهوية ممتازة للرأس', 'تقييم 5 نجوم للأمان'] },
    { brand: 'WHOOP', model: 'سوار لياقة WHOOP 4.0', basePrice: 1099, variants: ['اشتراك سنة كاملة', 'مع حزام إضافي', 'مع بطارية شحن لاسلكية', 'نسخة أسود أونيكس'], colors: ['أسود', 'رمادي صخري'], specs: ['قياس التعافي والنوم والإجهاد', 'بدون شاشة لتشتيت أقل', 'تحليل متواصل 24/7'] },
    { brand: 'Yolanda / Eufy', model: 'ميزان ذكي Eufy P2 Pro', basePrice: 249, variants: ['اتصال Wi-Fi وBT', '16 مقياس جسم', 'مع شريط قياس', 'تطبيق عربي'], colors: ['أسود زجاجي', 'أبيض نقي'], specs: ['قياس نسبة الدهون والعضلات', 'مزامنة مع Apple Health', 'دقة 50 جرام'] },
    { brand: 'Hydro Flask', model: 'مطرة ماء عازلة 32oz', basePrice: 199, variants: ['سعة 946 مل', 'سعة 1.18 لتر', 'غطاء شفاط الرياضة', 'غطاء Flex Cap'], colors: ['أسود مطفي', 'أزرق محيطي'], specs: ['تحفظ البرودة 24 ساعة', 'ستانلس ستيل نقي بدون طعم', 'طلاء خارجي مانع للانزلاق'] },
    { brand: 'Decathlon / Domyos', model: 'مقعد تمارين Benching قابل للتعديل', basePrice: 599, variants: ['6 زوايا ميل', 'قابل للطي', 'مع حوامل أوزان', 'تحمل حتى 250 كجم'], colors: ['أسود وأحمر', 'أسود كامل'], specs: ['مثالي لتمرين الصدر والكتف بالمنزل', 'إسفنج مريح عالي الكثافة', 'هيكل حديد ثابت وآمن'] },
  ],
};

function roundPriceNice(price: number): number {
  if (price >= 50000) return Math.round(price / 500) * 500;
  if (price >= 5000) return Math.round(price / 100) * 100;
  if (price >= 500) return Math.round(price / 10) * 10;
  if (price >= 100) return Math.round(price / 5) * 5;
  return Math.max(15, Math.round(price));
}

function getStoreMultiplierAndCondition(
  storeId: GuessStoreId,
  categoryId: GuessCategoryId,
  variantIndex: number
): { multiplier: number; condition: string; editionTag: string } {
  const seed = (variantIndex * 37) % 100;
  switch (storeId) {
    case 'haraj': {
      const usedFactors = [0.62, 0.7, 0.76, 0.82, 0.88];
      const conds = ['مستعمل نظيف جداً', 'أخو الجديد بكرتونه', 'مستعمل استخدام خفيف', 'شبه جديد مع الضمان', 'مستخدم بحالة ممتازة'];
      const tags = ['إعلان فردي', 'فحص متاح', 'بيع مستعجل', 'قابل للتفاوض', 'مع أغراضه كاملة'];
      return {
        multiplier: usedFactors[seed % usedFactors.length],
        condition: conds[variantIndex % conds.length],
        editionTag: tags[(variantIndex + 2) % tags.length],
      };
    }
    case 'amazon': {
      const factors = [0.96, 1.0, 1.03, 0.94, 1.05];
      return {
        multiplier: factors[seed % factors.length],
        condition: 'جديد — شحن Prime',
        editionTag: 'ضمان أمازون الرسمي',
      };
    }
    case 'noon': {
      const factors = [0.95, 0.99, 1.02, 0.93, 1.04];
      return {
        multiplier: factors[seed % factors.length],
        condition: 'جديد — إكسبرس',
        editionTag: 'مباع ومشحون من نون',
      };
    }
    case 'shein': {
      const isFashionOrHome = categoryId === 'fashion' || categoryId === 'perfumes' || categoryId === 'furniture';
      const factors = isFashionOrHome ? [0.42, 0.5, 0.58, 0.65, 0.48] : [0.55, 0.62, 0.68, 0.74, 0.6];
      return {
        multiplier: factors[seed % factors.length],
        condition: 'جديد — إصدار اقتصادي',
        editionTag: 'نسخة رائجة مشابهة',
      };
    }
    case 'aliexpress': {
      const factors = [0.48, 0.56, 0.63, 0.7, 0.52];
      return {
        multiplier: factors[seed % factors.length],
        condition: 'جديد — شحن دولي',
        editionTag: 'عرض Choice من المصدر',
      };
    }
  }
}

let cachedCatalog: GuessPriceProduct[] | null = null;

/**
 * Generates a deterministic catalog of 10,000 unique realistic products across
 * 5 stores × 10 categories × 25 distinct base models × 4 variants × 2 finishes.
 */
export function getGuessPriceCatalog(): GuessPriceProduct[] {
  if (cachedCatalog) return cachedCatalog;

  const products: GuessPriceProduct[] = [];
  const storeIds = GUESS_STORES.map((s) => s.id);
  const categoryIds = GUESS_CATEGORIES.map((c) => c.id);

  for (const storeId of storeIds) {
    for (const categoryId of categoryIds) {
      const seeds = CATEGORY_SEED_DATA[categoryId];
      let idx = 0;
      for (let m = 0; m < seeds.length; m++) {
        const base = seeds[m];
        const modelKey = `${base.brand} ${base.model}`.trim();
        for (let v = 0; v < 4; v++) {
          const variantLabel = base.variants[v % base.variants.length];
          for (let c = 0; c < 2; c++) {
            const colorLabel = base.colors[c % base.colors.length];
            const { multiplier, condition, editionTag } = getStoreMultiplierAndCondition(
              storeId,
              categoryId,
              m * 8 + v * 2 + c
            );
            const variantFactor = 0.95 + v * 0.045 + c * 0.015;
            const rawPrice = base.basePrice * multiplier * variantFactor;
            const priceSar = roundPriceNice(rawPrice);
            const city = storeId === 'haraj' ? SAUDI_CITIES[(m * 3 + v + c) % SAUDI_CITIES.length] : undefined;

            products.push({
              id: `gp_${storeId}_${categoryId}_${idx}`,
              storeId,
              categoryId,
              title: `${modelKey} — ${variantLabel} (${colorLabel})`,
              modelKey,
              brand: base.brand,
              priceSar,
              specs: [
                ...base.specs,
                `المواصفة المختارة: ${variantLabel}`,
                `اللون / التشطيب: ${colorLabel}`,
                storeId === 'haraj' ? `الموقع: ${city} · ${editionTag}` : editionTag,
              ],
              condition,
              cityOrSeller: city || GUESS_STORE_MAP[storeId].name,
            });
            idx++;
          }
        }
      }
    }
  }

  cachedCatalog = products;
  return products;
}

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pickGuessPriceDeck(options: {
  storeFilter: GuessStoreId | 'all';
  categoryFilter: GuessCategoryId | 'all';
  roundCount: number;
  excludeIds?: Set<string>;
  excludeModelKeys?: Set<string>;
  liveProducts?: GuessPriceProduct[];
}): GuessPriceProduct[] {
  const {
    storeFilter,
    categoryFilter,
    roundCount,
    excludeIds,
    excludeModelKeys,
    liveProducts = [],
  } = options;

  const full = getGuessPriceCatalog();
  const filteredLocal = full.filter((p) => {
    const storeOk = storeFilter === 'all' || p.storeId === storeFilter;
    const catOk = categoryFilter === 'all' || p.categoryId === categoryFilter;
    return storeOk && catOk;
  });

  // Prefer live products matching category that have not been seen recently
  const matchingLiveAll = shuffleInPlace(
    liveProducts
      .filter((p) => categoryFilter === 'all' || p.categoryId === categoryFilter)
      .map((p) => ({
        ...p,
        modelKey: p.modelKey || p.title.split('—')[0].trim(),
        storeId: storeFilter === 'all' ? p.storeId : storeFilter,
      }))
  );
  const unseenLive = matchingLiveAll.filter(
    (p) => !excludeIds?.has(p.id) && !excludeModelKeys?.has(p.modelKey)
  );
  const liveCandidates = unseenLive.length > 0 ? unseenLive : matchingLiveAll;

  const targetLiveCount = Math.min(
    liveCandidates.length,
    Math.max(1, Math.floor(roundCount * 0.45))
  );

  const picked: GuessPriceProduct[] = [];
  const usedModelKeys = new Set<string>();
  const usedIds = new Set<string>();

  for (const item of liveCandidates) {
    if (picked.length >= targetLiveCount) break;
    if (usedModelKeys.has(item.modelKey) || usedIds.has(item.id)) continue;
    usedModelKeys.add(item.modelKey);
    usedIds.add(item.id);
    picked.push(item);
  }

  // Strictly avoid repeating seen base models first, then fallback to unseen IDs, then full pool
  const tier1 = shuffleInPlace(
    filteredLocal.filter((p) => !excludeIds?.has(p.id) && !excludeModelKeys?.has(p.modelKey))
  );
  const tier2 = shuffleInPlace(
    filteredLocal.filter((p) => !excludeIds?.has(p.id))
  );
  const tier3 = shuffleInPlace([...filteredLocal]);

  const tryFillFrom = (source: GuessPriceProduct[], enforceModelUniqueness: boolean) => {
    for (const item of source) {
      if (picked.length >= roundCount) break;
      if (usedIds.has(item.id)) continue;
      if (enforceModelUniqueness && usedModelKeys.has(item.modelKey)) continue;
      usedModelKeys.add(item.modelKey);
      usedIds.add(item.id);
      picked.push(item);
    }
  };

  // Pass 1: fresh unseen model + unseen id
  tryFillFrom(tier1, true);
  // Pass 2: unseen id, still guaranteed zero duplicate base model inside this match
  tryFillFrom(tier2, true);
  // Pass 3: full pool, still guaranteed zero duplicate base model inside this match
  tryFillFrom(tier3, true);
  // Final safety fallback (only ever hit if roundCount > distinct models in category)
  tryFillFrom(tier3, false);

  return shuffleInPlace(picked.slice(0, roundCount));
}
