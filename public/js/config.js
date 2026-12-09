export const TOPICS = [
  ['triet-hoc', 'Triết học'],
  ['vu-tru-hoc', 'Vũ trụ học'],
  ['khong-gian-thoi-gian', 'Không gian và thời gian'],
  ['vat-ly', 'Vật lý và vật chất'],
  ['y-thuc', 'Ý thức và nhận thức'],
  ['cau-hoi', 'Câu hỏi chưa có lời giải']
];

export const NAME = Object.fromEntries(TOPICS);

export const TI = {
  'triet-hoc': 'sun',
  'vu-tru-hoc': 'galaxy',
  'khong-gian-thoi-gian': 'time',
  'vat-ly': 'atom',
  'y-thuc': 'eye',
  'cau-hoi': 'ask'
};

export const KL = {
  kc: 'Đã kiểm chứng',
  kh: 'Giả thuyết khoa học',
  cn: 'Suy luận cá nhân'
};

export const KL_ORDER = ['kc', 'kh', 'cn'];

export const BASE = {
  'khong-gian-thoi-gian': [270, 290],
  'vu-tru-hoc': [1090, 220],
  'triet-hoc': [1340, 480],
  'vat-ly': [780, 490],
  'y-thuc': [450, 745],
  'cau-hoi': [1065, 760]
};

export const TOPIC_COLOR = {
  'triet-hoc': '#fbbf24',
  'vu-tru-hoc': '#a855f7',
  'khong-gian-thoi-gian': '#38bdf8',
  'vat-ly': '#34d399',
  'y-thuc': '#f472b6',
  'cau-hoi': '#f43f5e'
};

export const JF = [
  ['i1', 'Ý tưởng ban đầu'],
  ['i2', 'Quá trình suy diễn'],
  ['i3', 'Những câu hỏi mới xuất hiện'],
  ['i4', 'Kết luận tạm thời'],
  ['i5', 'Những vấn đề chưa giải quyết']
];

export const CARD_CONSTELL =
  '<svg class="card-constell" viewBox="0 0 120 120" aria-hidden="true">' +
    '<circle cx="60" cy="60" r="46" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3 5"/>' +
    '<ellipse cx="60" cy="60" rx="54" ry="18" fill="none" stroke="currentColor" stroke-width="1.2" transform="rotate(-24 60 60)"/>' +
    '<polyline points="22,82 46,44 76,56 98,26" fill="none" stroke="currentColor" stroke-width="1"/>' +
    '<circle cx="22" cy="82" r="2.6" fill="currentColor"/><circle cx="46" cy="44" r="3" fill="currentColor"/>' +
    '<circle cx="76" cy="56" r="2.4" fill="currentColor"/><circle cx="98" cy="26" r="3.2" fill="currentColor"/>' +
  '</svg>';
