// WORLDBUILDING — Reactive Client State Store (Dual IT / Non-IT Dashboard + localStorage)

import { todayISO, nowTimeStr, formatMinutes, minToTime12, time12ToMin, parseShiftBounds } from './wb-utils.js';

const STORAGE_KEY = 'wb_hq_state_v3';

export const DEPARTMENTS = [
  'IT Telecallers',
  'Software Development',
  'Non-IT Telecallers',
  'Editors',
  'Google Data Leads',
  'Own Staff',
];

export const DIVISIONS = ['IT', 'Non-IT'];

export const BRANCHES = [
  {
    id: 'b1',
    name: 'Branch 1 — WORLDBUILDING Office (Ongole, AP)',
    short: 'Ongole HQ',
    address: 'Kurnool Road, Opposite Collectorate, Ongole, AP 523002',
    lat: 15.513118,
    lng: 80.03592,
    radiusMeters: 100,
  },
  {
    id: 'b2',
    name: 'Branch 2 — Secondary Office (Operations Hub)',
    short: 'Operations Hub',
    address: 'Madhapur HITEC Annex, Hyderabad, TS 500081',
    lat: 17.4486,
    lng: 78.3908,
    radiusMeters: 150,
  },
];

const AVATAR_PALETTES = [
  ['#2A2310', '#F3D37A'],
  ['#0F261E', '#34D399'],
  ['#1E1B2E', '#C4B5FD'],
  ['#102330', '#7DD3FC'],
  ['#2B181E', '#FDA4AF'],
  ['#292014', '#FCD34D'],
];

function buildPunchEntry(emp, code, day, currentDay, seed = 0) {
  const { startMin, endMin } = parseShiftBounds(emp.shift);
  if (code === 'O') {
    return { status: 'O', checkIn: '—', checkOut: '—', hoursMin: 0, lateMin: 0, overtimeMin: 0, earlyExitMin: 0, flag: 'Week Off' };
  }
  if (code === 'A') {
    return { status: 'A', checkIn: '—', checkOut: '—', hoursMin: 0, lateMin: 0, overtimeMin: 0, earlyExitMin: 0, flag: 'Absent' };
  }
  if (code === 'V') {
    return { status: 'V', checkIn: '—', checkOut: '—', hoursMin: 0, lateMin: 0, overtimeMin: 0, earlyExitMin: 0, flag: 'Leave' };
  }
  const isToday = day === currentDay;
  let inMin = startMin - 12 + (seed % 21); // -12 to +8 mins
  let outMin = endMin - 6 + ((seed * 5) % 48); // -6 to +41 mins
  let lateMin = 0;
  let overtimeMin = 0;
  let earlyExitMin = 0;

  if (code === 'L') {
    lateMin = 18 + (seed % 47); // 18 to 64 mins late
    inMin = startMin + lateMin;
    outMin = endMin + ((seed % 3 === 0) ? 25 : 4);
  } else if (code === 'H') {
    inMin = startMin - 3 + (seed % 14);
    outMin = inMin + 265 + (seed % 25); // ~4.5 hrs
    earlyExitMin = Math.max(0, endMin - outMin);
  } else if (seed % 9 === 0) {
    // Early exit sample on a Present day
    outMin = endMin - (22 + (seed % 25));
    earlyExitMin = Math.max(0, endMin - outMin);
  } else if (seed % 5 === 0) {
    // Overtime sample on a Present day
    outMin = endMin + (35 + (seed % 55));
  }

  if (inMin > startMin + 10 && lateMin === 0) {
    lateMin = inMin - startMin;
  }
  if (outMin > endMin + 15) {
    overtimeMin = outMin - endMin;
  }

  let effectiveOut = outMin;
  let flag = 'On Time';
  if (code === 'H') flag = 'Half-Day';
  else if (lateMin > 0 && overtimeMin > 0) flag = 'Late • OT';
  else if (lateMin > 0) flag = 'Late';
  else if (overtimeMin > 0) flag = 'Overtime';
  else if (earlyExitMin > 0) flag = 'Early Exit';

  if (isToday && !emp.checkedOutToday) {
    // Today shift is active — show live running hours (~5h30m - 6h10m) or elapsed
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    effectiveOut = null;
    const elapsed = nowMin > inMin + 30 ? Math.min(nowMin - inMin, 600) : (300 + (seed % 70));
    return {
      status: code,
      checkIn: minToTime12(inMin),
      checkOut: null,
      hoursMin: elapsed,
      lateMin,
      overtimeMin: 0,
      earlyExitMin: 0,
      flag: lateMin > 0 ? 'Late • Live' : code === 'H' ? 'Half-Day • Live' : 'On Time • Live',
    };
  }

  const hoursMin = Math.max(0, effectiveOut - inMin);
  return {
    status: code,
    checkIn: minToTime12(inMin),
    checkOut: minToTime12(effectiveOut),
    hoursMin,
    lateMin,
    overtimeMin,
    earlyExitMin,
    flag,
  };
}

function buildMonthPunchLogs(employees, matrix, year, monthIdx, currentDay) {
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const logs = {};
  employees.forEach((emp, ei) => {
    logs[emp.id] = {};
    for (let d = 1; d <= Math.min(currentDay, daysInMonth); d++) {
      const code = matrix[emp.id]?.[d] || 'O';
      const seed = ei * 17 + d * 11 + (emp.id.charCodeAt(5) || 4);
      logs[emp.id][d] = buildPunchEntry(emp, code, d, currentDay, seed);
    }
  });
  return logs;
}

function buildMonthMatrix(employees, year, monthIdx, currentDay) {
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const matrix = {};
  employees.forEach((emp, ei) => {
    matrix[emp.id] = {};
    for (let d = 1; d <= Math.min(currentDay, daysInMonth); d++) {
      const dow = new Date(year, monthIdx, d).getDay();
      if (dow === 0) {
        matrix[emp.id][d] = 'O';
        continue;
      }
      const seed = (ei * 13 + d * 7 + (emp.id.charCodeAt(4) || 3)) % 29;
      if (d === currentDay) {
        matrix[emp.id][d] = ei === 8 ? 'A' : ei === 4 ? 'L' : ei === 11 ? 'V' : 'P';
      } else if (seed === 0) {
        matrix[emp.id][d] = 'A';
      } else if (seed === 3 || seed === 17) {
        matrix[emp.id][d] = 'L';
      } else if (seed === 11) {
        matrix[emp.id][d] = 'H';
      } else if (seed === 21) {
        matrix[emp.id][d] = 'V';
      } else {
        matrix[emp.id][d] = 'P';
      }
    }
  });
  return matrix;
}

function createInitialState() {
  const now = new Date();
  const year = now.getFullYear();
  const monthIdx = now.getMonth();
  const day = now.getDate();

  const employees = [
    {
      id: 'WB-101', name: 'Abhi Reddy', role: 'Founder & Managing Director', division: 'IT', department: 'Own Staff',
      phone: '9876543210', email: 'abhi@worldbuilding.in', joiningDate: '2024-01-12',
      emergencyContact: '9876500101', upiId: 'abhi.wb@okaxis', bank: 'HDFC Bank ••4821',
      idProof: 'Verified (Aadhaar + PAN)', baseSalary: 120000, incentive: 28500, target: 80000,
      branch: BRANCHES[0].name, streak: 26, points: 4820, badge: 'Empire Builder', isAdmin: true,
      palette: AVATAR_PALETTES[0], leaveBalance: 14, shift: '09:30 AM – 06:30 PM',
      hoursToday: '5h 45m', taskToday: 'Reviewed IT Sprint 15 & Non-IT Q4 targets', productivity: 'High Output',
    },
    {
      id: 'WB-102', name: 'Sirisha Rao', role: 'Operations Head', division: 'Non-IT', department: 'Own Staff',
      phone: '9876543211', email: 'sirisha@worldbuilding.in', joiningDate: '2024-03-04',
      emergencyContact: '9876500102', upiId: 'sirisha.rao@ybl', bank: 'ICICI Bank ••7710',
      idProof: 'Verified (Aadhaar + PAN)', baseSalary: 85000, incentive: 19200, target: 65000,
      branch: BRANCHES[0].name, streak: 24, points: 4510, badge: 'Employee of the Month', isAdmin: true,
      palette: AVATAR_PALETTES[1], leaveBalance: 11, shift: '09:30 AM – 06:30 PM',
      hoursToday: '5h 30m', taskToday: 'Approved 6 video deliverables & payroll ledger', productivity: 'High Output',
    },
    {
      id: 'WB-103', name: 'Karthik Varma', role: 'IT Telecaller Lead', division: 'IT', department: 'IT Telecallers',
      phone: '9876543212', email: 'karthik@worldbuilding.in', joiningDate: '2024-07-18',
      emergencyContact: '9876500103', upiId: 'karthik.v@okhdfcbank', bank: 'SBI ••3392',
      idProof: 'Verified (Aadhaar)', baseSalary: 32000, incentive: 14800, target: 45000,
      branch: BRANCHES[0].name, streak: 19, points: 3980, badge: 'Closer King', isAdmin: false,
      palette: AVATAR_PALETTES[5], leaveBalance: 8, shift: '09:30 AM – 06:30 PM',
      hoursToday: '5h 22m', taskToday: '142 IT SaaS outreach calls • 11 closed deals', productivity: 'High Output',
    },
    {
      id: 'WB-104', name: 'Divya Lakshmi', role: 'Non-IT Telecaller Lead', division: 'Non-IT', department: 'Non-IT Telecallers',
      phone: '9876543213', email: 'divya@worldbuilding.in', joiningDate: '2025-01-09',
      emergencyContact: '9876500104', upiId: 'divya.wb@ibl', bank: 'Axis Bank ••9918',
      idProof: 'Verified (Aadhaar + PAN)', baseSalary: 24000, incentive: 11400, target: 35000,
      branch: BRANCHES[0].name, streak: 21, points: 3840, badge: 'Voice Streak', isAdmin: false,
      palette: AVATAR_PALETTES[4], leaveBalance: 9, shift: '09:30 AM – 06:30 PM',
      hoursToday: '5h 18m', taskToday: '128 client follow-ups • 9 conversions', productivity: 'High Output',
    },
    {
      id: 'WB-105', name: 'Praveen Kumar', role: 'IT Telecaller Executive', division: 'IT', department: 'IT Telecallers',
      phone: '9876543214', email: 'praveen@worldbuilding.in', joiningDate: '2025-05-20',
      emergencyContact: '9876500105', upiId: 'praveen.k@ybl', bank: 'Kotak Bank ••6512',
      idProof: 'Verified (Aadhaar)', baseSalary: 22000, incentive: 7600, target: 30000,
      branch: BRANCHES[1].name, streak: 9, points: 2690, badge: 'Rising Voice', isAdmin: false,
      palette: AVATAR_PALETTES[3], leaveBalance: 6, shift: '10:00 AM – 07:00 PM',
      hoursToday: '4h 40m', taskToday: '104 B2B tech demo calls • 5 conversions', productivity: 'On Track',
    },
    {
      id: 'WB-106', name: 'Rohan Kulkarni', role: 'Principal Full-Stack Dev', division: 'IT', department: 'Software Development',
      phone: '9876543215', email: 'rohan@worldbuilding.in', joiningDate: '2024-04-15',
      emergencyContact: '9876500106', upiId: 'rohan.dev@okicici', bank: 'HDFC Bank ••1184',
      idProof: 'Verified (Aadhaar + PAN)', baseSalary: 92000, incentive: 15000, target: 0,
      branch: BRANCHES[1].name, streak: 18, points: 3760, badge: 'Zero-Bug Shipper', isAdmin: false,
      palette: AVATAR_PALETTES[2], leaveBalance: 12, shift: '10:00 AM – 07:00 PM',
      hoursToday: '5h 12m', taskToday: 'Shipped UPI webhook retry queue & API auth', productivity: 'High Output',
    },
    {
      id: 'WB-107', name: 'Ananya Nair', role: 'Frontend & PWA Engineer', division: 'IT', department: 'Software Development',
      phone: '9876543216', email: 'ananya@worldbuilding.in', joiningDate: '2025-02-11',
      emergencyContact: '9876500107', upiId: 'ananya.ui@ybl', bank: 'ICICI Bank ••5401',
      idProof: 'Verified (Aadhaar + PAN)', baseSalary: 68000, incentive: 9500, target: 0,
      branch: BRANCHES[1].name, streak: 15, points: 3420, badge: 'Pixel Tactician', isAdmin: false,
      palette: AVATAR_PALETTES[1], leaveBalance: 10, shift: '10:00 AM – 07:00 PM',
      hoursToday: '4h 55m', taskToday: 'Dual IT/Non-IT dashboard switcher & radar UI', productivity: 'High Output',
    },
    {
      id: 'WB-108', name: 'Vamsi Krishna', role: 'Lead Video Editor', division: 'Non-IT', department: 'Editors',
      phone: '9876543217', email: 'vamsi@worldbuilding.in', joiningDate: '2024-09-02',
      emergencyContact: '9876500108', upiId: 'vamsi.edit@okaxis', bank: 'SBI ••8821',
      idProof: 'Verified (Aadhaar + PAN)', baseSalary: 42000, incentive: 12500, target: 0,
      branch: BRANCHES[0].name, streak: 22, points: 4120, badge: 'Fastest Cut', isAdmin: false,
      palette: AVATAR_PALETTES[0], leaveBalance: 7, shift: '09:30 AM – 06:30 PM',
      hoursToday: '5h 05m', taskToday: 'Edited 6 reels (4K gold cut) • 3.2h avg TAT', productivity: 'High Output',
    },
    {
      id: 'WB-109', name: 'Meghana Reddy', role: 'Motion & Content Editor', division: 'Non-IT', department: 'Editors',
      phone: '9876543218', email: 'meghana@worldbuilding.in', joiningDate: '2025-06-16',
      emergencyContact: '9876500109', upiId: 'meghana.r@ibl', bank: 'HDFC Bank ••2210',
      idProof: 'Pending PAN', baseSalary: 31000, incentive: 5400, target: 0,
      branch: BRANCHES[0].name, streak: 7, points: 2180, badge: 'Reel Sprinter', isAdmin: false,
      palette: AVATAR_PALETTES[4], leaveBalance: 5, shift: '09:30 AM – 06:30 PM',
      hoursToday: '3h 20m', taskToday: 'Promo carousel #14 & onboarding short draft', productivity: 'Needs Review',
    },
    {
      id: 'WB-110', name: 'Sandeep Chowdary', role: 'Google Data Leads Manager', division: 'IT', department: 'Google Data Leads',
      phone: '9876543219', email: 'sandeep@worldbuilding.in', joiningDate: '2024-11-01',
      emergencyContact: '9876500110', upiId: 'sandeep.data@ybl', bank: 'Axis Bank ••4044',
      idProof: 'Verified (Aadhaar + PAN)', baseSalary: 38000, incentive: 10900, target: 0,
      branch: BRANCHES[0].name, streak: 16, points: 3350, badge: 'Data Sniper', isAdmin: false,
      palette: AVATAR_PALETTES[3], leaveBalance: 9, shift: '09:30 AM – 06:30 PM',
      hoursToday: '5h 15m', taskToday: 'Verified 386 Google Maps leads for AP batch', productivity: 'High Output',
    },
    {
      id: 'WB-111', name: 'Harika Devi', role: 'Non-IT Outreach Executive', division: 'Non-IT', department: 'Non-IT Telecallers',
      phone: '9876543220', email: 'harika@worldbuilding.in', joiningDate: '2025-08-05',
      emergencyContact: '9876500111', upiId: 'harika.d@okhdfcbank', bank: 'Canara Bank ••7190',
      idProof: 'Verified (Aadhaar)', baseSalary: 25000, incentive: 6200, target: 28000,
      branch: BRANCHES[1].name, streak: 12, points: 2890, badge: 'Clean Batch Pro', isAdmin: false,
      palette: AVATAR_PALETTES[2], leaveBalance: 8, shift: '10:00 AM – 07:00 PM',
      hoursToday: '4h 50m', taskToday: '112 local client calls • 6 confirmed bookings', productivity: 'On Track',
    },
    {
      id: 'WB-112', name: 'Nikhil Sai', role: 'Payroll & Accounts Officer', division: 'Non-IT', department: 'Own Staff',
      phone: '9876543221', email: 'nikhil@worldbuilding.in', joiningDate: '2025-03-10',
      emergencyContact: '9876500112', upiId: 'nikhil.acc@okaxis', bank: 'ICICI Bank ••6283',
      idProof: 'Verified (Aadhaar + PAN)', baseSalary: 36000, incentive: 4800, target: 0,
      branch: BRANCHES[0].name, streak: 14, points: 2940, badge: 'Zero-Mismatch', isAdmin: false,
      palette: AVATAR_PALETTES[5], leaveBalance: 10, shift: '09:30 AM – 06:30 PM',
      hoursToday: '5h 02m', taskToday: 'Reconciled December UPI payouts & GST sheet', productivity: 'On Track',
    },
  ];

  const attendanceMatrix = buildMonthMatrix(employees, year, monthIdx, day);
  const punchLogs = buildMonthPunchLogs(employees, attendanceMatrix, year, monthIdx, day);

  return {
    version: 3,
    activeDivision: 'IT', // 'IT' | 'Non-IT'
    sessionUserId: 'WB-101',
    wideMode: false,
    year,
    monthIdx,
    currentDay: day,
    branches: BRANCHES,
    ownerDetails: {
      name: 'Abhi Reddy',
      title: 'Founder & Managing Director',
      company: 'WORLDBUILDING',
      phone: '+91 98765 43210',
      emergencyPhone: '+91 98480 00101',
      email: 'founder@worldbuilding.in',
      hq: 'Kurnool Road, Opposite Collectorate, Ongole, AP 523002',
      gstin: '37AAACW9281K1Z4',
      upiMerchant: 'worldbuilding.hq@okaxis',
      geofenceRadius: 100,
    },
    employees,
    attendanceMatrix,
    punchLogs,
    earnings: {
      todayRevenue: 148500,
      dailyTarget: 175000,
      yesterdayRevenue: 126400,
      unlockedBonuses: 18500,
      pendingIncentives: 9200,
      trend7d: [98200, 114000, 121500, 108900, 134200, 126400, 148500],
      trendLabels: ['D-6', 'D-5', 'D-4', 'D-3', 'D-2', 'Yest', 'Today'],
    },
    earningsByDiv: {
      IT: {
        todayRevenue: 92400,
        dailyTarget: 110000,
        yesterdayRevenue: 78200,
        unlockedBonuses: 11800,
        pendingIncentives: 5400,
        trend7d: [61000, 72500, 76000, 68400, 84000, 78200, 92400],
      },
      'Non-IT': {
        todayRevenue: 56100,
        dailyTarget: 65000,
        yesterdayRevenue: 48200,
        unlockedBonuses: 6700,
        pendingIncentives: 3800,
        trend7d: [37200, 41500, 45500, 40500, 50200, 48200, 56100],
      },
    },
    upiTransactions: [
      { id: 'TXN-90841', employeeId: 'WB-103', name: 'Karthik Varma', upiId: 'karthik.v@okhdfcbank', type: 'Incentive Payout', amount: 8500, status: 'Paid', time: 'Today, 01:15 PM', note: 'IT Telecaller conversion bonus' },
      { id: 'TXN-90840', employeeId: 'WB-108', name: 'Vamsi Krishna', upiId: 'vamsi.edit@okaxis', type: 'Incentive Payout', amount: 6000, status: 'Paid', time: 'Today, 11:42 AM', note: '18 approved reels bonus' },
      { id: 'TXN-90839', employeeId: 'WB-104', name: 'Divya Lakshmi', upiId: 'divya.wb@ibl', type: 'Incentive Payout', amount: 4200, status: 'Pending', time: 'Today, 10:30 AM', note: 'Non-IT streak unlock' },
      { id: 'TXN-90838', employeeId: 'WB-106', name: 'Rohan Kulkarni', upiId: 'rohan.dev@okicici', type: 'Salary Disbursement', amount: 92000, status: 'Paid', time: 'Dec 05, 04:10 PM', note: 'Monthly salary credit' },
      { id: 'TXN-90837', employeeId: 'WB-102', name: 'Sirisha Rao', upiId: 'sirisha.rao@ybl', type: 'Salary Disbursement', amount: 85000, status: 'Paid', time: 'Dec 05, 04:08 PM', note: 'Monthly salary credit' },
      { id: 'TXN-90836', employeeId: 'WB-110', name: 'Sandeep Chowdary', upiId: 'sandeep.data@ybl', type: 'Office Expense', amount: 5000, status: 'Pending', time: 'Yesterday, 06:20 PM', note: 'Verified data API quota' },
      { id: 'TXN-90835', employeeId: 'WB-107', name: 'Ananya Nair', upiId: 'ananya.ui@ybl', type: 'Incentive Payout', amount: 4500, status: 'Paid', time: 'Yesterday, 03:45 PM', note: 'Sprint 15 launch bonus' },
    ],
    rewards: [
      { id: 'RW-1', title: 'Gold Fuel Voucher', cost: 1200, desc: '₹1,000 HPCL / Shell card', tag: 'Popular', redeemed: false },
      { id: 'RW-2', title: 'Paid Half-Day Pass', cost: 1800, desc: 'Skip morning shift with full pay', tag: 'Wellness', redeemed: false },
      { id: 'RW-3', title: 'Apple AirPods Fund', cost: 4500, desc: '₹5,000 gadget milestone credit', tag: 'Elite', redeemed: false },
      { id: 'RW-4', title: 'Team Dinner Sponsor', cost: 2500, desc: 'Luxury dinner for 2 on WB', tag: 'Lifestyle', redeemed: false },
    ],
    telecallers: [
      { id: 'TC-1', division: 'IT', empId: 'WB-103', name: 'Karthik Varma', calls: 142, connected: 96, followUps: 28, conversions: 11, target: 10, revenue: 58400, incentiveStatus: 'Unlocked' },
      { id: 'TC-2', division: 'IT', empId: 'WB-105', name: 'Praveen Kumar', calls: 104, connected: 63, followUps: 19, conversions: 5, target: 8, revenue: 34000, incentiveStatus: 'Pending' },
      { id: 'TC-3', division: 'Non-IT', empId: 'WB-104', name: 'Divya Lakshmi', calls: 128, connected: 89, followUps: 24, conversions: 9, target: 8, revenue: 36200, incentiveStatus: 'Unlocked' },
      { id: 'TC-4', division: 'Non-IT', empId: 'WB-111', name: 'Harika Devi', calls: 112, connected: 74, followUps: 21, conversions: 6, target: 7, revenue: 19900, incentiveStatus: 'Pending' },
    ],
    software: [
      { id: 'SW-1', project: 'WB Attendance CRED PWA', sprint: 'Sprint 15', status: 'In Review', progress: 92, devs: 'Rohan, Ananya', update: 'IT/Non-IT Dual Dashboard & GPS radar finalized', deployNote: 'Staging v2.5.0 green' },
      { id: 'SW-2', project: 'Auto UPI Ledger Sync', sprint: 'Sprint 15', status: 'Active', progress: 68, devs: 'Rohan Kulkarni', update: 'Webhook retry queue + idempotency keys done', deployNote: 'Deploy window 9 PM IST' },
      { id: 'SW-3', project: 'Google Leads Scorer v3', sprint: 'Sprint 16', status: 'Scheduled', progress: 30, devs: 'Ananya Nair', update: 'Duplicate phone hash filter prototyped', deployNote: 'Next sprint kickoff Mon' },
    ],
    editors: [
      { id: 'ED-1', empId: 'WB-108', editor: 'Vamsi Krishna', task: 'WB Launch Reel — Gold Cut', turnaround: '3.2 hrs', status: 'Approved', outputToday: 6, note: '4K export uploaded to Return Box' },
      { id: 'ED-2', empId: 'WB-108', editor: 'Vamsi Krishna', task: 'Client Case Study — 90s', turnaround: '4.5 hrs', status: 'Approved', outputToday: 6, note: 'Sound design locked' },
      { id: 'ED-3', empId: 'WB-109', editor: 'Meghana Reddy', task: 'Promo Carousel Video #14', turnaround: '2.8 hrs', status: 'Pending', outputToday: 3, note: 'Awaiting founder sign-off' },
      { id: 'ED-4', empId: 'WB-109', editor: 'Meghana Reddy', task: 'Onboarding Walkthrough Short', turnaround: '5.1 hrs', status: 'Pending', outputToday: 3, note: 'Captions refined' },
    ],
    leads: [
      { id: 'LD-1', batch: 'G-MAPS-AP-1226', source: 'Google Maps Scrape', total: 420, verified: 386, unverified: 34, assignedTo: 'Karthik, Divya', conversions: 19 },
      { id: 'LD-2', batch: 'G-SEARCH-HYD-1225', source: 'Google Search Ads', total: 260, verified: 244, unverified: 16, assignedTo: 'Praveen Kumar', conversions: 11 },
      { id: 'LD-3', batch: 'G-SHEET-B2B-1224', source: 'Google Business Profiles', total: 510, verified: 452, unverified: 58, assignedTo: 'All Telecallers', conversions: 24 },
    ],
    radar: [
      { id: 'RD-1', empId: 'WB-101', name: 'Abhi Reddy', dept: 'Own Staff', status: 'In Office', branch: 'Ongole HQ', time: '09:18 AM', distance: '14m', match: '99.2%', geoOk: true, rx: 46, ry: 44, coords: '15.5131°N, 80.0359°E' },
      { id: 'RD-2', empId: 'WB-102', name: 'Sirisha Rao', dept: 'Own Staff', status: 'In Office', branch: 'Ongole HQ', time: '09:22 AM', distance: '21m', match: '98.8%', geoOk: true, rx: 58, ry: 54, coords: '15.5132°N, 80.0361°E' },
      { id: 'RD-3', empId: 'WB-103', name: 'Karthik Varma', dept: 'IT Telecallers', status: 'In Office', branch: 'Ongole HQ', time: '09:27 AM', distance: '19m', match: '97.9%', geoOk: true, rx: 38, ry: 60, coords: '15.5129°N, 80.0357°E' },
      { id: 'RD-4', empId: 'WB-106', name: 'Rohan Kulkarni', dept: 'Software Development', status: 'Remote Active', branch: 'Operations Hub', time: '09:51 AM', distance: '3.2km', match: '98.4%', geoOk: true, rx: 80, ry: 28, coords: '17.4486°N, 78.3908°E' },
      { id: 'RD-5', empId: 'WB-108', name: 'Vamsi Krishna', dept: 'Editors', status: 'On Break', branch: 'Ongole HQ', time: '01:08 PM', distance: '46m', match: '97.5%', geoOk: true, rx: 66, ry: 71, coords: '15.5134°N, 80.0364°E' },
      { id: 'RD-6', empId: 'WB-104', name: 'Divya Lakshmi', dept: 'Non-IT Telecallers', status: 'In Office', branch: 'Ongole HQ', time: '09:30 AM', distance: '24m', match: '98.0%', geoOk: true, rx: 41, ry: 34, coords: '15.5130°N, 80.0358°E' },
      { id: 'RD-7', empId: 'WB-107', name: 'Ananya Nair', dept: 'Software Development', status: 'Remote Active', branch: 'Operations Hub', time: '10:02 AM', distance: '2.8km', match: '98.6%', geoOk: true, rx: 22, ry: 26, coords: '17.4491°N, 78.3912°E' },
      { id: 'RD-8', empId: 'WB-109', name: 'Meghana Reddy', dept: 'Editors', status: 'Checked Out', branch: 'Ongole HQ', time: 'Yesterday', distance: '—', match: '97.2%', geoOk: true, rx: 16, ry: 78, coords: '—' },
    ],
    temporal: {
      previous: {
        label: 'Previous Day',
        date: todayISO(new Date(Date.now() - 86400000)),
        earnings: 126400,
        incentives: 15800,
        calls: 356,
        leads: 310,
        tasksCompleted: 19,
        videosApproved: 8,
        notes: 'Finalized & reconciled. Strong evening conversion surge from Ongole HQ.',
        status: 'Finalized',
      },
      today: {
        label: 'Today',
        date: todayISO(now),
        earnings: 148500,
        incentives: 18500,
        calls: 486,
        leads: 386,
        tasksCompleted: 14,
        videosApproved: 6,
        notes: 'Live ongoing shift. IT Sprint 15 & Non-IT outreach both ahead of curve.',
        status: 'Live',
      },
      next: {
        label: 'Next Day',
        date: todayISO(new Date(Date.now() + 86400000)),
        earnings: 185000,
        incentives: 22000,
        calls: 510,
        leads: 450,
        tasksCompleted: 20,
        videosApproved: 10,
        notes: 'Priority push on G-MAPS-AP-1226 batch + Sprint 15 production deploy at 11 AM.',
        status: 'Scheduled',
      },
    },
    ownPunch: {
      checkedIn: true,
      checkInTime: '09:18 AM',
      checkOutTime: null,
      hoursToday: '5h 40m',
      branch: 'Ongole HQ',
      geoOk: true,
      lastSnapshot: null,
    },
  };
}

let state = loadState();
const listeners = new Set();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.version === 3 && Array.isArray(parsed.employees)) {
        if (!parsed.punchLogs) {
          parsed.punchLogs = buildMonthPunchLogs(parsed.employees, parsed.attendanceMatrix || {}, parsed.year, parsed.monthIdx, parsed.currentDay);
        }
        if (!parsed.sessionUserId && parsed.employees[0]) {
          parsed.sessionUserId = parsed.employees[0].id;
        }
        return parsed;
      }
    }
  } catch {}
  return createInitialState();
}

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

export function getState() { return state; }
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function notify() { saveState(); listeners.forEach((fn) => { try { fn(state); } catch {} }); }

export function setActiveDivision(div) {
  state.activeDivision = div === 'Non-IT' ? 'Non-IT' : 'IT';
  notify();
}

export function getCurrentUser() {
  return state.employees.find((e) => e.id === state.sessionUserId) || state.employees[0] || null;
}

export function loginByPhone(phone) {
  const digits = String(phone).replace(/\D/g, '').slice(-10);
  const emp = state.employees.find((e) => e.phone.replace(/\D/g, '').slice(-10) === digits);
  if (!emp) return null;
  state.sessionUserId = emp.id;
  state.activeDivision = emp.division || 'IT';
  notify();
  return emp;
}

export function registerNewJoiner(payload) {
  const nextNum = 101 + state.employees.length + Math.floor(Math.random() * 5);
  const id = `WB-${nextNum}`;
  const div = payload.division === 'Non-IT' ? 'Non-IT' : 'IT';
  const palette = AVATAR_PALETTES[state.employees.length % AVATAR_PALETTES.length];
  const emp = {
    id,
    name: payload.name.trim(),
    role: payload.role.trim() || 'Executive',
    division: div,
    department: payload.department || (div === 'IT' ? 'Software Development' : 'Non-IT Telecallers'),
    phone: String(payload.phone).replace(/\D/g, '').slice(-10),
    email: `${payload.name.trim().toLowerCase().replace(/\s+/g, '.')}@worldbuilding.in`,
    joiningDate: payload.joiningDate || todayISO(),
    emergencyContact: String(payload.emergencyContact || '').replace(/\D/g, '').slice(-10) || '9876500199',
    upiId: payload.upiId?.trim() || `${payload.name.trim().toLowerCase().replace(/\s+/g, '')}@okaxis`,
    bank: 'Verification Pending',
    idProof: 'Face Scan Verified',
    baseSalary: 28000,
    incentive: 0,
    target: 35000,
    branch: payload.branch || BRANCHES[0].name,
    streak: 1,
    points: 250,
    badge: 'New Joiner',
    isAdmin: false,
    palette,
    leaveBalance: 12,
    shift: '09:30 AM – 06:30 PM',
    hoursToday: '0h 01m',
    taskToday: 'Onboarding & biometric check-in completed',
    productivity: 'On Track',
    photoDataUrl: payload.photoDataUrl || null,
  };
  state.employees.unshift(emp);
  state.attendanceMatrix[emp.id] = { [state.currentDay]: 'P' };
  const tNow = nowTimeStr();
  state.punchLogs[emp.id] = {
    [state.currentDay]: { status: 'P', checkIn: tNow, checkOut: null, hoursMin: 1, lateMin: 0, overtimeMin: 0, earlyExitMin: 0, flag: 'On Time • Live' },
  };
  state.radar.unshift({
    id: `RD-${Date.now()}`,
    empId: emp.id,
    name: emp.name,
    dept: emp.department,
    status: 'In Office',
    branch: emp.branch.includes('Branch 2') ? 'Operations Hub' : 'Ongole HQ',
    time: tNow,
    distance: `${payload.distanceMeters ?? 18}m`,
    match: '98.9%',
    geoOk: payload.geoOk !== false,
    rx: 52,
    ry: 42,
    coords: '15.5131°N, 80.0359°E',
  });
  state.ownPunch = {
    checkedIn: true,
    checkInTime: tNow,
    checkOutTime: null,
    hoursToday: '0h 01m',
    branch: emp.branch.includes('Branch 2') ? 'Operations Hub' : 'Ongole HQ',
    geoOk: payload.geoOk !== false,
    lastSnapshot: payload.photoDataUrl || null,
  };
  state.sessionUserId = emp.id;
  state.activeDivision = div;
  notify();
  return emp;
}

export function logout() { state.sessionUserId = state.employees[0]?.id || 'WB-101'; notify(); }
export function toggleWideMode() { state.wideMode = !state.wideMode; notify(); }

export function recordPunch({ action, branch, distanceMeters, geoOk, photoDataUrl }) {
  const user = getCurrentUser();
  if (!user) return;
  const t = nowTimeStr();
  const shortBranch = (branch || '').includes('Branch 2') ? 'Operations Hub' : 'Ongole HQ';
  if (!state.punchLogs[user.id]) state.punchLogs[user.id] = {};
  const { startMin, endMin } = parseShiftBounds(user.shift);
  const nowMin = time12ToMin(t) ?? (9 * 60 + 30);

  if (action === 'in') {
    const lateMin = nowMin > startMin + 10 ? nowMin - startMin : 0;
    const statusCode = lateMin > 0 ? 'L' : 'P';
    state.ownPunch = { checkedIn: true, checkInTime: t, checkOutTime: null, hoursToday: '0h 01m', branch: shortBranch, geoOk: geoOk !== false, lastSnapshot: photoDataUrl || state.ownPunch.lastSnapshot };
    state.attendanceMatrix[user.id] = state.attendanceMatrix[user.id] || {};
    state.attendanceMatrix[user.id][state.currentDay] = statusCode;
    state.punchLogs[user.id][state.currentDay] = {
      status: statusCode, checkIn: t, checkOut: null, hoursMin: 1, lateMin, overtimeMin: 0, earlyExitMin: 0,
      flag: lateMin > 0 ? 'Late • Live' : 'On Time • Live',
    };
    state.radar.unshift({ id: `RD-${Date.now()}`, empId: user.id, name: user.name, dept: user.department, status: geoOk !== false ? 'In Office' : 'Remote Active', branch: shortBranch, time: t, distance: `${distanceMeters ?? 22}m`, match: '99.1%', geoOk: geoOk !== false, rx: 48, ry: 48, coords: '15.5131°N, 80.0359°E' });
  } else {
    state.ownPunch.checkedIn = false;
    state.ownPunch.checkOutTime = t;
    const existing = state.punchLogs[user.id][state.currentDay] || { status: 'P', checkIn: state.ownPunch.checkInTime || '09:30 AM', lateMin: 0 };
    const inMin = time12ToMin(existing.checkIn) ?? startMin;
    const outMin = nowMin > inMin ? nowMin : inMin + 480;
    const hoursMin = Math.max(1, outMin - inMin);
    const overtimeMin = outMin > endMin + 15 ? outMin - endMin : 0;
    const earlyExitMin = outMin < endMin - 15 ? endMin - outMin : 0;
    const flag = existing.lateMin > 0 && overtimeMin > 0 ? 'Late • OT' : existing.lateMin > 0 ? 'Late' : overtimeMin > 0 ? 'Overtime' : earlyExitMin > 0 ? 'Early Exit' : 'On Time';
    state.punchLogs[user.id][state.currentDay] = { ...existing, checkOut: t, hoursMin, overtimeMin, earlyExitMin, flag };
    state.ownPunch.hoursToday = formatMinutes(hoursMin);
    user.hoursToday = formatMinutes(hoursMin);
    state.radar.unshift({ id: `RD-${Date.now()}`, empId: user.id, name: user.name, dept: user.department, status: 'Checked Out', branch: shortBranch, time: t, distance: `${distanceMeters ?? 22}m`, match: '99.0%', geoOk: geoOk !== false, rx: 20, ry: 80, coords: '—' });
  }
  notify();
}

export function getPunchLog(empId, day = state.currentDay) {
  const emp = state.employees.find((e) => e.id === empId);
  const existing = state.punchLogs?.[empId]?.[day];
  if (existing) return existing;
  const code = state.attendanceMatrix?.[empId]?.[day] || 'O';
  if (!emp) return { status: code, checkIn: '—', checkOut: '—', hoursMin: 0, lateMin: 0, overtimeMin: 0, earlyExitMin: 0, flag: code === 'O' ? 'Week Off' : 'Absent' };
  return buildPunchEntry(emp, code, day, state.currentDay, day * 7);
}

export function setPunchLog(empId, day, patch) {
  const emp = state.employees.find((e) => e.id === empId);
  if (!emp) return;
  if (!state.punchLogs[empId]) state.punchLogs[empId] = {};
  if (!state.attendanceMatrix[empId]) state.attendanceMatrix[empId] = {};
  const cur = getPunchLog(empId, day);
  const next = { ...cur, ...patch };
  const { startMin, endMin } = parseShiftBounds(emp.shift);

  const code = next.status || state.attendanceMatrix[empId][day] || 'P';
  if (['A', 'V', 'O'].includes(code)) {
    next.checkIn = '—';
    next.checkOut = '—';
    next.hoursMin = 0;
    next.lateMin = 0;
    next.overtimeMin = 0;
    next.earlyExitMin = 0;
    next.flag = code === 'A' ? 'Absent' : code === 'V' ? 'Leave' : 'Week Off';
  } else {
    const inMin = time12ToMin(next.checkIn);
    const outMin = time12ToMin(next.checkOut);
    if (inMin != null) {
      next.checkIn = minToTime12(inMin);
      next.lateMin = inMin > startMin + 10 ? inMin - startMin : 0;
    }
    if (outMin != null && next.checkOut !== '—' && next.checkOut !== '') {
      next.checkOut = minToTime12(outMin);
      next.overtimeMin = outMin > endMin + 15 ? outMin - endMin : 0;
      next.earlyExitMin = outMin < endMin - 15 ? endMin - outMin : 0;
      next.hoursMin = inMin != null && outMin > inMin ? outMin - inMin : 0;
    } else {
      next.checkOut = null;
      next.overtimeMin = 0;
      next.earlyExitMin = 0;
      next.hoursMin = cur.hoursMin || 300;
    }
    if (code === 'H') next.flag = next.checkOut ? 'Half-Day' : 'Half-Day • Live';
    else if (next.lateMin > 0 && next.overtimeMin > 0) next.flag = 'Late • OT';
    else if (next.lateMin > 0) next.flag = next.checkOut ? 'Late' : 'Late • Live';
    else if (next.overtimeMin > 0) next.flag = 'Overtime';
    else if (next.earlyExitMin > 0) next.flag = 'Early Exit';
    else next.flag = next.checkOut ? 'On Time' : 'On Time • Live';
  }

  state.punchLogs[empId][day] = next;
  state.attendanceMatrix[empId][day] = code;
  if (day === state.currentDay && next.hoursMin > 0) {
    emp.hoursToday = formatMinutes(next.hoursMin);
  }
  notify();
}

export function setAttendanceStatus(empId, day, statusCode) {
  if (!state.attendanceMatrix[empId]) state.attendanceMatrix[empId] = {};
  state.attendanceMatrix[empId][day] = statusCode;
  const emp = state.employees.find((e) => e.id === empId);
  if (emp) {
    if (!state.punchLogs[empId]) state.punchLogs[empId] = {};
    state.punchLogs[empId][day] = buildPunchEntry(emp, statusCode, day, state.currentDay, day * 13);
  }
  notify();
}

export function getEmployeeStats(empId) {
  const row = state.attendanceMatrix[empId] || {};
  let P = 0, A = 0, L = 0, H = 0, V = 0, O = 0;
  let totalMin = 0, overtimeMin = 0, earlyExitDays = 0, lateDays = 0;
  Object.keys(row).forEach((dStr) => {
    const d = Number(dStr);
    const code = row[d];
    if (code === 'P') P++; else if (code === 'A') A++; else if (code === 'L') L++; else if (code === 'H') H++; else if (code === 'V') V++; else if (code === 'O') O++;
    const log = state.punchLogs?.[empId]?.[d];
    if (log) {
      totalMin += Number(log.hoursMin || 0);
      overtimeMin += Number(log.overtimeMin || 0);
      if (log.earlyExitMin > 0 && code !== 'H') earlyExitDays++;
      if (log.lateMin > 0 || code === 'L') lateDays++;
    } else if (code === 'P') totalMin += 510;
    else if (code === 'L') { totalMin += 468; lateDays++; }
    else if (code === 'H') totalMin += 270;
  });
  const totalWorking = P + A + L + H + V;
  const pct = totalWorking > 0 ? Math.round(((P + L + H * 0.5) / totalWorking) * 100) : 100;
  const hoursWorked = Math.round(totalMin / 60);
  const overtimeHours = Number((overtimeMin / 60).toFixed(1));
  return { P, A, L, H, V, O, totalWorking, pct, hoursWorked, totalMin, overtimeMin, overtimeHours, earlyExitDays, lateDays };
}

export function computeSalarySlip(empId) {
  const emp = state.employees.find((e) => e.id === empId) || state.employees[0];
  if (!emp) return null;
  const st = getEmployeeStats(emp.id);
  const daysInMonth = new Date(state.year, state.monthIdx + 1, 0).getDate();
  const monthName = new Date(state.year, state.monthIdx, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
  const elapsedDays = Math.min(state.currentDay, daysInMonth);
  const unpaidDays = st.A + st.H * 0.5;
  const payableDays = Math.max(0, Number((daysInMonth - unpaidDays).toFixed(1)));
  const dailyRate = emp.baseSalary / Math.max(daysInMonth, 1);

  const basicSalary = Math.round(emp.baseSalary * 0.6);
  const hra = Math.round(emp.baseSalary * 0.25);
  const specialAllowance = Math.max(0, emp.baseSalary - basicSalary - hra);
  const overtimePay = Math.round(st.overtimeHours * (dailyRate / 8) * 1.25);
  const incentives = Math.round(emp.incentive || 0);
  const grossEarnings = basicSalary + hra + specialAllowance + incentives + overtimePay;

  const pfDeduction = Math.min(1800, Math.round(basicSalary * 0.12));
  const leaveDeduction = Math.round(unpaidDays * dailyRate);
  const chargeableLates = Math.max(0, st.lateDays - 2);
  const lateDeduction = chargeableLates * 150;
  const totalDeductions = pfDeduction + leaveDeduction + lateDeduction;
  const netPayable = Math.max(0, grossEarnings - totalDeductions);

  const matchingTx = state.upiTransactions.find((t) => t.employeeId === emp.id && t.type === 'Salary Disbursement');
  const transferStatus = matchingTx ? matchingTx.status : (emp.isAdmin ? 'Paid' : 'Pending');
  const transferRef = matchingTx ? matchingTx.id : `SAL-${state.year}${String(state.monthIdx + 1).padStart(2, '0')}-${emp.id.slice(-3)}`;
  const transferDate = matchingTx ? matchingTx.time : `Scheduled ${monthName.split(' ')[0]} End`;

  return {
    emp,
    slipNo: `WB-SLIP-${state.year}${String(state.monthIdx + 1).padStart(2, '0')}-${emp.id.replace('WB-', '')}`,
    monthName,
    daysInMonth,
    elapsedDays,
    payableDays,
    presentDays: st.P,
    lateDays: st.lateDays,
    chargeableLates,
    halfDays: st.H,
    absentDays: st.A,
    leaveDays: st.V,
    weekOffs: st.O,
    totalHoursFormatted: formatMinutes(st.totalMin),
    overtimeHours: st.overtimeHours,
    earlyExitDays: st.earlyExitDays,
    basicSalary,
    hra,
    specialAllowance,
    incentives,
    overtimePay,
    grossEarnings,
    pfDeduction,
    leaveDeduction,
    lateDeduction,
    totalDeductions,
    netPayable,
    transferStatus,
    transferRef,
    transferDate,
  };
}

export function updateTemporalData(bucket, patch) {
  state.temporal[bucket] = { ...state.temporal[bucket], ...patch };
  if (bucket === 'today') {
    const rev = Number(patch.earnings);
    if (!Number.isNaN(rev) && rev >= 0) {
      const ratio = rev / Math.max(state.earnings.todayRevenue, 1);
      state.earnings.todayRevenue = rev;
      state.earnings.trend7d[state.earnings.trend7d.length - 1] = rev;
      // Keep IT / Non-IT split proportional
      const itNew = Math.round(state.earningsByDiv.IT.todayRevenue * ratio);
      state.earningsByDiv.IT.todayRevenue = itNew;
      state.earningsByDiv.IT.trend7d[6] = itNew;
      const nonItNew = Math.max(0, rev - itNew);
      state.earningsByDiv['Non-IT'].todayRevenue = nonItNew;
      state.earningsByDiv['Non-IT'].trend7d[6] = nonItNew;
    }
    const inc = Number(patch.incentives);
    if (!Number.isNaN(inc) && inc >= 0) {
      const incRatio = inc / Math.max(state.earnings.unlockedBonuses, 1);
      state.earnings.unlockedBonuses = inc;
      const itInc = Math.round(state.earningsByDiv.IT.unlockedBonuses * incRatio);
      state.earningsByDiv.IT.unlockedBonuses = itInc;
      state.earningsByDiv['Non-IT'].unlockedBonuses = Math.max(0, inc - itInc);
    }
  }
  if (bucket === 'previous') {
    const prev = Number(patch.earnings);
    if (!Number.isNaN(prev) && prev >= 0) {
      state.earnings.yesterdayRevenue = prev;
      state.earnings.trend7d[state.earnings.trend7d.length - 2] = prev;
    }
  }
  notify();
}

export function updateDailyTarget(totalTarget) {
  const target = Math.max(1000, Number(totalTarget) || state.earnings.dailyTarget);
  const oldTotal = Math.max(1, state.earnings.dailyTarget);
  const itShare = state.earningsByDiv.IT.dailyTarget / oldTotal;
  state.earnings.dailyTarget = target;
  state.earningsByDiv.IT.dailyTarget = Math.round(target * (itShare > 0.1 && itShare < 0.9 ? itShare : 0.63));
  state.earningsByDiv['Non-IT'].dailyTarget = Math.max(500, target - state.earningsByDiv.IT.dailyTarget);
  notify();
}

export function addEmployee(payload) {
  const num = 101 + state.employees.length + Math.floor(Math.random() * 4);
  const id = `WB-${num}`;
  const div = payload.division === 'Non-IT' ? 'Non-IT' : 'IT';
  const palette = AVATAR_PALETTES[state.employees.length % AVATAR_PALETTES.length];
  const emp = {
    id,
    name: String(payload.name || 'New Staff').trim(),
    role: String(payload.role || 'Executive').trim(),
    division: div,
    department: payload.department || (div === 'IT' ? 'Software Development' : 'Non-IT Telecallers'),
    phone: String(payload.phone || '').replace(/\D/g, '').slice(-10) || '9876543999',
    email: `${String(payload.name || 'staff').trim().toLowerCase().replace(/\s+/g, '.')}@worldbuilding.in`,
    joiningDate: payload.joiningDate || todayISO(),
    emergencyContact: String(payload.emergencyContact || '9876500199').replace(/\D/g, '').slice(-10),
    upiId: payload.upiId?.trim() || `${String(payload.name || 'staff').trim().toLowerCase().replace(/\s+/g, '')}@okaxis`,
    bank: payload.bank || 'Verification Pending',
    idProof: payload.idProof || 'Verified (Aadhaar)',
    baseSalary: Number(payload.baseSalary) || 28000,
    incentive: Number(payload.incentive) || 0,
    target: Number(payload.target) || 35000,
    branch: payload.branch || BRANCHES[0].name,
    streak: 1,
    points: 200,
    badge: 'New Member',
    isAdmin: false,
    palette,
    leaveBalance: 12,
    shift: payload.shift || '09:30 AM – 06:30 PM',
    hoursToday: '0h 30m',
    taskToday: payload.taskToday || 'Onboarding completed',
    productivity: 'On Track',
  };
  state.employees.unshift(emp);
  state.attendanceMatrix[emp.id] = { [state.currentDay]: 'P' };
  state.punchLogs[emp.id] = {
    [state.currentDay]: buildPunchEntry(emp, 'P', state.currentDay, state.currentDay, 3),
  };
  notify();
  return emp;
}

export function addSoftwareProject(payload) {
  state.software.unshift({
    id: `SW-${Date.now()}`,
    project: String(payload.project || 'New Project').trim(),
    sprint: String(payload.sprint || 'Sprint 16').trim(),
    status: payload.status || 'Active',
    progress: Math.min(100, Math.max(0, Number(payload.progress) || 10)),
    devs: String(payload.devs || 'Rohan, Ananya').trim(),
    update: String(payload.update || 'Kickoff completed').trim(),
    deployNote: String(payload.deployNote || 'Pending staging').trim(),
  });
  notify();
}

export function updateSoftwareProject(id, patch) {
  const proj = state.software.find((p) => p.id === id);
  if (proj) {
    Object.assign(proj, patch);
    if (proj.progress >= 100) proj.progress = 100;
    notify();
  }
}

export function updateLeadBatch(id, patch) {
  const item = state.leads.find((l) => l.id === id);
  if (item) {
    Object.assign(item, patch);
    item.unverified = Math.max(0, item.total - item.verified);
    notify();
  }
}

export function simulateRadarRefresh() {
  const t = nowTimeStr();
  state.radar.forEach((r) => {
    if (r.status === 'Checked Out') return;
    r.time = t;
    const dx = Math.round((Math.random() - 0.5) * 6);
    const dy = Math.round((Math.random() - 0.5) * 6);
    r.rx = Math.min(86, Math.max(14, (r.rx ?? 50) + dx));
    r.ry = Math.min(86, Math.max(14, (r.ry ?? 50) + dy));
  });
  notify();
}

export function updateOwnerDetails(patch) {
  state.ownerDetails = { ...state.ownerDetails, ...patch };
  notify();
}

export function addUpiTransaction(tx) {
  state.upiTransactions.unshift({ id: `TXN-${Math.floor(91000 + Math.random() * 8999)}`, time: `Today, ${nowTimeStr()}`, ...tx });
  notify();
}

export function toggleTxStatus(txId) {
  const tx = state.upiTransactions.find((t) => t.id === txId);
  if (tx) { tx.status = tx.status === 'Paid' ? 'Pending' : 'Paid'; notify(); }
}

export function updateEmployeeProfile(empId, patch) {
  const emp = state.employees.find((e) => e.id === empId);
  if (emp) { Object.assign(emp, patch); notify(); }
}

export function redeemReward(rewardId) {
  const user = getCurrentUser();
  const rw = state.rewards.find((r) => r.id === rewardId);
  if (!user || !rw || rw.redeemed) return { ok: false, msg: 'Reward unavailable' };
  if (user.points < rw.cost) return { ok: false, msg: `Need ${rw.cost - user.points} more points` };
  user.points -= rw.cost;
  rw.redeemed = true;
  notify();
  return { ok: true, msg: `Redeemed "${rw.title}"!` };
}

export function updateEditorStatus(id, status) {
  const item = state.editors.find((x) => x.id === id);
  if (item) { item.status = status; notify(); }
}

export function addTelecallerLog(log) {
  state.telecallers.unshift({ id: `TC-${Date.now()}`, ...log });
  const rev = Number(log.revenue || 0);
  state.earnings.todayRevenue += rev;
  state.temporal.today.earnings = state.earnings.todayRevenue;
  state.temporal.today.calls = (Number(state.temporal.today.calls) || 0) + Number(log.calls || 0);
  const div = log.division === 'Non-IT' ? 'Non-IT' : 'IT';
  state.earningsByDiv[div].todayRevenue += rev;
  state.earningsByDiv[div].trend7d[6] = state.earningsByDiv[div].todayRevenue;
  state.earnings.trend7d[6] = state.earnings.todayRevenue;
  notify();
}

export function addLeadBatch(batch) {
  state.leads.unshift({ id: `LD-${Date.now()}`, ...batch });
  state.temporal.today.leads = (Number(state.temporal.today.leads) || 0) + Number(batch.verified || 0);
  notify();
}

export function resetAllDemoData() {
  state = createInitialState();
  saveState();
  notify();
}
