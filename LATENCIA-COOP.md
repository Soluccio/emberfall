# Co-op: ideias pra IA diminuir latência (ordem de impacto)
1. Snapshot delta + quantização: enviar só o que mudou, posições em
   int16 relativos à arena, rotações em 1 byte. Menos bytes = menos fila.
2. Interpolação do convidado com buffer de 80-120ms e extrapolação
   curta (<=150ms) pra inimigos; nunca extrapolar dano/morte.
3. Predição local do próprio movimento (já parcial) + reconciliação
   suave; tiros do convidado com hitmarker otimista, dano confirmado
   pelo host (lag compensation: host rebobina posições ~100ms).
4. Tick adaptativo: 20Hz combate, 5Hz fora de combate; priorizar
   eventos (dano/morte/portal) sobre snapshots de posição.
5. Relay: preferir WebRTC direto (STUN) e só cair pra TURN/relay
   quando NAT bloquear; medir RTT e mostrar no lobby; escolher host
   pelo menor ping médio antes de começar.
6. Compressão de pacotes grandes (loot/seed) e envio único de layout
   por seed (já é determinístico: mandar só a seed, não o mapa).
7. Não sincronizar partículas/animação cosmética: cada cliente simula
   FX localmente a partir do evento.
