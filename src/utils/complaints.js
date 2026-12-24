// Which defects count as customer complaints (shared by the desktop report and the mobile overview)
const COMPLAINT_CODES = ['1.3', '2.2', '2.3', '2.5', '2.6', '4.4', '4.5'];

export function isComplaintDefect(d) {
  if (!d) return false;
  return COMPLAINT_CODES.includes(d.code) || Boolean(d.title?.includes('ข้อร้องเรียน'));
}
