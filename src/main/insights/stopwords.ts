const PORTUGUESE = [
  'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
  'num', 'numa', 'por', 'pelo', 'pela', 'pelos', 'pelas', 'pra', 'pro', 'para', 'com', 'sem', 'sob', 'sobre', 'entre',
  'ate', 'ao', 'aos', 'que', 'e', 'ou', 'mas', 'se', 'nao', 'sim', 'ja', 'mais', 'menos', 'muito', 'muita', 'muitos',
  'muitas', 'pouco', 'bem', 'mal', 'como', 'quando', 'onde', 'porque', 'pois', 'qual', 'quais', 'quem', 'eu', 'tu',
  'voce', 'voces', 'ele', 'ela', 'eles', 'elas', 'nos', 'me', 'te', 'se', 'lhe', 'lhes', 'meu', 'minha', 'meus',
  'minhas', 'seu', 'sua', 'seus', 'suas', 'nosso', 'nossa', 'isso', 'isto', 'esse', 'essa', 'esses', 'essas', 'este',
  'esta', 'estes', 'estas', 'aquele', 'aquela', 'aquilo', 'aqui', 'ai', 'la', 'ali', 'ser', 'sou', 'era', 'foi',
  'sao', 'estar', 'estou', 'estava', 'ter', 'tem', 'tenho', 'tinha', 'ha', 'vai', 'vou', 'vamos', 'fazer', 'faz',
  'so', 'tambem', 'ainda', 'agora', 'entao', 'tipo', 'ne', 'assim', 'gente', 'coisa', 'tudo', 'nada', 'algo', 'cada',
  'outro', 'outra', 'mesmo', 'mesma', 'pode', 'posso', 'vez', 'ok'
]

const ENGLISH = [
  'the', 'a', 'an', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'for', 'with', 'is', 'are', 'was', 'were', 'be', 'it',
  'this', 'that', 'i', 'you', 'he', 'she', 'we', 'they', 'my', 'your', 'have', 'has', 'do', 'does', 'not', 'so', 'if',
  'at', 'as', 'by', 'from', 'just', 'like', 'can'
]

export const STOPWORDS: ReadonlySet<string> = new Set([...PORTUGUESE, ...ENGLISH])
