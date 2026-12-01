import type { Translations } from '../translations'

const en = {
  title: 'Import from Wispr Flow',
  reading: 'Reading Wispr Flow data…',
  notFound: 'Wispr Flow data not found on this PC.',
  nothing: 'Nothing to import.',
  closeWisprFirst: 'Close Wispr Flow first to import its latest changes.',
  words: (count: number) => `Words (${count})`,
  snippets: (count: number) => `Snippets (${count})`,
  transforms: (count: number) => `Transforms (${count})`,
  noName: '(no name)',
  style: 'Style',
  useStyle: (style: string) => `Use ${style}`,
  styleDetail: 'Your Wispr Flow style for other apps',
  history: 'Dictation history',
  alreadyExists: 'already exists',
  importing: 'Importing…',
  importSelected: 'Import selected'
}

export const importer: Translations<typeof en> = {
  en,
  pt: {
    title: 'Importar do Wispr Flow',
    reading: 'Lendo os dados do Wispr Flow…',
    notFound: 'Os dados do Wispr Flow não foram encontrados neste PC.',
    nothing: 'Nada para importar.',
    closeWisprFirst: 'Feche o Wispr Flow antes para importar as mudanças mais recentes.',
    words: (count) => `Palavras (${count})`,
    snippets: (count) => `Atalhos de texto (${count})`,
    transforms: (count) => `Transformações (${count})`,
    noName: '(sem nome)',
    style: 'Estilo',
    useStyle: (style) => `Usar ${style}`,
    styleDetail: 'Seu estilo do Wispr Flow para outros apps',
    history: 'Histórico de ditados',
    alreadyExists: 'já existe',
    importing: 'Importando…',
    importSelected: 'Importar selecionados'
  }
}
