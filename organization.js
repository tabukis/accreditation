// الأقسام والمراحل الافتراضية. يمكن للمشرف تعديلها من داخل البوابة.
export const DEFAULT_DEPARTMENTS = [
  {
    id: 'boys',
    title: 'قسم البنين',
    stages: [
      { id: 'boys-kindergarten', title: 'رياض الأطفال' },
      { id: 'boys-primary', title: 'المرحلة الابتدائية' },
      { id: 'boys-intermediate', title: 'المرحلة المتوسطة' },
      { id: 'boys-secondary', title: 'المرحلة الثانوية' }
    ]
  },
  {
    id: 'girls',
    title: 'قسم البنات',
    stages: [
      { id: 'girls-kindergarten', title: 'رياض الأطفال' },
      { id: 'girls-primary', title: 'المرحلة الابتدائية' },
      { id: 'girls-intermediate', title: 'المرحلة المتوسطة' },
      { id: 'girls-secondary', title: 'المرحلة الثانوية' }
    ]
  }
];

export function cloneDepartments() {
  return JSON.parse(JSON.stringify(DEFAULT_DEPARTMENTS));
}

export const scopeKey = (departmentId, stageId = '') => stageId ? `${departmentId}:${stageId}` : departmentId;
