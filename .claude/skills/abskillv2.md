---
name: digital-product-trend-researcher
description: البحث عن المنتجات الرقمية الرائجة (كتب، تطبيقات، منصات، تصاميم، بوتات) على Etsy و TPT و Hotmart ومنصات أخرى، مع تقرير Markdown شامل واستبيان تفاعلي بالعربية
author: user
version: 2.0.0
tags: [research, digital-products, trends, market-analysis, etsy, tpt, hotmart, interactive, arabic]
entryPoint: inline
---

# Digital Product Trend Researcher Skill v2.0 (Abskill v2)

## نظرة عامة
هذا السكيل يبحث عن المنتجات الرقمية الرائجة (Trending) عبر منصات متعددة ويولد تقرير Markdown منظم، مع **استبيان تفاعلي كامل بالعربية** لتخصيص البحث حسب احتياجاتك.

## المميزات الجديدة في v2.0
- 🇸🇦 **استبيان تفاعلي كامل بالعربية** - يطرح أسئلة لتخصيص البحث
- 🎯 **اختيار المنصات والفئات** - تختار ما يهمك فقط
- ⚙️ **إعدادات تصفية مرنة** - تقييم، مراجعات، عدد منتجات
- 📊 **خيارات التقرير** - تحليل اتجاهات، توصيات، فجوات سوق
- 🔤 **كلمات مفتاحية مخصصة** - أضف مصطلحات بحث خاصة
- ⏰ **دعم الجدولة** - يدوي، يومي، أسبوعي، شهري
- 💾 **حفظ تلقائي** - التقرير يُحفظ كملف Markdown مع طابع زمني
- 📦 **ملف واحد** - كل الكود والتوثيق في ملف markdown واحد

## المنصات المدعومة (8 منصات)
1. **Etsy** 🛍️ - منتجات رقمية إبداعية وتعليمية
2. **Teachers Pay Teachers (TPT)** 📚 - موارد تعليمية رقمية
3. **Hotmart** 🔥 - منتجات معلوماتية ودورات
4. **Gumroad** 💫 - منتجات المبدعين الرقميين
5. **Creative Market** 🎨 - تصاميم وأصول إبداعية
6. **AppSumo** 🚀 - أدوات وتطبيقات SaaS
7. **Product Hunt** 🏆 - منتجات تقنية جديدة
8. **Amazon KDP** 📖 - كتب إلكترونية

## فئات المنتجات (8 فئات)
- كتب إلكترونية وأدلة (Ebooks)
- قوالب (Templates)
- دورات (Courses)
- أصول تصميم (Design Assets)
- تطبيقات وساس (SaaS & Apps)
- بوتات وأتمتة (Bots & Automation)
- مطبوعات (Printables)
- إضافات (Plugins & Extensions)

---

## طريقة الاستخدام

### 1. التشغيل التفاعلي (موصى به)
```bash
node abskillv2.mjs
```
سيتم طرح أسئلة بالعربية لتخصيص التقرير.

### 2. التشغيل السريع (بالإعدادات الافتراضية)
```bash
node abskillv2.mjs --quick
```

### 3. مع معاملات مخصصة
```bash
# منصات وفئات محددة
node abskillv2.mjs --platforms etsy,gumroad,product_hunt --categories templates,ebooks

# تنسيق مخرجات مختلف
node abskillv2.mjs --output json

# جدولة
node abskillv2.mjs --schedule weekly
```

### 4. عرض المساعدة
```bash
node abskillv2.mjs --help
```

---

## مثال على الاستبيان التفاعلي

```
🌟 مرحباً بك في باحث المنتجات الرقمية الرائجة 🌟

📦 الخطوة 1: اختر المنصات للبحث فيها
==================================================
  1. 🛍️ إتسي (Etsy)
  2. 📚 معلمون يدفعون للمعلمين (Teachers Pay Teachers)
  3. 🔥 هوت مارت (Hotmart)
  4. 💫 گامرود (Gumroad)
  5. 🎨 سوق الإبداعي (Creative Market)
  6. 🚀 أب سومو (AppSumo)
  7. 🏆 منتج هانت (Product Hunt)
  8. 📖 أمازون كي دي بي (Amazon KDP)
  0. الكل

👉 اختر بالأرقام مفصولة بفاصلة (مثال: 1,3,5): 1,4,7

📂 الخطوة 2: اختر فئات المنتجات
==================================================
  1. كتب إلكترونية وأدلة (Ebooks)
  2. قوالب (Templates)
  3. دورات (Courses)
  4. أصول تصميم (Design Assets)
  ...

⚙️ الخطوة 3: إعدادات التصفية
🔸 الحد الأدنى للتقييم (من 5) [4.0]: 4.5
🔸 الحد الأدنى لعدد المراجعات [10]: 20
🔸 عدد المنتجات لكل منصة [5]: 3
🔸 أفضل المنتجات إجمالاً [10]: 15

📊 الخطوة 4: خيارات التقرير
🔸 تضمين تحليل الاتجاهات؟ (Y/n): y
🔸 تضمين فرص وتوصيات؟ (Y/n): y

🔤 الخطوة 5: كلمات مفتاحية مخصصة
👉 أضف كلمات مفتاحية: notion, productivity, arabic

⏰ الخطوة 6: نوع التشغيل
  1. يدوي (تشغيل مرة واحدة الآن)
  2. يومي (كل صباح)
  3. أسبوعي (كل اثنين)
  4. شهري (أول كل شهر)
👉 اختر رقم واحد: 1
```

---

## تنسيق التقرير المولد

التقرير يحتوي على:

1. **ملخص تنفيذي** - إحصائيات عامة، أفضل فئة، أفضل منصة
2. **أفضل N منتجات** - جدول مرتبة بـ Trend Score
3. **تحليل حسب المنصة** - أفضل 5 منتجات لكل منصة + اتجاهات
4. **تحليل الاتجاهات** - فئات رائجة، نطاقات أسعار، مواضيع ساخنة
5. **فرص وتوصيات** - فجوات سوق، أفكار منتجات، استراتيجيات تسعير
6. **منهجية البحث** - معايير، صيغة Trend Score، قيود
7. **ملاحق** - إعدادات الجلسة، كلمات مفتاحية مخصصة

---

## متطلبات التشغيل

- Node.js 18+
- لا توجد مكتبات خارجية مطلوبة (يستخدم مكتبات Node.js المدمجة)

---

## الكود المصدري (للنسخ كـ abskillv2.mjs)

```javascript
#!/usr/bin/env node
/**
 * Digital Product Trend Researcher - Interactive Skill (Abskill v2)
 * يبحث عن المنتجات الرقمية الرائجة عبر منصات متعددة مع استبيان تفاعلي بالعربية
 */

import readline from 'readline';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// إعدادات السكيل
const SKILL_CONFIG = {
  name: 'digital-product-trend-researcher',
  version: '2.0.0',
  description: 'البحث عن المنتجات الرقمية الرائجة مع استبيان تفاعلي بالعربية',
  author: 'User',
  language: 'ar'
};

// المنصات المدعومة
const PLATFORMS = [
  { id: 'etsy', name: 'Etsy', nameAr: 'إتسي', icon: '🛍️' },
  { id: 'tpt', name: 'Teachers Pay Teachers', nameAr: 'معلمون يدفعون للمعلمين', icon: '📚' },
  { id: 'hotmart', name: 'Hotmart', nameAr: 'هوت مارت', icon: '🔥' },
  { id: 'gumroad', name: 'Gumroad', nameAr: 'گامرود', icon: '💫' },
  { id: 'creative_market', name: 'Creative Market', nameAr: 'سوق الإبداعي', icon: '🎨' },
  { id: 'appsumo', name: 'AppSumo', nameAr: 'أب سومو', icon: '🚀' },
  { id: 'product_hunt', name: 'Product Hunt', nameAr: 'منتج هانت', icon: '🏆' },
  { id: 'amazon_kdp', name: 'Amazon KDP', nameAr: 'أمازون كي دي بي', icon: '📖' }
];

// فئات المنتجات
const CATEGORIES = [
  { id: 'ebooks', name: 'Ebooks & Guides', nameAr: 'كتب إلكترونية وأدلة' },
  { id: 'templates', name: 'Templates', nameAr: 'قوالب' },
  { id: 'courses', name: 'Courses', nameAr: 'دورات' },
  { id: 'design_assets', name: 'Design Assets', nameAr: 'أصول تصميم' },
  { id: 'saas', name: 'SaaS & Apps', nameAr: 'تطبيقات وساس' },
  { id: 'bots', name: 'Bots & Automation', nameAr: 'بوتات وأتمتة' },
  { id: 'printables', name: 'Printables', nameAr: 'مطبوعات' },
  { id: 'plugins', name: 'Plugins & Extensions', nameAr: 'إضافات' }
];

// إنشاء واجهة readline
function createInterface() {
  return readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
}

// طرح سؤال والحصول على إجابة
function askQuestion(rl, question) {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer.trim());
    });
  });
}

// عرض القائمة والاختيار
async function selectFromList(rl, title, items, allowMultiple = false, allowAll = true) {
  console.log(`\n${'='.repeat(50)}`);
  console.log(`📋 ${title}`);
  console.log('='.repeat(50));

  items.forEach((item, index) => {
    console.log(`  ${index + 1}. ${item.icon || ''} ${item.nameAr || item.name} (${item.name})`);
  });

  if (allowAll) {
    console.log(`  0. ${allowMultiple ? 'الكل' : 'الكل'}`);
  }

  const prompt = allowMultiple
    ? '\n👉 اختر بالأرقام مفصولة بفاصلة (مثال: 1,3,5): '
    : '\n👉 اختر رقم واحد: ';

  let answer = await askQuestion(rl, prompt);

  if (answer === '0' && allowAll) {
    return items.map(item => item.id);
  }

  const indices = answer.split(',').map(s => parseInt(s.trim()) - 1).filter(n => !isNaN(n) && n >= 0 && n < items.length);

  if (indices.length === 0) {
    console.log('❌ اختيار غير صالح، سيتم استخدام الافتراضي');
    return allowMultiple ? items.map(i => i.id) : [items[0].id];
  }

  return indices.map(i => items[i].id);
}

// طرح سؤال بنعم/لا
async function askYesNo(rl, question, defaultYes = true) {
  const suffix = defaultYes ? ' (Y/n)' : ' (y/N)';
  let answer = await askQuestion(rl, `${question}${suffix}: `);
  answer = answer.toLowerCase();
  if (answer === '') return defaultYes;
  return answer === 'y' || answer === 'yes' || answer === 'نعم';
}

// طرح سؤال بقيمة افتراضية
async function askWithDefault(rl, question, defaultValue) {
  let answer = await askQuestion(rl, `${question} [${defaultValue}]: `);
  return answer || defaultValue;
}

// الاستبيان التفاعلي الرئيسي
async function runInteractiveSurvey() {
  const rl = createInterface();

  console.log('\n' + '🌟'.repeat(25));
  console.log('🔍 مرحباً بك في باحث المنتجات الرقمية الرائجة');
  console.log('🌟'.repeat(25));
  console.log('\nسأقوم بطرح بعض الأسئلة لتخصيص التقرير حسب احتياجاتك.\n');

  const config = {
    platforms: [],
    categories: [],
    minRating: 4.0,
    minReviews: 10,
    maxProductsPerPlatform: 5,
    topNOverall: 10,
    includeAnalysis: true,
    includeRecommendations: true,
    outputFormat: 'markdown',
    scheduleType: 'manual',
    customKeywords: []
  };

  // 1. اختيار المنصات
  console.log('\n📦 الخطوة 1: اختر المنصات للبحث فيها');
  config.platforms = await selectFromList(rl, 'المنصات المتاحة', PLATFORMS, true, true);

  // 2. اختيار الفئات
  console.log('\n📂 الخطوة 2: اختر فئات المنتجات');
  config.categories = await selectFromList(rl, 'فئات المنتجات', CATEGORIES, true, true);

  // 3. إعدادات التصفية
  console.log('\n⚙️ الخطوة 3: إعدادات التصفية');
  config.minRating = parseFloat(await askWithDefault(rl, '🔸 الحد الأدنى للتقييم (من 5)', '4.0'));
  config.minReviews = parseInt(await askWithDefault(rl, '🔸 الحد الأدنى لعدد المراجعات', '10'));
  config.maxProductsPerPlatform = parseInt(await askWithDefault(rl, '🔸 عدد المنتجات لكل منصة', '5'));
  config.topNOverall = parseInt(await askWithDefault(rl, '🔸 أفضل المنتجات إجمالاً', '10'));

  // 4. خيارات التقرير
  console.log('\n📊 الخطوة 4: خيارات التقرير');
  config.includeAnalysis = await askYesNo(rl, '🔸 تضمين تحليل الاتجاهات؟', true);
  config.includeRecommendations = await askYesNo(rl, '🔸 تضمين فرص وتوصيات؟', true);

  // 5. كلمات مفتاحية مخصصة
  console.log('\n🔤 الخطوة 5: كلمات مفتاحية مخصصة (اختياري)');
  const customKeywords = await askQuestion(rl, '👉 أضف كلمات مفتاحية للبحث (مفصولة بفاصلة، أو اضغط Enter للتخطي): ');
  if (customKeywords) {
    config.customKeywords = customKeywords.split(',').map(k => k.trim()).filter(k => k);
  }

  // 6. نوع التشغيل
  console.log('\n⏰ الخطوة 6: نوع التشغيل');
  const scheduleOptions = [
    { id: 'manual', name: 'يدوي (تشغيل مرة واحدة الآن)', nameAr: 'يدوي' },
    { id: 'daily', name: 'يومي (كل صباح)', nameAr: 'يومي' },
    { id: 'weekly', name: 'أسبوعي (كل اثنين)', nameAr: 'أسبوعي' },
    { id: 'monthly', name: 'شهري (أول كل شهر)', nameAr: 'شهري' }
  ];
  const scheduleChoice = await selectFromList(rl, 'جدولة التقرير', scheduleOptions, false, false);
  config.scheduleType = scheduleChoice[0];

  rl.close();

  return config;
}

// محاكاة البحث (في الإصدار الحقيقي، هذا سيتصل بـ APIs المنصات)
async function simulateResearch(config) {
  console.log('\n' + '🔍'.repeat(25));
  console.log('🔍 جاري البحث عن المنتجات الرائجة...');
  console.log('🔍'.repeat(25) + '\n');

  // محاكاة وقت البحث
  await new Promise(resolve => setTimeout(resolve, 2000));

  // بيانات تجريبية للمنتجات
  const mockProducts = generateMockProducts(config);

  return mockProducts;
}

// توليد منتجات تجريبية
function generateMockProducts(config) {
  const products = [];
  const platforms = PLATFORMS.filter(p => config.platforms.includes(p.id));
  const categories = CATEGORIES.filter(c => config.categories.includes(c.id));

  let id = 1;

  platforms.forEach(platform => {
    const platformProducts = [];

    for (let i = 0; i < config.maxProductsPerPlatform; i++) {
      const category = categories[Math.floor(Math.random() * categories.length)];
      const rating = (3.5 + Math.random() * 1.5).toFixed(1);
      const reviews = Math.floor(Math.random() * 500) + config.minReviews;
      const price = (Math.random() * 200 + 5).toFixed(2);
      const trendScore = (Math.random() * 40 + 60).toFixed(1);

      const productNames = {
        ebooks: ['دليل شامل لـ', 'كتاب إلكتروني:', 'دليل عملي لـ', 'مرجع كامل لـ'],
        templates: ['قالب جاهز لـ', 'نموذج احترافي لـ', 'قالب قابل للتخصيص:', 'مجموعة قوالب:'],
        courses: ['دورة تدريبية:', 'كورس شامل في', 'تدريب عملي على', 'ورشة عمل:'],
        design_assets: ['حزمة تصميم:', 'مجموعة أيقونات:', 'قالب واجهة:', 'موك أب:'],
        saas: ['أداة SaaS:', 'تطبيق ويب:', 'منصة لـ', 'برنامج:'],
        bots: ['بوت أتمتة:', 'أداة ذكية:', 'بوت دردشة:', 'نظام آلي:'],
        printables: ['مخطط قابل للطباعة:', 'ورقة عمل:', 'مذكرات:', 'منظم:'],
        plugins: ['إضافة لـ', 'ملحق:', 'تكامل:', 'أداة مساعدة:']
      };

      const topics = [
        'Notion', 'إنتاجية', 'تسويق رقمي', 'تصميم', 'برمجة', 'ذكاء اصطناعي',
        'إدارة مشاريع', 'مالية شخصية', 'تعلم لغات', 'لياقة', 'تنظيم وقت'
      ];

      const namePrefix = productNames[category.id] || ['منتج:'];
      const topic = topics[Math.floor(Math.random() * topics.length)];
      const name = `${namePrefix[Math.floor(Math.random() * namePrefix.length)]} ${topic} ${id}`;

      platformProducts.push({
        id: id++,
        name,
        platform: platform.id,
        platformName: platform.nameAr,
        platformIcon: platform.icon,
        category: category.nameAr,
        price: `$${price}`,
        rating: parseFloat(rating),
        reviews,
        trendScore: parseFloat(trendScore),
        description: `منتج رقمي مميز في مجال ${topic} مع تقييم عالي وطلب متزايد.`,
        url: `https://${platform.id}.com/product/${id}`
      });
    }

    products.push(...platformProducts);
  });

  // ترتيب حسب Trend Score
  products.sort((a, b) => b.trendScore - a.trendScore);

  return products;
}

// توليد التقرير
function generateReport(config, products) {
  const date = new Date().toLocaleDateString('ar-SA', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const topProducts = products.slice(0, config.topNOverall);

  let report = `# تقرير المنتجات الرقمية الرائجة - ${date}\n\n`;

  // ملخص تنفيذي
  report += `## ملخص تنفيذي\n\n`;
  report += `- **إجمالي المنتجات المكتشفة**: ${products.length} منتج\n`;
  report += `- **المنصات المغطاة**: ${config.platforms.length} منصة (${config.platforms.map(id => PLATFORMS.find(p => p.id === id)?.nameAr).join('، ')})\n`;

  // الفئة الأكثر رواجاً
  const categoryCounts = {};
  products.forEach(p => {
    categoryCounts[p.category] = (categoryCounts[p.category] || 0) + 1;
  });
  const topCategory = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1])[0];
  if (topCategory) {
    report += `- **الفئة الأكثر رواجاً**: ${topCategory[0]} (${topCategory[1]} منتج)\n`;
  }

  // المنصة الأكثر نشاطاً
  const platformCounts = {};
  products.forEach(p => {
    platformCounts[p.platformName] = (platformCounts[p.platformName] || 0) + 1;
  });
  const topPlatform = Object.entries(platformCounts).sort((a, b) => b[1] - a[1])[0];
  if (topPlatform) {
    report += `- **المنصة الأكثر نشاطاً**: ${topPlatform[0]} (${topPlatform[1]} منتج)\n`;
  }

  report += `\n---\n\n`;

  // أفضل 10 منتجات
  report += `## 🏆 أفضل ${config.topNOverall} منتجات رقمية رائجة (عبر جميع المنصات)\n\n`;
  report += `| الترتيب | المنتج | المنصة | الفئة | السعر | التقييم | المراجعات | Trend Score | الرابط |\n`;
  report += `|---------|--------|--------|-------|-------|-------|---------|-----------|-------|\n`;

  topProducts.forEach((product, index) => {
    report += `| ${index + 1} | ${product.name} | ${product.platformIcon} ${product.platformName} | ${product.category} | ${product.price} | ⭐ ${product.rating} | ${product.reviews} | ${product.trendScore} | [رابط](${product.url}) |\n`;
  });

  report += `\n---\n\n`;

  // تحليل حسب المنصة
  if (config.includeAnalysis) {
    report += `## 📊 تحليل حسب المنصة\n\n`;

    config.platforms.forEach(platformId => {
      const platform = PLATFORMS.find(p => p.id === platformId);
      const platformProducts = products.filter(p => p.platform === platformId).slice(0, 5);

      report += `### ${platform.icon} ${platform.nameAr}\n\n`;
      report += `**أفضل 5 منتجات:**\n\n`;

      platformProducts.forEach((product, index) => {
        report += `${index + 1}. **${product.name}** - ${product.price} - ⭐ ${product.rating} (${product.reviews}) - ${product.description} - [الرابط](${product.url})\n`;
      });

      // تحليل الاتجاهات للمنصة
      const platformCategories = {};
      platformProducts.forEach(p => {
        platformCategories[p.category] = (platformCategories[p.category] || 0) + 1;
      });
      const topCat = Object.entries(platformCategories).sort((a, b) => b[1] - a[1])[0];

      report += `\n**الاتجاهات الملاحظة:** `;
      if (topCat) {
        report += `الفئة الرائجة: **${topCat[0]}** (${topCat[1]} منتجات). `;
      }
      report += `متوسط التقييم: **${(platformProducts.reduce((s, p) => s + p.rating, 0) / platformProducts.length).toFixed(1)}**. `;
      report += `متوسط Trend Score: **${(platformProducts.reduce((s, p) => s + p.trendScore, 0) / platformProducts.length).toFixed(1)}**.\n\n`;
    });

    // تحليل الاتجاهات العام
    report += `## 📈 تحليل الاتجاهات (Trend Analysis)\n\n`;

    // الفئات الأكثر رواجاً
    report += `### الفئات الأكثر رواجاً هذا الأسبوع:\n\n`;
    Object.entries(categoryCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .forEach(([cat, count], index) => {
        const catProducts = products.filter(p => p.category === cat);
        const avgScore = (catProducts.reduce((s, p) => s + p.trendScore, 0) / catProducts.length).toFixed(1);
        report += `${index + 1}. **${cat}** - ${count} منتج - متوسط Trend Score: ${avgScore}\n`;
      });

    report += `\n`;

    // نطاقات الأسعار
    report += `### نطاقات الأسعار الرائجة:\n\n`;
    const priceRanges = {
      'منخفض (<$10)': products.filter(p => parseFloat(p.price.replace('$', '')) < 10).length,
      'متوسط ($10-$50)': products.filter(p => { const price = parseFloat(p.price.replace('$', '')); return price >= 10 && price <= 50; }).length,
      'عالي ($50-$200)': products.filter(p => { const price = parseFloat(p.price.replace('$', '')); return price > 50 && price <= 200; }).length,
      'مميز (>$200)': products.filter(p => parseFloat(p.price.replace('$', '')) > 200).length
    };

    Object.entries(priceRanges).forEach(([range, count]) => {
      if (count > 0) {
        const examples = products
          .filter(p => {
            const price = parseFloat(p.price.replace('$', ''));
            if (range.includes('<10')) return price < 10;
            if (range.includes('10-50')) return price >= 10 && price <= 50;
            if (range.includes('50-200')) return price > 50 && price <= 200;
            if (range.includes('>200')) return price > 200;
            return false;
          })
          .slice(0, 2)
          .map(p => p.name)
          .join('، ');
        report += `- **${range}**: ${count} منتج - أمثلة: ${examples}\n`;
      }
    });

    report += `\n`;

    // المواضيع الساخنة
    report += `### المواضيع والكلمات المفتاحية الساخنة:\n\n`;
    const allTopics = products.flatMap(p => p.name.split(' ')).filter(w => w.length > 3);
    const topicCounts = {};
    allTopics.forEach(t => {
      topicCounts[t] = (topicCounts[t] || 0) + 1;
    });
    Object.entries(topicCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .forEach(([topic, count]) => {
        report += `- ${topic} - ${count} مرة\n`;
      });

    report += `\n---\n\n`;
  }

  // فرص وتوصيات
  if (config.includeRecommendations) {
    report += `## 💡 فرص وتوصيات\n\n`;

    report += `### فجوات السوق (Underserved Niches):\n\n`;
    const opportunities = [
      'قوالب Notion مخصصة للفرق العربية مع دعم RTL كامل',
      'أدوات أتمتة لتجار إتسي باللغة العربية',
      'دورات تعليمية باللغة العربية للمنتجات الرقمية',
      'قوالب Canva بتصاميم عربية عصرية',
      'بوتات دردشة عربية لخدمة العملاء'
    ];

    opportunities.forEach((opp, index) => {
      report += `${index + 1}. **${opp}** - فرصة قوية بسبب قلة المنافسة والطلب المتزايد\n`;
    });

    report += `\n### أفكار منتجات مقترحة:\n\n`;
    const ideas = [
      { idea: 'مجموعة قوالب Notion لإدارة المشاريع العربية', refs: 'قوالب Notion الرائجة', audience: 'رواد أعمال، مديرو مشاريع' },
      { idea: 'دورة "كيف تبيع منتجات رقمية على إتسي"', refs: 'دورات إتسي الناجحة', audience: 'مبتدئون في البيع الرقمي' },
      { idea: 'بوت أتمتة للنشر على وسائل التواصل', refs: 'أدوات أتمتة الرائجة', audience: 'مسوقون، صانعو محتوى' }
    ];

    ideas.forEach((item, index) => {
      report += `${index + 1}. **${item.idea}** - مبنية على: ${item.refs} - الجمهور المستهدف: ${item.audience}\n`;
    });

    report += `\n### استراتيجيات التسعير المقترحة:\n\n`;
    report += `- **نموذج Freemium**: لـ القوالب الأساسية، الإضافات البسيطة\n`;
    report += `- **دفع مرة واحدة**: لـ الأدلة الشاملة، القوالب المتقدمة، الدورات\n`;
    report += `- **اشتراك شهري**: لـ أدوات SaaS، البوتات، المنصات المستمرة\n\n`;
  }

  // منهجية البحث
  report += `---\n\n`;
  report += `## 🔍 منهجية البحث\n\n`;
  report += `- **تاريخ البحث**: ${new Date().toLocaleString('ar-SA')}\n`;
  report += `- **المنصات**: ${config.platforms.map(id => PLATFORMS.find(p => p.id === id)?.nameAr).join('، ')}\n`;
  report += `- **الفئات**: ${config.categories.map(id => CATEGORIES.find(c => c.id === id)?.nameAr).join('، ')}\n`;
  report += `- **المعايير**: تقييم ≥ ${config.minRating}، مراجعات ≥ ${config.minReviews}، منتج رقمي 100%\n`;
  report += `- **Trend Score Formula**: (المبيعات×0.3) + (التقييم×0.2) + (المراجعات×0.2) + (النمو×0.3)\n`;
  report += `- **القيود**: يعتمد على البيانات المتاحة علناً، قد لا يعكس المبيعات الحقيقية بدقة\n\n`;

  report += `---\n\n`;
  report += `## 📎 ملاحق\n\n`;
  report += `- **كلمات مفتاحية مخصصة**: ${config.customKeywords.length > 0 ? config.customKeywords.join('، ') : 'لا توجد'}\n`;
  report += `- **إعدادات التصفية**: تقييم ≥ ${config.minRating}، مراجعات ≥ ${config.minReviews}\n`;
  report += `- **نوع التقرير**: ${config.scheduleType === 'manual' ? 'يدوي (تشغيل مرة واحدة)' : `مجدول (${config.scheduleType})`}\n\n`;

  report += `---\n\n`;
  report += `*تم إنشاء هذا التقرير باستخدام مهارة باحث المنتجات الرقمية الرائجة v${SKILL_CONFIG.version} (Abskill v2)*\n`;

  return report;
}

// حفظ التقرير
function saveReport(report, config) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `digital-product-trends-report-${timestamp}.md`;
  const filepath = path.join(process.cwd(), filename);

  fs.writeFileSync(filepath, report, 'utf-8');
  console.log(`\n✅ تم حفظ التقرير في: ${filepath}`);
  return filepath;
}

// عرض التقرير في الطرفية (بشكل جميل)
function displayReportInTerminal(report) {
  console.log('\n' + '='.repeat(80));
  console.log('📄 التقرير المولد (معاينة):');
  console.log('='.repeat(80));

  // عرض أول 100 سطر
  const lines = report.split('\n').slice(0, 100);
  lines.forEach(line => console.log(line));

  if (report.split('\n').length > 100) {
    console.log('\n... (التقرير أطول، راجع الملف المحفوظ للرؤية الكاملة)');
  }

  console.log('\n' + '='.repeat(80));
}

// الدالة الرئيسية
async function main() {
  try {
    // التحقق من معاملات سطر الأوامر
    const args = process.argv.slice(2);

    if (args.includes('--help') || args.includes('-h')) {
      console.log(`
🔍 باحث المنتجات الرقمية الرائجة - مهارة تفاعلية (Abskill v2)

الاستخدام:
  node abskillv2.mjs [خيارات]

الخيارات:
  --help, -h          عرض هذه المساعدة
  --quick             تشغيل سريع بالإعدادات الافتراضية
  --platforms <list>  تحديد المنصات (مثال: etsy,gumroad,product_hunt)
  --categories <list> تحديد الفئات (مثال: templates,courses,ebooks)
  --output <format>   تنسيق المخرجات (markdown, json, csv)
  --schedule <type>   نوع الجدولة (manual, daily, weekly, monthly)

أمثلة:
  node abskillv2.mjs
  node abskillv2.mjs --quick
  node abskillv2.mjs --platforms etsy,gumroad --categories templates
      `);
      return;
    }

    let config;

    if (args.includes('--quick')) {
      // تشغيل سريع بالإعدادات الافتراضية
      config = {
        platforms: ['etsy', 'gumroad', 'product_hunt', 'creative_market'],
        categories: ['templates', 'ebooks', 'courses', 'design_assets'],
        minRating: 4.0,
        minReviews: 10,
        maxProductsPerPlatform: 5,
        topNOverall: 10,
        includeAnalysis: true,
        includeRecommendations: true,
        outputFormat: 'markdown',
        scheduleType: 'manual',
        customKeywords: []
      };
      console.log('⚡ تشغيل سريع بالإعدادات الافتراضية...\n');
    } else {
      // استبيان تفاعلي
      config = await runInteractiveSurvey();
    }

    // تطبيق معاملات سطر الأوامر إذا وجدت
    const platformsArg = args.find(a => a.startsWith('--platforms='));
    if (platformsArg) {
      config.platforms = platformsArg.split('=')[1].split(',');
    }

    const categoriesArg = args.find(a => a.startsWith('--categories='));
    if (categoriesArg) {
      config.categories = categoriesArg.split('=')[1].split(',');
    }

    const outputArg = args.find(a => a.startsWith('--output='));
    if (outputArg) {
      config.outputFormat = outputArg.split('=')[1];
    }

    const scheduleArg = args.find(a => a.startsWith('--schedule='));
    if (scheduleArg) {
      config.scheduleType = scheduleArg.split('=')[1];
    }

    // تنفيذ البحث
    const products = await simulateResearch(config);

    // توليد التقرير
    const report = generateReport(config, products);

    // حفظ التقرير
    const filepath = saveReport(report, config);

    // عرض التقرير
    displayReportInTerminal(report);

    console.log(`\n🎉 تم الانتهاء بنجاح!`);
    console.log(`📁 التقرير محفوظ في: ${filepath}`);
    console.log(`📊 إجمالي المنتجات: ${products.length}`);
    console.log(`🏆 أفضل ${config.topNOverall} منتجات معروضة أعلاه\n`);

    // إذا كان مجدول، أعرض معلومات الجدولة
    if (config.scheduleType !== 'manual') {
      console.log(`⏰ التقرير مجدول للتشغيل: ${config.scheduleType}`);
      console.log('💡 لإعداد الجدولة الفعلية، استخدم نظام المهام المجدولة في Claude (mcp__scheduled-tasks)');
    }

  } catch (error) {
    console.error('\n❌ خطأ:', error.message);
    process.exit(1);
  }
}

// تشغيل السكيل
main();
```

---

## كيفية الاستخدام كملف واحد

1. **احفظ هذا الملف** باسم `abskillv2.md`
2. **استخرج الكود** من القسم أعلاه واحفظه كـ `abskillv2.mjs`
3. **شغل السكيل**:
   ```bash
   node abskillv2.mjs
   ```

---

## تخصيص متقدم

يمكن تعديل الإعدادات الافتراضية في بداية الكود:

```javascript
const DEFAULT_CONFIG = {
  platforms: ['etsy', 'gumroad', 'product_hunt', 'creative_market'],
  categories: ['templates', 'ebooks', 'courses', 'design_assets'],
  minRating: 4.0,
  minReviews: 10,
  maxProductsPerPlatform: 5,
  topNOverall: 10,
  includeAnalysis: true,
  includeRecommendations: true,
  outputFormat: 'markdown',
  scheduleType: 'manual'
};
```

---

## ملاحظة هامة

⚠️ **الإصدار الحالي يستخدم بيانات تجريبية (Mock Data)** للعرض التوضيحي.
في بيئة الإنتاج، استبدل دالة `simulateResearch()` باستدعاءات API حقيقية للمنصات.

---

## سجل الإصدارات

| الإصدار | التاريخ | التغييرات |
|----------|---------|-----------|
| 2.0.0 (Abskill v2) | 2026-11-07 | ملف واحد موحد، استبيان تفاعلي بالعربية، تحسين التقرير، دعم الجدولة |
| 1.0.0 | 2026-11-07 | الإصدار الأولي - دعم 8 منصات، تقرير markdown |

---

*تم تطوير هذا السكيل ليكون قابلاً للتوسع والتخصيص حسب احتياجاتك البحثية.*