import type { Translations } from '../translations'

const en = {
  title: 'Dictation',
  subtitle: 'Everything you dictated, newest first.',
  searchLabel: 'Search dictations',
  empty: 'Nothing yet. Press the middle mouse button or hold Ctrl + Win and start talking.',
  today: 'Today',
  yesterday: 'Yesterday',
  retrying: 'Retrying…',
  retry: 'Retry',
  retryRest: (duration: string) => ` your ${duration} transcription`,
  playAudio: 'Play audio',
  copyText: 'Copy text',
  deleteDictation: 'Delete dictation',
  updateAvailable: (version: string) => `Dita ${version} is available.`,
  updateNow: 'Update now',
  wisprRunning: 'Wispr Flow is open and may compete for the same triggers. Quit it if the middle mouse button or the pill misbehave.'
}

export const dictation: Translations<typeof en> = {
  en,
  pt: {
    title: 'Ditado',
    subtitle: 'Tudo o que você ditou, do mais recente ao mais antigo.',
    searchLabel: 'Buscar ditados',
    empty: 'Nada por aqui ainda. Aperte o botão do meio do mouse ou segure Ctrl + Win e comece a falar.',
    today: 'Hoje',
    yesterday: 'Ontem',
    retrying: 'Tentando de novo…',
    retry: 'Tentar de novo',
    retryRest: (duration) => ` a transcrição de ${duration}`,
    playAudio: 'Ouvir áudio',
    copyText: 'Copiar texto',
    deleteDictation: 'Excluir ditado',
    updateAvailable: (version) => `O Dita ${version} está disponível.`,
    updateNow: 'Atualizar agora',
    wisprRunning: 'O Wispr Flow está aberto e pode disputar os mesmos atalhos. Feche-o se o botão do meio do mouse ou a pílula falharem.'
  }
}
