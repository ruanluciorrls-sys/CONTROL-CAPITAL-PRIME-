# Faturamento: proposta para a próxima atualização

O núcleo da proposta entrou na versão 1.33.0, ainda sem publicação. Fazer uma prévia antes de publicar. A meta antiga deste navegador não foi apagada nem atribuída automaticamente a uma conta; a meta nova é configurada por conta.

## Prioridade 1: meta por período

- Hoje a Meta Global compara o alvo com o lucro de todo o histórico, mesmo com Hoje ou 7 dias selecionado.
- Separar o filtro de visualização da vigência da meta. Mostrar no card o intervalo exato, no fuso de Brasília, para não confundir uma meta de 7 dias com um filtro móvel de últimos 7 dias.
- Proposta inicial: meta diária para o dia escolhido; meta de 7 dias com data inicial e final; opção mensal. Não aproveitar lucro anterior à vigência.
- Mostrar alvo, resultado do período, quanto falta e, quando a meta for batida, quanto passou do valor. Sem previsão genérica em meses.
- Preservar a regra atual de resultado do Faturamento. O progresso deve usar o mesmo cálculo do resumo para o mesmo intervalo; não somar operações abertas como lucro confirmado. Meta antiga sem vigência não deve virar meta diária automaticamente.

## Prioridade 2: operação ao vivo e alertas

- Mostrar a hora da última atualização, operações em andamento e prazos próximos, sem misturar esses dados com o lucro confirmado. Não dizer Ao Vivo se a atualização estiver atrasada.
- Trocar o alerta genérico por avisos acionáveis: prazo de operação vencendo, meta vencendo sem atingir o alvo ou prejuízo confirmado no período. Quando não houver avisos, exibir uma mensagem clara e discreta.
- Corrigir a contagem de relatórios do card mensal: hoje ele usa o total do histórico com o rótulo de mês atual.

## Prioridade 3: visual e desempenho

- Manter a identidade azul-marinho e dourada, com leitura mais fácil: um resumo principal, Meta em destaque e alertas em uma faixa compacta. No celular, empilhar os blocos sem cortar textos.
- Manter os gráficos carregando só na aba Evolução. Evitar baixar relatórios inteiros apenas para mostrar contadores ou alertas.
- Validar troca Hoje/7 dias/Mês, virada do dia, períodos sem dados, prejuízo, alerta sem ocorrências e meta ultrapassada.
