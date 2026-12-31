export function getSafeHref(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function getSafeImageSrc(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\/api\/uploads\/[a-f0-9-]{36}\.(png|jpg|webp)$/.test(trimmed)) return trimmed;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/.test(trimmed)) return trimmed;
  if (/^\/assets\/aistudio\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/.test(trimmed)) return trimmed;
  return getSafeHref(trimmed);
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('ফাইল পড়া যায়নি।'));
      }
    };
    reader.onerror = () => reject(new Error('ফাইল পড়া যায়নি।'));
    reader.readAsDataURL(file);
  });
}

export function getCategoryAccent(category: string): {
  bg: string;
  ink: string;
  label: string;
} {
  switch (category) {
    case 'গণিত ও বিজ্ঞান':
      return { bg: 'from-[#d8d3ee] to-[#c7dff0]', ink: '#1d1c59', label: 'বিজ্ঞান' };
    case 'ইংরেজি':
      return { bg: 'from-[#e4dcf0] to-[#d9d0ea]', ink: '#2c1854', label: 'ইংরেজি' };
    case 'আইসিটি':
      return { bg: 'from-[#d3deee] to-[#ccd4ec]', ink: '#152554', label: 'আইসিটি' };
    case 'সাধারণ জ্ঞান':
      return { bg: 'from-[#ddd9eb] to-[#d3e2dc]', ink: '#1d3448', label: 'সা. জ্ঞান' };
    case 'মডেল টেস্ট':
      return { bg: 'from-[#e8dce6] to-[#dcd4ec]', ink: '#3a1a4e', label: 'পরীক্ষা' };
    default:
      return { bg: 'from-[#ddd8ec] to-[#d0c9e4]', ink: '#1e154c', label: 'ক্লাস' };
  }
}
