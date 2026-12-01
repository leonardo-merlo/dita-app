import type { WritingStyle } from '@shared/types'
import type { Translations } from '../translations'

export type StyleChoice = WritingStyle | 'raw'

const en = {
  dictionaryTitle: 'Dictionary',
  dictionarySubtitle: 'Names, brands and terms Dita should always spell right.',
  searchDictionary: 'Search dictionary',
  word: 'Word',
  wordPlaceholder: 'Word or name, e.g. Supabase',
  replaceWith: 'Replace with',
  editWord: 'Edit word',
  editReplacement: 'Edit replacement',
  dictionaryEmpty: 'No words yet. Add names, brands and terms you say often.',
  snippetsTitle: 'Snippets',
  snippetsSubtitle: 'Say a short phrase, get a longer saved text.',
  searchSnippets: 'Search snippets',
  trigger: 'Trigger',
  triggerPlaceholder: 'What you say, e.g. my email address',
  expansion: 'Expansion',
  expansionPlaceholder: 'What gets pasted',
  editTrigger: 'Edit trigger',
  editExpansion: 'Edit expansion',
  snippetsEmpty: 'No snippets yet. Say a trigger phrase and get the saved text.',
  writingStyle: 'Writing style',
  styleLabels: { raw: 'As spoken', formal: 'Formal', casual: 'Casual', veryCasual: 'Very casual' } satisfies Record<StyleChoice, string>,
  styleExamples: {
    raw: "Pasted exactly as you said it, without AI: um, hey, are you free for lunch tomorrow? I'm gonna be, like, nearby",
    formal: 'Hey, are you free for lunch tomorrow? I am going to be nearby.',
    casual: "Hey are you free for lunch tomorrow? I'm gonna be nearby",
    veryCasual: "hey are you free for lunch tomorrow i'm gonna be nearby"
  }
}

export const personalization: Translations<typeof en> = {
  en,
  pt: {
    dictionaryTitle: 'Dicionário',
    dictionarySubtitle: 'Nomes, marcas e termos que o Dita deve sempre escrever certo.',
    searchDictionary: 'Buscar no dicionário',
    word: 'Palavra',
    wordPlaceholder: 'Palavra ou nome, ex.: Supabase',
    replaceWith: 'Trocar por',
    editWord: 'Editar palavra',
    editReplacement: 'Editar troca',
    dictionaryEmpty: 'Nenhuma palavra ainda. Adicione nomes, marcas e termos que você fala com frequência.',
    snippetsTitle: 'Atalhos de texto',
    snippetsSubtitle: 'Fale uma frase curta e receba um texto salvo maior.',
    searchSnippets: 'Buscar atalhos',
    trigger: 'Gatilho',
    triggerPlaceholder: 'O que você fala, ex.: meu e-mail',
    expansion: 'Texto',
    expansionPlaceholder: 'O que é colado',
    editTrigger: 'Editar gatilho',
    editExpansion: 'Editar texto',
    snippetsEmpty: 'Nenhum atalho ainda. Fale um gatilho e receba o texto salvo.',
    writingStyle: 'Estilo de escrita',
    styleLabels: { raw: 'Livre', formal: 'Formal', casual: 'Casual', veryCasual: 'Bem casual' },
    styleExamples: {
      raw: 'Colado exatamente como você falou, sem IA: é... oi, tipo, tá livre pra almoçar amanhã? vou tá por perto',
      formal: 'Oi, você está livre para almoçar amanhã? Vou estar por perto.',
      casual: 'Oi, tá livre pra almoçar amanhã? Vou estar por perto',
      veryCasual: 'oi tá livre pra almoçar amanhã vou estar por perto'
    }
  }
}
