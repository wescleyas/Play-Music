# Otimização de desempenho do Music Online

## Diagnóstico medido

Foram revisados carregamento, navegação, telas, hooks, armazenamento local, reprodução, capas, catálogo, chamadas externas, consultas, CSS e funcionamento off-line. Nenhuma funcionalidade foi alterada nesta revisão.

**Visitantes reais da página inicial — últimos sete dias, percentil 75:**

| Medida | Resultado | Leituras | Referência boa |
|---|---:|---:|---:|
| Primeiro conteúdo visível (FCP) | 2,81 s | 47 | até 1,8 s |
| Maior conteúdo visível (LCP) | 6,36 s | 47 | até 2,5 s |
| Resposta às interações (INP) | 188 ms | 43 | até 200 ms |
| Saltos de conteúdo (CLS) | 0,346 | 50 | até 0,1 |

O carregamento e a estabilidade precisam melhorar; a resposta às interações está dentro da referência. Não há dados suficientes para atribuir esses resultados separadamente a cada tela interna, pois elas compartilham `/`.

- As consultas mais usadas da nuvem estão rápidas: leitura de músicas com média de **3,62 ms**, álbuns **0,97 ms**. Não há justificativa medida para aumentar a instância ou adicionar índices agora.
- A página publicada anuncia aproximadamente **952 KB de JavaScript descomprimido** entre os arquivos iniciais identificados, incluindo medição de visitas. A estimativa gzip é **293 KB**, não uma medição de transferência. O CSS identificado tem **125 KB descomprimidos**.
- No teste com conta temporária e **120 MP3 válidos**, as primeiras linhas apareceram em aproximadamente **430 ms** após confirmar. Foram observadas tarefas que bloquearam a interface, incluindo uma de **337 ms** durante a preparação. Este teste local não representa uma velocidade garantida no celular.
- A abertura apresentou deslocamentos no menu, conta e rodapé ao trocar carregamento por conteúdo. A chegada da seção “Para você” acima das músicas também exige um estado inicial com espaço estável.
- Computador de 1280×800 e celular simulado de 390×844: sem erros de execução ou excesso de largura no fluxo testado.
- **194 testes existentes passaram**, em 37 arquivos. Isso estabelece a base, mas não cobre todos os problemas abaixo.

## Gargalos confirmados e impacto

### Prioridade alta

1. **Downloads acumulam arquivos antes de salvá-los.** A fila limita transferências, mas não os resultados aguardando gravação; uma faixa lenta pode deixar muitas outras retidas em memória. O ZIP do catálogo também acumula o álbum inteiro e outras representações durante sua montagem.
2. **Biblioteca off-line abre todos os arquivos antes de ficar pronta.** Para N músicas, são N leituras de arquivos e N endereços temporários de áudio, mesmo sem reproduzir nenhuma. Isso aumenta trabalho inicial e retenção de recursos.
3. **Excluir uma música ou álbum recarrega toda a biblioteca da nuvem.** A exclusão em lote repete essa leitura para cada item; é tráfego evitável mesmo com o banco rápido.
4. **Salvar off-line regrava os dados de toda a biblioteca a cada lote pequeno.** Com 6.000 músicas salvas de seis em seis, os registros percorrem os dados acumulados mais de três milhões de vezes. Capas em Blob também entram no registro de metadados, além do armazenamento de arquivos.
5. **Pesquisa de lançamentos espera o serviço mais lento.** Aguarda todas as fontes e depois inicia outra rodada para o primeiro artista. As fontes têm esperas de até 15–25 segundos; resultados rápidos ficam presos às lentas.

### Prioridade média

6. **Capas recriam objetos de músicas que não mudaram.** Cada capa concluída percorre toda a biblioteca e enfraquece a proteção das linhas contra redesenhos. Capas substituídas mantêm endereços temporários antigos até sair da página.
7. **Leitura de dados das músicas pode manter várias equipes de processamento.** A leitura em segundo plano usa uma equipe separada da limpeza principal; novas importações podem sobrepor equipes, e sair da tela não encerra todas imediatamente.
8. **Reprodução mantém recursos além do necessário.** O volume equilibrado não fecha seu processamento de áudio ao sair; uma preparação de próxima faixa concluída tarde pode recriar áudio depois da limpeza. A posição salva a fila inteira a cada cinco segundos, com escrita síncrona.
9. **Telas fechadas continuam calculando depois do primeiro uso.** Catálogo, armazenamento e revisão de capas permanecem montados. Algumas telas raras entram cedo; o funcionamento off-line precisa ser preservado ao separá-las.
10. **Preparação de pastas copia grupos repetidamente.** Aplicar nomes digitados usa cópias de listas a cada arquivo; digitar também recalcula filtros e tamanhos da seleção inteira.
11. **Dados e código antigos continuam presentes.** A tela de pastas conectadas não tem chamada visível, mas suas operações continuam no hook de biblioteca, hoje com 1.876 linhas. Os vínculos de playlists também são lidos, apesar de não existir mais essa interface. Isso exige revisar consumidores antes de remover qualquer caminho; os dados salvos serão mantidos.
12. **Resultados limitados e falhas parciais do catálogo não ficam claros.** Algumas fontes leem apenas a primeira página; uma falha pode desaparecer quando outras fontes respondem. A preparação de músicas e a recuperação de senha também precisam finalizar corretamente quando uma chamada rejeita inesperadamente.

## Plano de execução por etapas

1. **Limpar caminhos aposentados e estabilizar carregamento.** Verificar consumidores web e Android, retirar somente caminhos comprovadamente sem uso e consultas sem consumidor; preservar playlists salvas e a limpeza das referências antigas. Ajustar os estados de carregamento para reservar o espaço necessário, sem mudar o visual final.
   - Verificar: testes de navegação/conta, biblioteca vazia e preenchida, reload, menus e deslocamentos de conteúdo no computador e celular.
2. **Eliminar trabalho repetido.** Atualizar o cache da conta após exclusões confirmadas, preservar referências de músicas cujas capas não mudaram, liberar capas antigas e tornar agrupamento e totais de pastas proporcionais ao número de arquivos. Evitar cálculos de telas fechadas.
   - Verificar: exclusões individuais/em lote com leitura após reload, nenhuma consulta completa redundante, contagem de redesenhos, nomes digitados e seleção de arquivos preservados.
3. **Limitar memória e recursos de reprodução/importação.** Aplicar contrapressão à fila de transferências, controlar todas as equipes de leitura e encerrar recursos de áudio/pré-carregamento. Separar gravação de posição e fila, mantendo compatibilidade com dados existentes.
   - Verificar: downloads lentos, gravação bloqueada, cancelamento, troca de conta, saída da página, fila, reprodução automática e volume equilibrado; testes de quantidade máxima de resultados pendentes.
4. **Acelerar abertura e gravação off-line.** Carregar metadados primeiro e obter áudio quando necessário por cache limitado; adaptar reprodução, envio e exportação que hoje dependem dos arquivos já abertos. Tornar as gravações incrementais sem perder a confirmação atômica de músicas salvas.
   - Verificar: migração dos dados existentes, reload off-line, capas, reprodução, sincronização, falhas de armazenamento e interrupções; comparar leituras e gravações numa biblioteca grande.
5. **Enxugar carregamento e acelerar catálogo.** Separar telas opcionais sem retirar disponibilidade off-line, medir a instalação do aplicativo antes de alterar seu pré-carregamento, mostrar artistas sem esperar a rodada de álbuns e reutilizar resultados públicos por chave normalizada. Tratar fontes indisponíveis e limites de resultados. Na exportação, preferir montagem incremental compatível com navegador e Android, mantendo atribuição e permissões de áudio.
   - Verificar: arquivos carregados inicialmente, primeira abertura de cada tela, uso sem internet, pesquisa real com uma fonte lenta, download autorizado e importação do catálogo.
6. **Comparar resultados e concluir.** Repetir testes e fluxos locais e autenticados no computador e em 320/390 px; registrar arquivos iniciais, bloqueios, deslocamentos, leituras e recursos retidos. Após publicação e novas visitas, comparar os percentis reais, sem prometer pontuação Lighthouse ou porcentagem sem medição.

Cada etapa deixa o aplicativo funcionando e será verificada antes da seguinte. O visual, a reprodução local sem login, a fila, as importações explícitas, o funcionamento off-line, os controles de conta e as restrições de downloads autorizados serão preservados. Nada será enviado para a nuvem durante “Tocar do Aparelho”.

## Detalhes técnicos

- Preservar TanStack Start, divisão automática de telas, QueryClient por requisição, cache por proprietário, consultas canceláveis e permissões atuais.
- Manter progresso de áudio fora dos estados que redesenham a biblioteca. Não aplicar memoização indiscriminada nem substituir toda a arquitetura.
- Dados binários continuam em IndexedDB; metadados não devem carregar Blobs. Mudanças de formato exigem migração compatível e testes de recuperação.
- Cache de catálogo apenas para metadados públicos, limitado por tempo/tamanho; nunca para respostas privadas ou autorização de áudio.
- Remover dependências ou CSS apenas com uso e impacto verificados. Arquivo não utilizado não significa automaticamente peso no download.
- Não alterar banco, índices, capacidade ou serviços sem nova evidência de necessidade.
- Os exames de segurança disponíveis não trazem apontamentos, mas não há exame profundo recente: executar pela aba **Segurança** antes de concluir sobre segurança; esta revisão não certifica o aplicativo.

## Limites desta análise

Não foram medidos FPS, consumo exato de RAM, comportamento de um Android físico, recuperação por suspensão do sistema ou resultado Lighthouse. A biblioteca pessoal do usuário não foi acessada; o teste autenticado usou conta temporária. As melhorias acima ainda não foram aplicadas e seguem para aprovação.