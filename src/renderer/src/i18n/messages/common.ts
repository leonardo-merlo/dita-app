import type { Translations } from '../translations'

const en = {
  search: 'Search',
  save: 'Save',
  saving: 'Saving…',
  cancel: 'Cancel',
  close: 'Close',
  add: 'Add',
  edit: 'Edit',
  delete: 'Delete',
  deleteQuestion: 'Delete?',
  confirmDelete: 'Confirm delete',
  cancelDelete: 'Cancel delete',
  copy: 'Copy',
  copied: 'Copied',
  noMatches: 'No matches.',
  optionalReplacement: 'Replace with (optional)',
  importFromWispr: 'Import from Wispr Flow',
  editItem: (name: string) => `Edit ${name}`,
  deleteItem: (name: string) => `Delete ${name}`,
  couldNotDelete: (message: string) => `Could not delete: ${message}`,
  couldNotSave: (message: string) => `Could not save: ${message}`,
  couldNotCopy: (message: string) => `Could not copy: ${message}`,
  couldNotLoadSettings: (message: string) => `Could not load settings: ${message}`,
  loading: 'Loading…'
}

export const common: Translations<typeof en> = {
  en,
  pt: {
    search: 'Buscar',
    save: 'Salvar',
    saving: 'Salvando…',
    cancel: 'Cancelar',
    close: 'Fechar',
    add: 'Adicionar',
    edit: 'Editar',
    delete: 'Excluir',
    deleteQuestion: 'Excluir?',
    confirmDelete: 'Confirmar exclusão',
    cancelDelete: 'Cancelar exclusão',
    copy: 'Copiar',
    copied: 'Copiado',
    noMatches: 'Nada encontrado.',
    optionalReplacement: 'Trocar por (opcional)',
    importFromWispr: 'Importar do Wispr Flow',
    editItem: (name) => `Editar ${name}`,
    deleteItem: (name) => `Excluir ${name}`,
    couldNotDelete: (message) => `Não foi possível excluir: ${message}`,
    couldNotSave: (message) => `Não foi possível salvar: ${message}`,
    couldNotCopy: (message) => `Não foi possível copiar: ${message}`,
    couldNotLoadSettings: (message) => `Não foi possível carregar as configurações: ${message}`,
    loading: 'Carregando…'
  }
}
