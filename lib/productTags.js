// Preset product tags (stored as language-neutral keys, displayed
// translated). Anything else stored in product.tags is a legacy custom
// tag and is shown raw.
export const PRESET_TAGS = [
  "course",
  "ebook",
  "template",
  "design",
  "software",
  "audio",
  "video",
  "marketing",
];

export function isPresetTag(tag) {
  return PRESET_TAGS.includes(tag);
}

export function tagLabel(tag, t) {
  if (!isPresetTag(tag)) return tag;
  const key = `tag.${tag}`;
  const v = t(key);
  return v === key ? tag : v;
}
