/**
 * utils/salaryCalculator.js - Pure salary calculation logic (read-only, side-effect free)
 *
 * Formula:
 * 1. avgCostPerBouquet = totalCost / totalCompletedBouquets (within selected period)
 * 2. dayCost = Math.round(dayCompletedBouquets * exactAvgCostPerBouquet)
 * 3. dayNetBase = dayActualReceived - dayCost
 * 4. Daily allocations split dayNetBase by custom % (daily_salary_config) or equally among eligibleUsers
 * 5. User totalSalary = sum of daily salaries across all days in period
 */

/**
 * Compute cash actually received for an order.
 * Completed orders count 100% of total_amount; pending/ready/delivering orders count deposit_amount.
 * @param {object} order
 * @returns {number}
 */
function calculateOrderActualReceived(order) {
  if (!order) return 0;
  if (order.status === 'completed') return order.total_amount || 0;
  if (order.status === 'pending' || order.status === 'ready' || order.status === 'delivering') return order.deposit_amount || 0;
  return 0;
}

/**
 * Compute daily salary allocations for a single day based on dayNetBase.
 * @param {object} params
 * @param {number} params.dayNetBase
 * @param {Array} params.allUsers
 * @param {Array} params.eligibleUsers
 * @param {Array} params.customRows
 * @returns {Array}
 */
function computeDailyAllocations({ dayNetBase, allUsers, eligibleUsers, customRows }) {
  const isCustom = customRows.length > 0;

  if (isCustom) {
    return allUsers.map(user => {
      const cfg = customRows.find(c => c.user_id === user.id);
      const isParticipating = cfg ? Boolean(cfg.is_participating) : false;
      const percentage = cfg ? Number(cfg.percentage) || 0 : 0;
      const notes = cfg ? (cfg.notes || '') : '';
      const salary = isParticipating ? Math.round(dayNetBase * (percentage / 100)) : 0;

      return {
        userId: user.id,
        userName: user.name,
        avatar: user.avatar,
        role: user.role,
        isParticipating,
        percentage,
        receivedShare: salary,
        salary,
        notes
      };
    });
  }

  const defaultEligibleCount = eligibleUsers.length;
  const equalPercentage = defaultEligibleCount > 0
    ? Number((100 / defaultEligibleCount).toFixed(2))
    : 0;

  let allocatedSoFar = 0;

  return allUsers.map(user => {
    const isParticipating = user.isSalaryEligible;
    const userIdx = eligibleUsers.findIndex(u => u.id === user.id);
    let salary = 0;

    if (isParticipating && defaultEligibleCount > 0) {
      if (userIdx === defaultEligibleCount - 1) {
        // Remainder guarantees daily allocations sum exactly to dayNetBase (including negative values)
        salary = dayNetBase - allocatedSoFar;
      } else {
        salary = Math.round(dayNetBase / defaultEligibleCount);
        allocatedSoFar += salary;
      }
    }

    return {
      userId: user.id,
      userName: user.name,
      avatar: user.avatar,
      role: user.role,
      isParticipating,
      percentage: isParticipating ? equalPercentage : 0,
      receivedShare: salary,
      salary,
      notes: ''
    };
  });
}

/**
 * Calculate complete salary overview, KPIs, user summaries, and daily breakdown.
 * @param {object} params
 * @param {Array} params.allUsers
 * @param {Array} params.allOrders - Active orders (status != 'cancelled') filtered by date range
 * @param {Array} params.allExpenses - Expenses filtered by date range
 * @param {object} params.configByDate - Map of date string -> daily_salary_config rows
 * @param {Array<string>} params.sortedDates - Sorted date strings (newest first)
 * @param {string} [params.filterField='delivery_date']
 * @returns {object}
 */
function calculateSalaryOverview({
  allUsers,
  allOrders,
  allExpenses,
  configByDate,
  sortedDates,
  filterField = 'delivery_date'
}) {
  const eligibleUsers = allUsers.filter(u => u.isSalaryEligible);

  const userOrderStats = {};
  const userTotalSalary = {};
  const userParticipatingDays = {};

  allUsers.forEach(u => {
    userOrderStats[u.id] = { orderCount: 0, orderTotalAmount: 0 };
    userTotalSalary[u.id] = 0;
    userParticipatingDays[u.id] = 0;
  });

  allOrders.forEach(o => {
    const assignedId = o.assigned_user_id;
    if (assignedId && userOrderStats[assignedId]) {
      userOrderStats[assignedId].orderCount += 1;
      userOrderStats[assignedId].orderTotalAmount += (o.total_amount || 0);
    }
  });

  // Period-level totals
  const totalRevenue = allOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0);
  const totalActualReceived = allOrders.reduce((sum, o) => sum + calculateOrderActualReceived(o), 0);
  const totalCost = allExpenses.reduce((sum, e) => sum + (e.total_cost || 0), 0);
  const totalProfit = totalActualReceived - totalCost;

  // Only completed orders count toward bouquet quantity for average cost per bouquet
  const totalCompletedBouquets = allOrders
    .filter(o => o.status === 'completed')
    .reduce((sum, o) => sum + (Number(o.quantity) || 0), 0);

  const exactAvgCostPerBouquet = totalCompletedBouquets > 0
    ? totalCost / totalCompletedBouquets
    : 0;
  const avgCostPerBouquet = Math.round(exactAvgCostPerBouquet);

  // Daily breakdown
  const dailyBreakdown = sortedDates.map(dateStr => {
    const dayOrders = allOrders.filter(o => o[filterField] === dateStr);
    const dayRevenue = dayOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0);
    const dayActualReceived = dayOrders.reduce((sum, o) => sum + calculateOrderActualReceived(o), 0);
    const dayCompletedBouquets = dayOrders
      .filter(o => o.status === 'completed')
      .reduce((sum, o) => sum + (Number(o.quantity) || 0), 0);

    const dayCost = Math.round(dayCompletedBouquets * exactAvgCostPerBouquet);
    const dayNetBase = dayActualReceived - dayCost;

    const customRows = configByDate[dateStr] || [];
    const isCustom = customRows.length > 0;
    const allocations = computeDailyAllocations({
      dayNetBase,
      allUsers,
      eligibleUsers,
      customRows
    });

    allocations.forEach(a => {
      if (a.isParticipating) {
        userTotalSalary[a.userId] = (userTotalSalary[a.userId] || 0) + a.salary;
        if (dayOrders.length > 0) {
          userParticipatingDays[a.userId] = (userParticipatingDays[a.userId] || 0) + 1;
        }
      }
    });

    return {
      date: dateStr,
      orderCount: dayOrders.length,
      completedBouquets: dayCompletedBouquets,
      revenue: dayRevenue,
      actualReceived: dayActualReceived,
      cost: dayCost,
      netSalaryBase: dayNetBase,
      profit: dayNetBase,
      avgCostPerBouquet,
      isCustom,
      allocations
    };
  });

  // Period user summary: total salary = sum of daily salaries
  const userSummaries = allUsers.map(user => {
    const stats = userOrderStats[user.id] || { orderCount: 0, orderTotalAmount: 0 };
    const totalSalary = userTotalSalary[user.id] || 0;

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      role: user.role,
      isSalaryEligible: user.isSalaryEligible,
      orderCount: stats.orderCount,
      orderTotalAmount: stats.orderTotalAmount,
      participatingDaysCount: userParticipatingDays[user.id] || 0,
      totalReceivedShare: totalSalary,
      totalCostDeduction: 0,
      totalSalary
    };
  });

  const totalSalaryAllocated = userSummaries.reduce((sum, u) => sum + u.totalSalary, 0);
  const totalAllocatedCost = dailyBreakdown.reduce((sum, d) => sum + d.cost, 0);

  return {
    kpis: {
      totalRevenue,
      totalActualReceived,
      totalCost,
      totalProfit,
      totalCompletedBouquets,
      avgCostPerBouquet,
      totalAllocatedCost,
      totalGrossSalary: totalSalaryAllocated,
      totalSalaryAllocated,
      costPerEligibleUser: 0,
      totalOrdersCount: allOrders.length,
      activeParticipantsCount: eligibleUsers.length
    },
    userSummaries,
    dailyBreakdown
  };
}

module.exports = {
  calculateOrderActualReceived,
  computeDailyAllocations,
  calculateSalaryOverview
};
