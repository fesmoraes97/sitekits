# Site Kits do Brasileirão

Arquivo de consulta com os uniformes de cada jogo. O Instagram (@kitsbrasileirao) é a versão pocket; o site é a completa. O dono é designer, não programador: responda em português do Brasil, direto, sem jargão, e explique antes de fazer algo que não dê para desfazer.

## Estado atual (31/12/2026)
Construídos e testados, só em desenvolvimento na VPS, nada no ar: painel em `painel/` (login, cadastros, editor de jogo com prévia, estádios com imagem, backup no Drive) e site público gerado pelo painel (`painel/src/site/`, servido pelo nginx de `site/`), com imagens que piscam suave enquanto carregam. Arquivos de instalação prontos (`implantar.sh`, `docker-compose.yml`; passos no README), mas **não instalado**. Endereço provisório do site: `/provisorio` (escolha do dono em 31/12).
- Ambiente de teste: `./dev.sh` (painel em 127.0.0.1:3000, site em 127.0.0.1:3001; dados em `dados/`, fora do git). O dono está ensaiando a Copa 2026 ali (até o Grupo K em 31/12). Ainda não decidiu se esses dados vão para a instalação ou se começa do zero.
- Envio ao GitHub: pedir o ok a cada vez. Em 31/12 o push falhou (a VPS ficou sem acesso ao GitHub); o dono envia ele mesmo com um token digitado no terminal. Conferir `git status -sb`.
- Propostas ainda sem ok, para quando ele for criar a próxima competição: assistente de nova competição só com dados → planilha (times viram conferência no fim), planilha que cria os times que faltam e colar a planilha em vez de enviar arquivo.
- Depois, quando ele pedir: montar as planilhas dos Brasileirões 2025, 2026 e 2027. Ele não quer automação das artes por jogo nem prévia ao vivo no editor.
- Falta: envio de camisas em lote (depende de como as artes estão nomeadas). `instrucoes/prototipo/` continua como referência de telas e comportamento, não de código final.

Para ver, na pasta do projeto: `python3 -m http.server 8000 --bind 127.0.0.1 --directory instrucoes/prototipo` (no Windows, `python`), e abrir http://localhost:8000.

| Arquivo | O que é |
|---|---|
| `index.html` | Visualizador: escolhe a tela e mostra desktop e celular juntos. Não vai para o site |
| `site.html` + `site.js` | **Wireframe completo do site**, com todas as rotas |
| `painel.html` | **Painel de cadastro**, clicável, com prévia ao vivo |
| `jogo.html#carta` | Tela do jogo já com o visual final aprovado |
| `tabela.html#e` | Lista da rodada já com visual, só com escudos |
| `arara.html` | Arara com visual, primeiro teste |
| `camisa2d.js` | Giro da camisa em WebGL2. Modo `carta` em uso; `volume` guardado |
| `base.css`, `dados.js` | Estilo comum e dados de exemplo |

Pastas (dentro de `instrucoes/prototipo/`): `d/` camisas 2D, `f/` e `z/` quadros do 3D, `i/` logo, escudos, manequins e fonte Archivo.

## Mapa do site
- **Home:** competição em destaque com o logo do torneio, depois as competições por ano (2027, 2026, 2025). O destaque é automático pelas datas: a que está acontecendo; se nenhuma, a próxima, com contagem de dias. Na Copa Feminina, o Brasileirão aparece "Em pausa". Sem bloco de "Últimos jogos".
- **Competição:** pontos corridos (rodadas 1 a 38, com seletor e setas; abre na última rodada disputada) ou grupos + mata-mata.
- **Jogo**, com compartilhar, jogo anterior e próximo.
- **Clubes e seleções**, e a **página do time**: botões por torneio, **arara** com um cabide por jogo (abre sempre no primeiro jogo do torneio) e a lista "Jogo a jogo".
- **Página da camisa:** todos os jogos em que foi usada. Chega-se nela pelo tipo da camisa. O dono ainda não confirmou se fica.
- **Sobre** e **página não encontrada**. Busca de time no topo de todas as páginas.
- Menu só com Competições e Clubes e seleções. **Não existe aba Camisas** (o menu das telas antigas `jogo`, `tabela` e `arara` ainda mostra; ignorar).

## Decisões sobre os dados (30/12/2026)
- Mata-mata guarda prorrogação e pênaltis.
- Página da camisa fica fora por enquanto.
- Mudança de patrocínio na camisa (ex.: costas no Brasileirão) entra no acervo como nova versão da mesma camisa.
- Costas fazem parte do acervo (junto com a frente, por versão da camisa), não do jogo.
- Backup diário vai para o Google Drive, com no máximo 7 arquivos na pasta: o oitavo substitui o mais antigo. Na prática: 7 cópias do banco + subpasta `imagens` espelhada (só as novas sobem), porque 7 cópias completas com as artes estourariam os 15 GB grátis. Ligação com o Drive via rclone, na instalação (ver README).
- Sem serviço de e-mail pago: troca de senha por comando na VPS.
- Escudo é um só por time: se o clube mudar de escudo, o novo substitui e vale em todo o site, inclusive nos anos anteriores (sem escudo por competição).

## Regras de conteúdo
- **Para publicar jogo encerrado: placar, frente das duas camisas e o tipo de cada uma.** O resto é complemento, e o site **esconde o que não existe**, sem espaço vazio.
- **Costas são opcionais, camisa por camisa.** Com costas, a camisa gira (arrastar ou barra). Sem costas, fica parada e sem barra; o zoom continua, sem girar.
- Jogo futuro: horário no lugar do placar e camisa "A definir".
- Tipos, em maiúsculas: TITULAR, RESERVA, ALTERNATIVO, FOURTH, ESPECIAL. ESPECIAL leva o selo dourado.
- Costas: jogador com mais gols; no 0x0, a maior nota de linha no Sofascore. Desempate por quem marcou primeiro é sugestão, falta confirmar. Gol contra não conta.
- Brasileirão em 2D carta, porque cada fornecedora inventa um corte de manga ou barra. Copa Feminina provavelmente em 3D.
- Artes de frente e costas na mesma prancheta (proporção 2778x2500), mesma posição, fundo transparente, em PNG. Escudos e logos em SVG (de preferência) ou PNG. **Todo SVG enviado deve ser limpo de scripts.**
- Na tela do jogo: sem botão "ver costas", sem rótulos "Linha" e "Goleiro", gols em sanfona fechada, clique na camisa abre o zoom.

## Competições e o que já existe de arte
| Competição | Jogos | Tem | Dá para fazer depois |
|---|---|---|---|
| Copa do Mundo 2026 | 104 | frente, costas, manequim linha e goleiro, estádio, escudos | gols, arbitragem |
| Brasileirão 2026 | 380 | frente, manequim linha e goleiro, estádio, escudos | gols, arbitragem |
| Brasileirão 2025 | 380 | frente, manequim linha, estádio | gols, arbitragem, manequim goleiro, 4 escudos (Ceará, Fortaleza, Juventude, Sport) |
| Mundial de Clubes 2025 | 63 | frente, manequim linha, estádio | gols, arbitragem, manequim goleiro, 28 escudos |
| Brasileirão 2027 | 380 | ainda nada; começa em 27/01/2027 | frente e costas |
| Copa Feminina 2027 | 64 | ainda nada; 24/06 a 25/07/2027 | frente e costas |

Ordem sugerida de carga: Copa 2026, Brasileirão 2026, Brasileirão 2025, Mundial. Falta ver como as artes estão nomeadas para subir em lote.

## Painel
Feito sob medida, sem CMS de terceiros. O dono precisa cadastrar tudo sozinho. Telas: login, competições, nova competição (dados, times, planilha de jogos), jogos da rodada, jogo, camisas (acervo), clubes, backup, conta.
- Site publicado como páginas prontas: se o painel cair, o site continua no ar.
- Rascunho, prévia e envio em lote separado pelo nome (`pal-frente`, `pal-costas`, `pal-linha`, `pal-goleiro`, `arbitragem`).
- A frente pode vir do acervo ou ser própria do jogo (na Copa, traz os dados da partida).
- Guardar os originais e gerar versões leves para o site.
- Backup diário fora da VPS e botão para baixar tudo. Senha forte e limite de tentativas.

## Visual
Marinho #131428, limão #c7ff00, azul #2b2ff0, cinza #5b5d70. Fonte Archivo variável, títulos expandidos. Referência: `jogo.html` e `tabela.html`. **O visual ainda não foi aplicado às outras telas**; o dono pediu para esperar.

## Servidor
VPS na Hostinger: Ubuntu 26.04, 2 núcleos, 7,7 GB de RAM, 89 GB livres. Docker Swarm com Traefik v3, Portainer e o serviço `kits` (a retrospectiva).
- **Não alterar nem derrubar o serviço `kits`.** O novo sistema entra como serviço separado.
- Construir e testar **na própria VPS** (decisão do dono em 30/12/2026), isolado: nada no ar e o serviço `kits` intocado até a instalação. Instalação com snapshot antes e com o ok dele.
- O serviço `kits` é a retrospectiva (confirmado no docker-compose dela) e responde pelo domínio inteiro. No lançamento ele vai mudar de nome, e o redirect `/` → `/retrospectiva-2026/` do nginx dela sai. Até lá, o site novo fica num caminho provisório, como serviço separado, com `noindex`.
- Nunca pedir nem gravar senha, chave ou token em arquivo do projeto.

## Ordem de trabalho
1. Definir a estrutura dos dados (o que se cadastra uma vez e o que muda por jogo) e mostrar ao dono em linguagem simples.
2. Propor a tecnologia, com o porquê, e esperar o ok.
3. Construir painel e site localmente.
4. Ensaio: o dono cadastra alguns jogos da Copa 2026 sozinho.
5. Aplicar o visual às telas que faltam, quando ele liberar.
6. Instalar na VPS.

Times das Copas e do Mundial, datas e quase todos os placares do protótipo são de exemplo. Os da rodada 34 de 2026 vieram da web; conferir. `instrucoes/ferramentas/` tem os scripts que recortam os vídeos 3D de fundo magenta (ajustar os caminhos).
