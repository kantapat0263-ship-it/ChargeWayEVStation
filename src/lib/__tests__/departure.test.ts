import { describe, it, expect } from 'vitest';
import { parseDepartureInput, toDepartureInput, formatEtaClock, legEndEtas } from '../departure';

// ใช้ constructor แบบเวลาท้องถิ่น — เทสต์ผ่านได้ทุกโซนเวลาของเครื่องที่รัน
const local = (y: number, mo: number, d: number, h: number, mi: number) => new Date(y, mo - 1, d, h, mi).getTime();

describe('parseDepartureInput', () => {
  it('ค่าว่าง = ออกตอนนี้ (null)', () => {
    expect(parseDepartureInput('')).toBeNull();
  });
  it('อ่านค่าจาก <input type="datetime-local"> เป็นเวลาท้องถิ่น', () => {
    expect(parseDepartureInput('2026-12-02T06:30')).toBe(local(2026, 12, 2, 6, 30));
  });
  it('ค่าที่มีวินาทีติดมาก็อ่านได้ ไม่กลายเป็น "ออกตอนนี้" เงียบ ๆ', () => {
    expect(parseDepartureInput('2026-12-02T06:30:00')).toBe(local(2026, 12, 2, 6, 30));
    expect(parseDepartureInput('2026-12-02T06:30:00.000')).toBe(local(2026, 12, 2, 6, 30));
  });
  it('รูปแบบผิดได้ null ไม่ใช่ NaN', () => {
    expect(parseDepartureInput('พรุ่งนี้เช้า')).toBeNull();
    expect(parseDepartureInput('2026-13-40T99:99')).toBeNull();
  });
});

describe('toDepartureInput', () => {
  it('แปลงกลับเป็นค่าที่ datetime-local รับได้ (ไปกลับได้ตรง)', () => {
    const ts = local(2026, 1, 5, 7, 4);
    expect(toDepartureInput(ts)).toBe('2026-01-05T07:04');
    expect(parseDepartureInput(toDepartureInput(ts))).toBe(ts);
  });
});

describe('formatEtaClock', () => {
  const ref = local(2026, 12, 1, 15, 0);
  it('วันเดียวกันแสดงแค่เวลา', () => {
    const s = formatEtaClock(local(2026, 12, 1, 18, 45), ref);
    expect(s).toContain('18:45');
    expect(s).not.toContain('ธ.ค.');
  });
  it('ต่างวันต้องมีวันที่กำกับ — ออกพรุ่งนี้หรือขับข้ามเที่ยงคืนจะได้ไม่อ่านผิด', () => {
    const s = formatEtaClock(local(2026, 12, 2, 6, 30), ref);
    expect(s).toContain('06:30');
    expect(s).toContain('ธ.ค.');
  });
});

describe('legEndEtas', () => {
  const depart = local(2026, 12, 2, 6, 0);
  const legs = [
    { km: 100, sec: 3600 },  // ถึงปลายทาง 1 หลังขับ 1 ชม.
    { km: 200, sec: 7200 },  // ถึงปลายทาง 2 หลังขับรวม 3 ชม.
  ];
  it('ไม่มีจุดชาร์จ = ออก + เวลาขับสะสม', () => {
    expect(legEndEtas(depart, legs, [], 30)).toEqual([
      depart + 3600_000,
      depart + 3 * 3600_000,
    ]);
  });
  it('จุดแวะที่ห่างปลายทางไม่ถึงกิโลต้องแยกฝั่งถูก (ใช้ระยะไม่ปัด)', () => {
    // ปั๊มที่ 99.6 กม. อยู่ก่อนปลายทาง 1 (100 กม.) · ปั๊มที่ 100.4 กม. อยู่หลัง
    expect(legEndEtas(depart, legs, [99.6], 30)[0]).toBe(depart + 3600_000 + 30 * 60_000);
    expect(legEndEtas(depart, legs, [100.4], 30)[0]).toBe(depart + 3600_000);
  });
  it('บวกเวลาชาร์จเฉพาะจุดแวะที่อยู่ก่อนถึงปลายทางนั้น', () => {
    // ชาร์จที่กม. 150 (อยู่ในเลกที่สอง) → ปลายทาง 1 ไม่โดน ปลายทาง 2 โดน 30 นาที
    expect(legEndEtas(depart, legs, [150], 30)).toEqual([
      depart + 3600_000,
      depart + 3 * 3600_000 + 30 * 60_000,
    ]);
  });
});
