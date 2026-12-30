export type Language = 'zh' | 'en'
export type Translate = (chinese: string, english: string) => string

export const textByLanguage: Record<Language, Translate> = {
  zh: chinese => chinese,
  en: (_, english) => english,
}

export class LocalizedError extends Error {
  private readonly english: string

  constructor(chinese: string, english: string) {
    super(chinese)
    this.english = english
  }

  translate(t: Translate) {
    return t(this.message, this.english)
  }
}
