import * as THREE from 'three';
import type { LabPropKind } from '../../content/dungeon/ch2Floors';
import type { LabState } from '../../sim/systems/labState';
import type { SimContext } from '../../sim/systems/simContext';
import { TILE_SIZE as T } from '../../sim/world/tileGrid';
import { Inlay, part, repeatDetail } from './inlay';

const iron=0x253c42, jade=0x28635c, gold=0xe5aa51, copper=0x995638, bone=0xe1d6ab;
const glass=0x78b7ad, green=0x8fde3c, violet=0xac60d4, orange=0xff8131, red=0xed4042;

function bench(kind: LabPropKind, b: Inlay) {
  if (kind === 'platform') {
    b.box(iron,0,0.055,0,1,0.11,1);
    for(let j=-2;j<=2;j++) b.box(jade,0,0.13,j*0.185,0.99,0.045,0.14);
    b.box(gold,0,0.14,0.43,0.95,0.05,0.04);
  } else if (kind === 'table' || kind === 'rack') {
    b.box(iron,0,0.43,0,0.9,0.78,0.75).box(copper,0,0.14,0,0.98,0.09,0.89)
      .box(jade,0,0.47,0.38,0.78,0.46,0.05).box(gold,0,0.61,0.43,0.19,0.05,0.055)
      .box(bone,0,0.86,0,0.99,0.14,0.95);
    const rows = kind === 'rack' ? 3 : 1;
    if(rows>1) for (const k of [-1,1]) b.box(iron,k*0.44,1.52,-0.27,0.076,1.52,0.11);
    for(let r=0;r<rows;r++) {
      const y=0.94+r*0.5;
      if(r>0) b.box(copper,0,y-0.046,0,1,0.085,0.68);
      for(let i=0;i<3;i++) {
        const x=(i-1)*0.28, h=0.21+(i+r)%3*0.052;
        b.box(glass,x,y+h/2,0,0.18,h,0.18).box([green,red,violet][(r+i)%3],x,y+0.072,0,0.2,0.144,0.2)
          .box(iron,x,y+h+0.038,0,0.08,0.09,0.08).box(gold,x,y+h+0.076,0,0.106,0.052,0.106);
      }
    }
  } else if(kind === 'glass' || kind === 'tank') {
    b.box(iron,0,0.15,0,0.94,0.3,0.91).box(gold,0,0.34,0,0.9,0.085,0.88)
      .box(jade,0,1.05,0,0.75,1.36,0.74).box(glass,0,1.09,0.12,0.64,1.15,0.59)
      .box(iron,0,1.78,0,0.89,0.17,0.89).box(copper,0,1.94,0,0.68,0.17,0.69)
      .box(0xc6fff3,-0.22,1.22,0.43,0.065,0.62,0.035);
    if (kind === 'tank') b.box(0x42773f,0,0.88,0.43,0.45,0.45,0.09)
      .box(green,0,1.05,0.48,0.34,0.18,0.052).box(gold,0.09,1.35,0.43,0.08,0.09,0.04);
    for(const k of [-1,1]) b.box(copper,k*0.38,1.06,0.28,0.063,1.31,0.091);
  } else if(kind === 'vat') {
    b.box(iron,0,1.05,0,0.98,2.1,0.98).box(jade,0,1.85,0,1,0.62,1)
      .box(copper,0,0.48,0,1,0.24,1).box(gold,0,2.23,0,1,0.15,1)
      .box(iron,0,2.4,0,0.72,0.21,0.72).box(green,0,2.51,0,0.48,0.06,0.48);
  } else {
    b.box(copper,0,1.08,0,0.46,2.16,0.51).box(gold,0,1.78,0,0.6,0.16,0.62)
      .box(iron,0,0.45,0.18,0.86,0.83,0.78).box(jade,0,0.45,0.56,0.71,0.67,0.12);
    for(let j=-1;j<=1;j++) b.box(green,0,0.45+j*0.16,0.63,0.54,0.06,0.05);
  }
}

const shapes = {
  disc: () => new THREE.CircleGeometry(1,32),
  circle: () => new THREE.RingGeometry(0.94,1,48),
  tide: () => new THREE.RingGeometry(1,1.085,64),
  box: () => new THREE.PlaneGeometry(2,2),
  arc: () => new THREE.CircleGeometry(1,26,-Math.PI/5,2*Math.PI/5),
  orb: () => new THREE.OctahedronGeometry(1,0),
};
type Shape = keyof typeof shapes;
type Batch = { mesh: THREE.InstancedMesh; used: number };
export class LaboratoryView {
  private tanks: Array<[number, THREE.Mesh]> = [];
  private batches = new Map<string,Batch>();
  private temp = new THREE.Object3D();
  constructor(private root: THREE.Group, private lab: LabState) {
    const sites = new Map<LabPropKind,Array<[number,number,number]>>();
    lab.layout.props.forEach(({kind,x,y},i) => {
      if (kind === 'tank') {
        const m=part('lab.tank',b=>bench('tank',b));
        m.position.set(x+0.5,0,y+0.5); root.add(m); this.tanks.push([i,m]); return;
      }
      const list=sites.get(kind) ?? [];
      list.push([x+0.5,0,y+0.5]); sites.set(kind,list);
    });
    for (const [kind, pts] of sites) {
      const b=new Inlay(); bench(kind,b); repeatDetail(root,b,pts);
    }
    // Follow the jagged north wall above each experimental bay.
    const wall = new Inlay();
    for (let x=2;x<lab.layout.cols-2;x++) {
      const yy=lab.layout.floorRects.filter(r=>x>=r.x0 && x<=r.x1).map(r=>r.y0);
      if(!yy.length) continue;
      const y=Math.min(...yy);
      wall.box(iron,x+0.5,2.38,y,1.01,0.34,0.36).box(copper,x+0.5,2.41,y+0.21,1.01,0.14,0.14)
        .box(gold,x+0.5,2.42,y+0.29,0.08,0.24,0.11);
      if (x%4===0) {
        wall.box(jade,x+0.5,1.23,y+0.08,0.62,2.44,0.51).box(gold,x+0.5,2.12,y+0.16,0.74,0.15,0.51)
          .box(iron,x+0.5,1.33,y+0.4,0.45,1.18,0.19).box(0x99eed5,x+0.5,1.33,y+0.52,0.23,0.86,0.075);
      }
    }
    root.add(wall.mesh());
  }
  private draw(shape: Shape, tint: number, alpha: number, x: number, y: number, w: number, h=w, angle=0, lift=0.048) {
    const key=shape+':'+tint+':'+alpha;
    let batch=this.batches.get(key);
    if(!batch) {
      const material=new THREE.MeshBasicMaterial({color:tint,transparent:true,opacity:alpha,depthWrite:false,
        toneMapped:false,side:THREE.DoubleSide});
      const mesh=new THREE.InstancedMesh(shapes[shape](),material,768);
      mesh.frustumCulled=false; mesh.renderOrder=alpha > 0.6 ? 5 : 4;
      batch={mesh,used:0}; this.batches.set(key,batch); this.root.add(mesh);
    }
    if(batch.used>=768) return;
    this.temp.position.set(x/T,lift,y/T);
    this.temp.rotation.set(-Math.PI/2,0,-angle,'YXZ');
    this.temp.scale.set(w/T,h/T,w/T);
    this.temp.updateMatrix();
    batch.mesh.setMatrixAt(batch.used++,this.temp.matrix);
  }
  update(sim: SimContext, time: number) {
    const lab=this.lab;
    for(const b of this.batches.values()) b.used=0;
    for(const [i,m] of this.tanks) m.visible=!lab.broken.has(i);
    for(const a of lab.areas) {
      const c=a.kind==='purple'||a.kind==='bell'?violet:a.kind==='red'?red:
        ['charge','smash','tile','blast'].includes(a.kind)?orange:green;
      const r=a.radius, x=a.x, y=a.y;
      const progress=a.delay>0 ? 1-a.delay/a.windup : 1;
      if(a.kind==='acid') {
        this.draw('disc',0x61aa22,0.62,x,y,r);
        this.draw('circle',green,0.86,x,y,r);
        this.draw('circle',0xe6ff85,0.72,x+Math.sin(x)*r*0.32,y+r*0.14,r*(0.13+0.08*Math.sin(time*4+x)));
      } else if(a.kind==='tile') {
        this.draw('box',orange,0.42,x,y,r-1);
        this.draw('box',0xffc04d,0.76,x,y,(r-2)*progress);
      } else if(a.kind==='charge'||a.kind==='jet') {
        const ang=a.kind==='jet'?a.angle*Math.PI/2:a.angle;
        this.draw('box',c,0.33,x+Math.cos(ang)*r/2,y+Math.sin(ang)*r/2,r/2,22,ang);
        this.draw('box',c,0.87,x+Math.cos(ang)*r*progress/2,y+Math.sin(ang)*r*progress/2,r*progress/2,3,ang);
        for(let i=0;i<7;i++) {
          const u=(time*0.78+i/7)%1;
          this.draw('orb',c,0.64,x+Math.cos(ang)*u*r,y+Math.sin(ang)*u*r,5,5,0,a.delay>0 ? 0.17 : 0.2+Math.sin(u*Math.PI)*0.72);
        }
      } else if(a.kind==='spray'||a.kind==='smash') {
        this.draw('arc',c,0.29,x,y,r,r,a.angle);
        this.draw('arc',c,0.48,x,y,r*progress,r*progress,a.angle);
      } else {
        this.draw('disc',c,0.28,x,y,r);
        this.draw('circle',c,0.94,x,y,r);
        this.draw('circle',c,0.8,x,y,r*progress);
        if(a.kind!=='bell') this.draw('orb',c,1,a.originX+(x-a.originX)*progress,a.originY+(y-a.originY)*progress,
          10,14,0,(1-progress)*1.7+Math.sin(Math.PI*progress)*2.6);
      }
    }
    for(const e of sim.enemies) {
      if(e.aiState==='fuse') {
        this.draw('disc',orange,0.28,e.x,e.y,110);
        this.draw('circle',orange,0.94,e.x,e.y,110);
        this.draw('circle',0xffcc58,0.88,e.x,e.y,110*(1-e.aiSubTimer));
      }
      if(e.lab?.buff || e.lab?.enraged) this.draw('circle',red,0.94,e.x,e.y,e.radius+10);
    }
    if(lab.tide && sim.activeBoss) {
      const {x,y}=sim.activeBoss;
      const edge=lab.tide;
      this.draw('tide',green,0.85,x,y,edge);
      // Fill only walkable perimeter tiles; avoid painting beyond the circular chamber.
      const grid=sim.floor!.grid;
      for(let j=1;j<grid.rows-1;j++) for(let i=1;i<grid.cols-1;i++) {
        if(grid.isSolidTile(i,j)) continue;
        const u=(i+0.5)*T,v=(j+0.5)*T;
        if(Math.hypot(x-u,y-v)>edge+5) this.draw('box',0x72bc26,0.5,u,v,20);
      }
    }
    for(const {mesh,used} of this.batches.values()) { mesh.count=used; mesh.instanceMatrix.needsUpdate=true; }
  }
  dispose() {
    for (const {mesh} of this.batches.values()) (mesh.material as THREE.Material).dispose();
    this.batches.clear();
  }
}
