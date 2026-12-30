import { createContext, useContext } from 'react'
import { textByLanguage, type Language } from './messages'

export const LanguageContext = createContext<Language>('zh')

export function useText() {
  return textByLanguage[useContext(LanguageContext)]
}

const languageKey = 'spun:language'

export function initialLanguage(): Language {
  const requested = new URLSearchParams(location.search).get('lang')
  if (requested === 'en' || requested === 'zh') return requested
  return localStorage.getItem(languageKey) === 'en' ? 'en' : 'zh'
}

export function saveLanguage(language: Language) {
  localStorage.setItem(languageKey, language)
  const url = new URL(location.href)
  if (url.searchParams.has('lang')) {
    url.searchParams.delete('lang')
    history.replaceState(history.state, '', url)
  }
}
