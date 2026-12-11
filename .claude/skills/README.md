# مهارات مشروع EtsyDZ

هذا المجلد يحتوي على المهارات المخصصة للمشروع.

## المهارات المتاحة

### 1. باحث المنتجات الرقمية الرائجة (Digital Product Trend Researcher)
**ملف:** `digital-product-trend-researcher.js`
**تعريف:** `digital-product-trend-researcher.md`

يبحث عن المنتجات الرقمية الرائجة عبر 8 منصات رئيسية مع استبيان تفاعلي بالعربية.

#### المنصات المدعومة:
- 🛍️ Etsy
- 📚 Teachers Pay Teachers
- 🔥 Hotmart
- 💫 Gumroad
- 🎨 Creative Market
- 🚀 AppSumo
- 🏆 Product Hunt
- 📖 Amazon KDP

#### التشغيل:

```bash
# تشغيل تفاعلي (موصى به) - يطرح أسئلة بالعربية
node .claude/skills/digital-product-trend-researcher.js

# تشغيل سريع بالإعدادات الافتراضية
node .claude/skills/digital-product-trend-researcher.js --quick

# منصات وفئات محددة
node .claude/skills/digital-product-trend-researcher.js --platforms etsy,gumroad,product_hunt --categories templates,ebooks

# تنسيق JSON
node .claude/skills/digital-product-trend-researcher.js --output json

# مساعدة
node .claude/skills/digital-product-trend-researcher.js --help
```

#### مخرجات:
- ملف Markdown محفوظ بطابع زمني: `digital-product-trends-report-YYYY-MM-DDTHH-MM-SS.md`
- معاينة في الطرفية
- تقرير شامل يتضمن:
  - ملخص تنفيذي
  - أفضل N منتجات بجدول مرتب
  - تحليل لكل منصة
  - تحليل اتجاهات (فئات، أسعار، كلمات مفتاحية)
  - فرص وتوصيات (فجوات سوق، أفكار منتجات، استراتيجيات تسعير)
  - منهجية البحث

---

## إضافة مهارات جديدة

لإضافة مهارة جديدة:

1. أنشئ ملف `.js` في هذا المجلد
2. أنشئ ملف `.md` مع frontmatter للوصف
3. أضف الدخول في هذا الـ README

### قالب Frontmatter للمهارات:
```markdown
---
name: skill-name
description: وصف المهارة بالعربية
author: user
version: 1.0.0
tags: [tag1, tag2, tag3]
entryPoint: skill-file.js
---
```