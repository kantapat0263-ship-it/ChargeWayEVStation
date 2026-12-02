import { describe, it, expect } from 'vitest';
import { buildTimeline, locateOnTimeline, timeAtKm, type TimelineStep } from '../route-timeline';

// เส้นตรงตามเส้นศูนย์สูตร — 1 องศา lng ≈ 111 กม. (ระยะของ step ใช้ค่าที่ Directions ให้ ไม่ใช่ค่าเรขาคณิต)
const p = (lng: number) => ({ lat: 0, lng });
const step = (from: number, to: number, meters: number, sec: number): TimelineStep =>
  ({ path: [p(from), p((from + to) / 2), p(to)], meters, sec });

describe('buildTimeline', () => {
  it('กระจายระยะและเวลาของ step ตามความยาวเส้น', () => {
    const tl = buildTimeline([[step(0, 1, 100_000, 3600)]]);
    expect(tl.map(x => x.km)).toEqual([0, 50, 100]);
    expect(tl.map(x => x.sec)).toEqual([0, 1800, 3600]);
  });

  it('ถนนแต่ละช่วงเร็วไม่เท่ากัน — ใช้เวลาของ step นั้น ๆ', () => {
    const tl = buildTimeline([[step(0, 1, 100_000, 3600), step(1, 2, 100_000, 1800)]]);
    expect(locateOnTimeline(tl, p(1.5))!.sec).toBeCloseTo(4500, 6);
  });

  it('หยุดชาร์จหลังจบเลก — ชี้ที่ปั๊มได้เวลาถึง ชี้เลยไปได้เวลาหลังชาร์จ', () => {
    const tl = buildTimeline([[step(0, 1, 100_000, 3600)], [step(1, 2, 100_000, 1800)]], [1200]);
    expect(locateOnTimeline(tl, p(1))!.sec).toBeCloseTo(3600, 6);
    expect(locateOnTimeline(tl, p(1.5))!.sec).toBeCloseTo(3600 + 1200 + 900, 6);
    expect(tl[tl.length - 1].sec).toBeCloseTo(3600 + 1200 + 1800, 6);
  });

  it('หยุดชาร์จกลางเลกตามระยะ (ประมาณการเฟสแรก)', () => {
    const tl = buildTimeline([[{ path: [p(0), p(2)], meters: 200_000, sec: 7200 }]], [], [{ atKm: 50, sec: 600 }]);
    // ถึง กม. 100 = ขับ 3600 วินาที + ชาร์จ 600 ที่ กม. 50
    const hit = locateOnTimeline(tl, p(1))!;
    expect(hit.km).toBeCloseTo(100, 6);
    expect(hit.sec).toBeCloseTo(4200, 6);
    expect(tl[tl.length - 1].sec).toBeCloseTo(7800, 6);
  });

  it('step ยาวศูนย์ (จุดซ้ำ) ไม่ทำให้ค่าเป็น NaN', () => {
    const tl = buildTimeline([[step(0, 1, 100_000, 3600), { path: [p(1), p(1)], meters: 0, sec: 30 }]]);
    expect(tl.every(x => Number.isFinite(x.km) && Number.isFinite(x.sec))).toBe(true);
    expect(tl[tl.length - 1].sec).toBe(3630);
  });
});

describe('timeAtKm', () => {
  const tl = buildTimeline([[{ path: [p(0), p(2)], meters: 200_000, sec: 7200 }]], [], [{ atKm: 50, sec: 600 }]);
  it('ตรงจุดชาร์จพอดีได้เวลาถึง (ก่อนชาร์จ)', () => {
    expect(timeAtKm(tl, 50)).toBeCloseTo(1800, 6);
  });
  it('เลยจุดชาร์จไปแล้วรวมเวลาชาร์จ', () => {
    expect(timeAtKm(tl, 100)).toBeCloseTo(4200, 6);
  });
  it('จุดชาร์จที่เลยปลายเส้นเล็กน้อยไม่หาย — หยุดที่ปลายเส้น', () => {
    const t2 = buildTimeline([[{ path: [p(0), p(1)], meters: 100_000, sec: 3600 }]], [], [{ atKm: 100.2, sec: 600 }]);
    expect(timeAtKm(t2, 100.2)).toBeCloseTo(3600, 6);
    expect(t2[t2.length - 1].sec).toBeCloseTo(4200, 6);
  });
});

describe('step ที่มีจุดเดียว', () => {
  it('ไม่ทำเวลาท้ายเส้นหาย', () => {
    const tl = buildTimeline([[step(0, 1, 100_000, 60), { path: [p(1)], meters: 0, sec: 30 }]]);
    expect(tl[tl.length - 1].sec).toBe(90);
  });
});

describe('locateOnTimeline', () => {
  it('จุดที่ชี้ไม่อยู่บนเส้นพอดี — ดูดเข้าหาเส้นที่ใกล้สุด', () => {
    const tl = buildTimeline([[step(0, 1, 100_000, 3600)]]);
    const hit = locateOnTimeline(tl, { lat: 0.01, lng: 0.25 })!;
    expect(hit.lat).toBeCloseTo(0, 9);
    expect(hit.lng).toBeCloseTo(0.25, 9);
    expect(hit.sec).toBeCloseTo(900, 6);
  });

  it('เส้นว่างได้ null', () => {
    expect(locateOnTimeline([], p(0))).toBeNull();
  });
});
