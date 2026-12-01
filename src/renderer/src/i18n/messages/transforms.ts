import type { Translations } from '../translations'

const en = {
  title: 'Transforms',
  subtitle: "Select text in any app and press a transform's shortcut to replace it with the result.",
  needsKey: 'Transforms need a Groq API key (Settings).',
  name: 'Name',
  namePlaceholder: 'Name, e.g. Shorter',
  prompt: 'Prompt',
  promptPlaceholder: 'What the AI should do with the selected text',
  shortcut: 'Shortcut',
  none: 'None',
  noShortcut: 'No shortcut',
  empty: 'No transforms yet.',
  editName: 'Edit name',
  editPrompt: 'Edit prompt',
  editShortcut: 'Edit shortcut',
  shortcutRefused: 'Shortcut in use by another app',
  tryItem: (name: string) => `Try ${name}`,
  tryIt: 'Try it',
  textToTry: 'Text to try',
  tryPlaceholder: 'Paste some text to try this prompt',
  running: 'Running…',
  run: 'Run'
}

export const transforms: Translations<typeof en> = {
  en,
  pt: {
    title: 'Transformações',
    subtitle: 'Selecione um texto em qualquer app e aperte o atalho de uma transformação para trocá-lo pelo resultado.',
    needsKey: 'As transformações precisam de uma chave da API da Groq (Configurações).',
    name: 'Nome',
    namePlaceholder: 'Nome, ex.: Mais curto',
    prompt: 'Instrução',
    promptPlaceholder: 'O que a IA deve fazer com o texto selecionado',
    shortcut: 'Atalho',
    noShortcut: 'Sem atalho',
    none: 'Nenhum',
    empty: 'Nenhuma transformação ainda.',
    editName: 'Editar nome',
    editPrompt: 'Editar instrução',
    editShortcut: 'Editar atalho',
    shortcutRefused: 'Atalho em uso por outro app',
    tryItem: (name) => `Testar ${name}`,
    tryIt: 'Testar',
    textToTry: 'Texto para testar',
    tryPlaceholder: 'Cole um texto para testar esta instrução',
    running: 'Rodando…',
    run: 'Rodar'
  }
}
