# TFT Consulta

App desktop (Windows) em overlay para consulta rápida de TFT: tier list de composições, unidades, traits, itens e confrontos entre comps no meta.

Fontes: MetaTFT (estatísticas de comps, filtro Platina+/Diamante+/Mestre+), TFT Academy (guias com posicionamento e plano de jogo) e uma base própria coletada pela API oficial da Riot.

MetaTFT e TFT Academy são lidos por endpoints internos não documentados (`api-hc.metatft.com/tft-comps-api/comps_data|comps_stats`, `tftacademy.com/api/tierlist/comps?set=19`), só para uso pessoal, com poucas requisições e cache de 3h (`app/sites.js`). Podem quebrar se os sites mudarem; nesse caso o app usa o último cache ou o snapshot embutido.

Todo o conteúdo é **estático** (calculado antes, a partir de partidas de alto elo). O app não lê a tela, o cliente nem o estado da partida, para respeitar a política de TFT da Riot (proibido overlay em tempo real e scouting de oponentes).

## Usar
1. Baixe e rode o instalador `TFT-Consulta-Setup-x.y.z.exe` da página [Releases](https://github.com/lejambre97/tft-consulta/releases/latest). Instale uma vez: o app se atualiza sozinho depois.
2. Atalhos: `Alt+Q` mostra/esconde, `Alt+W` transparência, `Alt+F` busca.
3. Jogue em **janela sem bordas** (borderless) para o overlay ficar por cima.
4. Aba Pós-jogo: em Ajustes, coloque seu Riot ID e sua chave da API. A chave fica só no seu PC.

## Atualizar os dados
Requer Node 22+.
```
cd collector
set RIOT_API_KEY=RGAPI-...         (PowerShell: $env:RIOT_API_KEY="RGAPI-...")
set NODE_USE_ENV_PROXY=1           (só se estiver atrás de proxy)
node collect-matches.mjs 400 br1 americas
node build-data.mjs
```
`collect-matches.mjs` baixa partidas ranqueadas Challenger/GM/Master pela API oficial e acumula em `data/matches.json`.
`build-data.mjs` junta com o Data Dragon (pt_BR) e gera `app/data/app-data.json` + ícones.

## Publicar uma versão nova
Aumente `version` em `app/package.json`, faça commit e crie a tag `vX.Y.Z`. O GitHub Actions monta o instalador e publica no Releases; os apps instalados baixam sozinhos.

## Desenvolver
```
cd app
npm install
npm start
npm run dist:win
```

## Como os números são calculados
- **Comp** = trait principal do tabuleiro + carry (unidade com mais itens). Comps com poucos jogos são descartadas.
- **Tier**: S (média ≤ 3,9), A (≤ 4,25), B (≤ 4,6), C.
- **Confrontos**: quando duas comps estão no mesmo lobby, % de vezes em que uma terminou na frente da outra.
- Limitações atuais: habilidades das unidades e descrições de traits do Set 19 ainda não estão nos arquivos públicos (Data Dragon/Community Dragon), e os augments não vêm mais nos dados de partida.
