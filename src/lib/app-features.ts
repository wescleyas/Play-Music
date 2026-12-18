/**
 * Single source for the "Sobre" screen. Update this list whenever a feature is added,
 * changed or removed, so the screen always describes the app as it is today.
 */
export type AppFeature = { title: string; items: string[] };

export const APP_UPDATED = "18/12/2026";

export const APP_FEATURES: AppFeature[] = [
  {
    title: "Biblioteca de músicas",
    items: [
      "No aplicativo Android atualizado, escolha Music no seletor de pastas e permita o acesso para ler os álbuns das subpastas; confirme quais importar. A opção local guarda no aparelho, sem enviar para a nuvem.",
      "Importe arquivos MP3 do aparelho, um a um ou arrastando para a tela.",
      "Importe pastas inteiras: escolha a pasta principal e cada subpasta vira um álbum, todos de uma vez. No celular, “Selecionar músicas” aceita músicas de vários álbuns e separa cada álbum pelos dados das músicas.",
      "Na importação pelo celular, marque os álbuns desejados, busque pelo nome, confira as músicas e o tamanho total; também é possível preparar uma seleção de MP3s antes de confirmar.",
      "Em Ações rápidas, use Importar para a nuvem para guardar os álbuns na sua conta, ou Importar do Aparelho para guardar e ouvir no aparelho, sem enviar nada.",
      "Na janela Importar do Dispositivo Local, pastas de álbuns já guardados no aparelho são ignoradas antes de ler as músicas; apenas álbuns novos entram na seleção. Os arquivos permanecem disponíveis após atualizar a página.",
      "Envio para a nuvem mais rápido: ajusta quantas músicas sobem juntas conforme a conexão, pula músicas repetidas, manda as capas depois das músicas, envia arquivos grandes em pedaços que retomam de onde pararam e mantém a tela ligada durante o envio.",
      "Ao confirmar as pastas, a janela fecha automaticamente. Para ouvir do aparelho, as músicas aparecem com o nome do arquivo e os dados são completados em segundo plano.",
      "Carregue várias pastas juntas: no computador, adicione as pastas à seleção antes de confirmar; no Android, marque várias ou selecione todas. A leitura compartilha os mesmos limites para não sobrecarregar o aparelho.",
      "Na tela de álbuns, toque no ícone de seleção para marcar vários álbuns (ou todos) e excluí-los de uma vez; os arquivos das pastas não são apagados.",
      "A identificação dos álbuns pula os bytes das capas grandes; a leitura das músicas aproveita pequenos blocos em memória e reaproveita a capa por álbum.",
      "Capa, título, artista e duração são lidos automaticamente dos arquivos.",
      "Álbuns sem capa recebem a imagem do álbum ou do artista com identidade conferida em catálogos oficiais, quando encontrada; as imagens ficam salvas no aparelho.",
      "Busque por música, artista ou álbum; ordene e filtre entre músicas do aparelho, da nuvem ou “Todos”, que junta as duas sem repetir: quando algo existe nos dois lugares, aparece só a versão do aparelho.",
      "Selecione várias músicas para tocar ou excluir de uma só vez.",
      "Renomeie álbuns e músicas quando quiser.",
    ],
  },
  {
    title: "Álbuns",
    items: [
      "Suas músicas ficam organizadas por álbum, em grade ou em lista.",
      "As opções dos álbuns e links ficam discretamente ao lado do título, sem cobrir a imagem. Conta e perfil ficam em Ações rápidas no computador e no celular.",
      "A coleção Links aceita uma capa geral própria, sem alterar as capas individuais dos links.",
      "Antes de enviar ou baixar álbuns, o app verifica se já existem no destino e evita uma segunda cópia; downloads incompletos podem continuar.",
      "O primeiro toque seleciona e destaca o álbum; o segundo abre. As ações rápidas também exigem que o álbum esteja selecionado.",
      "Cada álbum tem uma tela própria com capa grande, cores da capa e o botão “Reproduzir tudo”.",
      "Mude a capa de qualquer álbum, local ou da nuvem, pelo menu do álbum (“Mudar capa”). Pesquise o artista ou banda via Wi-Fi ou dados móveis e escolha entre capas de seus álbuns, ou use uma imagem do aparelho off-line. Confira a prévia e confirme Salvar capa; capas da nuvem acompanham sua conta.",
      "Baixe álbuns da nuvem para a memória do aparelho: ZIP no navegador, pasta Download/Music Online no app Android.",
    ],
  },
  {
    title: "Reprodutor",
    items: [
      "Tocar, pausar, avançar, voltar, ordem aleatória e repetição.",
      "Em links do YouTube, o reprodutor mostra o nome da faixa atual da playlist quando informado pelo player oficial.",
      "Fila de reprodução: veja o que vem a seguir, reordene ou retire músicas. Pelo menu de uma música ou álbum, escolha “Tocar a seguir” ou “Adicionar à fila”.",
      "Tela “Tocando agora” em tela cheia com a letra da música e cores tiradas da capa; arraste para baixo para fechar.",
      "“Volume equilibrado” deixa o volume parecido entre as músicas.",
      "Na biblioteca, “Para você” mostra os álbuns adicionados recentemente.",
      "Transição suave entre músicas e anel de progresso na capa.",
      "Timer de sono: escolha 15, 30, 45, 60 ou 90 minutos, ou pausar no fim da música atual.",
      "Controles na tela de bloqueio e continuação de onde você parou.",
      "O reprodutor prepara a próxima música local ou da nuvem e avança ao terminar; reprodução com tela bloqueada depende das permissões e restrições do aparelho. Links do YouTube usam o reprodutor oficial e suas limitações de segundo plano.",
    ],
  },
  {
    title: "Modo off-line e economia de dados",
    items: [
      "Álbuns do aparelho ficam salvos e tocam sem internet, mesmo após fechar o app.",
      "Depois de aberto uma vez com internet, o app também abre off-line.",
      "A biblioteca abre pelos dados das músicas; os áudios guardados são carregados quando você os reproduz. Downloads são salvos em lotes sem regravar todas as músicas a cada lote.",
      "Selecione um ou vários álbuns da nuvem e baixe juntos para ouvir sem internet, com transferências paralelas, progresso e sem baixar novamente músicas já salvas.",
      "Acompanhe os downloads em um único painel por álbum; músicas são salvas assim que chegam, com paralelismo ajustado à conexão e à memória do aparelho, sem esperar pelas faixas mais lentas. Downloads incompletos podem continuar sem repetir as músicas salvas.",
      "Áudios do aparelho tocam sem internet e não antecipam downloads de áudio nos dados móveis; pesquisas e downloads de capas podem usar Wi-Fi ou dados móveis.",
      "Tela de armazenamento: veja o espaço de cada álbum e remova um ou vários do aparelho sem apagar a nuvem.",
    ],
  },
  {
    title: "Nuvem e conta",
    items: [
      "Crie uma conta para guardar suas músicas na nuvem e ouvir em qualquer dispositivo.",
      "Envie álbuns ou músicas para a nuvem com progresso e novas tentativas automáticas, sem limite, quando o envio falha. Cancele manualmente pelo X; músicas já salvas são mantidas.",
      "O envio continua ao navegar pelas telas. Se o celular suspender o app minimizado, as tentativas retomam ao voltar; fechar ou recarregar o app encerra o envio. Trocar de conta interrompe o envio por segurança.",
      "Sua coleção na nuvem é privada: só você tem acesso.",
      "Consulte o espaço utilizado na nuvem, com tamanho por álbum e incluindo capas; capacidade total e espaço livre aparecem como não informados quando não há limite por conta disponível.",
      "Tema claro ou escuro, à sua escolha.",
    ],
  },
  {
    title: "Links",
    items: [
      "Adicione vídeos, playlists e álbuns do YouTube e YouTube Music e ouça dentro do app.",
      "Adicione links diretos de áudio (HTTPS).",
      "Links aparecem com capas como os álbuns. Ao salvar um link, a capa oficial do YouTube ou uma imagem correspondente ao título é buscada automaticamente e guardada na sua conta quando disponível, sem impedir que o link seja salvo.",
      "Cada link tem sua própria capa, sem compartilhar a imagem da coleção Links. Pelo menu Adicionar capa ou Mudar capa, pesquise pelo título, escolha uma imagem, confira a prévia e salve na sua conta; a janela fecha ao salvar e os demais links permanecem iguais. Também pode escolher uma imagem local.",
      "Compartilhe um link do YouTube Music com Music Online no aplicativo instalado para abrir Adicionar link com o endereço e título recebidos; confirme antes de salvar. No navegador, ao voltar da pesquisa, o app tenta preencher o link copiado quando há permissão.",
      "O primeiro toque seleciona o link; o segundo reproduz ou permite abrir suas ações. Edite tanto o título quanto a URL do link.",
      "O player do YouTube pode ser minimizado enquanto você navega.",
      "Em links de playlists do YouTube, anterior e próxima no reprodutor e nos controles de mídia mudam a música dentro da playlist, sem trocar de link.",
      "No vídeo ampliado, abra Vídeos da playlist para escolher qualquer posição disponibilizada pelo YouTube. Os nomes aparecem à medida que o player oficial informa cada vídeo.",
      "Vídeo ampliado acima do reprodutor padrão, com tocar/pausar, próxima/anterior na fila, progresso, volume, repetição e timer também para links do YouTube.",
    ],
  },
  {
    title: "Descobrir lançamentos",
    items: [
      "Pesquise um artista e veja até sete lançamentos mais recentes de várias fontes (Deezer, Apple Music e outras).",
      "A pesquisa mostra somente os resultados encontrados, sem avisos sobre fontes indisponíveis e sem opções de download gratuito.",
      "Cada lançamento tem apenas “Onde Baixar”, que abre diretamente a pesquisa do artista e álbum no YouTube Music, sem lista de outras lojas.",
    ],
  },
  {
    title: "Aplicativo Android",
    items: [
      "Melhorias da tela e das funções do site chegam ao aplicativo após serem publicadas, sem baixar outro APK. Com internet, o app verifica atualizações ao abrir, ao voltar para ele e periodicamente; a nova tela aparece ao reabrir, sem interromper músicas ou importações em andamento.",
      "Quando houver uma nova versão do aplicativo Android (permissões, pastas, integração com o carro), o próprio app avisa e baixa o instalador ao tocar em Atualizar; o Android pede apenas a sua confirmação e as músicas do aparelho são mantidas.",
      "Versão para Android com reprodução em segundo plano e controles na notificação.",
      "Android Auto: escolha álbuns e músicas na tela do carro e use os botões do carro (exceto links do YouTube).",
      "Controles de mídia do carro e Bluetooth priorizam música anterior/próxima em vez de voltar/avançar dez segundos; a aparência final depende do sistema do carro.",
      "Também pode ser adicionado à tela inicial do celular pelo navegador.",
    ],
  },
];
