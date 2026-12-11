---
name: digital-product-trend-researcher
description: البحث عن المنتجات الرقمية الرائجة (كتب، تطبيقات، منصات، تصاميم، بوتات) على Etsy و TPT و Hotmart ومنصات أخرى، مع تقرير Markdown شامل واستبيان تفاعلي بالعربية
author: user
version: 2.0.0
tags: [research, digital-products, trends, market-analysis, etsy, tpt, hotmart, interactive, arabic]
entryPoint: digital-product-trend-researcher.js
---

# Digital Product Trend Researcher Skill v2.0

## نظرة عامة
هذا السكيل يبحث عن المنتجات الرقمية الرائجة (Trending) عبر منصات متعددة ويولد تقرير Markdown منظم، مع **استبيان تفاعلي بالعربية** لتخصيص البحث حسب احتياجاتك.

## المميزات الجديدة في v2.0
- 🇸🇦 **استبيان تفاعلي كامل بالعربية** - يطرح أسئلة لتخصيص البحث
- 🎯 **اختيار المنصات والفئات** - تختار ما يهمك فقط
- ⚙️ **إعدادات تصفية مرنة** - تقييم، مراجعات، عدد منتجات
- 📊 **خيارات التقرير** - تحليل اتجاهات، توصيات، فجوات سوق
- 🔤 **كلمات مفتاحية مخصصة** - أضف مصطلحات بحث خاصة
- ⏰ **دعم الجدولة** - يدوي، يومي، أسبوعي، شهري
- 💾 **حفظ تلقائي** - التقرير يُحفظ كملف Markdown مع طابع زمني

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
node .claude/skills/digital-product-trend-researcher.js
```
سيتم طرح أسئلة بالعربية لتخصيص التقرير.

### 2. التشغيل السريع (بالإعدادات الافتراضية)
```bash
node .claude/skills/digital-product-trend-researcher.js --quick
```

### 3. مع معاملات مخصصة
```bash
# منصات وفئات محددة
node .claude/skills/digital-product-trend-researcher.js --platforms etsy,gumroad,product_hunt --categories templates,ebooks

# تنسيق مخرجات مختلف
node .claude/skills/digital-product-trend-researcher.js --output json

# جدولة
node .claude/skills/digital-product-trend-researcher.js --schedule weekly
```

### 4. عرض المساعدة
```bash
node .claude/skills/digital-product-trend-researcher.js --help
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

## تخصيص متقدم

يمكن تعديل الإعدادات الافتراضية في بداية ملف `digital-product-trend-researcher.js`:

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
| 2.0.0 | 2026-11-07 | إضافة استبيان تفاعلي بالعربية، تحسين التقرير، دعم الجدولة |
| 1.0.0 | 2026-11-07 | الإصدار الأولي - دعم 8 منصات، تقرير markdown |

---

*تم تطوير هذا السكيل ليكون قابلاً للتوسع والتخصيص حسب احتياجاتك البحثية.*