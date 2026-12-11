/**
 * pages/SalaryManagement.jsx - Quản lý & Bảng tính lương theo ngày
 * Phân chia lợi nhuận theo tỷ lệ linh hoạt, thống kê số đơn tiếp nhận của từng người
 * BẢO MẬT: Chỉ Admin & Quản lý (Manager) mới có quyền truy cập
 * Tuân thủ quy tắc AGENTS.md: Lucide icons only (no emoji), responsive mobile/tablet/desktop, no-zoom inputs
 */
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  DollarSign,
  TrendingUp,
  ShoppingBag,
  Users,
  Calendar,
  Edit3,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Settings,
  Filter,
  Search,
  X,
  ChevronDown,
  ChevronUp,
  UserCheck,
  Wallet,
  Clock,
  Sparkles,
  Info,
  Loader2,
  Tag,
  Package
} from 'lucide-react';
import { salaryApi } from '../api';
import { formatMoney, formatSignedMoney } from '../utils/format';
import DatePicker from '../components/UI/DatePicker';
import SalaryConfigModal from '../components/Modals/SalaryConfigModal';
import DailyAllocationModal from '../components/Modals/DailyAllocationModal';

function getTodayDMY() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export default function SalaryManagement({ showToast }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Filters - Mặc định luôn là toàn bộ (startDate = '', endDate = '')
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Modals state
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [selectedDayData, setSelectedDayData] = useState(null);

  // Fetch overview data (cố định căn cứ theo ngày giao hàng)
  const fetchSalaryOverview = useCallback(async () => {
    try {
      setLoading(true);
      const params = {
        from: startDate || undefined,
        to: endDate || undefined
      };
      const res = await salaryApi.getOverview(params);
      setData(res);
    } catch (err) {
      showToast?.(err.response?.data?.error || 'Lỗi tải dữ liệu bảng lương', 'error');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, showToast]);

  useEffect(() => {
    fetchSalaryOverview();
  }, [fetchSalaryOverview]);

  // CHỈ HIỂN THỊ NHÂN SỰ ĐƯỢC TÍNH LƯƠNG
  const filteredUserSummaries = useMemo(() => {
    if (!data?.userSummaries) return [];
    return data.userSummaries.filter(u => u.isSalaryEligible);
  }, [data?.userSummaries]);

  return (
    <div className="orders-container salary-management-page">
      {/* Page Header */}
      <div className="orders-header salary-header-wrapper">
        <div className="orders-title-section">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="header-icon-box" style={{ background: 'var(--primary-subtle)', color: 'var(--primary)', padding: 8, borderRadius: 10 }}>
              <DollarSign size={22} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: 'var(--text-main)' }}>
                Quản Lý &amp; Bảng Lương
              </h2>
              <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                Chi phí ngày = Số bó hoàn thành × Giá TB/bó. Lương ngày chia theo tỷ lệ % của (Tiền thực nhận − Chi phí ngày)
              </p>
            </div>
          </div>
        </div>

        <div className="orders-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setConfigModalOpen(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            title="Chọn ai trong hệ thống sẽ tham gia nhận lương chia theo ngày"
          >
            <Users size={16} />
            <span>Cài Đặt Nhân Sự Tính Lương</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar - Tinh gọn, chỉ lọc theo Ngày Giao Hàng (Mặc định toàn bộ) */}
      <div className="salary-filter-bar">
        <div className="salary-filter-row">
          <div className="salary-filter-title-group" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Calendar size={16} color="var(--primary)" />
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-main)' }}>
              Khoảng ngày giao:
            </span>
          </div>

          {/* Date Range Picker */}
          <div className="date-range-picker" title="Lọc dữ liệu theo khoảng ngày giao hàng (bỏ trống để xem toàn bộ)">
            <DatePicker
              label="Từ:"
              value={startDate}
              onChange={(dmy) => setStartDate(dmy)}
              clearable={false}
              placeholder="dd/mm/yyyy"
            />
            <span className="date-range-sep">—</span>
            <DatePicker
              label="Đến:"
              icon={false}
              value={endDate}
              onChange={(dmy) => setEndDate(dmy)}
              clearable={false}
              placeholder="dd/mm/yyyy"
            />
            {(startDate || endDate) && (
              <button
                type="button"
                className="btn-clear-date"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                }}
                title="Xóa lọc khoảng ngày, xem toàn bộ"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* KPI Cards Strip - Luôn cố định trên 1 dòng duy nhất trên mọi màn hình */}
      <div className="orders-summary-bar salary-summary-bar" style={{ padding: 0, background: 'transparent', border: 'none', boxShadow: 'none' }}>
        <div className="summary-stats-grid salary-kpi-grid">
          {/* Card 1: Tiền Thực Nhận */}
          <div className="summary-stat-chip">
            <div className="summary-stat-icon paid" style={{ background: 'var(--primary-subtle)', color: 'var(--primary)' }}>
              <Wallet size={18} />
            </div>
            <div className="summary-stat-info">
              <span className="summary-stat-label">Tiền Thực Nhận</span>
              <span className="summary-stat-value" style={{ color: 'var(--primary)' }}>
                {loading ? '...' : formatMoney(data?.kpis?.totalActualReceived || 0)}
              </span>
            </div>
          </div>

          {/* Card 2: Vốn & Chi Phí */}
          <div className="summary-stat-chip">
            <div className="summary-stat-icon" style={{ background: '#fff7ed', color: '#c2410c' }}>
              <Tag size={18} />
            </div>
            <div className="summary-stat-info">
              <span className="summary-stat-label">Vốn &amp; Chi Phí</span>
              <span className="summary-stat-value" style={{ color: '#c2410c' }}>
                {loading ? '...' : formatMoney(data?.kpis?.totalCost || 0)}
              </span>
            </div>
          </div>

          {/* Card 3: Lợi Nhuận Ròng */}
          <div className="summary-stat-chip">
            <div className="summary-stat-icon orders" style={{ background: 'var(--status-ready-bg)', color: 'var(--status-ready-text)' }}>
              <TrendingUp size={18} />
            </div>
            <div className="summary-stat-info">
              <span className="summary-stat-label">Lợi Nhuận Ròng</span>
              <span className="summary-stat-value" style={{ color: (data?.kpis?.totalProfit || 0) >= 0 ? 'var(--status-completed-text)' : '#e11d48' }}>
                {loading ? '...' : formatMoney(data?.kpis?.totalProfit || 0)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Average Cost Per Bouquet Info Banner */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          padding: '10px 14px',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-color)',
          borderRadius: 10,
          fontSize: 12.5,
          color: 'var(--text-muted)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Package size={15} color="var(--primary)" style={{ flexShrink: 0 }} />
          <span>
            Tổng bó hoàn thành:{' '}
            <strong style={{ color: 'var(--text-main)' }}>
              {loading ? '...' : `${data?.kpis?.totalCompletedBouquets || 0} bó`}
            </strong>
          </span>
          <span style={{ color: 'var(--border-color)' }}>•</span>
          <span>
            Giá TB mỗi bó:{' '}
            <strong style={{ color: '#c2410c' }}>
              {loading ? '...' : formatMoney(data?.kpis?.avgCostPerBouquet || 0)}
            </strong>
            <span style={{ marginLeft: 4, fontSize: 11.5 }}>
              (= Tổng vốn &amp; chi phí / Tổng bó hoàn thành)
            </span>
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <DollarSign size={14} color="var(--primary)" style={{ flexShrink: 0 }} />
          <span>
            Tổng lương kỳ:{' '}
            <strong style={{ color: (data?.kpis?.totalSalaryAllocated || 0) >= 0 ? 'var(--primary)' : '#e11d48' }}>
              {loading ? '...' : formatMoney(data?.kpis?.totalSalaryAllocated || 0)}
            </strong>
          </span>
        </div>
      </div>

      {/* SECTION 1: TỔNG QUAN LƯƠNG & HIỆU SUẤT TỪNG NGƯỜI */}
      <div>
        <div className="salary-section-header">
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              <UserCheck size={18} color="var(--primary)" />
              <span>Tổng Quan Lương Từng Người</span>
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--text-muted)' }}>
              Tổng tiền lương trong kỳ bằng tổng tiền lương chia theo từng ngày (đã tính trên thực nhận − chi phí ngày)
            </p>
          </div>
        </div>

        {/* User Cards Grid */}
        <div className="salary-user-grid">
          {filteredUserSummaries.map(user => {
            return (
              <div
                key={user.id}
                style={{
                  background: 'var(--bg-surface)',
                  border: '1.5px solid var(--primary)',
                  borderRadius: 12,
                  padding: 16,
                  boxShadow: 'var(--shadow-sm)',
                  position: 'relative',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 12
                }}
              >
                {/* User Header - Đã loại bỏ badge "Có tính lương" vì chỉ người có tính lương mới hiển thị */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div className="user-avatar-tiny" style={{ width: 40, height: 40, fontSize: 16 }}>
                    {user.avatar ? (
                      <img src={user.avatar} alt={user.name} />
                    ) : (
                      <span>{user.name?.charAt(0).toUpperCase() || 'U'}</span>
                    )}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {user.name}
                    </div>
                    <span
                      className={`role-badge role-${user.role}`}
                      style={{ fontSize: 10.5, padding: '2px 8px', borderRadius: 10, display: 'inline-block', marginTop: 2 }}
                    >
                      {user.role === 'admin' ? 'Admin' : user.role === 'manager' ? 'Quản lý' : 'Nhân viên'}
                    </span>
                  </div>
                </div>

                {/* Performance & Salary Stats - 4 Hàng Bóc Tách Rõ Ràng */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    paddingTop: 10,
                    borderTop: '1px dashed var(--border-light)'
                  }}
                >
                  {/* Hàng 1: Đơn tiếp nhận & Doanh số */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-app)', padding: '6px 10px', borderRadius: 8, fontSize: 12 }}>
                    <div style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
                      <ShoppingBag size={12} /> <span>Đơn tiếp nhận:</span>
                    </div>
                    <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                      {user.orderCount} đơn <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: 11 }}>({formatMoney(user.orderTotalAmount)})</span>
                    </div>
                  </div>

                  {/* Hàng 2: Số ngày tham gia trong kỳ */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-app)', padding: '6px 10px', borderRadius: 8, fontSize: 12 }}>
                    <div style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Calendar size={12} color="var(--primary)" /> <span>Số ngày có lương:</span>
                    </div>
                    <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                      {user.participatingDaysCount || 0} ngày
                    </div>
                  </div>

                  {/* Hàng 3: Thực lĩnh cuối cùng = Tổng lương các ngày */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      background: 'var(--primary-subtle)',
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid rgba(var(--primary-rgb), 0.25)',
                      marginTop: 3
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 12, color: 'var(--primary)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <DollarSign size={13} /> Thực Lĩnh Kỳ Này
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 1 }}>
                        Tổng lương các ngày trong kỳ
                      </div>
                    </div>
                    <div
                      style={{
                        fontSize: 16.5,
                        fontWeight: 800,
                        color: user.totalSalary >= 0 ? 'var(--primary)' : '#e11d48'
                      }}
                    >
                      {formatMoney(user.totalSalary)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION 2: BẢNG NHẬT KÝ THEO NGÀY & NÚT ĐIỀU CHỈNH TỶ LỆ */}
      <div>
        <div className="salary-section-header">
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Calendar size={18} color="var(--primary)" />
              <span>Nhật Ký Lương &amp; Chi Phí Bó Hoa Từng Ngày</span>
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--text-muted)' }}>
              Chi phí ngày = Số bó hoàn thành × Giá TB/bó. Lương ngày phân bổ theo tỷ lệ % của (Tiền thực nhận − Chi phí ngày)
            </p>
          </div>
        </div>

        {/* Daily Breakdown Table for Desktop & Tablet with Horizontal Scroll */}
        <div className="table-responsive salary-table-responsive desktop-only-table">
          <table className="data-table salary-table">
            <thead>
              <tr>
                <th style={{ width: 40, textAlign: 'center' }}>STT</th>
                <th style={{ whiteSpace: 'nowrap' }}>Ngày Giao Hàng</th>
                <th style={{ textAlign: 'center', width: 90 }}>Đơn / Bó</th>
                <th>Doanh Thu Đơn</th>
                <th>Tiền Thực Nhận</th>
                <th>Chi Phí Ngày</th>
                <th>Thực Nhận − Chi Phí</th>
                <th>Trạng Thái Tỷ Lệ</th>
                <th>Phân Bổ Lương Ngày</th>
                <th style={{ textAlign: 'center', width: 95 }}>Thao Tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <Loader2 size={18} className="animate-spin" color="var(--primary)" />
                      <span>Đang tính toán số liệu lương...</span>
                    </div>
                  </td>
                </tr>
              ) : (data?.dailyBreakdown || []).length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                    Không có dữ liệu phát sinh trong khoảng thời gian đã chọn
                  </td>
                </tr>
              ) : (
                data.dailyBreakdown.map((day, idx) => {
                  const netBase = day.netSalaryBase ?? (day.actualReceived - day.cost);
                  return (
                    <tr key={day.date}>
                      <td style={{ textAlign: 'center', fontWeight: 600, color: 'var(--text-muted)', fontSize: 12 }}>
                        {idx + 1}
                      </td>
                      <td>
                        <strong style={{ fontSize: 13.5 }}>{day.date}</strong>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                          <span className="order-qty-tag">{day.orderCount} đơn</span>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {day.completedBouquets || 0} bó HT
                          </span>
                        </div>
                      </td>
                      <td style={{ color: 'var(--text-muted)' }}>{formatMoney(day.revenue)}</td>
                      <td>
                        <strong style={{ color: 'var(--text-main)', fontSize: 13.5 }}>
                          {formatMoney(day.actualReceived)}
                        </strong>
                      </td>
                      <td>
                        <div style={{ color: '#c2410c', fontWeight: 600 }}>{formatMoney(day.cost)}</div>
                        <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                          {day.completedBouquets || 0} × {formatMoney(day.avgCostPerBouquet ?? data?.kpis?.avgCostPerBouquet ?? 0)}
                        </div>
                      </td>
                      <td>
                        <strong style={{ color: netBase >= 0 ? 'var(--primary)' : '#e11d48', fontSize: 13.5 }}>
                          {formatMoney(netBase)}
                        </strong>
                      </td>
                      <td>
                        {day.isCustom ? (
                          <span
                            style={{
                              fontSize: 11.5,
                              fontWeight: 600,
                              color: '#b45309',
                              background: '#fffbeb',
                              border: '1px solid #fde68a',
                              padding: '2px 8px',
                              borderRadius: 12,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4
                            }}
                          >
                            <Edit3 size={11} /> Tùy biến Admin
                          </span>
                        ) : (
                          <span
                            style={{
                              fontSize: 11.5,
                              color: 'var(--text-muted)',
                              background: 'var(--bg-app)',
                              padding: '2px 8px',
                              borderRadius: 12
                            }}
                          >
                            Mặc định chia đều
                          </span>
                        )}
                      </td>
                      <td>
                        <div className="salary-alloc-list">
                          {day.allocations
                            .filter(a => a.isParticipating)
                            .map(a => {
                              const daySalary = a.salary ?? a.receivedShare ?? 0;
                              return (
                                <div key={a.userId} className="salary-alloc-item">
                                  <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{a.userName}:</span>
                                  <span style={{ color: 'var(--primary)', fontWeight: 700 }}>{a.percentage}%</span>
                                  <span style={{ color: daySalary >= 0 ? 'var(--text-muted)' : '#e11d48', fontWeight: 500 }}>
                                    ({formatSignedMoney(daySalary)})
                                  </span>
                                  {a.notes && (
                                    <span style={{ fontSize: 10.5, color: 'var(--text-light)', fontStyle: 'italic' }}>
                                      • {a.notes}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          {day.allocations.filter(a => a.isParticipating).length === 0 && (
                            <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontStyle: 'italic' }}>
                              Chưa có ai nhận
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setSelectedDayData(day)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontSize: 11.5,
                            padding: '4px 10px'
                          }}
                          title="Điều chỉnh tỷ lệ phần trăm cho ngày này"
                        >
                          <Edit3 size={12} />
                          <span>Sửa Tỷ Lệ</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards View for Daily Breakdown */}
        <div className="mobile-only-cards" style={{ marginTop: 12 }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
              <Loader2 size={20} className="animate-spin" />
            </div>
          ) : (data?.dailyBreakdown || []).map((day, idx) => (
            <div
              key={day.date}
              className="mobile-order-card"
              style={{
                borderLeft: day.isCustom ? '4px solid #f59e0b' : '4px solid var(--primary)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: 0.3 }}>Ngày giao hàng</div>
                  <span style={{ fontWeight: 800, fontSize: 15, color: 'var(--text-main)' }}>{day.date}</span>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                    {day.orderCount} đơn • {day.completedBouquets || 0} bó hoàn thành
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSelectedDayData(day)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, padding: '5px 10px' }}
                >
                  <Edit3 size={12} />
                  <span>Sửa Tỷ Lệ</span>
                </button>
              </div>

              {/* Financial values */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: 8,
                  background: 'var(--bg-app)',
                  padding: 8,
                  borderRadius: 8,
                  marginTop: 10,
                  fontSize: 12
                }}
              >
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Thực nhận</div>
                  <strong style={{ fontSize: 12, color: 'var(--text-main)' }}>{formatMoney(day.actualReceived)}</strong>
                </div>
                <div>
                  <div style={{ color: '#c2410c', fontSize: 11 }}>Chi phí ({day.completedBouquets || 0} bó)</div>
                  <strong style={{ fontSize: 12, color: '#c2410c' }}>{formatMoney(day.cost)}</strong>
                </div>
                <div>
                  <div style={{ color: 'var(--primary)', fontSize: 11, fontWeight: 600 }}>Cơ sở lương</div>
                  <strong
                    style={{
                      fontSize: 12.5,
                      color: (day.netSalaryBase ?? (day.actualReceived - day.cost)) >= 0 ? 'var(--primary)' : '#e11d48'
                    }}
                  >
                    {formatMoney(day.netSalaryBase ?? (day.actualReceived - day.cost))}
                  </strong>
                </div>
              </div>

              {/* Split list */}
              <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px dashed var(--border-light)' }}>
                <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>
                  Phân bổ lương ngày ({day.isCustom ? 'Đã tùy biến' : 'Mặc định'}):
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {day.allocations
                    .filter(a => a.isParticipating)
                    .map(a => {
                      const daySalary = a.salary ?? a.receivedShare ?? 0;
                      return (
                        <div key={a.userId} style={{ fontSize: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span>
                            <strong>{a.userName}</strong> ({a.percentage}%)
                          </span>
                          <strong style={{ color: daySalary >= 0 ? 'var(--primary)' : '#e11d48' }}>
                            {formatSignedMoney(daySalary)}
                          </strong>
                        </div>
                      );
                    })}
                  {day.allocations.filter(a => a.isParticipating).length === 0 && (
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontStyle: 'italic' }}>
                      Chưa có ai nhận
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Salary Config Modal */}
      {configModalOpen && (
        <SalaryConfigModal
          isOpen={configModalOpen}
          onClose={() => setConfigModalOpen(false)}
          onSaved={fetchSalaryOverview}
          showToast={showToast}
        />
      )}

      {/* Daily Allocation Modal */}
      {selectedDayData && (
        <DailyAllocationModal
          isOpen={!!selectedDayData}
          dayData={selectedDayData}
          onClose={() => setSelectedDayData(null)}
          onSaved={fetchSalaryOverview}
          showToast={showToast}
        />
      )}
    </div>
  );
}
