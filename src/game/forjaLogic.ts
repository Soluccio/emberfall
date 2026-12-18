// Golpe do Vigia da Comporta — matemática pura (sem Three), compartilhada
// entre o jogo e o teste automatizado (tests/forja.mjs).
//
// Leitura em primeira pessoa: ele levanta a comporta, emite o aviso e marca
// uma faixa no chão; a direção acompanha o jogador no começo da preparação
// e TRAVA antes do impacto; a onda rasteira viaja pela faixa, respeita
// cobertura (linha de visão bloqueada = sem dano) e diferença de altura
// (sair da cota da onda = escapar). Depois do golpe o núcleo fica exposto.

export const IMPACT_PHASE = .45;  // contacto e rebote antes de expor o núcleo

export const GOLPE = {
  windup: 1.25,        // preparação total (sincronizada com o clipe Preparacao)
  track: 0.7,          // acompanha o jogador até aqui; depois a direção trava
  impact: 0.16,        // tempo do clipe Impacto até a comporta tocar o chão
  recovery: 1.8,       // recuperação com núcleo exposto (clipe Recuperacao)
  faixaLen: 19,
  faixaHalf: 1.35,     // meia-largura da faixa (2,7 m no total)
  waveSpeed: 14,
  waveDmg: 24,
  heightTol: 1.15,     // |pés do jogador - cota da onda| menor que isto = acerta
  range: 20,           // distância máxima para iniciar o golpe
  minRange: 3.2,
};

export interface Vec { x: number; y: number; z: number }
export interface LosWorld { los(a: Vec, b: Vec): boolean }

export interface Faixa { ox: number; oz: number; dx: number; dz: number; y: number; len: number; half: number }

/** Projeta um ponto na faixa: along = distância ao longo, lat = desvio lateral. */
export function faixaProj(f: Faixa, x: number, z: number): { along: number; lat: number } {
  const rx = x - f.ox, rz = z - f.oz;
  return { along: rx * f.dx + rz * f.dz, lat: -rx * f.dz + rz * f.dx };
}

export function dentroDaFaixa(f: Faixa, x: number, z: number, margem = 0): boolean {
  const p = faixaProj(f, x, z);
  return p.along > -0.5 && p.along < f.len && Math.abs(p.lat) < f.half + margem;
}

/**
 * A onda acerta o jogador quando a frente passa por ele?
 * - precisa estar dentro da faixa (lateral) e à frente da origem;
 * - a cota dos pés precisa estar perto da cota da onda (altura salva);
 * - cobertura entre a origem do golpe e o jogador bloqueia (LOS).
 */
export function ondaAcerta(f: Faixa, frente: number, jogador: Vec, mundo: LosWorld): boolean {
  const p = faixaProj(f, jogador.x, jogador.z);
  if (p.along < 0.4 || p.along > f.len) return false;
  if (Math.abs(p.lat) > f.half) return false;
  if (Math.abs(jogador.y - f.y) > GOLPE.heightTol) return false;
  if (frente < p.along) return false;
  const origem: Vec = { x: f.ox, y: f.y + 0.7, z: f.oz };
  const alvo: Vec = { x: jogador.x, y: jogador.y + 0.9, z: jogador.z };
  return mundo.los(origem, alvo);
}

/** Direção travada mira o jogador no instante da trava (não depois). */
export function direcaoPara(ox: number, oz: number, tx: number, tz: number): { dx: number; dz: number; yaw: number } {
  const dx = tx - ox, dz = tz - oz;
  const L = Math.hypot(dx, dz) || 1;
  return { dx: dx / L, dz: dz / L, yaw: Math.atan2(dx, dz) };
}

/** Gira `yaw` em direção a `alvo` no máximo `maxDelta` radianos. */
export function girarPara(yaw: number, alvo: number, maxDelta: number): number {
  let d = (alvo - yaw) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return yaw + Math.max(-maxDelta, Math.min(maxDelta, d));
}
