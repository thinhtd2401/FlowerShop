const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateSalaryOverview } = require('../src/utils/salaryCalculator');

const users = [
  { id: 'u1', name: 'Alice', email: 'a@test.com', avatar: '', role: 'admin', isSalaryEligible: true },
  { id: 'u2', name: 'Bob', email: 'b@test.com', avatar: '', role: 'staff', isSalaryEligible: true },
  { id: 'u3', name: 'Charlie', email: 'c@test.com', avatar: '', role: 'staff', isSalaryEligible: false }
];

test('computes avgCostPerBouquet from completed orders only and splits dayNetBase = actualReceived - dayCost', () => {
  const orders = [
    // Day 1: 2 completed bouquets = 500,000; 1 pending bouquet with 50,000 deposit (pending qty NOT counted in bouquets)
    { id: 'o1', delivery_date: '10/10/2026', status: 'completed', quantity: 2, total_amount: 500000, deposit_amount: 500000, assigned_user_id: 'u1' },
    { id: 'o2', delivery_date: '10/10/2026', status: 'pending', quantity: 3, total_amount: 900000, deposit_amount: 50000, assigned_user_id: 'u2' },
    // Day 2: 2 completed bouquets = 400,000
    { id: 'o3', delivery_date: '11/10/2026', status: 'completed', quantity: 2, total_amount: 400000, deposit_amount: 400000, assigned_user_id: 'u1' }
  ];

  // Total expenses = 400,000 across 4 completed bouquets => avg = 100,000/bouquet
  const expenses = [
    { id: 'e1', date: '09/10/2026', total_cost: 400000 }
  ];

  const result = calculateSalaryOverview({
    allUsers: users,
    allOrders: orders,
    allExpenses: expenses,
    configByDate: {},
    sortedDates: ['11/10/2026', '10/10/2026', '09/10/2026']
  });

  assert.equal(result.kpis.totalCompletedBouquets, 4);
  assert.equal(result.kpis.avgCostPerBouquet, 100000);
  assert.equal(result.kpis.totalCost, 400000);
  assert.equal(result.kpis.totalActualReceived, 950000);
  assert.equal(result.kpis.totalProfit, 550000);

  // Day 11/10/2026: actualReceived = 400,000, completedBouquets = 2, dayCost = 200,000, netBase = 200,000 -> u1: 100,000, u2: 100,000
  const day11 = result.dailyBreakdown.find(d => d.date === '11/10/2026');
  assert.equal(day11.completedBouquets, 2);
  assert.equal(day11.cost, 200000);
  assert.equal(day11.netSalaryBase, 200000);
  assert.equal(day11.allocations.find(a => a.userId === 'u1').salary, 100000);
  assert.equal(day11.allocations.find(a => a.userId === 'u2').salary, 100000);

  // Day 10/10/2026: actualReceived = 550,000, completedBouquets = 2, dayCost = 200,000, netBase = 350,000 -> u1: 175,000, u2: 175,000
  const day10 = result.dailyBreakdown.find(d => d.date === '10/10/2026');
  assert.equal(day10.completedBouquets, 2);
  assert.equal(day10.cost, 200000);
  assert.equal(day10.netSalaryBase, 350000);
  assert.equal(day10.allocations.find(a => a.userId === 'u1').salary, 175000);
  assert.equal(day10.allocations.find(a => a.userId === 'u2').salary, 175000);

  // Day 09/10/2026 (expense only): 0 orders, 0 bouquets, 0 cost, 0 netBase
  const day09 = result.dailyBreakdown.find(d => d.date === '09/10/2026');
  assert.equal(day09.cost, 0);
  assert.equal(day09.netSalaryBase, 0);

  // Total salary = sum of daily salaries (no period-end cost deduction)
  const u1 = result.userSummaries.find(u => u.id === 'u1');
  const u2 = result.userSummaries.find(u => u.id === 'u2');
  const u3 = result.userSummaries.find(u => u.id === 'u3');
  assert.equal(u1.totalSalary, 275000);
  assert.equal(u1.participatingDaysCount, 2);
  assert.equal(u1.totalCostDeduction, 0);
  assert.equal(u2.totalSalary, 275000);
  assert.equal(u3.totalSalary, 0);
  assert.equal(result.kpis.totalSalaryAllocated, 550000);
});

test('supports custom daily percentage allocation on dayNetBase', () => {
  const orders = [
    { id: 'o1', delivery_date: '15/10/2026', status: 'completed', quantity: 1, total_amount: 500000, deposit_amount: 500000 }
  ];
  const expenses = [
    { id: 'e1', date: '15/10/2026', total_cost: 100000 }
  ];
  const configByDate = {
    '15/10/2026': [
      { user_id: 'u1', percentage: 70, is_participating: 1, notes: 'Chính' },
      { user_id: 'u2', percentage: 0, is_participating: 0, notes: 'Nghỉ' },
      { user_id: 'u3', percentage: 30, is_participating: 1, notes: 'Phụ' }
    ]
  };

  const result = calculateSalaryOverview({
    allUsers: users,
    allOrders: orders,
    allExpenses: expenses,
    configByDate,
    sortedDates: ['15/10/2026']
  });

  // dayNetBase = 500,000 - 100,000 = 400,000
  assert.equal(result.userSummaries.find(u => u.id === 'u1').totalSalary, 280000);
  assert.equal(result.userSummaries.find(u => u.id === 'u2').totalSalary, 0);
  assert.equal(result.userSummaries.find(u => u.id === 'u3').totalSalary, 120000);
});

test('handles zero completed bouquets safely without NaN and splits negative dayNetBase symmetrically', () => {
  const ordersZero = [
    { id: 'o1', delivery_date: '12/10/2026', status: 'pending', quantity: 2, total_amount: 400000, deposit_amount: 100000 }
  ];
  const expensesZero = [
    { id: 'e1', date: '12/10/2026', total_cost: 200000 }
  ];

  const resZero = calculateSalaryOverview({
    allUsers: users,
    allOrders: ordersZero,
    allExpenses: expensesZero,
    configByDate: {},
    sortedDates: ['12/10/2026']
  });

  assert.equal(resZero.kpis.avgCostPerBouquet, 0);
  assert.equal(resZero.dailyBreakdown[0].cost, 0);
  assert.equal(resZero.dailyBreakdown[0].netSalaryBase, 100000);
  assert.equal(resZero.userSummaries.find(u => u.id === 'u1').totalSalary, 50000);
  assert.equal(resZero.userSummaries.find(u => u.id === 'u2').totalSalary, 50000);

  // Negative dayNetBase scenario: Day 1 has 1 completed order worth 50,000, total cost = 150,000 => net = -100,000
  const ordersNeg = [
    { id: 'o2', delivery_date: '13/10/2026', status: 'completed', quantity: 1, total_amount: 50000, deposit_amount: 50000 }
  ];
  const expensesNeg = [
    { id: 'e2', date: '13/10/2026', total_cost: 150000 }
  ];

  const resNeg = calculateSalaryOverview({
    allUsers: users,
    allOrders: ordersNeg,
    allExpenses: expensesNeg,
    configByDate: {},
    sortedDates: ['13/10/2026']
  });

  assert.equal(resNeg.dailyBreakdown[0].netSalaryBase, -100000);
  assert.equal(resNeg.userSummaries.find(u => u.id === 'u1').totalSalary, -50000);
  assert.equal(resNeg.userSummaries.find(u => u.id === 'u2').totalSalary, -50000);
});

test('treats delivering orders like pending/ready (deposit only, excluded from completed bouquets)', () => {
  const orders = [
    { id: 'o1', delivery_date: '14/10/2026', status: 'completed', quantity: 1, total_amount: 500000, deposit_amount: 500000 },
    { id: 'o2', delivery_date: '14/10/2026', status: 'delivering', quantity: 2, total_amount: 600000, deposit_amount: 200000 }
  ];
  const expenses = [
    { id: 'e1', date: '14/10/2026', total_cost: 100000 }
  ];

  const result = calculateSalaryOverview({
    allUsers: users,
    allOrders: orders,
    allExpenses: expenses,
    configByDate: {},
    sortedDates: ['14/10/2026']
  });

  assert.equal(result.kpis.totalCompletedBouquets, 1);
  assert.equal(result.kpis.totalActualReceived, 700000);
  assert.equal(result.dailyBreakdown[0].actualReceived, 700000);
  assert.equal(result.dailyBreakdown[0].cost, 100000);
  assert.equal(result.dailyBreakdown[0].netSalaryBase, 600000);
});
