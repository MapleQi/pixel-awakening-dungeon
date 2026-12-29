import type { Ch1FloorDef, FloorRect } from './ch1Floors';

export type LabPropKind = 'table' | 'rack' | 'glass' | 'tank' | 'vat' | 'pipe' | 'platform';
export type LabProp = { kind: LabPropKind; x: number; y: number };
export type LabLayout = Ch1FloorDef & {
  props: LabProp[];
  acid: Array<[number, number, number]>;
  vents: Array<[number, number, number]>;
};
const rect = (x0: number, y0: number, x1: number, y1: number): FloorRect => ({ x0, y0, x1, y1 });
const roundRoom = (x: number, y: number, rx: number, ry: number) =>
  Array.from({ length: ry * 2 + 1 }, (_, i) => {
    const w = Math.round(rx * Math.sqrt(1 - ((i - ry) / (ry + 0.5)) ** 2));
    return rect(x - w, y + i - ry, x + w, y + i - ry);
  });

const roster: Record<string, string> = {
  s: 'acid_slime', a: 'lab_apprentice', b: 'volatile_flask', h: 'lab_buffer',
  g: 'alchemy_golem', m: 'lab_supervisor', r: 'boss_reactor',
};
type Wave = [trigger: number, x: number, y: number, group: string];
function plan(floor: number, name: string, subtitle: string, end: number, rects: FloorRect[],
  lines: Array<[LabPropKind, number, number, number?, number?]>, waves: Wave[],
  acid: LabLayout['acid'] = [], vents: LabLayout['vents'] = []): LabLayout {
  const props: LabProp[] = [];
  for (const [kind, x, y, w = 1, h = 1] of lines) {
    for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) props.push({ kind, x: x + dx, y: y + dy });
  }
  const solid = props.filter(p => p.kind !== 'platform');
  const occupied = new Set(solid.map(p => p.x + ':' + p.y));
  const segments = waves.map(([triggerTileX, cx, cy, group], id) => {
    const spots = rects.flatMap(r => {
      const result: Array<{tx: number; ty: number; score: number}> = [];
      for (let tx = r.x0; tx <= r.x1; tx++) for (let ty = r.y0; ty <= r.y1; ty++) {
        if (tx < triggerTileX || occupied.has(tx + ':' + ty)) continue;
        result.push({ tx, ty, score: (tx - cx) ** 2 + (ty - cy) ** 2 });
      }
      return result;
    }).sort((a,b) => a.score - b.score);
    const spawns = [...group].map(letter => {
      const point = spots.find(p => !occupied.has(p.tx + ':' + p.ty));
      if (!point) throw new Error('实验楼出生点不足');
      occupied.add(point.tx + ':' + point.ty);
      return { defId: roster[letter], tx: point.tx, ty: point.ty };
    });
    return { id, triggerTileX, spawns };
  });
  const boss = floor === 4 || floor === 8;
  return {
    floor, name: '第 ' + floor + ' 层 · ' + name, subtitle, tutorialHint: subtitle, cols: end + 5, rows: 25,
    spawnTile: { tx: 4, ty: 12 }, stairsTile: { tx: end, ty: 12 },
    extractTile: boss ? { tx: end - 2, ty: 9 } : null, hasExtractionPoint: boss,
    isMiniBossFloor: floor === 4, isBossFloor: floor === 8, floorRects: rects, props, acid, vents,
    bookshelves: solid.map(p => [p.x,p.y]), pillars: [], segments,
  };
}

export const LAB_FLOORS: LabLayout[] = [
  plan(1, '消毒入口廊', '绕开绿色酸液，保持移动，避开史莱姆的酸痕。', 46,
    [rect(2,9,48,15),rect(10,7,16,17),rect(25,7,32,17),rect(38,7,44,17)],
    [['glass',10,9,3],['glass',15,15,2],['glass',23,13,1,3],['glass',31,9,1,3],['glass',39,15,4]],
    [[4,12,12,'ssss'],[17,24,11,'ssss'],[32,40,12,'ssss']], [[9,11,1.2],[19,14,1.5],[29,10,1.4],[37,13,1.4]]),
  plan(2, '药剂储藏室', '用引力陷阱聚怪，绕过实验桌，靠近扔瓶的学徒。', 49,
    [rect(2,6,51,18)],
    [['rack',11,7,1,4],['table',11,14,4],['rack',20,9,4],['rack',20,15,4],['table',27,11,1,3],
      ['rack',33,7,1,4],['rack',33,14,1,4],['table',39,11,4],['table',43,15,3]],
    [[4,9,12,'sssss'],[7,14,9,'a'],[17,25,12,'sssaa'],[32,42,13,'ssaaa']]),
  plan(3, '反应釜大厅', '管道冒气时让开喷口，绕过中央反应釜，引诱傀儡撞墙。', 33,
    [rect(2,10,34,14),...roundRoom(18,12,15,10)],
    [['vat',17,11,3,3],['pipe',13,4],['pipe',23,20],['table',8,8,3],['table',26,16,3]],
    [[5,11,7,'ssssa'],[5,11,17,'sssaa'],[12,21,5,'ssaa'],[12,21,19,'sssaa'],[16,27,12,'g']],
    [], [[13,5,1],[23,19,-1]]),
  plan(4, '实验主管室', '躲开三色药剂，主管喝药时贴身使用星辉冲击打断。', 29,
    [rect(2,10,31,14),rect(5,4,30,20)],
    [['table',10,8,5],['table',19,16,5],['table',10,16,3],['table',21,8,3]],
    [[4,18,12,'m']]),
  plan(5, '标本冷藏区', '留意培养罐破裂。药剂瓶膨胀后会连锁爆炸，提前击破只留酸液。', 51,
    [rect(2,7,53,17)], [['tank',10,8,1,3],['glass',10,14,1,3],['tank',17,14,1,3],
      ['tank',24,9,1,3],['glass',24,15,1,2],['tank',31,12,1,4],['tank',38,8,1,3],['tank',45,14,1,3]],
    [[4,12,12,'sssaab'],[18,27,11,'ssabbb'],[34,43,12,'ssaaab']]),
  plan(6, '蒸馏管道层', '等待管道扫过再冲刺穿越酸沟，优先击败高台上的强化药剂师。', 56,
    [rect(2,9,12,15),rect(9,4,24,11),rect(20,7,26,20),rect(22,14,40,20),rect(36,5,42,17),rect(38,5,52,11),rect(49,9,58,15)],
    [['pipe',15,4],['pipe',31,20],['pipe',46,5],['platform',18,6,3,2],['platform',32,16,3,2],['platform',48,7,3,2]],
    [[4,11,10,'sssb'],[10,19,7,'aahss'],[20,25,16,'ssba'],[25,33,17,'haab'],[37,48,8,'shaab']],
    [[16,6,1.3],[16,9,1.3],[30,16,1.4],[30,19,1.3],[46,7,1.4],[46,10,1.3]],[[15,5,1],[31,19,-1],[46,6,1]]),
  plan(7, '核心反应前厅', '警惕两只傀儡同时冲撞，把爆裂药剂瓶推回怪群。', 54,
    [rect(2,9,56,15),rect(7,5,21,19),rect(24,4,53,20)],
    [['pipe',16,5],['pipe',29,20],['pipe',47,4],['rack',11,8,3],['table',23,13,1,3],
      ['tank',32,6,1,3],['tank',32,16,1,3],['table',42,11,1,3]],
    [[4,12,12,'sssaabbh'],[17,27,11,'ssaaabbh'],[31,39,8,'gssbh'],[31,39,16,'gaabb']],
    [[13,14,1.6],[26,8,1.7],[34,13,1.6],[44,16,1.7],[49,9,1.6]], [[16,6,1],[29,19,-1],[47,5,1]]),
  plan(8, '巨型反应釜室', '避开外圈酸潮和橙色爆炸格，利用药剂瓶连锁攻击核心。', 27,
    [rect(2,10,29,14),...roundRoom(16,12,12,10)], [], [[4,16,12,'r']]),
];
