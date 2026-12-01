import type { Language } from '@shared/language'
import { coach } from './coach'
import { coaches } from './coaches'
import { common } from './common'
import { dictation } from './dictation'
import { importer } from './importer'
import { insights } from './insights'
import { nav } from './nav'
import { notetaker } from './notetaker'
import { overlay } from './overlay'
import { personalization } from './personalization'
import { practice } from './practice'
import { settings } from './settings'
import { transforms } from './transforms'

const FEATURES = { coach, coaches, common, dictation, importer, insights, nav, notetaker, overlay, personalization, practice, settings, transforms }

type Features = typeof FEATURES

export type Messages = { [K in keyof Features]: Features[K]['en'] }

function pick(language: Language): Messages {
  return {
    coach: coach[language],
    coaches: coaches[language],
    common: common[language],
    dictation: dictation[language],
    importer: importer[language],
    insights: insights[language],
    nav: nav[language],
    notetaker: notetaker[language],
    overlay: overlay[language],
    personalization: personalization[language],
    practice: practice[language],
    settings: settings[language],
    transforms: transforms[language]
  }
}

const MESSAGES: Record<Language, Messages> = { en: pick('en'), pt: pick('pt') }

export function messagesFor(language: Language): Messages {
  return MESSAGES[language]
}
