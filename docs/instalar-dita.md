# Instalar o Dita com o Claude Code

O Dita é um app de ditado por voz para Windows: você aperta um botão, fala, e o texto aparece onde o cursor estiver.

## Seus dados são só seus

- O Dita começa vazio no seu computador. Nada de quem criou o app ou de outras pessoas vem junto: histórico, dicionário, atalhos de texto, estilo, mentores e notas são criados por você, com o uso.
- Tudo fica guardado só no seu computador, na pasta `%APPDATA%\Transcriptor`.
- O áudio e o texto são enviados ao Groq, usando a sua própria chave, para transcrever e para as funções de IA (limpeza do texto, análises, treino, mentores e resumo das notas).
- Já vem pronto: a transformação "Polish" e o mentor "Vinh Giang". Você pode editar ou apagar os dois.
- Se você usa o Wispr Flow, dá para importar o seu dicionário e os seus atalhos de lá, dentro do Dita.

## Prompt para o Claude Code

Copie todo o texto do bloco abaixo e cole no Claude Code. Ele instala o Dita e guia você no resto.

```text
Quero instalar no meu Windows o Dita, um app de ditado por voz. Faça a instalação por mim e depois me guie, passo a passo e em português simples, no que eu precisar fazer com as minhas mãos. Sou iniciante: explique cada passo antes de fazer.

1. Instalação (faça você, pelo PowerShell):
   - Consulte a versão mais recente em https://api.github.com/repos/leonardo-merlo/dita-releases/releases/latest e pegue o link do arquivo que termina em ".exe" (o nome é parecido com "Dita.Setup.0.2.2.exe").
   - Baixe esse arquivo para a minha pasta Downloads.
   - Rode o instalador em modo silencioso, com os argumentos "/S --force-run", e espere terminar.
   - Confira se o arquivo "%LOCALAPPDATA%\Programs\Transcriptor\Dita\Dita.exe" existe. Se existir, o Dita está instalado e deve abrir sozinho.
   - Se aparecer um aviso do Windows ("O Windows protegeu o computador"), me diga para clicar em "Mais informações" e depois em "Executar assim mesmo". O app não tem assinatura digital, por isso aparece esse aviso.
   - Se um antivírus (por exemplo o Avast) bloquear ou travar a instalação, me explique como liberar ou desativar por alguns minutos e tente de novo.

2. Chave do Groq (me guie, mas NÃO peça para eu colar a chave aqui no chat):
   O Dita usa o Groq para transcrever a voz. A conta é grátis.
   - Me guie a abrir https://console.groq.com e criar uma conta (pode ser com o Google).
   - Depois, a ir no menu "API Keys", clicar em "Create API Key", dar um nome (por exemplo "Dita") e copiar a chave. Avise que ela começa com "gsk_" e só aparece uma vez.
   - Depois, a abrir o Dita (ícone na bandeja do Windows, perto do relógio), ir em "Configurações", colar a chave no campo da chave do Groq e salvar. O Dita testa a chave sozinho e avisa se funcionou.

3. Primeiro teste (me guie):
   - Abrir o Bloco de Notas, apertar o botão do meio do mouse (a rodinha), falar uma frase, apertar de novo e ver o texto aparecer.
   - Outra forma: segurar Ctrl + Windows enquanto fala e soltar no fim.
   - Uma barrinha laranja aparece embaixo da tela enquanto grava.

4. Treinar uma fala na Prática (me guie):
   - No menu à esquerda do Dita, no grupo "Evolução", abrir "Prática". Ali eu respondo perguntas em voz alta e recebo uma nota com o que melhorar.
   - Em "Conjuntos", clicar em "Novo conjunto". Dar um nome, escolher o tipo (só existem entrevista e pitch de vendas: escolher o mais próximo do que vou treinar), escrever no "Contexto" a ocasião e o público, e em "Instruções extras para o avaliador" o que eu quero que ele observe (por exemplo: "É um discurso; avalie clareza, ritmo e se a abertura prende a atenção").
   - Se eu tiver o texto ou o roteiro da fala, em "Documentos" clicar em "Novo documento", colar o texto (ou carregar um arquivo .txt ou .md) e marcar o conjunto que ele alimenta.
   - Dentro do conjunto, adicionar perguntas que cubram as partes da fala (por exemplo "Faça a abertura") e definir o "Tempo-alvo".
   - Para responder: abrir a pergunta, clicar em "Responder", apertar o atalho de ditado e falar. O Dita mostra a nota, os pontos fortes, as correções e como melhorar. Dá para repetir quantas vezes eu quiser e acompanhar a evolução da nota.

5. No final, me explique em poucas linhas:
   - As atualizações chegam sozinhas: quando houver versão nova, aparece "Nova atualização disponível" na barra lateral do Dita, com o botão "Atualizar". Também dá para procurar em Configurações → Atualizações.
   - Para o Dita abrir junto com o Windows, ligar em Configurações → "Abrir junto com o Windows".
   - O Dita começa vazio: o dicionário (palavras que ele deve escrever certo, como nomes), os atalhos de texto e o estilo são meus para montar em Configurações e nas telas do app. Meus dados ficam só no meu computador.

Regras: não instale mais nada além do Dita, não mude outras configurações do meu computador e me pergunte antes de qualquer coisa fora desses passos.
```

## Sem o Claude Code

1. Abra https://github.com/leonardo-merlo/dita-releases/releases/latest e baixe o arquivo `Dita.Setup.<versão>.exe`.
2. Abra o arquivo. Se o Windows avisar, clique em "Mais informações" e depois em "Executar assim mesmo".
3. Siga os passos 2, 3 e 4 do texto acima: criar a chave do Groq, fazer o primeiro teste e, se quiser, treinar uma fala na Prática.
