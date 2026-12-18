# Music Online para Android

Requisitos: Node.js, Android Studio e um celular Android (ou emulador).

1. Baixe o código do projeto (GitHub) e, na pasta, rode `npm install`.
2. `npx cap add android` (apenas na primeira vez).
3. `npx cap sync android`
4. `npx cap open android` — no Android Studio, clique em Run para instalar no celular.

O app abre o site publicado, então publique o Music Online antes de testar.
Para gerar o arquivo da Play Store: Android Studio → Build → Generate Signed App Bundle.

## Atualizações sem baixar outro APK

As telas e funções web são carregadas do site publicado. Depois de cada mudança, use **Publish → Publish changes** no Lovable. O usuário recebe essa versão ao reabrir o aplicativo com internet, sem desinstalar, sem apagar a biblioteca e sem baixar outro APK.

O modo off-line verifica o worker ao carregar, ao voltar para o aplicativo, ao recuperar a conexão e a cada hora enquanto estiver visível. Eventos próximos são agrupados por um minuto. Falhas de rede mantêm a versão instalada; não há recarregamento forçado durante reprodução ou importação. Sem internet, a versão disponível no aparelho continua sendo usada.

Essa atualização não troca o APK: novos plugins, permissões ou alterações de Android Auto precisam de uma nova versão nativa. Para atualizar por cima e preservar dados, mantenha o mesmo identificador e certificado de assinatura e aumente o versionCode. Não gere chaves de teste diferentes para distribuir atualizações.

## Atualizações do instalador (APK)

A distribuição escolhida é o APK direto. O aplicativo lê `/android-update.json` do site publicado ao abrir e ao voltar para ele; se o `versionCode` publicado for maior que o instalado, mostra "Nova versão do aplicativo disponível". Ao tocar em Atualizar, o app baixa o APK por HTTPS, confere o `sha256` e abre o instalador do Android, que sempre pede confirmação (na primeira vez também pede para permitir instalações vindas do Music Online). A biblioteca do aparelho é mantida.

Para lançar uma versão nativa: `scripts/build-android.sh <versionCode> <versionName> <keystore> <arquivo-da-senha>`, hospedar o APK gerado, atualizar `public/android-update.json` (versionCode, versionName, url, sha256) e publicar o site. Use sempre a mesma chave de assinatura e um versionCode maior; com outra chave o Android recusa a atualização e exige desinstalar, o que apaga as músicas guardadas no aparelho.

Depois de atualizar o código (ex.: novo plugin), rode `npm install` e `npx cap sync android` e instale de novo pelo Android Studio.

## Compartilhar do YouTube Music

Esta versão adiciona Music Online à lista de compartilhamento do Android. Atualize e reinstale o aplicativo seguindo os passos acima; no YouTube Music, use Compartilhar e escolha Music Online. O aplicativo abre Adicionar link com os dados recebidos, sem baixar o áudio; confirme para salvar. Também funciona no app instalado pelo Chrome quando o navegador oferece destinos de compartilhamento. Uma aba comum não pode fechar o YouTube Music nem controlar seu botão Compartilhar: copie o link e volte ao Music Online (o preenchimento depende da permissão de leitura do link copiado).

## Android Auto

O app aparece no Android Auto como reprodutor de música: na tela do carro você vê seus álbuns, escolhe uma música e usa tocar/pausar/próxima/anterior. Links do YouTube não aparecem no carro.

Os controles anunciam anterior/próxima música, sem ações de avançar/voltar dez segundos. Para aplicar a reserva desses botões no Android Auto, sincronize e reinstale a versão atualizada. Bluetooth sozinho não espelha a tela do app: a apresentação dos botões depende do carro e do Android Auto. Os links continuam usando o vídeo oficial no celular, com controles do reprodutor padrão; disponibilidade em segundo plano depende do YouTube e do Android.

1. Depois de baixar esta versão do código: `npm install`, `npx cap sync android` e instale de novo pelo Android Studio.
2. Abra o Music Online no celular uma vez (a lista de álbuns vem do app aberto).
3. Enquanto o app não estiver na Google Play, ative no celular: Android Auto → Configurações → toque 10x em "Versão" → menu ⋮ → Configurações do desenvolvedor → "Fontes desconhecidas".
4. Para testar sem carro: Android Studio → Device Manager → instale o "Desktop Head Unit" (DHU).

## Tocar direto das pastas do celular

Em Ações rápidas → Pastas do aparelho → Escolher pastas, o Android pede permissão para acessar as músicas. Marque as pastas que quer ver; cada pasta vira um álbum e as músicas tocam direto do celular, sem cópia e sem internet.

Depois de baixar esta versão do código: `npm install`, `npx cap sync android` e instale de novo pelo Android Studio.
