// State machine owned exclusively by host. Sequence counters survive stage changes.
export type RescueSnapshot={down:[boolean,boolean];serial:[number,number];progress:number};
export class Rescue {
  down:[boolean,boolean]=[false,false];
  serial:[number,number]=[0,0];
  progress=0;
  reset(){this.down=[false,false];this.progress=0;}
  fall(slot:0|1){if(!this.down[slot]){this.down[slot]=true;this.progress=0;}}
  tick(dt:number,eligible:boolean):0|1|null {
    if(!eligible||this.down[0]===this.down[1]){this.progress=0;return null;}
    this.progress=Math.min(3,this.progress+Math.max(0,Math.min(dt,.15)));
    if(this.progress<3-1e-6)return null;
    const target=this.down[0]?0:1;
    this.down[target]=false;this.serial[target]++;this.progress=0;return target;
  }
  snapshot():RescueSnapshot{return {down:[...this.down],serial:[...this.serial],progress:this.progress};}
}
