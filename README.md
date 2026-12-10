# Agente de Relatórios

> Desafio de produto · Design Engineer — discovery e protótipo funcional para levar IA a uma plataforma de customização de ERP.

Um assistente de IA para a área de relatórios. A analista descreve o que precisa em português. O agente procura um relatório que já exista, explica o que cada um mostra e, se nenhum servir, monta um rascunho para ela revisar. Qualquer pessoa também pode pedir dados prontos ("fechamento financeiro do mês passado", "clientes que são postos de combustível") e recebe o resultado na tela, lido dos relatórios oficiais, e exportar em Excel, PDF ou CSV já formatados. A camada de plataforma também funciona: dá para configurar agentes, criar automações executadas por eles, conectar integrações e liberar acessos, tudo com dados fictícios. **O agente nunca salva, publica, exporta, ativa automações ou muda permissões: essas decisões são sempre da pessoa.**

| | |
| --- | --- |
| 🎥 **Vídeo (até 10 min)** | _adicione o link aqui_ |
| 🖥️ **Protótipo online** | [ricardocisco.github.io/areco-erp](https://ricardocisco.github.io/areco-erp/) (veja [Publicar](#publicar)) |
| 📄 **Discovery completo** | [`docs/discovery.md`](docs/discovery.md) |

> **Sobre o vídeo:** foi gravado **sem narração**. No dia da entrega eu não estava em casa e não tive como gravar com voz dentro do prazo. O vídeo mostra só o protótipo funcionando, na ordem do [Roteiro de demonstração](#14-roteiro-de-demonstração): os pedidos digitados ao assistente e as respostas na tela fazem o papel da narração. O porquê de cada decisão está neste README. Regravar com narração é a primeira prioridade para continuar (veja a [seção 16](#16-o-que-faria-com-mais-tempo)).

## Sumário

1. [O problema que escolhi](#1-o-problema-que-escolhi)
2. [Para quem](#2-para-quem)
3. [O que descobri](#3-o-que-descobri)
4. [Hipótese e como medir](#4-hipótese-e-como-medir)
5. [A proposta](#5-a-proposta)
6. [Pessoa e IA](#6-pessoa-e-ia)
7. [Segurança no desenho](#7-segurança-no-desenho)
8. [Experiência por completo](#8-experiência-por-completo)
9. [Decisões e por quê](#9-decisões-e-por-quê)
10. [O que ficou de fora](#10-o-que-ficou-de-fora)
11. [Sistema de design](#11-sistema-de-design)
12. [Arquitetura do código](#12-arquitetura-do-código)
13. [Como rodar](#13-como-rodar)
14. [Roteiro de demonstração](#14-roteiro-de-demonstração)
15. [Como usei IA e o que precisei corrigir](#15-como-usei-ia-e-o-que-precisei-corrigir)
16. [O que faria com mais tempo](#16-o-que-faria-com-mais-tempo)

---

## 1. O problema que escolhi

**Consultas e relatórios.** O vídeo que acompanha o desafio mostra o caminho atual para ajustar um relatório:

1. Uma **tabela com cerca de 60 relatórios**, com códigos e nomes técnicos, visualmente poluída e cheia de nomes quase iguais (várias "Programação de Entregas", várias "Carteira de Pedidos").
2. A lista não diz o que cada relatório faz. Para entender um deles, é preciso **abrir as propriedades**, que levam a outra tela.
3. Para mudar um campo, a pessoa cai num **gerador de consultas com dez abas** e o SQL à mostra (`INNER JOIN`, aliases, `WITH(NOLOCK)`).
4. A mesma consulta alimenta vários relatórios, mas isso aparece **numa lista pequena no canto**.
5. **Uma única caixa de marcar** decide se o relatório fica visível para todos ou para ninguém.
6. O único teste é gerar o relatório inteiro: **39 páginas** de pré-visualização.

A plataforma promete que a empresa adapte o sistema sozinha. Mas quem pede relatório é a analista de negócio, que não escreve SQL. Na prática, ela depende de um consultor.

**Em uma frase:** hoje a segurança existe porque quase ninguém consegue mexer. A proposta é que mais gente consiga mexer **sem que a segurança diminua**.

O problema não é só do Comercial: as ferramentas de relatório pertencem à plataforma e são as mesmas em todos os módulos. Por isso o protótipo tem dados de Comercial, Financeiro e Estoque.

O mesmo vale para a camada de plataforma ao redor dos relatórios: automações, integrações e permissões também ficam na mão de poucos. Depois de resolver os relatórios, levei o mesmo padrão (o agente prepara, a pessoa decide, tudo registrado) para essas telas.

## 2. Para quem

| | Marina, analista comercial (principal) | Rafael, consultor de implantação |
| --- | --- | --- |
| Quem é | Conhece bem vendas, clientes e prazos. Não escreve SQL. | Conhece o modelo de dados e o editor de consultas. |
| O que precisa | Responder a "quais pedidos atrasam esta semana, por cliente?" sem abrir chamado. | Menos pedidos simples na fila e menos relatórios quebrados. |
| Dor hoje | Não sabe se o relatório já existe, não entende o gerador e tem medo de estragar algo. | Ajustes pequenos e duplicatas que ninguém mantém. |
| Não pode perder | Controle sobre o que salva e quem vê. | Acesso direto ao SQL e ao editor avançado. |

Dois perfis completam a demonstração. **João (vendedor)** só consulta: mostra como a mesma tela muda conforme a permissão, com contatos mascarados e sem automações. **Paulo (analista financeiro)** mostra o lado do Financeiro: vê o fechamento e o limite de crédito, libera os acessos financeiros e aprova os envios do Agente financeiro, mas não vê os relatórios só do Comercial. O Rafael, como consultor, também conecta integrações e libera qualquer acesso.

São proto-personas, montadas a partir do enunciado e do vídeo, sem entrevistas. Validá-las seria o primeiro passo com mais tempo.

## 3. O que descobri

| Referência | O que tirei dela |
| --- | --- |
| [Metabot, do Metabase](https://www.metabase.com/docs/latest/ai/metabot) | Procurar o que já existe **antes** de criar; gerar a consulta sem executá-la; herdar as permissões de quem usa. |
| [Verificação de itens no Metabase](https://www.metabase.com/articles/ai-answers-open-source-metabase) | Mudança em item oficial volta para revisão. Inspirou o selo "Oficial" e a regra de que só o consultor altera consulta compartilhada. |
| [BIRD, benchmark de texto para SQL](https://arxiv.org/abs/2305.03111) | Em bancos grandes e reais, o GPT-4 acertou **54,89%** das consultas, contra **92,96%** de humanos. A IA erra o bastante para que todo rascunho passe por revisão, explicado em linguagem de negócio. |
| [Guidelines for Human-AI Interaction, Microsoft](https://www.microsoft.com/en-us/haxtoolkit/ai-guidelines/) | Dizer o que a IA faz e não faz, permitir corrigir e mostrar as consequências antes da ação. |
| [Progressive disclosure, NN/g](https://www.nngroup.com/articles/progressive-disclosure/) | Mostrar primeiro o essencial e adiar o avançado. O SQL continua disponível, mas fechado. |
| [SAP Joule](https://www.sap.com/products/artificial-intelligence/ai-assistant.html) | Valida o assistente embutido no ERP. O contraste é deliberado: aqui o agente prepara, mas não aplica sozinho. |

A análise completa, com a evidência de cada dor, está em [`docs/discovery.md`](docs/discovery.md).

## 4. Hipótese e como medir

**Hipótese:** se a analista puder descrever o relatório de que precisa e revisar um rascunho explicado em linguagem de negócio, com impacto e permissões visíveis, ela resolverá a maior parte dos pedidos sem consultor, sem aumentar o número de relatórios quebrados ou duplicados.

| Métrica | O que indica | Meta inicial |
| --- | --- | --- |
| Pedidos de relatório resolvidos sem consultor | Autonomia | Mais da metade em 3 meses |
| Tempo da pergunta até um relatório útil | Facilidade | Menos de 10 minutos |
| Buscas que terminam em relatório existente | Menos duplicatas | Crescer mês a mês |
| Rascunhos do agente aceitos sem grandes edições | Qualidade da IA | Acompanhar; se cair, revisar |
| Relatórios quebrados após mudança em consulta compartilhada | Segurança | Zero |
| Acessos liberados com prazo, em vez de mudança de perfil | Menos acesso sobrando | A maior parte dos casos pontuais |
| Envios de automação descartados na aprovação | Qualidade do agente | Cair mês a mês; se subir, revisar as instruções |
| Automações paradas por canal ou permissão sem ninguém perceber | Confiabilidade | Zero: todo erro aparece no menu e na automação |

As metas são pontos de partida, não números medidos. Antes de construir de verdade, eu faria um teste de usabilidade com 5 analistas em três tarefas: achar, entender e criar um relatório. Para a plataforma, mais duas: pedir um acesso e agendar um envio pelo agente.

## 5. A proposta

Um painel de assistente dentro da área de relatórios, com cinco trabalhos:

| Trabalho | O agente faz | Fica com a pessoa |
| --- | --- | --- |
| **Encontrar** | Procura relatórios parecidos, mostra quanto cada um cobre do pedido e o que falta, e agrupa as cópias da mesma consulta | Escolher se algum serve |
| **Explicar** | Traduz um relatório para linguagem de negócio: campos, regras, quem mais depende dele | Marcar a explicação como certa ou errada |
| **Rascunhar** | Monta campos, regras e agrupamento, explica as suposições que fez e gera uma prévia com dados de amostra | Confirmar ou remover cada item, salvar, publicar e escolher quem vê |
| **Automatizar** | Entende um pedido recorrente ("toda segunda às 8h, me mande a carteira por e-mail"), escolhe o relatório oficial, o agente e o canal, e monta o rascunho da automação com as suposições à vista | Conferir, escolher quem recebe e ativar. Aprovar os envios quando o agente pede |
| **Consultar e exportar** | Entende um pedido de dados sobre qualquer área (comercial, financeiro, estoque, cadastros), encontra o relatório oficial que responde, preenche período e filtros e mostra o resultado em modo somente leitura, com a interpretação e as suposições à vista | Corrigir a interpretação, escolher o formato (Excel, PDF ou CSV) e as colunas e exportar, informando a finalidade quando houver dados pessoais |

O quarto trabalho é um padrão geral, demonstrado com dois exemplos:

1. **Financeiro:** "Fechamento financeiro do mês passado" usa o relatório oficial **Fechamento Mensal Gerencial (41200)** com o período pedido: receitas, despesas, resultado e margem, por categoria, comparados ao mês anterior.
2. **Comercial/cadastros:** "Exportar clientes que são postos de combustível, com situação, telefone e e-mail" filtra o **cadastro oficial de clientes (10050)** pelo ramo e permite exportar, com proteção de dados pessoais.

Os princípios valem para qualquer consulta: só leitura; o agente enxerga o que a pessoa enxerga e explica o bloqueio sem contorná-lo; números oficiais vêm de relatórios oficiais; a interpretação fica à vista; ver é diferente de exportar; e dados pessoais aparecem mascarados para quem não pode vê-los.

### A camada de plataforma: agentes, automações, integrações e permissões

As quatro telas da plataforma no menu lateral funcionam com dados fictícios:

- **Agentes:** cada agente tem um responsável, os módulos que pode ler, se lê dados pessoais, os canais por onde pode enviar e quando pede aprovação humana ("antes de todo envio", "só no primeiro" ou "não pede"). Ninguém dá a um agente acesso a dados que não vê. Todo agente é somente leitura, e isso não é configurável. O assistente da conversa não tem permissões próprias: herda as de quem conversa.
- **Automações:** um agente lê um relatório publicado e envia o resultado por um canal, no horário (diária, semanal, mensal) ou quando algo acontece. O editor confere tudo enquanto a pessoa edita (agente pausado, módulo não liberado, canal desconectado, destinatário que não vê o relatório, dados pessoais em canal que não aceita) e só deixa ativar sem erros. Cada execução fica registrada; quando o agente pede aprovação, o envio espera com a prévia do texto. Dá para pedir a automação ao agente em português.
- **Integrações:** e-mail corporativo, Microsoft Teams, WhatsApp Business, Google Planilhas e webhook. Cada conexão diz o que pode fazer e o que nunca faz. Só consultores conectam; desconectar mostra e pausa as automações afetadas; uma conexão com erro aparece no menu e nas automações que dependem dela.
- **Permissões:** o perfil dá o acesso básico; o resto é pedido com motivo e liberado com prazo (7, 30 ou 90 dias), por quem pode liberar. Ninguém aprova o próprio acesso nem libera o que não tem. Um acesso liberado passa a valer na hora em todas as regras: a Marina, com o fechamento liberado pelo Paulo, consulta pelo agente. Há abas para meus acessos, pedidos, a matriz de pessoas, o que cada agente pode fazer e o histórico.

### Exportar em Excel, PDF ou CSV

Qualquer relatório do catálogo (botão **Exportar** na página do relatório) e os resultados das consultas podem ser exportados em três formatos, com os dados fictícios:

- **Excel (.xlsx):** título, fonte, filtros e quem gerou no topo; cabeçalho colorido e congelado; moeda, datas e porcentagens como números de verdade (o Excel soma e filtra); larguras ajustadas; linha de total em negrito.
- **PDF:** A4, em paisagem quando há muitas colunas; cabeçalho com empresa, título, fonte, filtros e quem gerou; tabela com o cabeçalho repetido em cada página, números alinhados à direita, subtotal por grupo e total geral; rodapé com "Página N de M" e, se houver dados pessoais, o aviso de LGPD com a finalidade informada.
- **CSV:** só os dados, com ponto e vírgula e vírgula decimal, para importar em outro sistema.

As regras de antes valem para os três: campos restritos ficam fora do arquivo, dados pessoais só saem para quem pode exportá-los e com finalidade, e toda exportação vai para o registro (na página do relatório, aba Prévia). As cores do PDF e do Excel são lidas dos tokens do sistema de design.

O editor técnico não some: "Ver como consulta" mostra o SQL equivalente, só para leitura, para o consultor.

## 6. Pessoa e IA

```mermaid
flowchart TD
  A[Analista descreve o que precisa] --> B[Agente busca relatórios parecidos]
  B --> C{Algum serve?}
  C -- sim --> D[Analista abre o existente]
  C -- não --> E[Agente monta rascunho, prévia e análise de impacto]
  E --> F[Analista revisa e edita item a item]
  F --> G{Afeta outras pessoas?}
  G -- não --> H[Analista salva só para si ou publica]
  G -- sim --> I[Consultor aprova, ou a analista salva uma cópia]
  I --> H
  H --> J[(Histórico registra tudo · Desfazer disponível)]
```

| Ação | Agente faz | Pessoa revisa | Só a pessoa decide |
| --- | --- | --- | --- |
| Buscar relatórios parecidos | ✓ | Escolhe se algum serve | |
| Explicar um relatório | ✓ | Marca se está certo | |
| Montar rascunho | ✓ | Confirma ou remove cada item | |
| Gerar prévia com amostra | ✓ | Confere se faz sentido | |
| Salvar rascunho pessoal | | | Analista |
| Publicar e escolher quem vê | | | Analista, só para os próprios grupos |
| Alterar consulta usada por outros | Mostra o impacto e sugere a cópia | | Consultor |
| Marcar como oficial | | | Consultor |
| Consultar dados prontos (fechamento, clientes) | ✓ em modo somente leitura, a partir do relatório oficial | Confere a interpretação e as suposições | |
| Exportar (Excel, PDF ou CSV) | | | Só a pessoa: escolhe o formato e as colunas, informa a finalidade se houver dado pessoal e confirma. Fica registrado |
| Rascunhar automação | ✓ relatório, agente, canal e horário, com as suposições | Confere a verificação e a prévia do envio | |
| Ativar, pausar ou excluir automação | | | Quem criou ou um consultor |
| Enviar quando o agente pede aprovação | Prepara o texto | | Quem criou a automação: aprova ou descarta |
| Configurar agente | | | O responsável pelo agente ou um consultor, sem dar ao agente mais do que tem |
| Conectar integração | | | Consultor |
| Liberar acesso | Oferece o pedido de acesso quando nega algo | | Financeiro (acessos financeiros) ou consultor. Nunca para si |

### Onde a IA não entra, e por quê

- **Gravar dados da empresa.** Relatório é leitura, e o agente não tem nenhuma função de escrita.
- **Ver o que a pessoa não pode ver.** Ele herda as permissões de quem conversa com ele. Campos restritos aparecem bloqueados, com o motivo e quem pode liberar.
- **Salvar, publicar ou mudar permissões.** Com essa taxa de erro de texto para SQL, nenhum resultado da IA chega a outras pessoas sem um clique humano.
- **Alterar consultas compartilhadas.** Isso afeta pessoas que não estão na conversa. Exige um consultor e uma confirmação com a lista de quem será afetado.
- **Exportar arquivos.** Depois de baixado, um arquivo não volta. O agente mostra os dados na tela; gerar a planilha é sempre um clique da pessoa, com confirmação e registro. O agente não tem acesso à função de exportação.
- **Ativar automações e liberar acessos.** Uma automação age sozinha depois de ativada, e um acesso liberado vale para todas as telas. As duas coisas mudam o que chega a outras pessoas, então o agente rascunha ou oferece o pedido, e a decisão é de quem responde por isso.
- **Inventar números oficiais.** Fechamento, carteira e saldo são números usados para decidir. O agente não calcula por fora: usa o relatório oficial e só preenche os parâmetros (período, filtros).

Tudo que veio do agente aparece marcado com **✦** e numa **cor própria (verde-azulado)** até ser confirmado. Depois disso, vira um item comum.

## 7. Segurança no desenho

| Camada | Como aparece no protótipo |
| --- | --- |
| **Permissões** | Quatro perfis fictícios (Marina, Paulo, Rafael e João) mudam a mesma tela. Campos restritos ficam bloqueados e fora da prévia. A visibilidade é por grupo, e a analista só compartilha com os próprios grupos. Relatórios de outros grupos não aparecem, e a tela avisa quantos estão ocultos. |
| **Auditoria** | Todo relatório tem histórico: quem, quando, o que mudou e se veio de um rascunho do agente. O histórico só cresce: desfazer acrescenta um registro, não apaga. |
| **Prevenção de erros** | Análise de impacto **antes** de salvar, cópia como caminho padrão, aviso de duplicatas, confirmação proporcional ao risco e restauração de versões. |
| **Desfazer** | Aviso com "Desfazer" depois de salvar, publicar, arquivar ou restaurar. Só quem fez a ação pode desfazê-la. |
| **Falhas** | Se salvar falha, nada muda e o rascunho continua na tela, com "Tentar de novo". Se a exportação falha, nada é baixado nem registrado. |
| **Dados pessoais (LGPD)** | Contato, telefone e e-mail de clientes são marcados como dado pessoal no catálogo. O vendedor os vê mascarados ("fa•••@exemplo.com.br", "(49) ••••-••36") e não pode exportá-los. Para quem pode, exportar exige escolher a finalidade e mostra um aviso de que o arquivo não volta. Toda exportação fica no **Registro de exportações**: quem, quando, linhas, colunas e finalidade. |
| **Consulta segura** | O agente só lê. No protótipo, as consultas leem os dados fictícios em memória; no produto real, rodariam numa réplica de leitura, com tempo máximo e limite de linhas, sempre pelos relatórios oficiais e com as permissões de quem pergunta. A tela de resultado confere a permissão de novo, sem confiar no agente. |
| **Acessos com prazo** | O perfil dá o básico. O resto é liberado por pedido, com motivo e prazo, por quem pode liberar (o Financeiro libera os acessos financeiros; o consultor, todos). Ninguém aprova o próprio acesso nem libera o que não tem. Revogar vale na hora, e tudo vai para o histórico da plataforma. |
| **Agentes com escopo** | Cada agente lê só os módulos liberados, recebe contatos mascarados se não tiver dados pessoais e envia só pelos canais autorizados. O responsável não consegue dar ao agente mais do que ele mesmo vê, e um agente com dados pessoais precisa pedir aprovação. |
| **Automação não vaza** | O editor e cada execução conferem de novo: o dono precisa ver o relatório, cada destinatário também, o canal precisa estar conectado e aceitar dados pessoais se houver planilha com contatos. Quem não vê margem ou custo recebe o envio sem esses campos. Automações de relatórios que a pessoa não vê nem aparecem na lista. |
| **Conversa por pessoa** | A conversa com o agente pertence a quem a fez. Trocar de perfil limpa a conversa e cancela o que estava em andamento, para que um resultado de uma pessoa não fique ao alcance de outra. |

Todas as regras de permissão ficam em [`src/lib/permissions.ts`](src/lib/permissions.ts), e as de automação em [`src/lib/automation.ts`](src/lib/automation.ts). O store confere as mesmas regras de novo antes de gravar, sem confiar só na tela. Cada regra devolve também o **motivo** do bloqueio, e é por isso que a interface sempre explica o porquê.

## 8. Experiência por completo

| Estado | Onde ver |
| --- | --- |
| Vazio | Busca sem resultado no catálogo (com "Perguntar ao agente"); primeira abertura do assistente; rascunho sem campos; prévia sem linhas; fechamento de um mês sem lançamentos; clientes sem resultado com "Mostrar só ativos"; registro de exportações vazio; automação que nunca executou; nenhum pedido de acesso esperando |
| Carregando | Catálogo com esqueleto; etapas do agente, uma a uma; prévia recalculando; resultado da consulta com esqueleto; exportação em andamento |
| Erro | Agente não entende o pedido e pede detalhe; agente falha no meio; falha ao salvar ou publicar; falha ao exportar (com "Tentar de novo"); navegador bloqueia o download (a exportação continua registrada); integração com acesso vencido; execução de automação que falhou; teste de conexão que não responde |
| Sem permissão | Campo restrito; perfil que não pode criar; relatório de outro grupo; ação de consultor; fechamento pedido por quem não é do Financeiro; limite de crédito fora do Financeiro; contatos mascarados e colunas pessoais bloqueadas na exportação; vendedor sem automações; agente de outra pessoa em modo de consulta; integrações só para consultor; pedido de acesso que só outra pessoa aprova |
| Confirmação | Publicar; alterar consulta compartilhada; restaurar versão; descartar rascunho alterado; exportar (com finalidade obrigatória quando há dado pessoal); pausar agente (lista as automações que param); desconectar integração (lista as que serão pausadas); excluir automação; revogar acesso; aprovar ou descartar um envio |
| Desfazer | Aviso com tempo visível após cada ação; restauração pelo histórico |
| Sucesso | Relatório salvo como rascunho pessoal ou publicado, com o selo correspondente; mês em andamento com aviso de dados parciais; planilha exportada e registrada; automação ativada com a próxima execução; acesso liberado com prazo |

As falhas podem ser ligadas no menu **Demonstração**, na barra superior.

## 9. Decisões e por quê

| Decisão | Por quê |
| --- | --- |
| Relatórios, e não o ERP inteiro | Uma fatia completa mostra o padrão melhor do que um assistente genérico raso. Relatório só lê dados, então é o lugar mais seguro para começar. |
| Buscar antes de criar | Duplicatas geram números divergentes para a mesma pergunta. |
| Agrupar cópias da mesma consulta | Três nomes para os mesmos dados não são três opções. Mostrar "+2 cópias" evidencia o problema em vez de escondê-lo. |
| Suposições explícitas | "Considerei só pedidos não faturados" deixa a pessoa corrigir a interpretação em vez de confiar às cegas. |
| Explicar em linguagem de negócio, com o SQL fechado | Quem revisa precisa entender o que revisa. O consultor ainda tem o SQL a um clique. |
| Cópia como caminho padrão | Alterar o original afeta outras pessoas; a cópia é segura e reversível. |
| Confirmação proporcional ao risco | Rascunho pessoal salva direto; publicar confirma; mexer no que é compartilhado confirma e lista os afetados. Confirmar tudo treinaria a pessoa a clicar sem ler. |
| Visual de ERP | Azul institucional, cinzas frios, barra superior escura, menu lateral por módulo e tabelas densas. O agente deve parecer parte do sistema que a pessoa já usa, não um app separado. |
| Uma única cor de destaque para a IA | A única cor fora do azul tem um só significado: "veio da máquina e ainda não foi revisado". |
| Números oficiais vêm de relatórios oficiais | Um fechamento calculado pela IA pode divergir do oficial e ninguém percebe. O agente só escolhe o relatório e os parâmetros, e a tela mostra a fonte, o código e o selo. |
| Ver é diferente de exportar | Ver na tela é reversível e respeita as permissões o tempo todo; um arquivo baixado sai do controle do sistema. Por isso exportar é uma ação separada, da pessoa, com escolha de colunas, finalidade e registro. |
| Dados fictícios gerados com faker.js e semente fixa | Volume realista (140 clientes, ~270 lançamentos) sem nenhum dado real, e a mesma semente gera sempre os mesmos arquivos, então a demonstração é reproduzível. O app lê os JSON prontos e não usa o faker em tempo de execução. |
| Acesso por pedido, com prazo | Mudar o perfil de alguém para resolver uma necessidade pontual deixa acesso sobrando para sempre. Um pedido com motivo e prazo resolve a necessidade e se desfaz sozinho. |
| O agente nunca vê mais do que o responsável | Sem essa regra, criar um agente seria um jeito de contornar a própria permissão. |
| Verificação ao vivo no editor de automação | Em vez de deixar salvar e falhar no horário, a tela diz antes o que impede ativar e como resolver. A mesma verificação roda a cada execução, porque permissões e conexões mudam. |
| Aprovação humana configurável por agente | Resumos internos de rotina não precisam de revisão; fechamento e cobrança precisam. A regra fica no agente, e um agente com dados pessoais não pode dispensá-la. |
| Agente simulado por regras | O desafio pede dados fictícios e nenhum back-end. Regras determinísticas deixam a demonstração reproduzível, e a saída tem o mesmo formato que um modelo devolveria (especificação estruturada + suposições). |

## 10. O que ficou de fora

| Fora | Por quê |
| --- | --- |
| Assistente para o ERP inteiro | Amplo demais para 3 dias e difícil de medir. |
| Cadastro de telas e campos | Mexe na estrutura dos dados, com risco maior. É o próximo candidato, com aprovação mais rígida. |
| Integrações e envios de verdade | Conectar, testar e enviar são simulados: não há OAuth nem mensagem saindo. As telas, as regras e os registros funcionam. |
| Envio para fora da empresa | Mandar para clientes (cobrança por WhatsApp, por exemplo) pede revisão jurídica e consentimento. O Agente de cobrança aparece pausado por isso. |
| Designer de layout | O valor principal está em acertar os dados. |
| Edição de SQL pelo agente | O SQL é só leitura; a edição livre continua com o consultor. |
| Modelo de IA real e back-end | Fora das regras do desafio. |
| Gráficos | Escopo novo. |
| Consulta livre por SQL gerado pela IA | Com a taxa de erro de texto para SQL, números sem fonte validada seriam perigosos. Novas perguntas entram como novos tipos de consulta, ligados a relatórios oficiais. |

No protótipo, os itens fora do recorte (os módulos e "Telas e campos") aparecem no menu lateral, esmaecidos, com a explicação ao passar o mouse.

## 11. Sistema de design

- **Tokens** em [`src/design-system/tokens.css`](src/design-system/tokens.css), lidos pelo Tailwind em [`tailwind.config.js`](tailwind.config.js):
  - **Cor:** `chrome` (barra superior), `canvas`, `surface`, `border`, `text`, `primary` (azul institucional), `ai` (verde-azulado, só para o agente), `success`, `warning`, `danger`. Os valores ficam em canais RGB para permitir opacidade (`bg-primary/10`).
  - **Tipografia:** fontes de sistema (Segoe UI primeiro, como nos ERPs de mercado) e uma escala densa de 6 tamanhos, de 11 a 20 px, cada um com sua altura de linha.
  - **Espaçamento:** múltiplos de 4 px. Raios contidos (3, 4 e 6 px) e uma única sombra, só para camadas.
- **Componentes base** em [`src/design-system`](src/design-system): Button, Badge, Card, Input, Textarea, Checkbox, Dialog (com foco preso e Esc), Toast com desfazer, Tabs, Segmented, Popover, Skeleton, EmptyState e Callout.
- **Componentes do domínio** em [`src/features`](src/features): painel e respostas do agente, PreviewTable, SqlView, ImpactPanel, GroupPicker, PublishDialog, AuditTimeline, DataView, ExportDialog, ExportLog, as telas de agentes, automações, integrações e permissões (com IssueList, os selos de situação e o diálogo de pedido de acesso), PermissionLock, AiMark, Sidebar e Breadcrumb.
- **Regra:** nenhum componente usa cor solta. Trocar a identidade visual inteira é editar um arquivo, e foi exatamente o que fiz para chegar ao visual de ERP.
- **Acessibilidade:** foco visível, diálogos com foco preso, regiões `aria-live` para o agente e os avisos, rótulos em todos os controles e animações desligadas com `prefers-reduced-motion`.

## 12. Arquitetura do código

```
src/
  design-system/     tokens e componentes base
  data/              tipos, catálogo de campos e dados fictícios
  lib/               regras puras: permissões, impacto, semelhança, SQL, amostra, explicação, consultas (dataQueries.ts), automações (automation.ts), arquivos de exportação (exportFiles.ts)
  state/             store (auditoria, desfazer, falhas simuladas), plataforma (platform.ts) e navegação
  features/
    agent/           interpretação do pedido, conversa, painel e respostas
    data/            resultado das consultas, exportação e registro de exportações
    agents/          lista e configuração de agentes
    automations/     lista, detalhe com execuções e editor de automações
    integrations/    conexões e seus diálogos
    permissions/     meus acessos, pedidos, pessoas, agentes, histórico e pedido de acesso
    platform/        peças comuns das telas de plataforma
    catalog/         catálogo de relatórios
    report/          detalhe, rascunho, prévia, impacto, publicação
    audit/           histórico e restauração
    shell/           barra superior, menu lateral, trilha e modo demonstração
  data/platform.ts   agentes, integrações, automações, execuções, acessos e histórico fictícios
  data/mock/         clientes.json e lancamentos.json, gerados pelo faker
scripts/
  generate-mock.mjs  gera os dados fictícios com semente fixa
docs/
  discovery.md
```

- **Regras separadas da interface:** tudo em `src/lib` é TypeScript puro, sem React, testado isoladamente em [`src/lib/rules.test.ts`](src/lib/rules.test.ts).
- **O agente só tem ferramentas de leitura:** [`AgentContext.tsx`](src/features/agent/AgentContext.tsx) expõe buscar, explicar, montar rascunho de relatório, consultar dados e montar rascunho de automação. Não existe nenhum caminho do agente até `createReport`, `setAccess`, `saveAutomation`, `grantAccess` ou `logExport`.
- **Toda mudança passa por um só ponto:** o `commit` do [store](src/state/store.tsx) guarda o estado anterior (desfazer), registra no histórico e simula a falha quando o modo demonstração pede.
- **Dados de amostra determinísticos:** a prévia usa um gerador com semente e aplica os filtros de verdade, então a demonstração é sempre igual.
- **Consultas de dados extensíveis:** [`src/lib/dataQueries.ts`](src/lib/dataQueries.ts) tem as funções de leitura (período, fechamento, clientes, máscara, CSV), sem React e sem escrita. Um novo tipo de consulta (por exemplo, "materiais parados há mais de 90 dias") entra com uma intenção em [`parse.ts`](src/features/agent/parse.ts), uma função de leitura em `dataQueries.ts`, uma regra em `permissions.ts` e uma visualização em [`DataView.tsx`](src/features/data/DataView.tsx). O fluxo do agente, a exportação e o registro não mudam.
- **Permissões dirigidas por dados:** as regras continuam recebendo só a pessoa, mas a pessoa agora carrega os acessos liberados e ainda válidos (`withGrants` em [`platform.ts`](src/state/platform.ts)). Por isso um acesso liberado em Permissões vale na hora no agente, nas consultas, nas prévias e nas automações, sem mudar nenhuma tela.
- **Ações da plataforma conferem a regra de novo:** liberar, conectar, salvar agente ou automação e aprovar envio passam por [`platform.ts`](src/state/platform.ts), que identifica quem age antes da espera simulada e verifica a permissão antes de gravar. Cada ação registra um evento no histórico da plataforma.
- **O agente lê o store por um tipo restrito** (`StoreReader`): nem o compilador deixa o agente chamar `logExport` ou qualquer função de escrita.

## 13. Como rodar

Requer Node 18 ou mais recente.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 29 testes: permissões, acessos liberados, impacto, interpretação, consultas, automações e exportação em Excel, PDF e CSV
npm run mock       # regera src/data/mock/*.json com o faker (mesma semente, mesmos arquivos)
npm run build      # checagem de tipos + build de produção em dist/
```

Stack: React 18, TypeScript, Tailwind CSS 3, Vite 5, Vitest, ícones lucide-react, jsPDF com jspdf-autotable (PDF) e write-excel-file (Excel), carregados só na hora de exportar, e @faker-js/faker (só para gerar os dados). Não há back-end: todos os dados vivem em memória e voltam ao estado inicial ao recarregar a página, ou em **Demonstração → Restaurar dados iniciais**.

O download do arquivo funciona rodando localmente e no GitHub Pages. Na prévia de artefatos do Claude, o navegador bloqueia downloads: a exportação é registrada e um aviso explica que o arquivo não foi baixado.

### Publicar

O protótipo está publicado no GitHub Pages em [ricardocisco.github.io/areco-erp](https://ricardocisco.github.io/areco-erp/):

1. No repositório, **Settings → Pages** usa **GitHub Actions** como fonte.
2. Cada push na `main` roda [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml): testes, build e publicação.

## 14. Roteiro de demonstração

Uns 5 minutos para o núcleo (passos 1 a 12) e mais 5 para a plataforma e a exportação (13 a 17). Os dados voltam ao início em **Demonstração → Restaurar dados iniciais**.

**Relatórios e consultas**

1. **Catálogo (Marina):** veja o aviso de relatórios parecidos e os selos de oficial. Busque "inadimplência" para ver o estado vazio. Use o menu lateral para filtrar por módulo.
2. **Encontrar:** no assistente, clique em "Pedidos atrasados por cliente". Repare nas etapas, nas cópias agrupadas e na suposição explicada.
3. **Rascunhar:** clique em "Nenhum serve: montar rascunho". Confirme (✓) ou remova (×) os itens marcados com ✦ e acompanhe a prévia.
4. **Permissão:** peça "Pedidos com entrega neste mês por vendedor, com margem". Margem é restrita ao Financeiro.
5. **Publicar:** Marina só pode escolher o grupo Comercial e precisa confirmar que conferiu a prévia.
6. **Erro e desfazer:** em Demonstração, ligue "Salvar falha" e tente salvar. Desligue, tente de novo e use "Desfazer".
7. **Impacto:** abra "Carteira de Pedidos por Empresa" → Ajustar → remova um campo. Aparecem 2 relatórios e 1 automação afetados, e o caminho é salvar uma cópia.
8. **Rafael (consultor):** faça o mesmo ajuste e use "Alterar o original…". Veja o registro no Histórico e a opção de restaurar.
9. **João (vendedor):** peça "Títulos vencidos por cliente". Ele encontra e entende, mas não cria.
10. **Explicar:** em qualquer relatório, clique em "Explicar". Ligue "Agente falha no meio da tarefa" para ver o erro.
11. **Fechamento:** como Marina, peça "Fechamento financeiro do mês passado". O agente nega, explica o motivo e diz a quem pedir, sem procurar outro caminho. Troque para **Paulo** (a conversa é limpa) e peça de novo: o fechamento de novembro abre em modo somente leitura, com a fonte oficial, a interpretação, os KPIs e as categorias. Exporte em Excel ou PDF e veja o registro. Peça "DRE deste mês" para ver o aviso de mês parcial.
12. **Exportar postos:** como Marina, peça "Exportar clientes que são postos de combustível, com situação, telefone e e-mail". Clique em "Exportar": telefone e e-mail aparecem como dado pessoal, e a finalidade é obrigatória. Troque para **João**: os contatos aparecem mascarados e as colunas pessoais ficam bloqueadas na exportação.

**Plataforma e exportação**

13. **Pedir acesso:** como Marina, peça "Fechamento financeiro do mês passado" e clique em "Pedir acesso" na resposta negada. Troque para **Paulo**: o menu Permissões mostra 2 pedidos. Aprove o da Marina por 30 dias. Volte para **Marina** e peça de novo: agora o fechamento abre. Em Permissões → Meus acessos, aparece quem liberou e até quando.
14. **Automação pelo agente:** como Marina, peça "Toda segunda às 8h, me mande a carteira de pedidos por e-mail". O rascunho abre com os campos marcados com ✦, a verificação e a prévia do envio. Repare que o Paulo aparece bloqueado como destinatário: ele não vê a carteira do Comercial, e a automação não pode entregar a ele por fora. Ative e use "Executar agora".
15. **Aprovação de envio:** como Paulo, abra Automações → "Fechamento do mês para a diretoria" → "Executar agora". O envio espera, com o texto que sairia. Aprove ou descarte.
16. **Integração e agente (Rafael):** em Integrações, o Google Planilhas está com o acesso vencido e a automação de giro está com erro. Reconecte e veja a automação voltar a ficar ativa. Em Agentes → Agente comercial, desmarque o Microsoft Teams: o aviso lista a automação que vai parar. Em Permissões → Histórico, está tudo registrado.
17. **Exportar formatado:** abra "Carteira de Pedidos por Empresa" e clique em **Exportar**. Gere o PDF (3 páginas, subtotal por empresa e total geral) e o Excel. Como Marina, exporte os postos de combustível com telefone e e-mail em PDF: o rodapé traz o aviso de LGPD com a finalidade.

## 15. Como usei IA e o que precisei corrigir

> _Revise esta seção com a sua experiência: ela precisa refletir o seu processo._

Usei o Claude como par em todas as etapas:

- **Discovery:** analisar a demo quadro a quadro (o vídeo não tem narração), levantar referências e estruturar o documento. As decisões de recorte foram minhas e mudaram durante a conversa. Por exemplo, comecei pensando num assistente para o ERP inteiro e reduzi para relatórios. Também deixei claro que o problema é da plataforma, e não só do Comercial.
- **Código:** a primeira versão do sistema de design, das regras e das telas, a partir do plano do discovery.
- **Visual:** a primeira versão tinha cara de app de chat, com destaque roxo. Pedi a troca para uma linguagem de ERP (azul institucional, menu lateral, tabelas densas), feita só pelos tokens e pela moldura.
- **Revisão:** capturas de tela automáticas do fluxo inteiro, em todos os perfis, para achar problemas.

Onde precisei corrigir:

- **Consultar e exportar:** a ideia do quarto trabalho foi minha. Percebi que muita gente não quer montar relatório: quer a resposta pronta, e muitas vezes a planilha. Pedi que o padrão valesse para qualquer área, com números oficiais vindos dos relatórios oficiais e exportação sempre nas mãos da pessoa.
- **Conversa entre perfis (segurança):** a conversa com o agente continuava ao trocar de perfil, e o João podia clicar em "Ver resultado" e abrir o fechamento consultado pelo Paulo. Agora a conversa é limpa ao trocar de perfil, o que estava em andamento é cancelado, e a tela de resultado confere a permissão de novo.
- **Desfazer entre perfis (segurança):** um aviso com "Desfazer" criado por Rafael continuava na tela depois de trocar para João, que poderia desfazer a ação de outra pessoa. Agora só quem fez a ação desfaz, e os avisos somem ao trocar de perfil.
- **Plataforma funcional:** pedi que Automações, Integrações e Permissões deixassem de ser itens esmaecidos e funcionassem com dados fictícios: configurar agentes, criar automações com eles e liberar permissões.
- **Exportar formatado:** pedi Excel e PDF além do CSV. No caminho apareceu um erro antigo: datas sem horário eram lidas em UTC e, no fuso do Brasil, a prévia mostrava o dia anterior. Corrigido em `formatValue`.
- **Quem aprova (segurança):** as ações da plataforma liam a pessoa atual depois da espera simulada de salvamento. Trocando de perfil durante uma aprovação, a regra era conferida contra a pessoa errada. Agora quem age é identificado no clique.
- **Resultados repetidos:** o agente listava três relatórios da mesma consulta como opções diferentes. Agora aparece um só, com a contagem das cópias.
- **Filtro de módulo duplicado** no menu lateral e no catálogo, que podiam ficar diferentes. Ficou só no menu.
- **Número do pedido** formatado como milhar ("48.170"). Passou a ser tratado como identificador.
- **Textos:** concordância ("Margem é restrito") e um aviso de bloqueio repetido no rodapé.
- **Foco duplicado** no campo do agente: anel de foco no campo e no contêiner ao mesmo tempo.

## 16. O que faria com mais tempo

Em ordem de prioridade:

1. **Vídeo com narração:** regravar o vídeo explicando em voz o problema, as descobertas e cada decisão enquanto o protótipo roda. O vídeo entregue é sem som, pelo motivo explicado no topo.
2. **Entrevistas** com 3 a 5 analistas e 2 consultores, e um teste de usabilidade com as três tarefas da hipótese.
3. **Modelo de linguagem de verdade** no lugar das regras, com o catálogo de campos como contexto, saída estruturada validada contra o catálogo e um conjunto de avaliação com pedidos reais.
4. **Fila de aprovação** para mudanças compartilhadas: a analista propõe e o consultor aprova, em vez de só bloquear.
5. **Revisão de duplicatas em lote** para o consultor: agrupar, escolher o oficial e arquivar os demais, com desfazer.
6. Levar o mesmo padrão (buscar, explicar, rascunhar, revisar, aplicar) para **cadastro de telas e campos**.
7. **Integrações reais** com OAuth, envio de verdade e um painel de execuções por canal, e **revisão periódica de acessos** (quem tem o quê, avisos antes de vencer).
8. **Notificações** no sino da barra superior: pedido de acesso para responder, envio esperando aprovação, integração com erro e acesso perto de vencer.
9. Testes de interface ponta a ponta e auditoria de acessibilidade (WCAG 2.1 AA).

## Dados

Todos os nomes de pessoas, empresas, clientes e materiais são inventados. Nenhum dado real de empresa ou pessoa foi usado. Os clientes e os lançamentos financeiros são gerados com [faker.js](https://fakerjs.dev/) (`fakerPT_BR`, semente 2026) por [`scripts/generate-mock.mjs`](scripts/generate-mock.mjs). Os e-mails usam o domínio reservado `exemplo.com.br`, e CNPJs e telefones são aleatórios.
