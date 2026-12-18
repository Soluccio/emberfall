# Emberfall — instruções pra IA que for aplicar/continuar
Base: 0.12.0-rc.6 + integrações aprovadas pelo Sol (tudo abaixo já
está aplicado nesta candidata; lista numerada completa em
`MELHORIAS.md`, itens 1–23). NÃO publicar sem autorização explícita
dele. Trabalhe numa cópia; incremente a versão de forma consistente
ao entregar.

Leia também, nesta ordem: `MELHORIAS.md`, `COMO-TRABALHAR-COMIGO.md`,
`LATENCIA-COOP.md`, `GIMMICKS.md` e `ANALISE-DIVERSAO-RC6.md`. Se
algum documento antigo deste pacote falar em stable 0.11.1/r12 como
base atual, ou em ash1 com "alcova leste + passarela", ele está
desatualizado: a base é a 0.12.0-rc.6 e os mapas foram redesenhados
do zero (item 18/20).

## Regras soberanas do Sol (não regredir)
- SEMPRE pesquisar antes de fazer: modelos melhores/bonitos na
  internet e como se faz level design de qualidade (referências
  dele: Gunfire Reborn e Roboquest), antes de construir qualquer
  coisa.
- Modelo externo só GRATUITO, de qualquer site (não só itch.io).
  Se cair num modelo pago, procure um parecido gratuito. Nunca
  compre sem autorização dele. Confira licença e credite.
- Mapa novo é planta nova de verdade (bounds, rotas e alturas
  próprios). Trocar objetos mantendo o layout está reprovado.
- Modelo não pode ser formas geométricas empilhadas; se der,
  procure modelo online parecido/melhor e use no lugar.
- Hitbox de objeto do cenário = tamanho do visual, nunca maior
  (feedback do João).
- Entregue tudo de uma vez, separado por partes, com prova visual
  quando possível, pra ele auditar. Declare o que é render de
  software e o que foi testado no jogo — nunca finja captura.
- Pacote pra outra IA vai completo e consistente por dentro:
  atualize estes documentos junto com o código, sempre.

## O que já está aplicado nesta candidata
1. Sentinela: corpo novo + pegada da besta (mira, disparo e
   caminhada). A linha do data.ts é obrigatória: gear
   pos [-0.28,0,0] rot [0,Math.PI/2,0] em handslot.r. Sem ela a
   besta volta a apontar pra esquerda.
2. Guardião: corpo, capacete e animações novos (SkWarrior.glb).
   Encaixes lâmina/escudo com rotação zero já estão certos.
3. Corredor: lobo de cinzas **V4** (ForgeBoar.glb), mesmos
   nós/clipes/colisão + **uivo de matilha** (buffa aliados
   próximos, anel laranja telegrafa). Não volte pra V3 nem pro
   corpo de caixas antigo.
4. Marca de Brasa (src/game/combat.ts): crítico de arma marca 4s;
   acerto elemental de outra arma ou do aliado (remote) detona em
   área. Preserve markT/markWeapon e o weaponId no registerHit.
5. Procedural (src/game/proceduralR11.ts): **nove arquétipos**
   estruturais por seed (divisória, plataformas, fosso-ponte,
   anel-fechado, pátio central, canyon zigzag, arquibancada,
   salas gêmeas, ponte dupla). Mesma seed = mesma planta nos dois
   clientes: nunca use Math.random no layout.
6. Mapas redesenhados do zero: ash1 cratera em espiral, jade1
   terraços de pântano, storm1 torre espiral; ash2 fundição em
   anel, jade2 templo afundado, storm2 reator em camadas; arenas
   dos 3 bosses com plataformas/cobertura novas.
7. Lobby/santuário: objetivo explicando as estações; Roleta da
   Forja visual (bigorna + braseros).
8. Gambling — Roleta da Forja (flow.ts, `gambleWeapon`): segurar E
   aposta a arma equipada. 10% jackpot lendário com TODOS os
   elementos alternando a cada tiro (`jackpot` em game.ts); 25%
   sobe de raridade; 35% reforja o elemento; 30% a forja consome
   a arma (se for a única, devolve comum quebrada). Não mude as
   chances sem o Sol pedir. A roleta existe no lobby, nas lojas,
   nas salas de recuperação **e cai animada onde o boss morreu**
   (se o local for inalcançável, cai no ponto alcançável mais
   próximo ou no centro da arena).
9. Fluxo por região: 2 arenas → loja → **boss → sala de
   recuperação** → próxima região (boss final encerra na vitória,
   sem sala depois). Recuperação: +50% vida e munição cheia, uma
   vez por sala. NÃO volte a sala pra antes do boss.
10. Inimigos por bioma nas waves: Braseiro Vivo (ash/lava, fogo,
    esqueleto animado Quaternius próprio), Slime do Pântano
    (jade, veneno, modelo Quaternius), Para-raios (storm,
    eletricidade). Morcego da Tempestade (vigia, voando, modelo
    Quaternius). Vyra usa o dragão Quaternius (CC0) animado —
    não volte às primitivas empilhadas.
11. Balanceamento: Estilhaço nerfada (dano/fragmento 11→8, proc
    12%→8%, falloff mais cedo) pelo feedback do João.
12. Coop: botão "Jogar em dupla" visível também no HTML offline,
    avisando que precisa do link online (https).

## Regras que não podem regredir
- Modelos aprovados não voltam ao procedural antigo; nada de peça
  empilhada sobre rosto/corpo; prova visual replica a montagem
  do jogo.
- Clipes: nomes, durações e hitFrac (Sentinela 0.3, Guardião 0.45).
- Coop: host autoritativo, loot/portais sincronizados, seed
  igual. Pra latência, siga `LATENCIA-COOP.md` e meça
  antes/depois; não sincronize partículas cosméticas.
- Layout procedural: planta muda de verdade por seed, objetos
  coerentes com o tema e fora de rotas/spawns/portal.
- Kargan continua primeiro boss; fases reconhecíveis.
- Roleta: ninguém fica desarmado (arma única volta comum quebrada).

## Como verificar antes de entregar
npm ci && npx tsc --noEmit && npm run build
node tests/guardian.mjs; node tests/sentinel.mjs;
node tests/room-links.mjs; node tests/rarity-shop.mjs
(tests/rusher-r12 e replay-r12 já falhavam por import na rc.6 original)
Declare o que foi testado e onde; render de software não é gameplay.
HTML final >20 MB: entregue dividido com .bat pra juntar.

## Próximos passos sugeridos (ordem)
1. Testar jogando (solo e dupla): mapas novos, queda da roleta no
   boss, Marca de Brasa, modelos novos e coop pelo link https.
2. Válvula de pressão e Contrato da Forja (ver `GIMMICKS.md`).
3. Inimigos novos: Sinoeiro Cego, Tecelã de Cinzas, Ímã de Sucata
   (detalhes em ANALISE-DIVERSAO-RC6.md).

## Atualizacao pos-rc.8 (18/12, itens 24-26 do MELHORIAS.md)
- Prop procedural voando: corrigido conferindo os 4 cantos do objeto
  contra o chao (proceduralR11.ts). Nao volte a usar so o centro.
- Sol REJEITOU lobo/wizard/yeti/demonio do Quaternius para
  Corredor/Xama/Colosso/Para-raios. Os arquivos *Q.glb podem estar na
  pasta, mas data.ts usa os modelos antigos (ForgeBoar, SkMage,
  Knight) maiores e saturados. Nao troque de volta sem ele pedir.
- Colosso atual: corpo novo largo + elmo de magma com coroa
  (Knight.glb, height 3.5, machado 1.5x). Veredito jogando pendente;
  nao aplique o mesmo padrao no Xama/Corredor antes da aprovacao.
- HTML dividido: as partes emberfall-colosso-html.aa/.ab/.ac juntam
  com juntar-colosso.bat (o .bat antigo procura outros nomes).
