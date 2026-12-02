// เส้นเวลาตามเส้นทาง: แต่ละจุดบนเส้นมีระยะสะสม (กม.) และเวลาสะสมนับจากออกเดินทาง (วินาที)
// ใช้ตอบคำถาม "ถ้าชี้ตรงนี้บนแผนที่ จะถึงกี่โมง" — เวลาขับมาจาก step ของ Directions
// (ถนนแต่ละช่วงเร็วไม่เท่ากัน) บวกเวลาชาร์จที่ปั๊มก่อนหน้า

export type LatLngLit = { lat: number; lng: number };
export type TimelineStep = { path: LatLngLit[]; meters: number; sec: number };
export type TimelinePoint = { lat: number; lng: number; km: number; sec: number };

function haversineKm(a: LatLngLit, b: LatLngLit): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * สร้างเส้นเวลาจาก legs → steps ของ Directions
 * - ระยะ/เวลาของแต่ละ step กระจายไปตามความยาวจริงของจุดในเส้นของ step นั้น
 * - legEndPauseSec[i]: หยุดชาร์จหลังจบเลก i (ปั๊มที่เป็นปลายเลก — เฟสเส้นทางผ่านปั๊ม)
 * - kmPauses: หยุดชาร์จกลางเลก ณ ระยะที่กำหนด (ประมาณการเฟสแรก) — กม. มาตรเดียวกับระยะของ step
 * จุดที่หยุดชาร์จจะมีสองจุดซ้อนกัน: เวลาถึง แล้วตามด้วยเวลาออกหลังชาร์จ
 */
export function buildTimeline(
  legs: TimelineStep[][],
  legEndPauseSec: number[] = [],
  kmPauses: { atKm: number; sec: number }[] = [],
): TimelinePoint[] {
  const out: TimelinePoint[] = [];
  const pauses = [...kmPauses].sort((a, b) => a.atKm - b.atKm);
  let pi = 0;
  let km = 0;       // ระยะขับสะสม
  let driveSec = 0; // เวลาขับสะสม (ไม่รวมชาร์จ)
  let pauseSec = 0; // เวลาชาร์จสะสม
  const push = (p: LatLngLit, atKm: number, atSec: number) => out.push({ lat: p.lat, lng: p.lng, km: atKm, sec: atSec });

  legs.forEach((steps, li) => {
    steps.forEach(step => {
      const pts = step.path;
      const stepKm = step.meters / 1000;
      if (pts.length === 0) { km += stepKm; driveSec += step.sec; return; }
      if (out.length === 0) push(pts[0], km, driveSec + pauseSec);

      const segKm: number[] = [];
      let geoKm = 0;
      for (let i = 1; i < pts.length; i++) {
        const d = haversineKm(pts[i - 1], pts[i]);
        segKm.push(d);
        geoKm += d;
      }
      if (pts.length === 1) { km += stepKm; driveSec += step.sec; push(pts[0], km, driveSec + pauseSec); return; }

      for (let i = 1; i < pts.length; i++) {
        // ส่วนของ step ที่ช่วงนี้กินไป (step ยาวศูนย์ → ยกทั้งหมดไปไว้ช่วงสุดท้าย)
        const f = geoKm > 0 ? segKm[i - 1] / geoKm : (i === pts.length - 1 ? 1 : 0);
        const nKm = km + stepKm * f;
        const nDrive = driveSec + step.sec * f;
        while (pi < pauses.length && pauses[pi].atKm <= nKm) {
          const p = pauses[pi++];
          const r = nKm > km ? Math.min(1, Math.max(0, (p.atKm - km) / (nKm - km))) : 1;
          const at = {
            lat: pts[i - 1].lat + (pts[i].lat - pts[i - 1].lat) * r,
            lng: pts[i - 1].lng + (pts[i].lng - pts[i - 1].lng) * r,
          };
          const atKm = Math.min(nKm, Math.max(km, p.atKm));
          const atDrive = driveSec + (nDrive - driveSec) * r;
          push(at, atKm, atDrive + pauseSec);
          pauseSec += p.sec;
          push(at, atKm, atDrive + pauseSec);
        }
        km = nKm;
        driveSec = nDrive;
        push(pts[i], km, driveSec + pauseSec);
      }
    });

    const pause = legEndPauseSec[li] ?? 0;
    if (pause > 0 && out.length > 0) {
      pauseSec += pause;
      const last = out[out.length - 1];
      push(last, km, driveSec + pauseSec);
    }
  });

  while (pi < pauses.length && out.length > 0) {
    const p = pauses[pi++];
    const last = out[out.length - 1];
    const atKm = Math.max(km, p.atKm);
    push(last, atKm, driveSec + pauseSec);
    pauseSec += p.sec;
    push(last, atKm, driveSec + pauseSec);
  }

  return out;
}

/** เวลา (วินาทีนับจากออก) ที่ไปถึงระยะ km — ตรงจุดชาร์จพอดีได้เวลาถึง (ก่อนชาร์จ) */
export function timeAtKm(tl: TimelinePoint[], km: number): number {
  if (tl.length === 0) return 0;
  if (km <= tl[0].km) return tl[0].sec;
  for (let i = 0; i < tl.length - 1; i++) {
    const a = tl[i], b = tl[i + 1];
    if (b.km >= km) {
      const t = b.km > a.km ? (km - a.km) / (b.km - a.km) : 0;
      return a.sec + (b.sec - a.sec) * t;
    }
  }
  return tl[tl.length - 1].sec;
}

/**
 * หาจุดบนเส้นเวลาที่ใกล้ตำแหน่งที่ชี้ที่สุด แล้วคืนตำแหน่งบนเส้น + ระยะ + เวลา ณ จุดนั้น
 * ชี้ตรงปั๊มพอดีได้ "เวลาถึง" (ก่อนชาร์จ)
 */
export function locateOnTimeline(
  tl: TimelinePoint[],
  q: LatLngLit,
): { lat: number; lng: number; km: number; sec: number } | null {
  if (tl.length === 0) return null;
  if (tl.length === 1) return { lat: tl[0].lat, lng: tl[0].lng, km: tl[0].km, sec: tl[0].sec };

  // ระยะทางระดับเมืองถึงประเทศ — ฉายลงระนาบโดยย่อแกน lng ตาม cos(lat) แม่นพอสำหรับหาจุดใกล้สุด
  const kx = Math.cos((q.lat * Math.PI) / 180);
  let best = Infinity, bi = 0, bt = 0;
  for (let i = 0; i < tl.length - 1; i++) {
    const a = tl[i], b = tl[i + 1];
    const ax = (a.lng - q.lng) * kx, ay = a.lat - q.lat;
    const dx = (b.lng - a.lng) * kx, dy = b.lat - a.lat;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2)) : 0;
    const px = ax + t * dx, py = ay + t * dy;
    const d2 = px * px + py * py;
    if (d2 < best) { best = d2; bi = i; bt = t; }
  }
  const a = tl[bi], b = tl[bi + 1];
  return {
    lat: a.lat + (b.lat - a.lat) * bt,
    lng: a.lng + (b.lng - a.lng) * bt,
    km: a.km + (b.km - a.km) * bt,
    sec: a.sec + (b.sec - a.sec) * bt,
  };
}
