// เวลาออกเดินทางที่ผู้ใช้เลือก — ใช้คำนวณเวลาถึงแต่ละจุด (ไม่ล็อกไว้ที่ "ตอนนี้")

const INPUT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?$/;

/** ค่าจาก <input type="datetime-local"> → timestamp (เวลาท้องถิ่น) · ค่าว่าง/ผิดรูป = null คือออกตอนนี้ */
export function parseDepartureInput(value: string): number | null {
  if (!INPUT_RE.test(value)) return null;
  // สตริงวันที่+เวลาที่ไม่มี offset ถูกตีความเป็นเวลาท้องถิ่นตามสเปก ECMAScript
  const ts = new Date(value).getTime();
  return Number.isNaN(ts) ? null : ts;
}

/** timestamp → ค่าที่ <input type="datetime-local"> รับได้ เช่น "2026-12-02T06:30" */
export function toDepartureInput(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** เวลานาฬิกาแบบไทย เช่น "14:35 น." — ถ้าไม่ใช่วันเดียวกับ ref ให้นำหน้าด้วยวันที่ เช่น "2 ธ.ค. 06:30 น." */
export function formatEtaClock(ts: number, refTs: number = Date.now()): string {
  const d = new Date(ts);
  const ref = new Date(refTs);
  const time = d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.';
  const sameDay =
    d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth() && d.getDate() === ref.getDate();
  return sameDay ? time : `${d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })} ${time}`;
}

/**
 * เวลาถึงปลายเลกแต่ละช่วง (= ปลายทางแต่ละจุดตามลำดับ)
 * = เวลาออก + เวลาขับสะสม + เวลาชาร์จของจุดแวะที่อยู่ก่อนถึงจุดนั้น
 */
export function legEndEtas(
  departTs: number,
  legs: { km: number; sec: number }[],
  stopKms: number[],
  perStopMin: number,
): number[] {
  let cumKm = 0;
  let cumSec = 0;
  return legs.map(l => {
    cumKm += l.km;
    cumSec += l.sec;
    const chargeMin = stopKms.filter(k => k < cumKm).length * perStopMin;
    return departTs + cumSec * 1000 + chargeMin * 60_000;
  });
}
