# Changelog

## 1.56.0 · Painel melhor no celular

- Barra fixa no rodapé com Início, Operações, Faturamento, Despesas e Mais. O topo ocupa uma linha só. Ela some enquanto o teclado está aberto.
- Abrir um relatório mostra só a planilha, com "Voltar aos relatórios". A volta cai no mesmo ponto da lista e avisa se houver valor digitado sem adicionar.
- Planilha sem arrastar para o lado: cada lançamento vira um cartão. Teclado numérico nos valores.
- Abas inteiras na tela em Minhas Operações. Filtros de Blogueiros recolhidos, lista das Chaves Pix antes da importação, calendário de despesas sem valor cortado e duas placas por linha em Premiações.
- Tudo acima vale até 767 px. No computador mudam só: barra de progresso das Premiações visível, data do prazo das casas em dia/mês/ano e um acento corrigido.

## 1.55.0 · Painel mais rápido e logo em 3D

- O papel de parede (1,4 MB) saiu da consulta de aparência, repetida a cada minuto por todos os usuários. Agora tem endereço próprio (/api/fundo) e o navegador guarda a imagem.
- Ferramentas de edição (360 KB) e caminhos do código não vão mais para a página publicada. Arquivos de /assets ficam guardados por 1 ano.
- Conexões com o banco ficam prontas por 10 minutos, em vez de 20 segundos: abrir uma nova custa mais de 1 segundo.
- Metas, casas, despesas e receitas: a cada conferência automática o banco envia só uma assinatura do conteúdo. As linhas viajam de novo apenas quando algo muda.
- Logo em 3D no topo e na entrada, com uma volta de vez em quando. Nova animação de carregamento com a logo. Respeita movimento reduzido e a pausa da animação de fundo.
- Placas das Premiações inclinam ao passar o mouse.
- capitalprime.site passa a ser servido pela Hostinger, painel e API juntos. www leva ao endereço sem www.
- Exige publicar a API junto com o painel.

## 1.54.1 · Nome livre na placa

- No pedido da placa, o nome começa em branco e a pessoa escreve como quiser. Não usa mais o nome da conta.

## 1.54.0 · Premiações

- Nova página Premiações: placas de R$ 10, 20, 30, 40, 50, 100, 500 mil e 1 milhão, liberadas pelo faturamento acumulado (metas finalizadas e receitas, antes das despesas). O servidor recalcula o total no pedido.
- Etapas: pedido, análise, pagamento da taxa, produção e envio com rastreio. Recusa com motivo permite pedir de novo. A taxa vista no pedido não muda depois.
- Painel Admin: pedidos de placas, taxa e link de pagamento da Cakto por faixa. Sem taxa cadastrada, a faixa mostra "abrem em breve". A confirmação do pagamento é manual e não altera assinaturas.
- Endereço de entrega criptografado, visível só para o administrador principal e apagado quando a conta é excluída.
- Tabelas novas: prime_placas e prime_placas_taxas, criadas no primeiro uso, com RLS. Exige publicar a API junto com o painel.
- Reversão: voltar ao painel e à API anteriores. As tabelas novas podem ficar.

## 1.53.6 · capitalprime.site como endereço padrão

- Abrir o painel em control-capital-prime.vercel.app leva à mesma página em capitalprime.site. Links de ativação e de nova senha são preservados.
- Histórico mensal manual e jogos favoritos, salvos só no aparelho, vão junto na primeira mudança, sem substituir o que já existir no endereço novo.
- A API do endereço antigo (/api) continua respondendo: o webhook da Cakto pode estar cadastrado nela. Não remover esse domínio da Vercel.
- Reversão: voltar ao painel 1.53.5.

## 1.53.5 · Correção de falhas

- Painel Admin: definir ou renovar o prazo de uma conta manual voltou a funcionar. O driver do banco recusava datas em consultas diretas.
- Notificações: os resumos de lançamentos, do dia, de 7 e de 30 dias somam o resultado das metas finalizadas. Pela mesma falha, antes consideravam zero metas.
- Gastos / Despesas: editar ou excluir exige, no servidor, que o lançamento pertença à conta conectada. Desativar notificações também só remove a inscrição da própria conta.
- Datas: prazo e fim da meta não aparecem mais um dia antes, e finalizar depois das 21h grava o dia de Brasília.
- Login aceita o e-mail com maiúsculas ou espaços. Não escolhe entre contas com e-mails equivalentes.
- Plataforma compartilhada excluída pelo administrador não volta quando o servidor reinicia.
- Cadastrar uma casa não envia mais uma cópia, com login e senha, ao armazenamento de arquivos. Cópias antigas não foram apagadas.
- Salvar um ciclo não espera mais a entrega da notificação. Alterar uma casa inexistente retorna erro.
- Planilha: abrir outra linha salva a que estava em edição, em vez de descartar. O X continua cancelando.
- Excluir uma despesa pede confirmação. Falha ao finalizar, excluir ou restaurar uma casa mostra aviso.
- Sem mudanças no formato do banco, nos preços ou na Cakto. Reversão: voltar ao painel e à API 1.53.4.

## 1.53.4 · Entrada e suporte

- Login com oferta mensal resumida, informações de taxa expansíveis, exibição de senha, suporte WhatsApp e animação ativa. A preferência das telas internas não muda.
- Recuperação somente para contas locais elegíveis. Link único por 20 minutos, limites compartilhados, revogação de sessões e nova senha sem reativar plano. Sem RESEND_API_KEY e CAKTO_EMAIL_FROM o acesso alternativo é pelo suporte.
- Reversão: voltar ao painel e API 1.53.3 sem remover dados ou assinaturas.

## 1.53.3 · Papel de parede Capital Prime

- Login e painel: arte original das fitas pretas, vermelhas e douradas sem marca no fundo. WebP com enquadramento vertical para celulares.
- Mantidas as duas camadas de estrelas, os sete meteoros do Dashboard, a pausa e a preferência do sistema por menos movimento. A marca oficial 05A continua nos componentes de interface, sem duplicação na arte.
- Reversão visual: restaurar a versão 1.53.2 (614089c). Sem mudanças no banco, cadastros, pagamentos ou dados de clientes.

## 1.53.2 · Identidade oficial Capital Prime 05A

- Símbolo oficial: P de fita vermelha com coroa dourada interna. Aplicado no login, carregamento, navegação, conta, administração, oferta e apresentação do faturamento.
- Novo ícone de navegador, instalação, notificações e compartilhamento. Arquivo-mestre: client/public/icon.svg. Manter a escolha nas próximas versões; consultar MARCA.md.
- Reversão visual: voltar à versão 1.53.1, sem mudanças em banco, assinatura ou Cakto.

## 1.53.1 · Recadastro, plano manual e divulgação

- Administrador principal: e-mails de contas excluídas podem ser usados no cadastro manual, inclusive exclusões da versão anterior. A nova conta tem outro ID, senha e prazo, sem herdar dados antigos. Não libera e-mail de conta existente, bloqueada ou apenas vencida.
- O prazo de 1, 2 ou 3 meses tem seleção visível e informa o vencimento. Voltar da data personalizada ao prazo mensal descarta a data anterior.
- Meu link de divulgação: checkout direto com PRIME20 na primeira cobrança, sem afiliado. Copiar o link ou abrir para conferir no Painel Admin.
- Reversão: restaurar a interface e a API 1.53.0 (b6e1a22). Não remapear e-mails, IDs ou históricos, nem mudar cobranças na Cakto.

## 1.53.0 · Navegação, cadastro e mensalidade

- Antecipação de abas por foco, toque e mouse, com consultas iniciadas junto com a navegação.
- Cakto: checkout mensal de R$ 30, cupom prime20 só na primeira cobrança, taxa da plataforma discriminada.

- Cadastro com prazo obrigatório para usuários, pesquisa, bloqueio reversível e exclusão lógica com confirmação por e-mail.
- Plano mensal de R$ 30 com primeira ativação de R$ 24, lembretes e contato opcional. Configuração: docs/assinatura-mensal.md.

- Dashboard: relógio isolado, navegação com pré-carregamento, consultas auxiliares em paralelo e atualização manual sem remontar os cartões. Presença gravada no máximo uma vez por minuto por usuário, fora da espera da tela.
- Relatórios e casas sincronizam de forma independente, preservando alterações pendentes. As consultas financeiras continuam respeitando alterações e invalidações.
- Admin principal: convite de cadastro separado do checkout, código pessoal da Cakto, propostas, bloqueio no painel e acompanhamento individual de vendas e comissões informadas.
- Assinantes ativos: link aprovado, vendas, compradores distintos e comissões sem dados pessoais dos compradores. O e-mail do afiliado deve corresponder ao cadastro aprovado pelo administrador. O provedor cuida da afiliação nativa e dos repasses.
- Prazos: datas pagas, vencimento informado pela Cakto e escolha manual de um a três meses de calendário para contas locais. Datas manuais existentes passam a ser respeitadas. Revisar vencimentos anteriores antes da publicação.
- Reversão: voltar o serviço e o cliente para a revisão publicada 1.52.0 sem apagar os registros dos pedidos e de prime_afiliados. Não altera pagamentos da Cakto.

## 1.52.0 - Cakto no painel do administrador principal

- Assinatura mensal, links dos cupons de entrada e acompanhamento de vendas e comissões informadas pela Cakto.
- Webhook assinado, ativação de uso único e controle de vencimento apenas para contas criadas pela integração. A configuração do webhook é necessária para receber pedidos.
- Reversão: restaurar a versão 1.51.1 do site e do servidor, preservando tabelas e históricos da integração.

Todas as mudanças notáveis neste projeto serão documentadas neste arquivo.

O formato baseia-se em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/),
e este projeto adere ao [Versionamento Semântico](https://semver.org/lang/pt-BR/).

> 🤖 **Para IAs**: antes de mexer no código, leia o [`AGENTS.md`](AGENTS.md) — ele tem a arquitetura, os conceitos do domínio (meta, ciclo, cooperação, prazo), os **bugs conhecidos / dívida técnica** e o **roadmap priorizado** de melhorias futuras.

## 1.51.1 | 2026-12-29 | Painel público

- Apenas Calendário de Casas do Dashboard: cartões maiores, nomes e prazos mais legíveis, fundo vermelho em degradê e destaque para hoje. Sem mudança na agenda ou nos dados.

## 1.51.0 | 2026-12-29 | Painel público

- Despesas: clicar num dia abre o histórico da data e permite voltar ao mês.
- Faturamento: Meta Global sob o saldo, nova apresentação, Visão Geral e Histórico sem Evolução. O extrato usa a data financeira e ordena pelo horário de Brasília dentro do dia.
- Dashboard: resultado do mês por origem, perdas, despesas e saldo líquido. Removidos atalhos e renovados os lançamentos do dia e o calendário de casas.
- Minha conta: abertura pelo clique ou toque concluído nos três pontos.

## 1.50.0 | 2026-12-29 | Painel público

- Dashboard D1: saldo líquido e curva acumulada em centavos até hoje em Brasília. A linha de referência só compara a meta mensal vigente. O atalho de saques conta somente o status "sacando".
- Faturamento F1: extrato por período com busca e composição dos lançamentos. Despesas E3: calendário com detalhes por dia e histórico.
- Contas O1: fila e detalhes da conta selecionada. Operadores O3: equipe e metas lado a lado para o gestor.
- Fundo automático com sete trajetórias no Dashboard, mantendo pausa e movimento reduzido.
- O calendário de Plataformas não mudou. Os slides de revisão não fazem parte do painel.

## 1.49.0 | 2026-12-28 | Painel público

- Tema preto, branco e vermelho, conta e avisos, menu por área, Dashboard e Faturamento; calendário semanal com permissões existentes. Slots Premium e Ranking não aparecem no menu.
- Operação CPA mantém relatórios simultâneos, planilha e histórico. Filtros por casa, saldo ampliado e arquivos com rótulos. Sem mudanças no cálculo financeiro.
- Blogueiros / Bônus usa os endpoints oficiais. DEP em reais e multiplicador são anotações de referência na descrição, sem impacto no lucro. Lançamentos antigos com campos extras mantêm a edição anterior.
- Não promove o servidor RC4. Consultas, salvamento, permissões e atualizações usam os serviços normais. Rascunhos de teste não são transferidos. Sem migração.
- Retorno do site: restaurar a implantação Vercel vinculada ao commit c4f017d (1.48.0). Não restaurar o banco.

## 1.49.0-rc.4 | 2026-12-28 | Apenas administrador principal

- Dashboard: lucro mensal, hoje e ontem, atalhos e avisos. Faturamento distingue o resultado após despesas; gastos mostram filtro e total. Positivo verde, negativo vermelho, zero neutro.
- Operação CPA mantém cartões simultâneos, planilha, reembolso e histórico. Criação Meta adaptada; filtro por casa e apresentação do saldo em Casas Finalizadas; relatórios com rótulos e fundos escuros.
- Menu Minha conta e central de avisos; Blogueiros / Bônus após Minhas Operações. Slots Premium e Ranking ausentes só no teste. Contas, PIX, Operadores e Gestão com estilos privados.
- Plataformas: semana compacta acima da lista. Criar e editar só em cópia; o lápis não grava no catálogo real.
- Servidor privado: lista explícita de consultas. Sem alterações de banco, no domínio público ou na versão 1.48.0. Ver [decisões e retorno](estacao/revisao-rc4.md).

## 1.49.0-rc.3 | Prévia privada

- Menu em grupos abertos e ações de sessão em Minha conta; instalação e notificações com acesso direto.

## 1.49.0-rc.2 | Prévia privada

- Lucro verde, prejuízo vermelho e zero neutro no resultado do formulário e nos valores identificados de saldo. Teste de cor computada no Chromium para os três sinais.

## Ferramentas de desenvolvimento

### Kit de Skills 1.0.0 - 2026-12-12
- [Kit portátil](docs/kit-skills/README.md) com as oito skills do GSAP, Motion Design e img2threejs. Registra as revisões das fontes, licenças e hashes e permite instalar em outro projeto sem sobrescrever skills existentes.
- Versionamento independente. Não muda a versão do painel nem depende de deploy.

## [1.49.0-rc.1] - 2026-12-27 · Prévia privada, não publicada em produção

### Teste do administrador principal
- Menu: Blogueiros / Bônus logo abaixo de Minhas Operações. Ranking oculto na prévia, sem remover a versão anterior ou histórico.
- Identidade preta, branca e vermelha com nova coroa dourada, menu e resumos de Dashboard e Faturamento adaptados. GSAP respeita redução de movimento.
- Receita, bônus e prejuízo com data automática em Brasília; Enter avança os valores; cálculo em centavos. DEP em reais ou montante ×1, ×2, ×3 como referência. Busca por nome no calendário, confirmação de cadastro de casa e jogos salvos recolhíveis.
- Servidor isolado no Vercel Preview com conferência do administrador principal, arquivos privados e lista restrita de leituras. Lançamentos e casas de teste ficam na sessão da aba. Não houve escrita financeira em produção, alteração do calendário compartilhado, migração ou substituição de versão pública.
- Estação Prime 1.0: cinco funções de trabalho, duas perspectivas de revisão e instalador local de guias de design, React, acessibilidade, desempenho e testes, com commits e hashes fixados.

## [1.48.0] - 2026-12-15

### Adicionado
- Aba Ranking, exclusiva do administrador principal, com saldo líquido por usuário e casas por plataforma, ordenáveis por número de casas operadas ou resultado confirmado.
- Filtros de hoje, mês e últimos 7 ou 30 dias no horário de Brasília. O ranking usa nomes cadastrados e totais agregados, sem mostrar e-mails, links, credenciais ou linhas de relatórios.
- Visual de placar com pódio, visões separadas de usuários e plataformas, barras de volume e transições que respeitam a preferência por movimento reduzido.

## [1.47.1] - 2026-12-14

### Corrigido
- A criação de relatórios em Operação CPA confirma assim que o banco salva. O aviso de meta iniciada continua sendo enviado pelo servidor, sem deixar o formulário esperando pela entrega.

## [1.47.0] - 2026-12-11

### Adicionado
- Salário opcional no cadastro da casa em modo Recarga. O novo relatório recebe esse valor, que pode ser alterado na abertura ou na planilha; relatórios existentes não mudam.

### Alterado
- A abertura do relatório lista só as metas ativas e livres. Uma meta ainda ativa fica disponível novamente se o relatório for para a lixeira; uma meta finalizada não volta. O agente segue opcional.
- Ao cadastrar três ou mais casas, os formulários ficam em duas colunas no computador e em uma no celular, com os botões sempre acessíveis.
- O cadastro abre acima do cabeçalho no celular. A lista de casas e a abertura do relatório ganham destaques e transições discretas, respeitando movimento reduzido.
- O rodapé da barra lateral separa a conta dos atalhos de senha, avisos, recarregamento e saída, mantendo instalação e animação de fundo acessíveis.

## [1.46.0] - 2026-12-09

### Adicionado
- Em Blogueiros / Bônus, informe depósito, saque e pagamento recebido para calcular o resultado na hora. O Faturamento conta só o saldo líquido, uma vez, e o histórico permite consultar e corrigir os três valores.
- Bônus avulsos e prejuízos manuais continuam disponíveis. Operações com resultado zero ficam no histórico sem alterar o saldo.

## [1.45.1] - 2026-12-07

### Corrigido
- A Meta Global considera o saldo após prejuízos e despesas, sem mudar o alvo configurado. Um aviso ainda pendente não gera comemoração se o saldo cair abaixo do alvo.
- Reabrir, corrigir e finalizar novamente um relatório mantém o primeiro fechamento no histórico, inclusive em lote e em reembolsos. A revisão não entra no resultado de hoje como um novo fechamento.

## [1.45.0] - 2026-12-07

### Adicionado
- Resumo de Hoje e Ontem no Dashboard e fechamento por dia no Faturamento, com ganhos e prejuízos de operações finalizadas, bônus, lançamentos manuais, despesas e distância da meta diária.

### Corrigido
- Dashboard, Faturamento, meta diária e filtros do histórico usam o dia de Brasília. A apuração em centavos mantém os lançamentos futuros fora do lucro confirmado, preserva os prejuízos e conta cada receita ou bônus uma vez.

## [1.44.0] - 2026-12-06

### Adicionado
- O gestor pode acompanhar a prévia de depósito, redepósito, saque, baú e receita durante a digitação. A prévia é temporária, aparece separada dos lançamentos confirmados e nunca entra nos totais.
- O detalhe em andamento atualiza a cada dois segundos com a tela aberta e mostra os totais por coluna, incluindo Baú.

### Corrigido
- A digitação na linha seguinte não bloqueia o salvamento da linha já confirmada nem faz a planilha perder o foco. O relatório em acompanhamento permanece aberto ao finalizar.

## [1.43.2] - 2026-12-05

### Corrigido
- O controle de animação do fundo mostra quando a preferência do sistema mantém o efeito parado. Pode-se ativar apenas o fundo neste site, sem mudar a preferência do sistema nem as outras animações.
- Movimento das estrelas mais perceptível e controle de pausa no login e no painel, sem trocar o papel de parede configurado.

## [1.43.1] - 2026-12-05

### Corrigido
- Estrelas também se movem sobre o papel de parede enviado pelo servidor, sem substituir a imagem. O papel de parede ganha movimento suave, e a pausa e o movimento reduzido continuam funcionando.

## [1.43.0] - 2026-12-05

### Adicionado
- Fundo padrão com duas camadas de estrelas animadas, com opção de pausa por navegador e respeito à preferência de movimento reduzido. A imagem de fundo personalizada continua disponível.
- Ícones próprios e grupos de navegação iguais no computador e no celular.

### Alterado
- Lucro do mês em destaque no Dashboard, com coroa flutuante sem mover valores. A Meta Global ganha destaque visual no Faturamento e o login usa o emblema com profundidade.
- Minhas Operações ganha um cabeçalho, sem mudar o tamanho das linhas, a edição por teclado ou os cálculos. Sem mudanças de acesso ou de API.

## [1.42.0] - 2026-12-05

### Adicionado
- Indicador de rolagem e botão Voltar ao topo na navegação compartilhada do painel.
- Entradas curtas no Dashboard e Faturamento, e transição de posição no histórico de Blogueiros / Bônus ao mudar filtros.

### Alterado
- Menu com indicador da página ativa e foco visível. Títulos das telas usam hierarquia mais consistente e o login usa o emblema oficial.
- As novas animações respeitam a preferência de movimento reduzido, sem bloquear ações ou substituir a rolagem nativa.
- Fluxos de negócio, dados, permissões e conteúdo interno de Slots Premium preservados.

## [1.41.0] - 2026-12-05

### Adicionado
- Blogueiros / Bônus ganha atalhos de data, seleção de uma data ou intervalo, filtro por tipo e opção de limpar filtros.
- Novas receitas confirmadas mostram a mesma comemoração do Faturamento, sem comemorar prejuízos ou edições.

### Alterado
- Totais em destaque no topo e histórico de lançamentos agrupado por data. O período e a origem afetam os totais; os demais filtros só alteram a lista.

## [1.40.0] - 2026-12-04

### Alterado
- Blogueiros / Bônus tem formulário compacto com casa digitada, data automática de Brasília, campos opcionais por tipo e acesso a todo o histórico de receitas manuais da conta. As observações antigas são preservadas.
- A meta diária repete o mesmo valor e reinicia o progresso à meia-noite de Brasília. Metas de sete dias, mensais e acumuladas não mudaram.

### Adicionado
- O administrador principal pode ocultar Operadores no menu e no Dashboard sem apagar metas nem alterar vínculos ou acessos.

## [1.39.0] - 2026-12-04

### Adicionado
- Menu Blogueiros / Bônus com receitas, prejuízos, saldo por período e busca no diário de lançamentos.
- Formulário com blogueiro ou campanha, casa, tipo, valor, quantidade opcional de DEPs, jogos, descrição e próxima observação.
- Lançamentos do diário aparecem no Histórico do Faturamento sem duplicação. Os prejuízos reduzem os totais, incluindo o resultado exibido no Dashboard e na Meta Global.

## [1.38.0] - 2026-11-28

### Adicionado
- Bloco de notas privado em Minhas Operações, com salvamento automático na conta, indicação do último salvamento e aviso caso a nota mude em outro aparelho ou aba.

## [1.37.0] - 2026-11-28

### Adicionado
- Em Operadores, lixeira reversível com consulta de relatórios, restauração e exclusão dos totais enquanto a meta estiver arquivada.
- Acompanhamento permite editar nome, prazo e link de metas não finalizadas. O histórico privado registra edições, arquivamentos e restaurações.
- O gestor pode registrar participação percentual por meta sobre o resultado positivo ou uma sobra informada manualmente. O painel separa a participação em metas finalizadas do resultado dos operadores e do faturamento pessoal.
- Filtro Vence em breve, aviso Sem acordo e identificação do único destinatário antes do envio.

### Alterado
- Operadores desvinculados ficam recolhidos no cadastro e fora do envio. Os vínculos podem ser restaurados e o histórico é preservado.

## [1.36.0] - 2026-11-27

### Adicionado
- Receitas manuais usam o catálogo da aba Plataformas para escolher a casa, sem repetir registros do calendário. A entrada manual e os vínculos históricos continuam disponíveis.
- O tipo opcional Montante ou DEP aparece no Histórico sem alterar os cálculos.
- Jogos anotados em receitas salvas reaparecem como atalhos no cadastro, exclusivos da própria conta.

## [1.35.0] - 2026-11-27

### Adicionado
- Receita manual com botão Hoje, casa da conta ou nome digitado, descrição e jogos. O Histórico permite buscar e consultar o lançamento completo.
- Quando a Meta Global é atingida, o painel mostra uma comemoração visual uma vez para a configuração atual.

### Segurança
- Edição, exclusão e vínculo de casas de receitas são validados dentro da conta autenticada. Os lançamentos anteriores são preservados.

## [1.34.0] - 2026-11-26

### Adicionado
- Em Metas recebidas e no acompanhamento do admin, filtros por situação com contadores e busca por casa ou plataforma. No admin também é possível filtrar por operador.
- Resumo individual e da equipe com a soma dos resultados das metas finalizadas, incluindo prejuízos e sem descontar o salário combinado.
- Card de resultado dos operadores no Dashboard do admin principal, separado do saldo pessoal e das receitas manuais de Faturamento.

## [1.33.0] - 2026-11-26

### Adicionado
- Operadores usa o catálogo de plataformas de Minhas Operações e sugere o prazo com a mesma regra, mantendo ajuste manual.
- Operadores podem pedir a correção de um relatório finalizado. O admin principal aprova a reabertura sem apagar os lançamentos.
- A Meta Global aceita dia, 7 dias, mês ou histórico acumulado e salva a configuração por conta. A meta de período não soma resultados de fora da vigência.

### Melhorado
- Visão Geral de Faturamento destaca a meta, mostra operações em andamento, horário da última sincronização dos relatórios e alertas de prazo e saldo negativo a partir dos dados salvos.
- O resultado da equipe continua separado. Faturamento mantém o lançamento manual por **+ Receita**, sem duplicar receitas automaticamente.

## [1.32.0] - 2026-11-26

### Adicionado
- Piloto de Operadores exclusivo do administrador principal: vínculo por e-mail, envio de metas CPA ou Recarga, planilha com salvamento automático e acompanhamento das metas, dos prazos e do resultado.
- Área Metas recebidas para contas vinculadas, com confirmação do baú e histórico de relatórios finalizados. O salário combinado fica apenas como informação da meta.

### Segurança
- Produção exige um segredo de sessão configurado. Dados do piloto ficam separados das operações pessoais e protegidos por vínculo no servidor.

## [1.31.3] - 2026-11-20

### Corrigido
- Após confirmar o baú, a finalização atualiza a tela assim que o banco responde, sem aguardar a notificação nem recarregar a lista de relatórios.
- Quando solicitado, relatório e meta são finalizados juntos. O diálogo indica o salvamento, bloqueia cliques duplicados e mantém os dados preenchidos caso seja necessário tentar de novo.

## [1.31.2] - 2026-11-20

### Desempenho
- Carrega os gráficos de Faturamento sob demanda, ao abrir Evolução com dados. A Visão Geral e o Histórico não baixam a biblioteca de gráficos.
- Evita consultas de notificação em edições de relatório que não geram aviso. Quando há aviso, busca somente o nome da meta vinculada, mantendo a entrega existente.

## [1.31.1] - 2026-11-20

### Corrigido
- Na planilha, Enter salva a edição e avança para a próxima linha na mesma coluna de Depósito, Redepósito, Saque ou Baú. Da última linha, o foco segue para o campo equivalente da linha nova, sem mudar os cálculos ou o salvamento.

## [1.31.0] - 2026-11-19

### Adicionado
- Edição direta em Reembolso, com valor recebido, prévia do resultado e conclusão da meta vinculada na mesma transação.
- Feed de avisos e jogos por plataforma entre contas, identificando autor pelo nome e data. Histórico privado não é republicado.
- Busca e paginação em Relatórios Finalizados; edição do link da conta-filha em Casas Finalizadas.

### Alterado
- Reutilização fica em Relatórios Finalizados. Casas Finalizadas mantém editar e apagar.
- Seletor de jogos exibe busca e inclusão manual antes das capas, com confirmação do baú preservada.
- Operação CPA retira a aba Progresso e o cartão lateral de porcentagem. Separa Agente / Blogueira do prazo e destaca a meta, inclusive Recarga.
- Menu lateral maior, logo no perfil e ação de recarregar dados no menu discreto do desktop. Criação de Meta e Recarga preservadas.

### Reversão
- Referência anterior: versão 1.30.7, commit `2d3ce82`. O esquema novo é aditivo; voltar o código não exige apagar colunas ou publicações. Versões antigas não incluem o valor de reembolso no resultado.

## [1.30.7] - 2026-11-18

### Corrigido
- Centraliza cabeçalhos, valores, campos e ações da tabela, além do conteúdo dos cartões. Padroniza rótulos e detalhes em 14 px, nomes em 20 px e métricas superiores em 32 px, mantendo valores laterais grandes, cores e botões de ação acessíveis.

## [1.30.6] - 2026-11-18

### Corrigido
- Reduz os valores das linhas e totais da tabela para 14 px e os campos da tabela para 16 px, sem diminuir os valores dos cartões laterais nem os títulos. Reorganiza as colunas e adapta o painel à largura disponível para evitar rolagem horizontal desnecessária no computador.

## [1.30.5] - 2026-11-18

### Alterado
- Suaviza o neon dos valores sem reduzir os tamanhos, destaca a linha da planilha ao passar o mouse ou focar as ações pelo teclado e melhora o contraste e os ícones de editar e excluir. Mantém as cores e os cálculos existentes.

## [1.30.4] - 2026-11-18

### Alterado
- Destaca os valores monetários com números de 24 px nas linhas, 26 px no total da tabela, 22 px nos campos e de 36 a 48 px nos cartões, mantendo as fórmulas e as cores.

## [1.30.3] - 2026-11-18

### Alterado
- Aumenta novamente a tipografia da planilha: números das linhas em 18 px, rótulos em 14 a 15 px e totais em 30 a 34 px, com o mesmo neon suave.

## [1.30.2] - 2026-11-18

### Alterado
- Amplia os textos, valores, campos e ações da planilha aberta com brilho discreto nas cores existentes. A tabela mantém rolagem horizontal no celular.

## [1.30.1] - 2026-11-17

### Alterado
- Melhora a leitura nas abas de Minhas Operações, com letras pequenas maiores e brilho discreto nos títulos, rótulos e totais nas cores atuais.

## [1.30.0] - 2026-11-17

### Adicionado
- Busca, filtros, modo compacto, resumo sem edição e atalho para o último relatório usado na sessão.
- Cartões mostram o progresso da Recarga, o estado do prazo e qual relatório está aberto. A ordem salva e a paleta atual foram preservadas.
- Controle para ocultar valores na Operação CPA, ações acessíveis no celular e confirmação de salvamento da planilha pelo servidor.
- Fade discreto entre páginas com suporte à preferência de movimento reduzido.

## [1.29.0] - 2026-11-17

### Adicionado
- Opção Recarga na criação e edição de casas. O formulário mostra uma única meta em reais e preserva Meta e Média dos cadastros CPA.
- Na Operação CPA, recargas exibem um cartão maior de Montante a atingir, sem contagem de depositantes, e o campo Salário recebido no lugar de Cooperação.

## [1.28.0] - 2026-11-16

### Adicionado
- Modo Organizar em Relatórios Criados, com setas para mover os cartões no computador e no celular. A sequência é salva por conta, sem mudar as cores ao mover.

## [1.27.1] - 2026-11-15

### Alterado
- Cada cartão em “Relatórios Criados” usa uma cor de fundo diferente para facilitar a identificação em todas as contas, mantendo as cores de lucro e prejuízo.

## [1.27.0] - 2026-11-13

### Adicionado
- Plataformas do administrador principal aparecem em todas as contas. Cada usuário pode cadastrar, editar e excluir suas próprias plataformas.

### Corrigido
- Calendário, painel inicial e seletor de rede da Nova Meta usam a mesma lista do servidor. Os cadastros já existentes continuam compartilhados.
- Jogos e aparência do painel são sincronizados entre contas. O administrador principal controla as configurações compartilhadas e o Painel Admin.
- Dados de contas, metas e relatórios só podem ser alterados pelo próprio usuário. As respostas de autenticação omitem os hashes de senha.

## [1.12.4] - 2026-06-19

### Corrigido / Alterado
- **Notificação de resumo do dia agora manda o LUCRO REAL** (metas finalizadas no dia + cooperação), não mais o resultado "cru" dos ciclos. Vale para o aviso das ~20h e o relatório das 23:59 — ambos com o lucro de verdade do dia.
- **Removido o "Lucro de Hoje" do Dashboard** (a pedido — ele volta a ser só pela notificação no celular).

## [1.12.3] - 2026-06-19

### Adicionado
- **"Lucro de Hoje" no Dashboard**: destaque no card "Lucro em Caixa" mostrando o **lucro real do dia** (relatórios finalizados hoje + receitas de hoje, já com cooperação) — o mesmo valor do período "Hoje" do Faturamento.

## [1.12.2] - 2026-06-19

### Adicionado
- **Ao reutilizar um relatório, pergunta se reativa a meta vinculada**: caixa de confirmação igual à de finalizar — "Sim (reativa relatório e meta)" ou "Não (só o relatório)". Se "Sim" e a meta estiver finalizada, ela volta de Casas Finalizadas para Operação CPA.

## [1.12.1] - 2026-06-19

### Adicionado
- **Ao finalizar um relatório, pergunta se finaliza a meta vinculada**: ao clicar em "Finalizar Relatório", abre uma caixa perguntando se quer finalizar **também a casa/meta** ligada — "Sim (finaliza os dois)" ou "Não (só o relatório)". Assim você decide caso a caso se a meta acabou junto.

## [1.12.0] - 2026-06-19

### Adicionado
- **Notificações agendadas (horário de Brasília)**:
  - **8h, 12h, 17h** → resumo dos lançamentos do dia (ciclos · metas finalizadas · lucro).
  - **23:59** → relatório do dia com **lucro real** (metas finalizadas + cooperação).
  - **Domingo 23:59** → resultado da semana. **Último dia do mês 23:59** → resultado do mês.
  - Mantido o resumo de ciclos das ~20h. Tudo enviado só para quem tem push ativo.
- **`finalizadoEm` no banco**: registra quando cada relatório foi finalizado (antes só no aparelho). Base para os resumos por período e para os filtros mensais funcionarem em qualquer aparelho. Migração automática do localStorage.
- **Filtro por mês em Relatórios Finalizados**: seletor de mês (não mistura mais os meses). Casas Finalizadas já tinha; Faturamento tem filtros de data + comparativo mensal.

### Notas
- O lucro dos resumos é o **lucro real** (com cooperação), por data de finalização — coerente com o "Lucro em Caixa".

## [1.11.4] - 2026-06-19

### Adicionado / Alterado (Chaves PIX)
- **Importar vários arquivos de uma vez, com o nome do arquivo como banco**: ao importar `.txt`, dá pra selecionar **vários** arquivos; as chaves de cada um já entram com o **banco = nome do arquivo** (ex.: `Nubank.txt` → banco "Nubank").
- **Detecção de tipo corrigida**: antes CPF e celular (ambos 11 dígitos) se confundiam. Agora distingue **CPF × telefone** (celular = DDD válido + '9'), trata fixo (10 díg.), +55 (12-13 díg.), além de email e chave aleatória (EVP).
- **Chaves salvas localmente**: a lista de chaves não some mais ao recarregar (persiste no aparelho).

## [1.11.3] - 2026-06-19

### Adicionado
- **Botão "Desfazer" na planilha do relatório**: recupera a última ação na tabela de depósito/saque — inclusive **linha excluída sem querer** (na lixeirinha de ação), edições de valor, etc. Guarda até 30 ações e dá pra retroceder várias vezes. Fica embaixo da tabela.

## [1.11.2] - 2026-06-19

### Adicionado
- **Auto-update (todos os usuários pegam as atualizações sozinhos)**: o app agora detecta quando uma nova versão foi publicada (comparando o hash do bundle do index.html publicado com o carregado) e **recarrega automaticamente** — sem o usuário precisar limpar cache. Não interrompe quem está editando (respeita a trava de edição) e avisa com um toast antes de recarregar. Resolve o "as atualizações não chegam para todos" (era cache do navegador/PWA de cada aparelho).

## [1.11.1] - 2026-06-19

### Corrigido
- **Desconexão automática "do nada" / login em vários aparelhos**: o `useAuth` deslogava e mandava pro login sempre que a query `auth.me` falhava — inclusive em **falhas temporárias** (servidor reiniciando durante um deploy, cold start do Fly, oscilação de rede). Agora **só desloga quando o servidor confirma que não há sessão** (resposta ok com usuário nulo); falhas temporárias **tentam de novo** (retry com backoff) e mantêm a sessão. Resultado: dá pra ficar logado em **vários aparelhos ao mesmo tempo** sem um derrubar o outro. Também blindado o servidor: a atualização de "último acesso" virou **não-fatal** (não derruba a sessão se a escrita falhar).

### Alterado
- **Dashboard**: o ícone $ foi movido para a **esquerda** (ao lado de "Lucro em Caixa") e o relógio ficou sozinho à direita.

## [1.11.0] - 2026-06-19

### Adicionado
- **Comparativo mensal no Faturamento**: card na Visão Geral com lucro do mês atual vs mês anterior, variação % e leitura de tendência (subindo/caindo).
- **Editar receita manual**: além de adicionar/excluir, agora dá pra **editar** uma receita (botão de lápis na lista; mutation `receitas.update`).

### Corrigido / Alterado
- **Prazo do relatório salvo no banco** (resolve risco de perda de dados): a coluna `prazo` voltou ao schema (criada via `ALTER` automático), o servidor persiste no create/update e há uma **migração única** que envia ao banco os prazos que só existiam no `localStorage`. Não se perde mais ao trocar de aparelho/limpar cache.
- **Transições de aba mais suaves**: unificadas as regras conflitantes de animação (fade + leve slide/scale com easing suave), troca mais ágil.
- **Polimento dos cards do Dashboard**: sombra colorida no hover, glow sutil, ícone com leve zoom e seta deslizando.

### Pendente (projeto à parte)
- **Modo claro completo**: o app é dark-first com centenas de estilos fixos; um modo claro 100% consistente é um trabalho dedicado (não incluído neste lote para não arriscar o tema escuro que funciona).

## [1.10.0] - 2026-06-19

### Adicionado
- **Receita manual (bônus) no Faturamento**: botão "+ Receita" (valor + descrição + data) para lançar ganhos avulsos (ex.: bônus de conta). Salvo no banco (sincroniza PC/celular) e soma no lucro total. Nova tabela `receitas` (auto-criada).

### Alterado
- **Histórico do Faturamento reformulado (por casa)**: agora mostra cada **casa finalizada** com depósito, saque, baú, cooperação e o **LUCRO REAL** (ciclos + cooperação). O total do período passou a ser o **lucro real** (casas + cooperação + receitas).
- **Removido o "prejuízo" enganoso**: o histórico antes somava só os ciclos (sem a cooperação), mostrando um "Resultado do período" negativo que não refletia a realidade da operação CPA. Removidos os cards de "Prejuízo"/"Resultado período" e os cards mensais de lucro vs prejuízo.

## [1.9.3] - 2026-06-19

### Corrigido
- **Modal "Editar Casa"**: depois de salvar a edição, o modal **não fechava** e virava o "Adicionar Casas" vazio (com "Salvar 0 Casas"). Agora fecha corretamente ao salvar.
- **Visual do formulário de edição de casa**: estava com campos "pelados" (sem rótulos). Agora tem os mesmos **rótulos e visual do formulário de criação** (Nome, Login, Senha, Meta, Média, Prazo, Link da Casa, Link da Conta-Filha).

## [1.9.2] - 2026-06-19

### Corrigido
- **Valores de ciclo "sumindo" ao salvar** (bug introduzido na 1.9.1): a atualização otimista mudava só a tela, mas não o cache interno do tRPC. Quando outra ação recarregava algo (criar/finalizar casa ou meta), o app reconstruía a lista a partir do cache antigo e os ciclos salvos sumiam. Agora cada atualização otimista também **sincroniza o cache** (`utils.<entidade>.list.setData`), e a criação de relatório anexa ao cache em vez de recarregar a lista toda. Sem mais sumiço.

## [1.9.1] - 2026-06-19

### Alterado (responsividade — resposta instantânea)
- **Comandos do painel agora respondem na hora** (atualização otimista). Antes, cada ação esperava o servidor responder **e recarregava a lista inteira** antes de atualizar a tela — por isso "Finalizar" e "salvar valores do ciclo" demoravam. Agora a tela muda **imediatamente** e a sincronização com o servidor acontece em segundo plano (sem `refetch` bloqueante da lista toda). Em caso de erro, reconcilia com o servidor automaticamente.
- Aplicado em: salvar valores de ciclo / cooperação, finalizar / reutilizar / deletar relatório, e finalizar / editar / deletar / restaurar casa.

## [1.9.0] - 2026-06-19

### Adicionado (lote de melhorias do roadmap)
- **Resumo diário no push**: à noite (~20h Brasil) chega um aviso "Hoje você lucrou R$ X em N ciclos" (acumula o resultado dos ciclos do dia no servidor, tabela `push_daily`; ajusta o total quando um ciclo é editado).
- **Opção "só no celular"**: toggle no rodapé do sino para não receber os avisos no PC (cada inscrição guarda se é `mobile`/`desktop`; o servidor não envia para desktops quando a opção está ligada).
- **Histórico de avisos no sino**: o servidor registra cada ciclo em `push_log` (com data) e o sino mostra os ciclos recentes junto das metas finalizadas e prazos.
- **Selecionar e finalizar vários relatórios de uma vez**: botão "Selecionar vários" na aba Relatórios, com checkbox nos cards, "Marcar todos" e "Finalizar selecionados".
- **Ordenação e paginação em Contas**: seletor de ordenação (mais recentes / maior valor / casa / usuário) e paginação de 12 por página.

### Alterado
- **Tema claro**: melhor contraste do texto secundário/muted (só afeta o modo claro). O app continua dark-first por design.

### Infra
- Ponto de restauração `v1.8.4-estavel` criado antes deste lote.
- Tabelas `push_daily`, `push_prefs` e `push_log` criadas automaticamente (sem migration manual).

## [1.8.4] - 2026-06-19

### Alterado
- **Ícone do app (tela inicial) com a coroa maior**: a coroa dourada foi ampliada (~1,42x) e centralizada, ocupando melhor o ícone. O fundo navy foi mantido porque o iPhone **não permite ícone de app transparente** (transparência vira fundo preto). Para ver o ícone novo no celular, é preciso remover e re-adicionar o app à tela inicial (cache do iOS).

## [1.8.3] - 2026-06-18

### Alterado
- **Regra do aviso de ciclo simplificada para o que o operador quer**: o gatilho agora é o **saque** (é o que gera o resultado). Quando o saque é preenchido → notifica lucro/prejuízo na hora. Se depois o operador **editar** (ex.: esqueceu o baú, ou mudou o saque) e o **resultado mudar**, **notifica de novo** com o valor atualizado. O depósito não é mais exigido para disparar (o que importa é o resultado). Exclusão de linha continua não disparando.

## [1.8.2] - 2026-06-18

### Alterado
- **Notificações push agora são disparadas no SERVIDOR** (antes era no cliente). As três notificações (meta iniciada, ciclo finalizado, meta finalizada) saem de `server/routers.ts` (mutations `relatorios.create`/`update`). Motivo: no cliente, o PWA do celular guardava versão antiga em cache e a notificação podia não disparar; além disso só funcionaria a partir do aparelho que fez a ação. No servidor (Fly.io) sempre roda a versão nova e entrega para todos os aparelhos do usuário — **confiável e independente do cache**.

## [1.8.1] - 2026-06-18

### Corrigido
- **Notificação de ciclo disparando cedo demais (falso prejuízo)**: antes o aviso saía assim que a linha era adicionada — quando só o depósito estava preenchido e o saque ainda era 0 — gerando "prejuízo" falso (ex.: `Ciclo 4: -R$ 983,00`). Agora um ciclo só notifica quando está **finalizado**: **depósito E saque preenchidos** (baú entra no cálculo se houver, mas é opcional). Dispara **uma única vez**, na transição de incompleto → completo. Exclusão de linha não dispara aviso.

## [1.8.0] - 2026-06-18

### Adicionado
- **Notificações push em tempo real no celular** (o pedido principal do operador): além dos avisos de prazo, o servidor agora dispara push **na hora** em 3 momentos da operação:
  - 🚀 **Meta iniciada** — ao criar um relatório.
  - 💰 / 🔻 **Lucro/Prejuízo por ciclo** — a cada nova linha da planilha (um **ciclo** = `saque − depósito − redepósito + baú`), mostrando o resultado daquele ciclo.
  - 🏁 **Meta finalizada** — ao finalizar, com o **lucro total** (soma dos ciclos + cooperação).
  - Implementado via nova mutation `push.notify` (`server/routers.ts`) chamada do `AppContext.tsx`; cada aviso usa **tag única** para não sobrescrever o anterior no celular.
- **Botão "Instalar app" (PWA)** + sincronização entre dispositivos + logo com brilho reforçado e transições suaves de página.

### Corrigido
- **Diagnóstico de push real**: antes o app dizia "ativado!" mesmo quando a entrega falhava. Agora `push.test` retorna o resultado real da entrega (`total`/`sent`/`failed`/`lastError`) e o sino mostra mensagem honesta: "veja o teste no aparelho", "inscrição não foi salva, abra pelo ícone" ou o erro de entrega. Facilita descobrir por que não chega no celular.
- **`tsconfig.json` sem `target`** (item #1 da auditoria): adicionado `"target": "ES2020"` + exclusão correta de `*.test.tsx`. Agora `npm run check` (tsc) fica **verde**. O build de produção não muda.
- **Abas de "Minhas Operações" cortadas no celular**: os botões encolhiam no flexbox e truncavam o texto ("OPERAÇ...", "CRIAÇÃO ME..."). Adicionado `shrink-0` — agora mantêm a largura e a barra rola de lado.
- **Painel de notificações cortado**: ao abrir para cima a partir do sino no rodapé da sidebar, o topo saía da tela. Agora calcula o espaço disponível, aplica `maxHeight` e usa layout flex (header/rodapé fixos, lista rola dentro) — nunca corta. **No celular** também travava na borda direita: agora a largura é calculada para caber na tela e a posição é presa dentro das bordas (horizontal e vertical).
- **Painel de notificações abrindo para o lado errado** quando o sino está na sidebar esquerda (abre para a direita).
- **Push sem SQL manual**: chaves VAPID via env/constante e tabela criada automaticamente (não precisa mais rodar SQL no Supabase para ativar push).
- **Varredura mobile geral**: corrige zoom indesejado e overflow horizontal.
- **Aviso diário de prazo** disparado às 12h UTC (~9h no horário do Brasil).

### Dívida técnica conhecida (ver `AGENTS.md` › Bugs conhecidos)
- Testes (`MobileButton`, `MobileNav`, `supabase`) falhando por setup do `@testing-library` e env vars ausentes localmente (excluídos do `tsc`, mas o `vitest` ainda quebra).
- Prazo dos relatórios ainda vive só em `localStorage` (coluna não existe no banco) — não sincroniza entre dispositivos.

### ⚠ Importante para o operador (push no celular)
- As notificações de **meta iniciada / ciclo / meta finalizada** são novas e só passam a chegar **após este deploy**.
- No **iPhone**: o push só funciona com o app **instalado na tela inicial** e **aberto pelo ícone** (modo standalone), com a permissão de notificação concedida **dentro do app instalado** (não no Safari). Exige iOS 16.4+.
- Para testar a entrega: abra o sino → "Ativar notificações no celular". Se aparecer erro de entrega, a mensagem agora diz o motivo real.

## [1.7.0] - 2026-06-15

### Adicionado
- **Notificações Push no celular (PWA)**: O site agora pode ser instalado como app no celular e enviar notificações **mesmo com o app fechado** (Web Push). Avisos automáticos de prazos das metas (vence hoje / vencidas) enviados diariamente pelo servidor. Botão "Ativar notificações no celular" no sino + notificação de teste.
- **Enter adiciona linha**: Na tabela do relatório, apertar Enter em qualquer campo da nova linha adiciona (igual ao botão Adicionar), com o foco mantido para entrada rápida.

### Corrigido
- **Sino de notificações sumindo**: O painel agora abre para cima quando o sino está no rodapé (antes abria para baixo e sumia fora da tela).

### Requer (uma vez)
- Rodar o SQL de configuração no Supabase (cria as tabelas de push e grava as chaves de segurança).

## [1.6.0] - 2026-06-09

### Adicionado
- **Sistema de Notificações**: Sino no topo (desktop e mobile) com contador de avisos. Mostra alertas de prazos das casas ativas — **vencidos**, que **vencem hoje** ou nos **próximos 2 dias** — com cores de urgência. Inclui "Marcar como lidas" e estado salvo (não fica avisando o que já foi visto).

### Alterado
- **Mobile**: Menu lateral (hambúrguer) redesenhado no tema navy+gold, com cabeçalho e itens maiores para toque. Inputs com fonte 16px (evita o zoom automático do iPhone). Rolagem suave por toque em tabelas. Tabela de relatório com largura mínima para rolar bem no celular.

### Corrigido
- **Duplicação de casas**: Adicionada proteção contra clique/envio duplo ao salvar casas.
- **Tabela de relatório bugando durante a edição**: Removido o auto-refresh de 7s que atrapalhava a digitação; numeração de linhas mais robusta. A atualização automática continua ao voltar para a aba e após cada ação.
- **Login/Senha da Casa**: Renomeados e com bloqueio de preenchimento automático do navegador.

## [1.5.0] - 2026-06-06

### Adicionado
- **Atualização em tempo real**: O site agora busca dados novos sozinho (a cada ~7s com a aba aberta, ao voltar para a aba e ao reconectar). Edições no calendário global, relatórios finalizados e o selo "Finalizado" aparecem automaticamente, sem clicar em "Atualizar".
- **Seletor de Rede na Criação de Meta**: Ao adicionar uma casa, escolhe-se a Rede (plataforma do calendário) ao lado de "Nome da Casa". O prazo é calculado na hora (data + contagem regressiva) e salvo na casa. Na Operação CPA, ao escolher a Meta, o prazo vem automaticamente — o seletor de Rede foi removido de lá.
- **Selo "Finalizado" na Meta**: Casa com relatório finalizado mostra um selo verde "✓ Finalizado" (a casa permanece na lista, apenas para referência).

### Alterado
- **Dashboard — Gasto/Despesa**: "Proxy (mês)" renomeado para "Gasto / Despesa (mês)" (soma geral). A linha de Gasto + Lucro Real virou dois mini-cards maiores e mais elegantes.
- **Footer da sidebar**: Card de usuário com avatar + botões Atualizar/Logout reorganizados.

### Corrigido
- **Cálculo de prazo**: Agora conta a partir do dia de lançamento real da plataforma (ocorrência mais próxima do dia da semana) + dias de prazo. Ex: VOY lança sábado; mesmo marcando no domingo, conta a partir do sábado. Corrigido também erro de fuso horário (off-by-one).
- **Dropdown de Redes bugado**: A lista aparecia atrás dos cards / com os cards vazando por trás. Reescrita em portal (camada acima de tudo) com fundo 100% sólido.
- Removido o traço final automático nos nomes de Meta.

## [1.4.0] - 2026-06-04

### Adicionado
- **Calendário de Plataformas GLOBAL e compartilhado**: O Gerenciamento de Plataformas (casas + prazos por dia) agora é salvo no banco de dados e **compartilhado entre TODOS os usuários** — atuais e futuros. Quando o admin adiciona, edita ou remove uma plataforma, a mudança aparece automaticamente para todos. Dashboard e Operação CPA leem dessa mesma fonte global.
- **Seed automático**: Na primeira inicialização (banco vazio), as 27 plataformas padrão são inseridas globalmente uma única vez.
- **Controle restrito ao admin**: Apenas o administrador pode adicionar/editar/remover plataformas globais (protegido no servidor via `adminProcedure`). Demais usuários visualizam em modo "Somente leitura".

### Notas sobre compartilhamento (importante)
- **Código / UI / layouts / funcionalidades**: Já são automaticamente globais — todos os usuários carregam o mesmo aplicativo. Qualquer melhoria publicada chega a 100% dos usuários no deploy, sem painel pessoal separado.
- **Dados financeiros (Faturamento, metas, lucros)**: Permanecem **privados por usuário** — cada operador vê apenas os próprios números.

## [1.3.0] - 2026-06-03

### Adicionado
- **Padronização visual completa (navy + gold)**: Todas as páginas e botões foram unificados na paleta do painel (`#070e20` / `#0f1e45` / `#d4a017`). Abas em estilo "pill" dourado, cards com fundo translúcido e bordas suaves.
- **Notificações Toast**: Todas as ações (restaurar, excluir, editar, finalizar, recuperar, exportar, esvaziar lixeira) agora exibem uma notificação elegante no **canto inferior direito**, em vez de `alert()` do navegador. Estilo navy+gold, com botão de fechar.
- **Dashboard — métricas clicáveis**: Cada card de métrica navega diretamente para a aba correspondente. "Casas Ativas" renomeado para "Operação CPA".
- **Dashboard / Faturamento — Gastos + Lucro Real**: Linha discreta exibindo gasto de proxy do período e lucro real (lucro − despesas).
- **Operação CPA — seletor de Meta e Redes**: Formulário de novo relatório com dropdown de Metas (casas) e dropdown elegante de Redes agrupado por dia da semana (carregado do Gerenciamento de Plataformas), preenchendo o prazo automaticamente com contagem regressiva.
- **Gerenciamento de Plataformas**: Página em Configurações com colunas por dia da semana, cores por dia, lixeira, edição e persistência. Sincroniza com o Dashboard em tempo real.
- **Gastos / Despesas** (antigo "Gasto com Proxy"): Redesenhada com categorias (Proxy, SMS, Postagem Instagram, Bot, VPS, Outros), cards de Custo do Dia / Mês e histórico colorido.
- **Chaves PIX — seleção múltipla**: Selecionar várias chaves para copiar ou apagar em lote.

### Alterado
- **Logo premium**: Coroa redesenhada com anel dourado, glow pulsante e brilho interno (sidebar, header mobile e modal de Apresentação).
- **Cards de relatório**: Maiores, com lucro centralizado e destaque, prazo com data + contagem regressiva.
- **Relatório (planilha)**: Redesign completo navy+gold — cards de Agente/Prazo, Meta, Link da Conta-Filha (agora exibindo o link real), tabela e painel lateral elegantes.
- **Footer da sidebar**: Card de usuário com avatar, botões Atualizar e Logout reorganizados de forma elegante.
- **Título da aba do navegador**: "Capital Prime Control".
- Removidos: botão de Tema, header "Dashboard CPA", traço final automático que aparecia em nomes de Meta (ex: "VOY 01 -").

### Corrigido
- **Erro 500 ao criar relatório**: A coluna `prazo` não existia no banco; removida do schema Drizzle e persistida via localStorage.
- **Erro 500 ao adicionar gasto**: Data enviada como objeto `Date` em vez de string `yyyy-MM-dd`.
- **Criar relatório**: Não exige mais o campo Agente, apenas a Meta.
- Campos numéricos da tabela e cooperação não mostram mais "0" — ficam vazios prontos para preenchimento.

## [1.2.0] - 2026-06-02

### Adicionado
- **Faturamento — Evolução & Histórico**: As abas Evolução e Histórico agora são funcionais com persistência via localStorage. É possível registrar o faturamento de cada mês (lucro, depósitos, saques, operações) e visualizar gráfico de área na Evolução e tabela completa no Histórico com totalização.
- **Faturamento — Apresentação**: O botão "Apresentação" exibe um modal premium com logo do sistema, lucro de hoje, 7 dias, mês atual e total acumulado com barra de progresso da meta.
- **Faturamento — Performance**: Cards de performance em tempo real com tendência positiva/negativa, lucro real do mês e alertas automáticos.
- **Relatorios — Seletor de Plataformas do Calendário**: No formulário de criação de relatório, é agora possível selecionar diretamente uma plataforma do calendário (VOY, WE, 888, etc.). Ao selecionar, o sistema: vincula automaticamente a casa ativa correspondente, calcula e exibe o prazo com contagem regressiva ao vivo, e pré-formata o nome como `VOY-[sufixo]` para identificação.
- **Calendário dentro de Configurações**: A aba Calendário foi movida para dentro de Configurações, limpando o menu lateral.
- **Link da Conta Filha no cadastro de casas**: O campo "Link da Conta Filha" agora aparece no início do formulário de adição de casas, eliminando a necessidade de editar após o cadastro.

### Alterado
- **Botão de Atualização**: Movido do canto inferior direito (floating) para o topo: na sidebar desktop (footer) e no header mobile. Removido de dentro das páginas.
- **Minhas Operações — ordem das sub-abas**: Reordenado para Operação CPA → Gerenciar Casas → Casas Finalizadas → Relatórios Finalizados.
- **Faturamento — Visual**: Cores alinhadas ao painel premium (navy + gold #d4a017). Removidos filtros "Todos Operadores" e "Todas Redes".
- **Casas Finalizadas — Filtro de Mês**: Design mais elegante com pills dourados, exibe somente meses que possuem casas.
- **Chaves PIX — Cores**: Paleta reestilizada para seguir o tema do painel (navy + gold) em vez de preto puro.
- **Configurações**: Removidas as seções de Logo, Nome do Aplicativo, Cor Primária e Armazenamento de Dados. Removida a aba de Importar/Exportar. Adicionada a aba de Calendário de Plataformas.
- **Gerenciar Casas — Formulário**: Campo "Meta" removido do cadastro. Modal com visual glassmorphism premium. Link da Conta Filha movido para o topo do formulário.

### Corrigido
- Header mobile recebe props `onRefresh`/`isRefreshing` corretamente.
- Sidebar desktop sem o ícone de Calendário (movido para Configurações).

---

## [1.1.0] - 2026-06-02

### Adicionado
- **Faturamento**: Nova aba adicionada ao menu lateral, incluindo um painel financeiro interativo para visão geral, evolução e histórico da receita. Adicionado também gráficos de rentabilidade, inteligência de operação ao vivo e definição de metas com layout Premium Dark.
- **Chaves PIX**: Novo gerenciador de importação de chaves em lote com detecção automática do tipo de chave (CPF, Telefone, Email, EVP). O painel suporta cópia rápida em massa, exportação para TXT e filtros com busca integrada.
- **Botão de Atualização Global**: Adicionado botão flutuante no canto inferior direito que recarrega suavemente a interface do sistema sem a necessidade de atualizar a aba do navegador completamente.

### Alterado
- **Minhas Operações**: O menu lateral e as funcionalidades foram reorganizados. O antigo menu "Gerenciar Casas" foi renomeado para "Minhas Operações" e agora agrupa internamente (via sub-abas) as páginas: *Operação CPA*, *Relatórios Finalizados*, *Casas Finalizadas* e *Gerenciar Casas* (formulário de edição). Essa mudança deixou o menu principal mais limpo e organizado.

## [1.0.0] - Versão Inicial
- Lançamento inicial da plataforma Capital Prime Control (RUAN DARK CPA).
- Sistema de controle de casas, relatórios, contas e configurações de tema.

---

> **Deploy**: Sempre que uma nova versão for lançada, lembre-se de fazer o push para o repositório e acionar o deploy na plataforma configurada (Vercel/Fly.io).
