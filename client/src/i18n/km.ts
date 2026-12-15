import type { TranslationKey } from './index';

export const km: Record<TranslationKey, string> = {
  // Navigation
  'nav.allGear': 'សម្ភារៈទាំងអស់',
  'nav.runningApparel': 'សម្លៀកបំពាក់រត់',
  'nav.accessories': 'គ្រឿងបន្ថែម និងខ្សែក្រវាត់',
  'nav.admin': 'អ្នកគ្រប់គ្រង',
  'nav.cart': 'កាបូប',
  'nav.login': 'ចូលគណនី',
  'nav.register': 'បង្កើតគណនី',
  'nav.account': 'ការបញ្ជាទិញរបស់ខ្ញុំ',
  'nav.logout': 'ចាកចេញ',
  'nav.switchToKhmer': 'ភាសាខ្មែរ',
  'nav.switchToEnglish': 'English',
  'nav.languageLabel': 'ប្តូរភាសា',

  // Storefront hero & home
  'brandTagline':
    'រចនាឡើងសម្រាប់អាកាសធាតុក្តៅសើម។ ស័ក្តិសមសម្រាប់គ្រប់ចម្ងាយផ្លូវក្នុងប្រទេសកម្ពុជា។',
  'hero.headline': 'រត់កាន់តែស្រាល។ ទៅមុខកាន់តែឆ្ងាយ។',
  'hero.ctaPrimary': 'ទិញសម្ភារៈរត់',
  'hero.ctaSecondary': 'តារាងទំហំ',
  'hero.body':
    'សម្លៀកបំពាក់រត់ទម្ងន់ស្រាល ខ្សែក្រវាត់មិនរលាក់ និងឧបករណ៍ផឹកទឹក សម្រាប់អាកាសធាតុក្តៅនៅកម្ពុជា។ បង់ប្រាក់ដោយ ABA KHQR និងទទួលការដឹកជញ្ជូនរហ័សពាសពេញប្រទេស។',
  'hero.feature1.title': 'ស័ក្តិសមនឹងកម្តៅ និងញើស',
  'hero.feature1.body':
    'ក្តារបន្ទះខ្យល់ចេញចូលល្អ និងក្រណាត់ស្ងួតរហ័ស សម្រាប់ការរត់ពេលព្រឹក និងល្ងាចដែលមានសំណើមខ្ពស់។',
  'hero.feature2.title': 'កាន់ឧបករណ៍មិនរលាក់',
  'hero.feature2.body':
    'ខ្សែក្រវាត់ កាបូបស្ពាយ និងគ្រឿងបន្ថែម រចនាឡើងដើម្បីកាន់ទូរស័ព្ទ សោ និងដបទឹកឱ្យមានសុវត្ថិភាព។',
  'hero.feature3.title': 'ដឹកជញ្ជូនពាសពេញកម្ពុជា តាមរយៈ ABA PayWay',
  'hero.feature3.body':
    'ថ្លៃដឹកជញ្ជូន $1.50 នៅភ្នំពេញ និង $2.00 តាមខេត្ត ជាមួយការបញ្ជាក់ KHQR ភ្លាមៗ។',
  'home.shopByCategory': 'ទិញតាមប្រភេទ',
  'home.viewAll': 'មើលទាំងអស់',
  'home.categorySubtitle': 'ជ្រើសរើសសម្ភារៈត្រឹមត្រូវសម្រាប់ការរត់បន្ទាប់របស់អ្នក។',

  // Categories, departments & audiences
  'category.All': 'ទាំងអស់',
  'category.Running Apparel': 'សម្លៀកបំពាក់រត់',
  'category.Running Shorts': 'ខោរត់',
  'category.Accessories & Belts': 'គ្រឿងបន្ថែម និងខ្សែក្រវាត់',
  'category.Hydration & Packs': 'ដបទឹក និងកាបូបស្ពាយ',
  'department.all': 'គ្រប់ផ្នែក',
  'department.APPAREL': 'សម្លៀកបំពាក់រត់',
  'department.ACCESSORIES': 'គ្រឿងបន្ថែមរត់',
  'audience.Unisex': 'អ្នកទាំងពីរ',
  'audience.Men': 'បុរស',
  'audience.Women': 'ស្ត្រី',
  'audience.Accessories': 'គ្រឿងបន្ថែម',

  // Catalog
  'catalog.title': 'កាតាឡុកសម្ភារៈរត់',
  'catalog.subtitle':
    'ច្រោះសម្លៀកបំពាក់ និងគ្រឿងបន្ថែមរត់តាមផ្នែក ប្រភេទ ឬពាក្យគន្លឹះ។',
  'catalog.searchPlaceholder': 'ស្វែងរកសម្ភារៈរត់...',
  'catalog.noResults': 'គ្មានផលិតផលរត់ដែលត្រូវនឹងតម្រងរបស់អ្នកទេ។',
  'catalog.inStock': 'មានក្នុងស្តុក',
  'catalog.loadError': 'មិនអាចផ្ទុកកាតាឡុកបានទេ។ សូមព្យាយាមម្តងទៀត។',
  'catalog.retry': 'ព្យាយាមម្តងទៀត',
  'catalog.offlineNotice':
    'កាតាឡុកផ្ទាល់មិនអាចប្រើបានជាបណ្តោះអាសន្នទេ។ កំពុងបង្ហាញកាតាឡុកគំរូ — ការបង់ប្រាក់នឹងដំណើរការនៅពេល API ត្រឡប់មកវិញ។',

  // Shared badges
  'stock.low': 'នៅសល់តែ {count} ប៉ុណ្ណោះក្នុងស្តុក',
  'stock.out': 'អស់ពីស្តុក',

  // Product detail
  'product.loading': 'កំពុងផ្ទុកសម្ភារៈ...',
  'product.notFound': 'រកមិនឃើញផលិតផល',
  'product.backToCatalog': 'ត្រឡប់ទៅកាតាឡុក',
  'product.materialTech': 'សម្ភារៈ និងបច្ចេកវិទ្យា',
  'product.color': 'ពណ៌',
  'product.sizeFit': 'ទំហំ / ទម្រង់',
  'product.sizeGuideLink': 'តារាងទំហំ និងទម្រង់',
  'product.oneSize': 'ទំហំតែមួយ (OS)',
  'product.availableInStock': 'មានក្នុងស្តុក {count}',
  'product.outOfStock': 'អស់ពីស្តុក',
  'product.addToCart': 'ដាក់ក្នុងកាបូបទំនិញ',
  'product.selectSize': 'សូមជ្រើសរើសទំហំដើម្បីបន្ត',
  'product.sku': 'SKU',
  'product.deliveryNote':
    'ថ្លៃដឹកជញ្ជូនថេរពាសពេញកម្ពុជា៖ $1.50 ភ្នំពេញ / $2.00 តាមខេត្ត។',

  // Cart drawer
  'cart.header': 'កាបូបទំនិញរបស់អ្នក',
  'cart.empty':
    'កាបូបទំនិញរបស់អ្នកនៅទទេ។ ជ្រើសរើសសម្ភារៈសម្រាប់ការរត់បន្ទាប់របស់អ្នក។',
  'cart.explore': 'រកមើលសម្ភារៈរត់',
  'cart.size': 'ទំហំ',
  'cart.color': 'ពណ៌',
  'cart.remove': 'លុបទំនិញ',
  'cart.decrease': 'បន្ថយចំនួន',
  'cart.increase': 'បង្កើនចំនួន',
  'cart.subtotal': 'សរុបរង',
  'cart.deliveryNote':
    'ថ្លៃដឹកជញ្ជូនគិតនៅពេលបង់ប្រាក់ ($1.50 ភ្នំពេញ / $2.00 តាមខេត្ត)។',
  'cart.checkout': 'បន្តទៅបង់ប្រាក់',

  // Size guide
  'sizeGuide.title': 'តារាងទំហំ និងទម្រង់',
  'sizeGuide.generalProduct': 'សម្ភារៈរត់ KHMER PACE',
  'sizeGuide.apparelTab': 'សម្លៀកបំពាក់ និងស្រោមជើង',
  'sizeGuide.accessoriesTab': 'ខ្សែក្រវាត់ កាបូប និងគ្រឿងបន្ថែម',
  'sizeGuide.sizeFit': 'ទំហំ / ទម្រង់',
  'sizeGuide.fallbackApparel':
    'កាត់សម្រាប់ការរត់៖ ជ្រើសរើសទំហំធំជាងមួយកម្រិត ប្រសិនបើអ្នកនៅចន្លោះទំហំ ឬពាក់ពីលើខោអាវរឹប។',
  'sizeGuide.fallbackAccessories':
    'ខ្សែសម្រួលបាន និងហោប៉ៅយឺត រចនាឡើងសម្រាប់ចលនាមិនរលាក់ពេលរត់។',
  'sizeGuide.metric.chest': 'រង្វង់ទ្រូង',
  'sizeGuide.metric.waist': 'រង្វង់ចង្កេះ',
  'sizeGuide.metric.hip': 'រង្វង់ត្រគាក',
  'sizeGuide.metric.length': 'ប្រវែង',
  'sizeGuide.metric.inseam': 'ប្រវែងជើងខោ',
  'sizeGuide.metric.rise': 'កម្ពស់ចង្កេះ',
  'sizeGuide.metric.phone_fit': 'ទំហំទូរស័ព្ទ',
  'sizeGuide.metric.capacity': 'ចំណុះ',
  'sizeGuide.metric.weight': 'ទម្ងន់',
  'sizeGuide.metric.fit': 'ទម្រង់',
  'sizeGuide.metric.volume': 'មាត្រដ្ឋាន',
  'sizeGuide.metric.storage': 'កន្លែងផ្ទុក',
  'sizeGuide.metric.visor': 'គែមមួក',
  'sizeGuide.metric.material': 'សម្ភារៈ',

  // Checkout
  'checkout.title': 'បង់ប្រាក់',
  'checkout.deliveryDetails': 'ព័ត៌មានដឹកជញ្ជូន (កម្ពុជា)',
  'checkout.fullName': 'ឈ្មោះពេញ',
  'checkout.namePlaceholder': 'សុខា មាស',
  'checkout.phone': 'លេខទូរស័ព្ទ',
  'checkout.phonePlaceholder': 'លេខទូរស័ព្ទ (ឧទាហរណ៍៖ 012 345 678)',
  'checkout.deliveryZone': 'តំបន់ដឹកជញ្ជូន',
  'checkout.zonePhnomPenh':
    'រាជធានីភ្នំពេញ — ថ្លៃដឹកជញ្ជូន $1.50 (ថ្ងៃតែមួយ ឬថ្ងៃបន្ទាប់)',
  'checkout.zoneProvince':
    'បណ្តាខេត្ត — ថ្លៃដឹកជញ្ជូន $2.00 (១–៣ ថ្ងៃធ្វើការ តាមរយៈវីរៈប៊ុនថាំ / J&T)',
  'checkout.shippingAddress': 'អាសយដ្ឋានដឹកជញ្ជូន',
  'checkout.addressPlaceholder':
    'ផ្ទះលេខ, ផ្លូវ, សង្កាត់/ឃុំ, ខណ្ឌ/ស្រុក, រាជធានី/ខេត្ត',
  'checkout.paymentMethod': 'វិធីសាស្ត្របង់ប្រាក់ ABA PayWay',
  'checkout.abaKhqrDesc':
    'ស្កេនជាមួយ ABA Mobile ឬកម្មវិធី Bakong KHQR ណាមួយ',
  'checkout.cardTitle': 'កាតឥណទាន / ឥណពន្ធ',
  'checkout.cardDesc': 'Visa, Mastercard, UnionPay',
  'checkout.orderSummary': 'សង្ខេបការបញ្ជាទិញ',
  'checkout.subtotal': 'សរុបរង',
  'checkout.deliveryFee': 'ថ្លៃដឹកជញ្ជូន',
  'checkout.total': 'សរុប',
  'checkout.payButton': 'បង់ប្រាក់ ${total} តាមរយៈ ABA PayWay',
  'checkout.generatingQr': 'កំពុងបង្កើត KHQR...',
  'checkout.redirecting': 'កំពុងបញ្ជូនទៅ ABA PayWay...',
  'checkout.emptyCart':
    'កាបូបទំនិញរបស់អ្នកនៅទទេ។ ជ្រើសរើសសម្ភារៈសម្រាប់ការរត់បន្ទាប់របស់អ្នក។',
  'checkout.qrMissing': 'ការឆ្លើយតបមិនមានរូបភាព KHQR ទេ។',
  'checkout.initError': 'មិនអាចចាប់ផ្តើមការបង់ប្រាក់ KHQR បានទេ។',
  'checkout.paymentFailed':
    'ស្ថានភាពបង់ប្រាក់គឺ {status}។ សូមព្យាយាមបង់ប្រាក់ម្តងទៀត។',

  // ABA PayWay KHQR modal
  'khqr.modalTitle': 'ស្កេន KHQR ដើម្បីបង់ប្រាក់',
  'khqr.modalSubtitle':
    'ស្កេនជាមួយ ABA Mobile ឬកម្មវិធីធនាគារ Bakong KHQR ណាមួយ',
  'khqr.deepLink': 'បើកក្នុងកម្មវិធី ABA Mobile',
  'khqr.awaiting': 'កំពុងរង់ចាំការបញ្ជាក់ការបង់ប្រាក់...',
  'khqr.expired':
    'សុពលភាព KHQR បានផុតកំណត់។ សូមបង្កើតកូដ QR ថ្មីដើម្បីបន្តការបង់ប្រាក់។',
  'khqr.txnId': 'លេខប្រតិបត្តិការ',
  'khqr.closeEdit': 'បិទ និងកែសម្រួលការបង់ប្រាក់',
  'khqr.qrAlt': 'កូដបង់ប្រាក់ ABA PayWay KHQR',

  // Order confirmation & customer order statuses
  'order.checking': 'កំពុងពិនិត្យស្ថានភាពការបញ្ជាទិញ...',
  'order.loadError': 'មិនអាចផ្ទុកការបញ្ជាទិញនេះបានទេ។ សូមព្យាយាមម្តងទៀត។',
  'order.paymentConfirmedTitle':
    'ការបង់ប្រាក់ជោគជ័យ — រួចរាល់សម្រាប់ការរត់របស់អ្នក!',
  'order.paymentConfirmedBody':
    'យើងបានទទួលការបញ្ជាទិញ #{tranId} របស់អ្នក ហើយកំពុងរៀបចំសម្ភារៈជូនអ្នក។',
  'order.pendingTitle': 'កំពុងរង់ចាំការបញ្ជាក់ពី ABA PayWay...',
  'order.pendingBody':
    'សូមបញ្ចប់ការបង់ប្រាក់ KHQR ហើយទំព័រនេះនឹងធ្វើបច្ចុប្បន្នភាពដោយស្វ័យប្រវត្តិ។',
  'order.paymentFailedTitle': 'ការបង់ប្រាក់បរាជ័យ',
  'order.paymentFailedBody':
    'យើងមិនអាចបញ្ជាក់ការបង់ប្រាក់របស់អ្នកបានទេ។ សូមត្រឡប់ទៅបង់ប្រាក់ ហើយព្យាយាមម្តងទៀត។',
  'order.txnId': 'លេខប្រតិបត្តិការ',
  'order.customer': 'អតិថិជន',
  'order.delivery': 'ការដឹកជញ្ជូន',
  'order.deliveryZone.PHNOM_PENH': 'រាជធានីភ្នំពេញ',
  'order.deliveryZone.PROVINCE': 'ខេត្ត',
  'order.statusHeading': 'ស្ថានភាពការបញ្ជាទិញ',
  'order.fulfillmentStatus': 'ស្ថានភាពការបញ្ជាទិញ',
  'order.orderSummary': 'សង្ខេបការបញ្ជាទិញ',
  'order.totalPaid': 'សរុបបានបង់',
  'order.total': 'សរុប',
  'order.continueShopping': 'បន្តទិញទំនិញ',
  'order.timelineLabel': 'វឌ្ឍនភាពការបញ្ជាទិញ',
  'order.status.PROCESSING.title': 'បានទទួលការបញ្ជាទិញ',
  'order.status.PROCESSING.message':
    'ការបង់ប្រាក់ត្រូវបានបញ្ជាក់ ហើយយើងកំពុងរៀបចំវេចខ្ចប់ទំនិញរបស់អ្នក។',
  'order.status.PACKED.title': 'វេចខ្ចប់រួចរាល់',
  'order.status.PACKED.message':
    'សម្ភារៈរត់របស់អ្នកត្រូវបានវេចខ្ចប់រួចរាល់ ហើយកំពុងរង់ចាំអ្នកដឹកជញ្ជូនមកទទួល។',
  'order.status.SHIPPED.title': 'កំពុងដឹកជញ្ជូន',
  'order.status.SHIPPED.message':
    'កញ្ចប់ទំនិញរបស់អ្នកកំពុងធ្វើដំណើរជាមួយដៃគូដឹកជញ្ជូនរបស់យើង។',
  'order.status.DELIVERED.title': 'បានដឹកជញ្ជូនរួចរាល់',
  'order.status.DELIVERED.message':
    'ការបញ្ជាទិញរបស់អ្នកត្រូវបានដឹកជញ្ជូនរួចរាល់។ សូមរីករាយជាមួយការរត់របស់អ្នក!',
  'order.status.CANCELLED.title': 'ការបញ្ជាទិញត្រូវបានលុបចោល',
  'order.status.CANCELLED.message':
    'ការបញ្ជាទិញនេះត្រូវបានលុបចោល។ សូមទាក់ទងមកយើងខ្ញុំប្រសិនបើត្រូវការជំនួយ។',

  // Authentication
  'auth.loginTitle': 'សូមស្វាគមន៍ត្រឡប់មកវិញ អ្នករត់!',
  'auth.loginSubtitle': 'ចូលគណនីដើម្បីតាមដានការបញ្ជាទិញ និងបង់ប្រាក់កាន់តែលឿន។',
  'auth.registerTitle': 'ចូលរួមជាមួយ KHMER PACE',
  'auth.registerSubtitle': 'បង្កើតគណនីដើម្បីតាមដានការបញ្ជាទិញ និងរក្សាទុកព័ត៌មានរបស់អ្នក។',
  'auth.email': 'អាសយដ្ឋានអ៊ីមែល',
  'auth.emailPlaceholder': 'you@example.com',
  'auth.password': 'ពាក្យសម្ងាត់',
  'auth.passwordPlaceholder': 'យ៉ាងតិច ៨ តួអក្សរ',
  'auth.confirmPassword': 'បញ្ជាក់ពាក្យសម្ងាត់',
  'auth.fullName': 'ឈ្មោះពេញ (ស្រេចចិត្ត)',
  'auth.fullNamePlaceholder': 'សុខា មាស',
  'auth.phone': 'លេខទូរស័ព្ទ',
  'auth.phonePlaceholder': '012 345 678',
  'auth.phoneInvalid': 'សូមបញ្ចូលលេខទូរស័ព្ទត្រឹមត្រូវ។',
  'auth.signInButton': 'ចូលគណនី',
  'auth.signingIn': 'កំពុងចូលគណនី...',
  'auth.registerButton': 'បង្កើតគណនី',
  'auth.registering': 'កំពុងបង្កើតគណនី...',
  'auth.noAccount': 'មិនទាន់មានគណនីមែនទេ?',
  'auth.haveAccount': 'មានគណនីរួចហើយ?',
  'auth.goRegister': 'បង្កើតគណនី',
  'auth.goLogin': 'ចូលគណនី',
  'auth.passwordMismatch': 'ពាក្យសម្ងាត់មិនត្រូវគ្នាទេ។',
  'auth.passwordTooShort': 'ពាក្យសម្ងាត់ត្រូវមានយ៉ាងតិច ៨ តួអក្សរ។',
  'auth.invalidCredentials': 'អ៊ីមែល ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ។',
  'auth.genericError': 'ការផ្ទៀងផ្ទាត់បរាជ័យ។ សូមព្យាយាមម្តងទៀត។',
  'auth.adminTitle': 'ចូលគណនីអ្នកគ្រប់គ្រង',
  'auth.adminSubtitle': 'ចូលដោយគណនីអ្នកគ្រប់គ្រងដើម្បីគ្រប់គ្រងផលិតផល និងការបញ្ជាទិញ។',
  'auth.adminAccessDenied': 'តម្រូវឱ្យមានសិទ្ធិអ្នកគ្រប់គ្រង',
  'auth.adminAccessDeniedBody':
    'គណនីនេះមិនមានសិទ្ធិអ្នកគ្រប់គ្រងទេ។ សូមចូលដោយគណនីអ្នកគ្រប់គ្រង ឬត្រឡប់ទៅហាងវិញ។',
  'auth.notAdminError': 'គណនីនេះមិនមែនជាអ្នកគ្រប់គ្រងទេ។',
  'auth.backToStore': 'ត្រឡប់ទៅហាង',
  'auth.signOut': 'ចាកចេញ',

  // Customer account
  'account.title': 'គណនីរបស់ខ្ញុំ',
  'account.subtitle': 'មើលព័ត៌មានគណនី និងតាមដានការបញ្ជាទិញ KHMER PACE របស់អ្នក។',
  'account.signedInAs': 'បានចូលជា',
  'account.adminRole': 'អ្នកគ្រប់គ្រង',
  'account.customerRole': 'អតិថិជន',
  'account.orderHistory': 'ប្រវត្តិការបញ្ជាទិញ',
  'account.loadingOrders': 'កំពុងផ្ទុកការបញ្ជាទិញរបស់អ្នក...',
  'account.noOrders': 'មិនទាន់មានការបញ្ជាទិញនៅឡើយទេ',
  'account.noOrdersBody':
    'នៅពេលអ្នកបញ្ជាទិញ វានឹងបង្ហាញនៅទីនេះ ដើម្បីអ្នកតាមដានការដឹកជញ្ជូន។',
  'account.loadOrdersError': 'មិនអាចផ្ទុកការបញ្ជាទិញរបស់អ្នកបានទេ។ សូមព្យាយាមម្តងទៀត។',
  'account.orderNumber': 'ការបញ្ជាទិញ',
  'account.orderDate': 'បានបញ្ជាទិញនៅ',
  'account.paymentStatus': 'ការបង់ប្រាក់',
  'account.orderStatus': 'ស្ថានភាព',
  'account.total': 'សរុប',
  'account.viewOrder': 'មើលព័ត៌មានលម្អិត',
  'account.signOut': 'ចាកចេញ',
  'account.payment.PENDING': 'កំពុងរង់ចាំ',
  'account.payment.PAID': 'បានបង់ប្រាក់',
  'account.payment.FAILED': 'បរាជ័យ',
};
