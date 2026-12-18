# Auditoria Emberfall rc.8 (2026-12-18)
## Parte 1 — Objetos procedurais voando (causa achada)
O posicionamento usava so a altura do CENTRO do prop. Na borda de
plataforma/ponte/fosso, o centro esta no chao alto e o resto do objeto
fica suspenso. Braseros da rota nem recebiam altura. Estandartes sao
pregados nas bordas do mapa sem conferir se ha parede ali.
Correcao aplicada na nossa build: rejeitar prop se os 4 cantos nao
tiverem o mesmo chao do centro (tolerancia 0,35); brasero recebe a
altura do chao. Estandarte: manter so onde houver bloco alto na borda
(pendente de confirmacao visual).
## Parte 2 — Corredor
Lobo animado gratuito achado e baixado: Quaternius Ultimate Animated
Animals, CC0, via Poly Pizza (Gallop/Walk/Attack/Death/Idle).
Substituido na nossa build (WolfQ.glb). Recolorir pra cinza/brasa e
conferir escala/orientacao jogando = proxima rodada com seu veredito.
## Parte 3 — Modelos (estado)
Sentinela/Guardiao: aprovados. Vyra dragao, Morcego, Slime, Braseiro:
novos, aguardando veredito jogando. Xama/Colosso/Para-raios: modelos
KayKit antigos com cor propria — candidatos a troca gratuita
(Quaternius Ultimate Monsters CC0: wizard/demon/yeti).
## Parte 4 — Cenarios
6 arenas + 3 boss redesenhados e aprovados. Risco restante: props
procedurais (parte 1) e hitbox em plataforma alta.
## Parte 5 — Sistemas
Marca, Roleta (4 lugares + queda no boss), recuperacao pos-boss,
uivo, Estilhaco nerfada: implementados. Coop rc.8: relay com
cadencia adaptativa (Astra); latencia real nao medida.
