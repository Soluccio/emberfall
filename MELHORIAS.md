# Melhorias implementadas (explícito)
1. Sentinela: corpo novo, pegada da besta corrigida (mira/disparo/caminhada).
2. Guardião: corpo, capacete e animações novos.
3. Corredor: lobo de cinzas V4 (cabeça/juba/orelhas/patas maiores que a V3).
4. Marca de Brasa: crítico marca 4s; outra arma ou aliado detona em área.
5. Procedural estrutural por seed: divisória, plataformas, fosso-ponte,
   anel-fechado; objetos por tema alinhados; mesma seed nos dois clientes.
6. (substituido pelo item 18: ash1 redesenhada do zero)
7. Lobby: Roleta da Forja (anvil + braseros), objetivo explicando estações.
8. Gambling — Roleta da Forja: segurar E aposta a arma equipada.
   10% jackpot lendário com TODOS os elementos alternando por tiro;
   25% sobe raridade; 35% reforja elemento; 30% perde a arma
   (ou volta comum se for a única).
9. Inimigos por bioma: Braseiro Vivo (lava/fogo, ash), Lobo do Pântano
   (veneno, jade), Para-raios (eletricidade, storm) nas waves das fases.
10. Roleta da Forja também nas lojas e salas de recuperação (não só lobby).
11. Fluxo por região: 2 arenas > loja > boss > sala de recuperação.
    Recuperação: +50% vida e munição cheia, uma vez por sala.
12. Balanceamento: Estilhaço 11>8 por fragmento, proc 12%>8%,
    falloff mais cedo (feedback do João: lendária apagava 3/4 da vida).
13. (substituido pelo item 19: Vyra dragao real)
14. Coop: botão "Jogar em dupla" visível também no HTML offline,
    avisando que precisa do link online (https) — antes sumia em file://.
15. Nove arquétipos de layout por seed: divisória, plataformas,
    fosso-ponte, anel-fechado, pátio central (Gunfire), canyon zigzag
    (Roboquest), arquibancada, salas gêmeas, ponte dupla.
16. Hitboxes dos props ajustadas ao visual (caixas/barris/muro/escombros
    estavam maiores que o objeto).
17. (substituido pelo item 19)
18. Mapas redesenhados do zero: ash1 cratera em espiral, jade1
    terraços de pântano, storm1 torre espiral (bounds/rotas/alturas novos).
19. Vyra usa modelo de dragão real Quaternius (CC0) animado.
20. ash2/jade2/storm2 redesenhados do zero; arenas de boss com
    plataformas/cobertura novas. Modelos externos: só gratuitos.
21. Modelos novos gratuitos (Quaternius CC0): Morcego da Tempestade
    (vigia), Slime do Pantano, Braseiro Vivo esqueleto animado.
22. Corredor: uivo de matilha buffa aliados proximos.
23. Sala de recuperacao DEPOIS do boss (ash/jade); Roleta da Forja
    cai animada onde o boss morreu (ponto alcancavel se preciso).
24. Auditoria rc.8: objeto procedural so entra se os 4 cantos tiverem
    o mesmo chao do centro (corrige prop voando na borda de
    plataforma/ponte/fosso); brasero da rota recebe a altura certa.
25. Modelos Quaternius testados para Corredor/Xama/Colosso/Para-raios
    (lobo/wizard/yeti/demonio) foram REJEITADOS pelo Sol: voltaram os
    modelos antigos, maiores e com cor saturada por elemento
    (Corredor 1,7m, Xama 2,0m, Colosso 3,5m machado 1,5x,
    Para-raios 2,05m), referencia Gunfire Reborn. Nao reintroduzir.
26. Colosso: corpo inteiro novo do zero (Knight.glb), tronco e ombros
    largos, elmo de magma com coroa de espinhos e faixas de brasa
    entre a armadura. Aguardando veredito do Sol jogando; Xama e
    Corredor so recebem o mesmo tratamento depois da aprovacao dele.
