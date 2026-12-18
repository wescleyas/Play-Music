# Baixar álbum da nuvem para os arquivos do aparelho

Hoje o app já tem "Disponível offline", mas as músicas ficam guardadas **dentro do app**. Este plano adiciona a opção de salvar o álbum como **arquivos de verdade** na memória do celular ou notebook (pasta Downloads), para usar em qualquer outro reprodutor.

## O que o usuário verá
- No menu (⋮) de cada álbum da Nuvem: **"Baixar para o aparelho"**.
- Barra de progresso com o nome do álbum e quantas músicas já foram baixadas; botão de cancelar.
- Ao terminar:
  - **Notebook/computador**: baixa um arquivo `.zip` com o nome do álbum (MP3 dentro, numerados na ordem e com a capa).
  - **Celular (navegador)**: abre a opção do sistema "Salvar em Arquivos/Downloads".
  - **App Android**: salva direto na pasta `Download/Music Online/<Álbum>` e avisa onde ficou.
- Na seleção de vários álbuns da Nuvem, um botão "Baixar selecionados para o aparelho".
- Em dados móveis, pede confirmação antes de baixar (mostra o tamanho total).

## Regras
- Só álbuns da própria conta; nada de outros usuários.
- Não altera a cópia na nuvem nem o modo offline existente.
- Se uma música falhar, tenta de novo; no fim mostra quais falharam com "Tentar novamente".

## Detalhes técnicos
- Reusar leitura/assinatura de URLs de `src/lib/music-cloud.ts` com fila limitada (mesmo padrão das transferências).
- Novo helper puro `src/lib/album-export.ts`: nomes de arquivo seguros (`01 - Título.mp3`), nome do ZIP, cálculo de tamanho; com testes.
- ZIP gerado no navegador com JSZip (modo STORE) e entregue via `deliverFile` (share sheet em toque, download em desktop).
- Android: `@capacitor/filesystem` gravando em `Directory.Documents`/Download por faixa, via wrapper em `src/lib/native-files.ts` (no-op no navegador).
- Respeitar `data-saver.ts` para o aviso em dados móveis.
- Verificar com Playwright o download do ZIP (tamanho > 0, entradas corretas).
