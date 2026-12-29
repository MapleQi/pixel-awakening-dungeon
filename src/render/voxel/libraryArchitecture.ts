import * as THREE from 'three';
import type { GeneratedFloor } from '../../sim/world/dungeonGen';
import { TileType, type TileGrid } from '../../sim/world/tileGrid';
import { Inlay, repeatDetail } from './inlay';

const walnut = 0x462634, cedar = 0x8c4730, oak = 0xc07a46, brass = 0xd39b4f, gold = 0xffda82;
const night = 0x162538, teal = 0x225762, red = 0x79273c;
const sides = [-1, 1];
type Site = [number, number, number];

// A continuous stepped cornice and tall, recessed lancets. Only the north-facing
// backdrop grows taller; the foreground parapet stays below the player's feet.
export function addGalleryWall(root: THREE.Group, grid: TileGrid, academy: boolean, floor = 1) {
  const capitals: Site[] = [], windows: Site[] = [], pilasters: Site[] = [], low: Site[] = [];
  const surface = (x: number, z: number) => {
    const tile = grid.get(x,z);
    return tile === TileType.FLOOR || tile === TileType.BOOKSHELF || tile === TileType.PILLAR;
  };
  for (let z=0; z<grid.rows; z++) {
    let run = 0;
    for (let x=0; x<grid.cols; x++) {
      if (grid.get(x,z) !== TileType.WALL) { run = 0; continue; }
      const p: Site = [x+0.5,0,z+0.5];
      if (surface(x,z+1)) {
        capitals.push(p);
        if (!academy) {
          if (run%5 === 0) pilasters.push(p);
          if (run%5 === 2 && surface(x+1,z+1) && grid.get(x+1,z) === TileType.WALL) windows.push(p);
        }
        run++;
      } else {
        if (grid.get(x,z-1) === TileType.FLOOR) low.push(p);
        run = 0;
      }
    }
  }
  if (academy) {
    // Perfectly symmetric north wall pilasters & stained-glass lancets around hall centerline (cols / 2 = 14.0)
    const wallZ = 1.5;
    for (const px of [2.5, 7.5, 11.15, 16.85, 20.5, 25.5]) pilasters.push([px, 0, wallZ]);
    for (const wx of [4.3, 9.3, 18.7, 23.7]) windows.push([wx, 0, wallZ]);
  }
  repeatDetail(root, new Inlay().box(walnut,0,2.26,0,1,0.28,1.08)
    .box(brass,0,2.32,0,1,0.034,1.117).box(cedar,0,2.464,0,1,0.142,1.2)
    .box(walnut,0,0.17,0.5,1,0.29,0.15).box(oak,0,0.32,0.515,1,0.05,0.13), capitals);
  repeatDetail(root, new Inlay().box(cedar,0,0.292,0,1,0.091,1.03)
    .box(brass,0,0.346,0,1,0.025,0.071), low);
  const post = new Inlay().box(walnut,0,1.28,0.555,0.325,2.56,0.31)
    .box(oak,0,1.27,0.723,0.114,2.22,0.045);
  for (const y of [0.32,1.98,2.21]) post.box(brass,0,y,0.56,0.47,0.099,0.44);
  post.box(cedar,0,2.5,0.36,0.55,0.35,0.852).box(brass,0,2.706,0.36,0.65,0.076,0.91);
  repeatDetail(root,post,pilasters);
  const frame = new Inlay().box(walnut,0,1.24,0.55,1.37,1.86,0.12)
    .box(night,0,1.43,0.622,1.16,1.97,0.051)
    .box(walnut,0,0.405,0.646,1.53,0.165,0.395)
    .box(brass,0,0.488,0.646,1.5,0.039,0.407);
  const glass = new Inlay();
  const colours = academy ? [0x426b9a,0x96deed,0xffc974] : floor >= 7 ? [0x614576,0xb47996,0xffb45b]
    : floor >= 5 ? [0x29457e,0x5889c9,0x89e7ee] : [0x265674,0x4995a4,0xe9b76b];
  for (const s of sides) {
    frame.box(brass,s*0.604,1.332,0.68,0.072,1.763,0.083)
      .box(brass,s*0.306,2.46,0.671,0.083,0.87,0.086,s*0.785);
    for(let j=0; j<3; j++) {
      const h=2.046-j*0.193;
      glass.box(colours[(j+1)%2],s*(0.095+j*0.188),0.536+h/2,0.664,0.166,h,0.035);
    }
    frame.box(walnut,s*0.285,1.22,0.701,0.043,1.488,0.047,s*0.418)
      .box(walnut,s*0.285,1.22,0.701,0.043,1.488,0.047,-s*0.418);
  }
  frame.box(brass,0,1.31,0.699,0.036,1.636,0.037).box(walnut,0,1.97,0.702,1.145,0.045,0.052)
    .box(night,0,1.79,0.73,0.462,0.462,0.046,0.785);
  glass.box(colours[2],0,1.79,0.763,0.304,0.304,0.029,0.785)
    .box(0xfff1ba,0,1.79,0.791,0.09,0.584,0.039).box(0xfff1ba,0,1.79,0.79,0.48,0.079,0.04);
  repeatDetail(root,frame,windows);
  repeatDetail(root,glass,windows,true);
}

export function addBookcases(root: THREE.Group, sites: Array<[number,number]>) {
  const frame = new Inlay().box(walnut,0,0.93,0,0.88,1.74,0.68);
  for(const s of sides) {
    frame.box(cedar,0.431*s,0.935,0,0.096,1.77,0.92)
      .box(oak,0.43*s,0.96,0.467,0.048,1.66,0.036);
    for(const y of [0.216,1.654]) frame.box(brass,0.43*s,y,0.47,0.115,0.108,0.058);
  }
  for(const y of [0.105,0.658,1.216,1.789]) frame.box(cedar,0,y,0,0.979,0.112,0.967)
    .box(oak,0,y+0.027,0.487,0.953,0.037,0.028);
  frame.box(walnut,0,1.879,0,0.993,0.087,0.99).box(oak,0,1.934,0,0.922,0.033,0.851)
    .box(cedar,0,1.957,0,0.819,0.028,0.734).box(brass,0,1.98,0,0.225,0.025,0.225,0,0,0.785);
  const coords: Site[] = sites.map(([x,z])=>[x+0.5,0,z+0.5]);
  repeatDetail(root,frame,coords);
  const jackets = [0xc26a3e,0x396293,0x9b3942,0x218279,0xcf943c,0x64415f,0x35576d];
  for (let variant=0; variant<3; variant++) {
    const books=new Inlay();
    for (let row=0; row<3; row++) for(let i=0;i<6;i++) {
      const seed = (row*17+i*31+variant*23);
      const h=0.314+(seed%5)*0.023, x=(i-2.5)*0.124, y=0.163+row*0.555, z=0.383+(seed%3)*0.012;
      books.box(jackets[seed%7],x,y+h/2,z,0.111,h,0.129)
        .box(seed%3===0 ? gold : brass,x,y+h-0.075,z+0.067,0.085,0.029,0.016);
      if (seed%3===1) books.box(gold,x,y+0.068,z+0.067,0.094,0.02,0.016);
    }
    repeatDetail(root,books,coords.filter((_,i)=>i%3===variant));
  }
}

export function addLibraryRunner(root: THREE.Group, floor: GeneratedFloor) {
  const { grid, floorIndex, floorDef } = floor;
  const centre = floorDef.spawnTile.ty;
  const carpet = floorIndex === 4 || floorIndex === 8 ? red : floorIndex >= 5 ? 0x293656 : teal;
  const thread = 0xc0894f;
  const runner = new Inlay();
  for (let x=2;x<grid.cols-2;x++) {
    if ([centre-1, centre, centre+1].some(z=>grid.get(x,z)!==TileType.FLOOR)) continue;
    const mid=x+0.5, z=centre+0.5;
    runner.box(carpet,mid,0.022,z,1,0.012,1.724);
    for (const s of sides) {
      runner.box(thread,mid,0.031,z+0.786*s,1,0.006,0.059)
        .box(thread,mid,0.031,z+0.664*s,1,0.006,0.019);
      if (x%2===0) runner.box(brass,mid,0.035,z+0.663*s,0.094,0.005,0.094,0,0,0.785);
    }
    if (x%5===0) runner.box(brass,mid,0.032,z,0.531,0.008,0.531,0,0,0.785)
      .box(carpet,mid,0.038,z,0.422,0.008,0.422,0,0,0.785)
      .box(thread,mid,0.044,z,0.163,0.008,0.163,0,0,0.785);
  }
  const cloth = runner.mesh();
  cloth.castShadow = false;
  root.add(cloth);
}
