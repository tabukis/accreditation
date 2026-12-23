// البيانات الأولية للبوابة: تُستخدم عند أول تشغيل للخادم، وكنسخة احتياطية في المتصفح قبل وصول البيانات.
import { baseData } from './data.js';
import { identity } from './identity.js';
import { cloneDepartments } from './organization.js';

export function seedCatalog() {
  return {
    identity: JSON.parse(JSON.stringify(identity)),
    departments: cloneDepartments(),
    areas: baseData.map(a => ({
      id: a.id, number: a.number, title: a.title, short: a.short, color: a.color, folderUrl: '', links: {},
      criteria: a.criteria.map(c => ({
        id: c.id, title: c.title, description: c.description || '', folderUrl: '', links: {},
        indicators: c.indicators.map(i => ({
          code: i.code, title: i.title, description: i.description || '', folderUrl: '', links: {},
          files: i.files.map((f, n) => ({ id: `${i.code}-${n + 1}`.toLowerCase(), name: f.name, type: f.type || 'رابط', url: '', links: {} }))
        }))
      }))
    }))
  };
}
