import { getMonthDays } from '../i18n.js';

function csvCell(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function rowToCsv(cols) {
  return cols.map(csvCell).join(',');
}

export function downloadFullHisabCsv(summary) {
  const { month, room, members, bazarEntries, meals, basaVara, calculations } = summary;
  const days = getMonthDays(month);
  const mealMode = room.meal_mode || 'lunch_dinner';
  const showLunch = mealMode !== 'dinner_only';
  const showDinner = mealMode !== 'lunch_only';

  const lines = [];

  // Title Header
  lines.push(rowToCsv(['Hisab - Full Monthly Meal, Bazar & Settlement Chart']));
  lines.push(rowToCsv(['Room', room.name, 'Room Code', room.room_code, 'Month', month]));
  lines.push('');

  // Section 1: Summary KPIs
  lines.push(rowToCsv(['=== MONTHLY SUMMARY ===']));
  lines.push(rowToCsv(['Total Bazar', calculations.totalBazar]));
  lines.push(rowToCsv(['Total Lunch', calculations.totalLunch]));
  lines.push(rowToCsv(['Total Dinner', calculations.totalDinner]));
  lines.push(rowToCsv(['Total Meals', calculations.totalMeals]));
  lines.push(rowToCsv(['Per Meal Rate', calculations.mealRate]));
  lines.push(rowToCsv(['House Rent (Basa Vara)', calculations.totalHouseRent]));
  lines.push(rowToCsv(['Total Utilities / Bills', calculations.totalUtilities]));
  lines.push(rowToCsv(['Total Basa Vara + Bills', calculations.totalBasaVara]));
  lines.push('');

  // Section 2: Member Calculation & Settlement
  lines.push(rowToCsv(['=== MEMBER CALCULATION & SETTLEMENT ===']));
  lines.push(
    rowToCsv([
      'Member',
      'Phone',
      'Role',
      'Bazar Done',
      'Lunch',
      'Dinner',
      'Total Meals',
      'Meal Cost',
      'Meal Balance (+Gets Back / -Pays)',
      'Rent Share',
      'Utilities Share',
      'Total Basa Vara Share',
      'Paid Rent',
      'Final Net Balance (+Gets Back / -Pays)',
    ])
  );
  for (const m of calculations.memberSummaries) {
    lines.push(
      rowToCsv([
        m.name,
        m.phone,
        m.role,
        m.bazarSpent,
        m.lunchCount,
        m.dinnerCount,
        m.totalMeals,
        m.mealCost,
        m.mealBalance,
        m.rentShare,
        m.utilitiesShare,
        m.totalBasaVaraShare,
        m.paidAmount,
        m.netTotalBalance,
      ])
    );
  }
  lines.push('');

  // Section 3: Daily Meal Chart
  lines.push(rowToCsv(['=== DAILY MEAL CHART ===']));
  const mealMap = new Map();
  for (const ml of meals) {
    mealMap.set(`${ml.user_id}_${ml.date}`, {
      lunch: Number(ml.lunch || 0),
      dinner: Number(ml.dinner || 0),
    });
  }

  const mealHeader = ['DATE'];
  for (const m of members) {
    if (showLunch && showDinner) {
      mealHeader.push(`${m.name} (L)`, `${m.name} (D)`, `${m.name} (Total)`);
    } else {
      mealHeader.push(m.name);
    }
  }
  mealHeader.push('Meal/Day');
  lines.push(rowToCsv(mealHeader));

  const memberMealTotals = {};
  for (const m of members) memberMealTotals[m.user_id] = { l: 0, d: 0, t: 0 };
  let grandMeals = 0;

  for (const d of days) {
    const r = [d.shortLabel];
    let daySum = 0;
    for (const m of members) {
      const cell = mealMap.get(`${m.user_id}_${d.dateStr}`) || { lunch: 0, dinner: 0 };
      const l = showLunch ? cell.lunch : 0;
      const dn = showDinner ? cell.dinner : 0;
      const tot = l + dn;
      memberMealTotals[m.user_id].l += l;
      memberMealTotals[m.user_id].d += dn;
      memberMealTotals[m.user_id].t += tot;
      daySum += tot;
      if (showLunch && showDinner) {
        r.push(l, dn, tot);
      } else {
        r.push(tot);
      }
    }
    grandMeals += daySum;
    r.push(daySum);
    lines.push(rowToCsv(r));
  }

  const mealTotalRow = ['TOTAL MEAL'];
  for (const m of members) {
    const mt = memberMealTotals[m.user_id];
    if (showLunch && showDinner) {
      mealTotalRow.push(mt.l, mt.d, mt.t);
    } else {
      mealTotalRow.push(mt.t);
    }
  }
  mealTotalRow.push(grandMeals);
  lines.push(rowToCsv(mealTotalRow));
  lines.push('');

  // Section 4: Daily Bazar Matrix
  lines.push(rowToCsv(['=== DAILY BAZAR CHART ===']));
  const bazarMatrix = {};
  const bazarTotals = {};
  for (const m of members) bazarTotals[m.user_id] = 0;
  for (const b of bazarEntries) {
    if (!bazarMatrix[b.date]) bazarMatrix[b.date] = {};
    bazarMatrix[b.date][b.buyer_user_id] =
      (bazarMatrix[b.date][b.buyer_user_id] || 0) + Number(b.amount || 0);
    if (bazarTotals[b.buyer_user_id] !== undefined) {
      bazarTotals[b.buyer_user_id] += Number(b.amount || 0);
    }
  }

  lines.push(rowToCsv(['DATE', ...members.map((m) => m.name), 'Day Total']));
  for (const d of days) {
    const rm = bazarMatrix[d.dateStr] || {};
    let dayTot = 0;
    const vals = members.map((m) => {
      const v = rm[m.user_id] || 0;
      dayTot += v;
      return v || '';
    });
    lines.push(rowToCsv([d.shortLabel, ...vals, dayTot || '']));
  }
  lines.push(
    rowToCsv(['BAZAR TOTAL', ...members.map((m) => bazarTotals[m.user_id] || 0), calculations.totalBazar])
  );
  lines.push('');

  // Section 5: Itemized Bazar List
  lines.push(rowToCsv(['=== BAZAR ITEM LISTS ===']));
  lines.push(rowToCsv(['Date', 'Member', 'Items Bought', 'Amount']));
  for (const b of bazarEntries) {
    lines.push(rowToCsv([b.date, b.buyer_name, b.items, b.amount]));
  }

  // Section 6: Basa Vara Breakdown
  lines.push('');
  lines.push(rowToCsv(['=== BASA VARA & BILLS ===']));
  lines.push(rowToCsv(['House Rent', basaVara.house_rent]));
  lines.push(rowToCsv(['Electricity', basaVara.electricity]));
  lines.push(rowToCsv(['Gas', basaVara.gas]));
  lines.push(rowToCsv(['Water', basaVara.water]));
  lines.push(rowToCsv(['Internet', basaVara.internet]));
  lines.push(rowToCsv(['Maid', basaVara.maid]));
  lines.push(rowToCsv(['Service Charge', basaVara.service_charge]));
  lines.push(rowToCsv(['Other Cost', basaVara.other_cost]));

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeRoom = room.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
  a.href = url;
  a.download = `Hisab_${safeRoom}_${month}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
