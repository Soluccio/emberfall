// Forja das Comportas — planta fixa da arena de teste (candidata 0.11.1-forja.3).
// Sem geração procedural: coordenadas desenhadas à mão. Norte = -Z (saída),
// entrada ao sul. A fornalha central bloqueia a visão entrada -> saída;
// rota alta a oeste (rampa + passarela com pouca cobertura), rota baixa a
// leste (pilares e comportas com cobertura, saída lateral de flanco).
// Módulo puro (sem Three) para o teste automatizado usar a mesma planta.

export interface ForjaBox {
  x: number; z: number; w: number; d: number; y0: number; y1: number;
  kind: 'plataforma' | 'parede' | 'caixa' | 'fornalha' | 'cobertura' | 'pilar' | 'comporta' | 'portao';
  label?: string;
}
export interface ForjaRamp { x: number; z: number; w: number; d: number; dir: 0 | 1 | 2 | 3; y0: number; y1: number; label: string }

export const FORJA_BOUNDS = { x0: -19, x1: 19, z0: -24, z1: 24 };
export const FORJA_START: [number, number, number] = [0, 20, 0]; // x, z, yaw (olhando p/ -Z)
export const FORJA_PORTAL: [number, number] = [0, -21.5];
export const FORJA_VIGIA = { x: 8.5, z: -13.5, yaw: Math.PI * 0.82 };
export const FORJA_GALLERY_Y = 3.4;

const b = (x: number, z: number, w: number, d: number, y1: number,
  kind: ForjaBox['kind'], y0 = 0, label?: string): ForjaBox => ({ x, z, w, d, y0, y1, kind, label });

export const FORJA_BOXES: ForjaBox[] = [
  // --- fornalha central: bloqueia entrada -> saída e entrada -> Vigia ---
  b(0, -1, 13, 9, 7.6, 'fornalha', 0, 'Fornalha'),

  // --- rota alta (oeste): terraço + passarela norte, pouca cobertura ---
  b(-14.5, -4, 5, 26, FORJA_GALLERY_Y, 'plataforma', 0, 'Passarela oeste'),
  b(-2, -16.75, 30, 3.5, FORJA_GALLERY_Y, 'plataforma', FORJA_GALLERY_Y - 0.55, 'Passarela norte (ponte)'),
  b(-14, -15.6, 1.4, 1.4, FORJA_GALLERY_Y - 0.55, 'pilar', 0, 'Pilar da ponte'),
  b(-8, -15.6, 1.4, 1.4, FORJA_GALLERY_Y - 0.55, 'pilar', 0, 'Pilar da ponte'),
  b(8, -15.6, 1.4, 1.4, FORJA_GALLERY_Y - 0.55, 'pilar', 0, 'Pilar da ponte'),
  b(12, -15.6, 1.4, 1.4, FORJA_GALLERY_Y - 0.55, 'pilar', 0, 'Pilar da ponte'),
  b(-8, -18, 2.2, 1, FORJA_GALLERY_Y + 0.95, 'caixa', FORJA_GALLERY_Y, 'Caixa (cobertura alta)'),
  b(6, -18, 2.2, 1, FORJA_GALLERY_Y + 0.95, 'caixa', FORJA_GALLERY_Y, 'Caixa (cobertura alta)'),

  // --- alcova da saída: paredes laterais + portão de comportas travado ---
  b(-4.75, -21.25, 1.5, 5.5, 5.2, 'parede', 0, 'Parede da alcova'),
  b(4.75, -21.25, 1.5, 5.5, 5.2, 'parede', 0, 'Parede da alcova'),
  b(0, -18.5, 8, 0.8, 4.6, 'portao', 0, 'Portão da saída (abre ao derrotar o Vigia)'),

  // --- rota baixa (leste): zigue-zague entre pilares e comportas ---
  b(11, 10, 1.2, 6, 2.7, 'comporta', 0, 'Comporta de cobertura'),
  b(15, 3, 6, 1.2, 2.7, 'comporta', 0, 'Comporta de cobertura'),
  b(10.5, -4, 1.2, 6, 2.7, 'comporta', 0, 'Comporta de cobertura'),
  b(16, -8, 4, 1, 3.0, 'comporta', 0, 'Comporta de cobertura'),
  b(13.5, 14, 1.6, 1.6, 4.4, 'pilar', 0, 'Pilar'),
  b(16.5, -1.5, 1.6, 1.6, 4.4, 'pilar', 0, 'Pilar'),
  b(12, -7.5, 1.6, 1.6, 4.4, 'pilar', 0, 'Pilar'),

  // --- arena norte (luta): cobertura baixa esparsa ---
  b(-8, -10, 4, 1.2, 2.2, 'cobertura', 0, 'Mureta'),
  b(2, -12, 1.6, 1.6, 4.4, 'pilar', 0, 'Pilar'),
  b(-4, -14.5, 2.4, 2.4, 1.15, 'caixa', 0, 'Caixas'),
  b(13, -13, 2.4, 2.4, 1.15, 'caixa', 0, 'Caixas'),

  // --- praça da entrada ---
  b(-9, 12, 2.4, 2.4, 1.15, 'caixa', 0, 'Caixas'),
  b(8, 16, 2.4, 2.4, 1.15, 'caixa', 0, 'Caixas'),
];

export const FORJA_RAMPS: ForjaRamp[] = [
  // sobe para o norte até a passarela oeste (sem salto)
  { x: -14.5, z: 13, w: 5, d: 10, dir: 3, y0: 0, y1: FORJA_GALLERY_Y, label: 'Rampa da rota alta' },
  // desce da passarela norte para o flanco leste da arena (sem salto)
  { x: 15, z: -16.75, w: 4, d: 3.5, dir: 1, y0: 0, y1: FORJA_GALLERY_Y, label: 'Descida leste da passarela' },
];

// Pontos de referência das rotas (planta + teste de travessia sem salto).
export const FORJA_ROUTES = {
  entrada: [0, 20] as [number, number],
  alta: [[0, 20], [-10, 17], [-14.5, 16], [-14.5, 8], [-14.5, -6], [-14.5, -16.75], [-8, -16.75], [4, -16.75], [15, -16.75], [17, -13], [12, -11]] as Array<[number, number]>,
  baixa: [[0, 20], [6.5, 17.5], [14.5, 12], [14.5, 6], [11.5, 0.5], [14, -3], [13.4, -10.5], [11, -11.5]] as Array<[number, number]>,
  galeriaTiro: [-2, -15.4] as [number, number],   // vê e atira no Vigia
  baixaCobertura: [14.5, -5.5] as [number, number], // atrás de comporta: sem linha de visão
  flanco: [11, -11.5] as [number, number],
  portal: FORJA_PORTAL,
};
