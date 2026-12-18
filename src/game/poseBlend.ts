// Resample remote poses in arrival-time order rather than teleporting on each network response.
export type NetPose=[number,number,number,number];
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
export class PoseBlend{
  private packets:{pose:NetPose;at:number}[]=[];
  private delay=120;
  push(pose:NetPose,at:number,reset=false){
    const prev=this.packets[this.packets.length-1];
    if(reset||(prev&&Math.hypot(pose[0]-prev.pose[0],pose[1]-prev.pose[1],pose[2]-prev.pose[2])>10))this.packets=[];
    else if(prev){
      const gap=at-prev.at;if(gap<=0)return;
      this.delay+=(Math.min(195,Math.max(85,gap*.8))-this.delay)*.2;
    }
    this.packets.push({pose,at});
    if(this.packets.length>5)this.packets.shift();
  }
  sample(now:number,out:NetPose){
    const ps=this.packets;if(!ps.length)return false;
    const time=now-this.delay;let a=ps[0],b=a;
    for(let i=1;i<ps.length;i++){a=ps[i-1];b=ps[i];if(time<=b.at)break;}
    const span=b.at-a.at;
    // Tiny prediction only; never drift or keep running through a disconnection.
    const k=span>0?Math.max(0,Math.min(1+Math.min(55/span,.35),(time-a.at)/span)):1;
    for(let i=0;i<3;i++)out[i]=a.pose[i]+(b.pose[i]-a.pose[i])*k;
    out[3]=a.pose[3]+wrap(b.pose[3]-a.pose[3])*Math.min(1,k);
    return true;
  }
}
