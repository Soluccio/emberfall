import {useState} from 'react';
import {ENEMIES} from '../game/data';

const enemies = {
  guardiao: ['Linha de frente', 'Avança em grupo; os seguintes buscam ângulos de flanco.', 'Use espaço lateral e saia do alcance do corte.'],
  sentinela: ['Atiradora', 'Recua se você chega perto. A mira acompanha seu movimento antes do disparo.', 'Quebre a linha de visão ou desvie quando o traço da mira engrossar.'],
  corredor: ['Investida', 'Agacha antes de disparar em linha reta. Não atravessa paredões nem buracos.', 'Saia da faixa marcada. Ataque depois que a investida perder força.'],
  xama: ['Suporte e veneno', 'Conjura para fortalecer aliados próximos; sem aliados, lança um projétil tóxico.', 'Priorize o Xamã e não deixe o grupo manter o controle do espaço.'],
  colosso: ['Elite blindada', 'Avança devagar e marca no chão o golpe de área à frente.', 'Contorne o círculo e mire no núcleo exposto no peito.'],
  vigia: ['Controle de área', 'Flutua e pune quem fica na mesma posição com raios sucessivos.', 'Continue se movendo e observe as marcas no chão.'],
} as const;

const bosses = {
  kargan: ['Kargan, o Forjador', 'Templo das Cinzas', 'Onda de fogo, martelada, investida e brasas. O núcleo pulsa durante a preparação.', 'Pule a onda, saia da faixa da investida e aproveite o atordoamento para mirar no núcleo.'],
  vyra: ['Vyra, a Serpente de Jade', 'Jardins de Jade', 'Projéteis tóxicos, poças, investida e impacto no chão. O corpo é protegido.', 'Saia da marca móvel e mire na cabeça durante a recuperação.'],
  aetherion: ['Aetherion, o Núcleo Partido', 'Cidadela da Tempestade', 'Raios marcados no chão, salvas elementais e feixe giratório na segunda fase.', 'Use os espaços entre as marcas e ataque após a onda elétrica ou o feixe.'],
} as const;

type DossierKey=keyof typeof enemies|keyof typeof bosses;
const ids=[...Object.keys(enemies),...Object.keys(bosses)] as DossierKey[];
const format=(n:number)=>n.toLocaleString('pt-BR');
export function CreatureDossier({initial,onClose}:{initial:string;onClose:()=>void}){
  const [id,setId]=useState<DossierKey>(ids.includes(initial as DossierKey)?initial as DossierKey:'guardiao');
  const enemy=enemies[id as keyof typeof enemies], d=ENEMIES[id];
  const boss=bosses[id as keyof typeof bosses];
  return <section className="dossier-overlay" aria-label="Fichas de combate">
    <div className="dossier-card plate" role="dialog" aria-modal="true" aria-labelledby="dossier-title">
      <div className="dossier-head"><div className="label" id="dossier-title">Fichas de combate · 09</div><button className="btn ghost" autoFocus onClick={onClose}>Fechar fichas</button></div>
      <label className="dossier-picker">Personagem <select value={id} onChange={e=>setId(e.target.value as DossierKey)}>{ids.map(k=><option key={k} value={k}>{ENEMIES[k]?.name||bosses[k as keyof typeof bosses][0]}</option>)}</select></label>
      <h2 className="disp">{d?.name||boss?.[0]}</h2>
      {d&&enemy&&<><div className="label">{enemy[0]}</div>
        <dl><div><dt>Vida base</dt><dd>{format(d.hp)} PV</dd></div><div><dt>Dano base</dt><dd>{format(d.dmg)}</dd></div><div><dt>Alcance</dt><dd>{format(d.range)} m</dd></div><div><dt>Velocidade</dt><dd>{format(d.speed)} m/s</dd></div><div><dt>Preparação</dt><dd>{format(d.windup)} s</dd></div><div><dt>Recuperação</dt><dd>{format(d.recover)} s</dd></div></dl>
        <p>{enemy[1]}</p><p><strong>Como reagir:</strong> {enemy[2]}</p>
      </>}
      {boss&&<><div className="label">Chefe · {boss[1]}</div><p>{boss[2]}</p><p><strong>Como reagir:</strong> {boss[3]}</p></>}
      {id==='kargan'&&<div className="dossier-additions">
        <strong>Martelo Bumerangue · fase 1</strong><p>Saia da curva de ida e volta; não volte para a linha antes de o martelo retornar.</p>
        <strong>Corrente de Escória · fase 2</strong><p>Saia da faixa com um desvio lateral ou fique atrás de cobertura. Se for puxado, ainda dá tempo de escapar da martelada.</p>
      </div>}
      {id==='vyra'&&<div className="dossier-additions">
        <strong>Ovos de Jade · fase 1</strong><p>Quebre os ovos antes de chocarem e mantenha distância da poça que deixam.</p>
        <strong>Espiral de Constrição · fase 2</strong><p>Procure a abertura junto à cauda e saia pelo vão antes de o círculo fechar.</p>
      </div>}
      {id==='aetherion'&&<div className="dossier-additions">
        <strong>Eclipse Gravitacional · fase 2</strong><p>Use os pilares ou dê um dash contra a atração. Observe as marcas dos estilhaços.</p>
        <strong>Espelho Partido · fase 2</strong><p>A coroa denuncia o núcleo real. Acerte-o três vezes para dissipar as cópias.</p>
      </div>}
      {id==='vigia'&&<div className="dossier-additions" aria-label="Golpes adicionais da Vigia">
        <strong>Salto Relâmpago · segunda arena da Tempestade</strong><p>Saia do círculo de chegada antes da descarga.</p>
        <strong>Prisão Estática · segunda arena da Tempestade</strong><p>Saia do triângulo ou destrua um pilão. Dentro, você perde velocidade; os vértices recebem raios.</p>
      </div>}
      {id==='xama'&&<div className="dossier-additions" aria-label="Golpes adicionais do Xamã">
        <strong>Totem de Jade · segunda arena de Jade</strong><p>O círculo de jade mostra a área do pulso. Destrua o totem para impedir a cura dos inimigos.</p>
        <strong>Névoa do Ritual · segunda arena de Jade</strong><p>Saia da névoa. O brilho e o sino indicam onde o Xamã vai reaparecer.</p>
      </div>}
      {id==='colosso'&&<div className="dossier-additions" aria-label="Golpes adicionais do Colosso">
        <strong>Placa Arremessada · segunda arena de Jade</strong><p>Saia do círculo de impacto e acerte o núcleo enquanto a armadura estiver aberta.</p>
        <strong>Terremoto em Anel · primeira arena da Tempestade</strong><p>Pule por cima da onda que se expande pelo chão.</p>
      </div>}
      {id==='corredor'&&<div className="dossier-additions" aria-label="Golpes adicionais do Corredor">
        <strong>Sacudida de Brasas · Coração da Fundição</strong><p>Quando a crina acender durante a corrida, não persiga de perto: brasas caem atrás dele.</p>
        <strong>Investida com Ricochete · segunda arena de Jade ou Tempestade</strong><p>Faíscas e um aviso metálico anunciam a mudança de direção. Saia da nova faixa antes que ele volte a correr.</p>
      </div>}
      {id==='sentinela'&&<div className="dossier-additions" aria-label="Golpes adicionais da Sentinela">
        <strong>Leque de Virotes · Coração da Fundição</strong><p>Três linhas avisam onde a salva passa. Use cobertura ou desvie no disparo.</p>
        <strong>Sino-armadilha · Jardins de Jade</strong><p>Atire no sino antes de entrar no círculo. Se disparar, ele deixa você mais lento e marcado.</p>
      </div>}
      {id==='guardiao'&&<div className="dossier-additions" aria-label="Golpes adicionais do Guardião">
        <strong>Avanço de Escudo · Coração da Fundição</strong><p>O escudo e a faixa dourada anunciam a investida. Desvie de lado e ataque pelas costas.</p>
        <strong>Juramento do Estandarte · Jardins de Jade</strong><p>O círculo dourado mostra a área do estandarte. Destrua-o ou se afaste.</p>
      </div>}
    </div>
  </section>;
}
