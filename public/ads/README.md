# صور المساحة الإعلانية / Ad creatives

ضع ملفات الصور هنا بالأسماء التالية، وسيظهر تبديل تلقائي بينها داخل الإعلان:

- `ad-1.png`
- `ad-2.png`

لإضافة صور أكثر: ضع الملف ثم أضف مساره إلى `AD_IMAGES` في `components/AdBanner.jsx`.

الصور المربّعة أو القريبة من المربّع هي الأفضل لأنها تُعرض داخل لوحة مربّعة
بعرض كامل بدون قصّ (`object-contain`). أي ملف مفقود أو تالف يتم تخطّيه
تلقائياً، ويبقى الإعلان يعمل بالتصميم المتدرّج.

Drop images here as `ad-1.png`, `ad-2.png` and the ad will crossfade between
them. Square (or near-square) images fit the panel without cropping; missing
or broken files are skipped automatically and the banner falls back to its
gradient design. To add more, drop the file here and append its path to
`AD_IMAGES` in `components/AdBanner.jsx`.
