# Discovery — Agente de Relatórios

Um agente que traduz a pergunta de negócio da analista em um relatório da plataforma: encontrar, entender, criar e organizar. Ela não precisa conhecer tabelas, joins ou SQL, e a IA não salva, não publica e não altera nada sozinha.

- **Problema:** hoje, criar ou ajustar um relatório exige passar por três ferramentas técnicas: o cadastro, o gerador de consultas com SQL e o designer de layout. A plataforma promete autonomia, mas quem não é técnico depende de um consultor.
- **Proposta:** um painel de agente dentro da área de relatórios, com três trabalhos: **encontrar** o que já existe, **explicar** um relatório em linguagem de negócio e **criar ou ajustar** a partir de uma descrição. O editor técnico continua disponível, um clique abaixo, para o consultor.
- **Hipótese:** se a analista descreve o que precisa e revisa um rascunho explicado em português, ela cria relatórios sem consultor, com menos duplicatas e sem quebrar relatórios de outras pessoas.
- **Recorte do protótipo:** só a área de relatórios, com dados fictícios de Comercial, Financeiro e Estoque. O problema vem das ferramentas da plataforma, que todos os módulos compartilham. Telas, automações e permissões ficam como visão.

## Contexto: o fluxo de relatórios hoje

A demo anexada ao desafio ([vídeo, 65 s, sem narração](https://www.youtube.com/watch?v=QpcC_8txLrc)) mostra quantos passos técnicos existem entre a pergunta de negócio e o relatório. O produto é o Areco Manager com a camada Pier, que a Areco descreve hoje como uma plataforma low-code de personalização do ERP ([Portal ERP](https://portalerp.com/br/noticia/areco-confirma-presenca-no-erpsummit22), [B2B Stack](https://www.b2bstack.com.br/product/vsat-areco-erp)). Como o vídeo é antigo, as telas podem ter mudado, mas o fluxo ainda ilustra o problema.

Caminho mostrado no vídeo para editar o relatório "Carteira de Pedidos":

1. **Árvore de módulos:** Gestão Comercial → Administração de Vendas → Rel. Avançados.
2. **Tabela de relatórios avançados:** abre ao clicar em Rel. Avançados. São cerca de 60 linhas com código e nomes técnicos formatados, visualmente poluídas, sem nada que destaque o relatório certo. Muitos nomes são quase iguais, como as várias "Programação de Entregas" e "Carteira de Pedidos".
3. **Propriedades do relatório (Pier Report Designer):** a lista não mostra o que cada relatório faz. Para ver ou mudar qualquer coisa, é preciso abrir as propriedades de um item, que levam a outra tela. Nela ficam o nome, o título, a consulta vinculada, uma caixa única "Visível para os usuários do sistema?" e os botões Editar Consulta, Editar Relatório, Teste de Impressão e Salvar como novo.
4. **Gerador de Consultas:** dez abas (Tabelas, Relacionamentos, Campos, Filtros, Grupos, Ordenação, UNION…) e o SQL gerado à mostra, com `INNER JOIN`, aliases e `WITH(NOLOCK)`. No canto, uma lista de "Locais dependentes desta consulta".
5. **Designer de layout em bandas** (cabeçalho, grupo, detalhe, rodapé), com um painel extenso de propriedades técnicas.
6. **Pré-visualização** de 39 páginas, com exportação para Excel, e-mail ou cubo.

Três observações guiam este discovery:

- A pessoa precisa conhecer o modelo de dados para mexer em um relatório.
- É difícil saber se o relatório que ela quer já existe.
- A mesma consulta alimenta vários relatórios, mas o aviso disso é discreto.

## Pessoas

O protótipo foi desenhado para a analista. O consultor entra como segunda pessoa, para garantir que a solução não tire poder de quem já domina a ferramenta.

| | Marina, analista comercial (principal) | Rafael, consultor de implantação |
| --- | --- | --- |
| Quem é | Conhece bem vendas, clientes e prazos. Não escreve SQL. | Conhece o modelo de dados e o editor de consultas. Atende várias empresas clientes. |
| O que precisa | Responder a perguntas como "quais pedidos atrasam esta semana, por cliente?" sem abrir chamado. | Menos pedidos simples na fila e menos relatórios quebrados para consertar. |
| Dor hoje | Não sabe se o relatório já existe, não entende o gerador de consultas e tem medo de estragar algo. | Gasta tempo com ajustes pequenos e com duplicatas que ninguém mantém. |
| O que não pode perder | Controle sobre o que salva e quem vê. | Acesso direto ao SQL e ao editor avançado. |
| Sinal de sucesso | Cria ou adapta um relatório sozinha e confia no resultado. | Recebe menos chamados de relatório e revisa só o que é crítico. |

Uma terceira persona, João (vendedor), aparece no protótipo para mostrar o perfil que só consulta.

São proto-personas, montadas a partir do enunciado e do vídeo, sem entrevistas. Com mais tempo, o primeiro passo seria validá-las com 3 a 5 analistas e 2 consultores.

## Problema e por que importa

A plataforma promete autonomia, mas o fluxo de relatórios só é autônomo para quem pensa como o banco de dados. Para a analista, isso vira dependência do consultor, demora e risco.

| Dor observada | Consequência | Evidência |
| --- | --- | --- |
| Editar exige saber tabelas, joins e SQL | A analista abre chamado ou desiste | Gerador de Consultas com dez abas e SQL à mostra |
| Lista densa, com muitos nomes parecidos | Duplicatas, números divergentes, manutenção cara | Cerca de 60 linhas técnicas, várias quase iguais |
| A mesma consulta alimenta vários relatórios | Uma edição pode quebrar o relatório de outra pessoa | Painel "Locais dependentes" pequeno, no canto |
| Visibilidade decidida por uma caixa única | Ou só o autor vê, ou todos veem | Caixa "Visível para os usuários do sistema?" |
| O único teste é gerar o relatório inteiro | Ciclos lentos de tentativa e erro | Pré-visualização de 39 páginas |
| Três ferramentas para uma tarefa | Carga cognitiva alta e muitos pontos de erro | Cadastro, consulta e layout em janelas separadas |

Isso importa porque toca o propósito da plataforma: dar autonomia sem abrir mão da segurança. Hoje a segurança existe porque quase ninguém consegue mexer. O objetivo é que mais gente consiga mexer sem que a segurança diminua.

## Referências e o que tirei de cada uma

| Referência | O que mostra | Decisão que apoia |
| --- | --- | --- |
| [Metabot, do Metabase](https://www.metabase.com/docs/latest/ai/metabot) | Antes de criar algo, procura perguntas que já existem. Gera o SQL sem executá-lo, para a pessoa revisar. Herda as permissões de quem conversa com ele ([artigo](https://www.metabase.com/articles/ai-answers-open-source-metabase)). | O agente busca antes de criar, nunca executa sozinho e enxerga só o que a pessoa enxerga. |
| [Metabase, verificação de itens](https://www.metabase.com/articles/ai-answers-open-source-metabase) | Quando alguém altera a consulta de um item verificado, a verificação é removida e o item volta para revisão. | Relatórios oficiais ganham selo. Editar uma consulta compartilhada exige um consultor. |
| [BIRD, benchmark de texto para SQL](https://arxiv.org/abs/2305.03111) | Em bancos grandes e reais, o GPT-4 acertou 54,89% das consultas, contra 92,96% de humanos. Os melhores sistemas de 2024 ainda ficam abaixo dos humanos no [ranking](https://bird-bench.github.io). | A IA erra o bastante para que todo rascunho dela passe por revisão, com explicação e prévia em vez de SQL cru. |
| [Guidelines for Human-AI Interaction, Microsoft](https://www.microsoft.com/en-us/haxtoolkit/ai-guidelines/) | 18 diretrizes organizadas por momento: no início, durante o uso, quando a IA erra e ao longo do tempo. Incluem mostrar as consequências das ações e oferecer controles globais. | Estados do protótipo: dizer o que o agente sabe e não sabe fazer, permitir corrigir, mostrar o impacto antes de salvar. |
| [Progressive disclosure, NN/g](https://www.nngroup.com/articles/progressive-disclosure/) | Mostrar primeiro poucas opções importantes e adiar as avançadas reduz os erros de quem está começando. | Modo simples com o agente. O SQL fica fechado, a um clique, sem ser removido. |
| [SAP Joule](https://www.sap.com/products/artificial-intelligence/ai-assistant.html) | Copiloto conversacional dentro do ERP, no lugar de navegar por telas complexas. Alguns assistentes configuram o sistema sozinhos quando isso é permitido. | Valida o modelo de assistente embutido. O contraste é deliberado: aqui o agente prepara, mas não aplica mudanças sozinho. |

As referências convergem em um ponto: o valor está em reduzir a distância entre a intenção e o resultado, e o risco está na IA agir sem revisão.

## Proposta e recorte

A visão é um agente presente em toda a plataforma. O protótipo entrega uma fatia completa dela: o ciclo de vida de um relatório, do primeiro clique ao desfazer.

1. **Consultar:** a analista descreve o que precisa. O agente procura relatórios parecidos e mostra quanto cada um cobre do pedido e o que falta. Ela também pode pedir "explique este relatório" e receber, em português, quais dados ele usa, quais regras aplica e quem mais depende dele.
2. **Cadastrar (criar ou ajustar):** quando nada serve, o agente monta um rascunho com campos, regras e agrupamento em linguagem de negócio, mais uma prévia com até 20 linhas fictícias. A analista confere cada item, remove o que não quer e só então salva.
3. **Gerir:** catálogo com busca, selo de "oficial", aviso de duplicatas, visibilidade por grupo (no lugar da caixa única), histórico de alterações e desfazer.

**Modo avançado:** "Ver como consulta" mostra o SQL equivalente, só para leitura. Ele serve ao consultor e à analista curiosa, sem ser o caminho principal.

**Visão (fora do protótipo):** o mesmo padrão (buscar, explicar, rascunhar, revisar, aplicar) se estende ao cadastro de telas e campos, às automações e às integrações. O protótipo prova o padrão em um lugar antes de espalhá-lo.

## Pessoa e IA: quem faz o quê

Regra geral: o agente lê, procura, explica e rascunha. Tudo que muda o sistema ou o que outras pessoas veem passa pela mão da analista. O que afeta outras pessoas passa também por quem responde por elas.

```mermaid
flowchart TD
  A[Analista descreve o que precisa] --> B[Agente busca relatórios parecidos]
  B --> C{Algum serve?}
  C -- sim --> D[Analista abre o existente]
  C -- não --> E[Agente monta rascunho, prévia e análise de impacto]
  E --> F[Analista revisa e edita item a item]
  F --> G{Afeta outras pessoas?}
  G -- não --> H[Analista salva só para si ou publica]
  G -- sim --> I[Consultor aprova a mudança ou a analista salva uma cópia]
  I --> H
  H --> J[(Histórico registra tudo · Desfazer disponível)]
```

| Ação | Agente faz | Pessoa revisa | Só a pessoa decide |
| --- | --- | --- | --- |
| Buscar relatórios parecidos | Sim | Escolhe se algum serve | |
| Explicar um relatório existente | Sim | Lê e pode marcar como errado | |
| Montar rascunho (campos, regras, agrupamento) | Sim | Confirma ou remove item a item | |
| Gerar prévia com dados de exemplo | Sim | Confere se faz sentido | |
| Salvar como rascunho pessoal | | | Analista |
| Publicar e escolher quem vê | | | Analista, só para os próprios grupos |
| Alterar consulta usada por outros relatórios | Mostra o impacto; a cópia é o caminho padrão | | Consultor |
| Marcar relatório como oficial | | | Consultor |
| Arquivar duplicata | Aponta as parecidas | | Dono do relatório ou consultor |

**Onde a IA não entra, e por quê:**

- **Gravar ou alterar dados da empresa.** Relatório é leitura. O agente não tem nenhuma ferramenta de escrita.
- **Ver dados que a pessoa não pode ver.** O agente usa as permissões de quem conversa com ele, como o Metabot. Quando falta acesso, ele diz qual campo é e quem pode liberar, em vez de contornar o bloqueio.
- **Dar ou mudar permissões.** Quem vê o quê é uma decisão de negócio e de segurança, não de conveniência.
- **Publicar ou salvar sem clique humano.** A taxa de erro de texto para SQL ainda é alta (veja as referências), então nenhum resultado da IA chega a outras pessoas sem revisão.
- **Executar consultas pesadas sem limite.** A prévia é sempre uma amostra, para não pesar no banco em produção.

## Segurança: permissões, auditoria e prevenção de erros

A segurança está no desenho da interface, não só em um aviso. Cada item abaixo é um componente ou estado visível no protótipo.

**Permissões**

- Um seletor de perfil fictício (Marina, analista; Rafael, consultor; João, vendedor) mostra a mesma tela com poderes diferentes.
- Campos que a pessoa não pode ver aparecem bloqueados no rascunho, com o motivo, e ficam fora da prévia e do relatório salvo.
- A visibilidade usa grupos (Comercial, Financeiro, Estoque, Diretoria), e a analista só compartilha com os grupos dos quais faz parte.
- Todas as regras ficam em um só arquivo (`src/lib/permissions.ts`), e cada uma devolve também o motivo do bloqueio.

**Auditoria**

- Todo relatório tem histórico: quem criou, quem alterou, o que mudou e se a mudança veio de um rascunho do agente.
- O histórico só cresce. Desfazer não apaga registros, acrescenta um.
- Só quem fez uma ação pode desfazê-la.

**Prevenção de erros**

- **Análise de impacto antes de salvar:** "A consulta deste relatório também alimenta 2 outros relatórios e 1 automação." O caminho padrão é salvar uma cópia.
- **Aviso de duplicata** no catálogo, na busca do agente e no rascunho.
- **Confirmação proporcional ao risco:** o rascunho pessoal é salvo direto; publicar pede grupos e a confirmação de que a prévia foi conferida; alterar algo compartilhado mostra o que muda e quem é afetado, e pede uma confirmação explícita.
- **Desfazer:** depois de salvar, publicar, arquivar ou restaurar, aparece um aviso com "Desfazer". Versões anteriores podem ser restauradas pelo histórico.
- **Falha ao salvar não perde trabalho:** o rascunho continua na tela, com "Tentar de novo".

## Hipótese e como medir

**Hipótese:** se a analista puder descrever o relatório de que precisa e revisar um rascunho explicado em linguagem de negócio, com impacto e permissões visíveis, ela resolverá a maior parte dos pedidos de relatório sem consultor, sem aumentar o número de relatórios quebrados ou duplicados.

As metas abaixo são pontos de partida para calibrar com dados reais, não números medidos.

| Métrica | O que indica | Meta inicial |
| --- | --- | --- |
| Pedidos de relatório resolvidos sem consultor | Autonomia | Mais da metade em 3 meses |
| Tempo da pergunta até um relatório útil | Facilidade | Menos de 10 minutos |
| Buscas que terminam em relatório existente | Menos duplicatas | Crescer mês a mês |
| Rascunhos do agente aceitos sem grandes edições | Qualidade da IA | Acompanhar; se cair, dispara revisão |
| Relatórios quebrados após edição de consulta compartilhada | Segurança | Zero |
| Uso de "Desfazer" e de restauração de versão | Erros que escaparam da revisão | Investigar a causa de cada caso |

**Como validar antes de construir de verdade:** um teste de usabilidade com 5 analistas usando o protótipo em três tarefas (achar um relatório, entender um relatório, criar um novo), medindo conclusão, tempo e erros, e comparando com o fluxo atual.

## O que ficou de fora, e por quê

| Fora do protótipo | Por quê |
| --- | --- |
| Assistente geral para o ERP inteiro | Amplo demais para 3 dias e difícil de medir. Prefiro provar o padrão em um fluxo e depois estender. |
| Cadastro de telas, tabelas e campos | Mexe na estrutura dos dados, o que tem risco maior do que um relatório, que só lê. É o próximo candidato, com regras de aprovação mais rígidas. |
| Automações e integrações | Agem sozinhas, por horário ou evento. Exigem simulação e aprovação próprias. |
| Designer de layout visual (bandas, fontes, página) | O valor principal está em acertar os dados. O layout usaria um modelo padrão. |
| Edição de SQL pelo agente | O SQL aparece só para leitura. A edição livre continua com o consultor, no editor atual. |
| IA de verdade e back-end | O enunciado pede dados fictícios. As respostas do agente são simuladas por regras determinísticas, com atraso e falhas reproduzíveis (veja o README). |
| Gráficos e dashboards | Seria escopo novo. O relatório em tabela já basta para provar a hipótese. |
| Agendamento e envio por e-mail | Seria uma automação, que está fora deste recorte. |

## Fontes

- [Vídeo de demonstração anexado ao desafio](https://www.youtube.com/watch?v=QpcC_8txLrc)
- [Portal ERP: Areco no ERP Summit 2022](https://portalerp.com/br/noticia/areco-confirma-presenca-no-erpsummit22)
- [B2B Stack: VSat ERP (Areco)](https://www.b2bstack.com.br/product/vsat-areco-erp)
- [Metabase: Metabot](https://www.metabase.com/docs/latest/ai/metabot)
- [Metabase: Natural language questions in open-source Metabase](https://www.metabase.com/articles/ai-answers-open-source-metabase)
- [Li et al., BIRD (arXiv 2305.03111)](https://arxiv.org/abs/2305.03111) e [ranking do BIRD](https://bird-bench.github.io)
- [Microsoft HAX Toolkit: Guidelines for Human-AI Interaction](https://www.microsoft.com/en-us/haxtoolkit/ai-guidelines/)
- [Nielsen Norman Group: Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/)
- [SAP: Joule Assistants](https://www.sap.com/products/artificial-intelligence/ai-assistant.html)
