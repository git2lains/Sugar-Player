import { computed, ref } from 'vue';
import type { LanguageCode } from '@/types/music';
import zh from './zh';
import en from './en';

const currentLanguage = ref<LanguageCode>('zh-CN');

export function setAppLanguage(lang: LanguageCode): void {
  currentLanguage.value = lang;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
  }
}

export function getAppLanguage(): LanguageCode {
  return currentLanguage.value;
}

export function useI18n() {
  const t = computed(() => (currentLanguage.value === 'zh-CN' ? zh : en));
  return {
    language: currentLanguage,
    t,
    setLanguage: setAppLanguage
  };
}
