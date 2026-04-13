import { useEffect, useState } from 'react';
import Head from 'next/head';
import { supabase } from '../lib/supabase';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line, CartesianGrid, Legend,
  AreaChart, Area
} from 'recharts';

const COLORS = ['#0c93e7', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6'];

function formatMoney(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(0) + 'K';
  return n.toString();
}

// KPI Card
function KpiCard({ icon, label, value, sub, color = '#0c93e7' }) {
  return (
    <div className="card card-glow relative overflow-hidden group hover:border-slate-600 transition-all duration-300">
      <div className="absolute top-0 right-0 w-24 h-24 rounded-full opacity-5 -translate-y-8 translate-x-8"
        style={{ background: color }} />
      <div className="flex items-start justify-between">
        <div>
          <p className="stat-label">{label}</p>
          <p className="stat-value mt-2" style={{ color }}>{value}</p>
          {sub && <p className="text-xs text-slate-500 mt-2">{sub}</p>}
        </div>
        <span className="text-2xl opacity-60">{icon}</span>
      </div>
    </div>
  );
}

// Custom Tooltip
function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 shadow-xl">
      <p className="text-sm text-slate-400 mb-1">{label}</p>
      {payload.map((p, i) => (
        <p key={i} className="text-sm font-semibold" style={{ color: p.color }}>
          {p.name}: {typeof p.value === 'number' ? p.value.toLocaleString() : p.value}
        </p>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    async function fetchOrders() {
      try {
        const { data, error: err } = await supabase
          .from('orders')
          .select('*')
          .order('created_at', { ascending: true });

        if (err) throw err;
        setOrders(data || []);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }
    fetchOrders();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-slate-400">Загрузка данных...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="card max-w-md text-center">
          <p className="text-rose-400 text-lg mb-2">Ошибка загрузки</p>
          <p className="text-slate-400 text-sm">{error}</p>
        </div>
      </div>
    );
  }

  // --- Расчёт метрик ---
  const totalOrders = orders.length;
  const totalRevenue = orders.reduce((s, o) => s + Number(o.total_sum || 0), 0);
  const avgCheck = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
  const bigOrders = orders.filter(o => Number(o.total_sum) > 50000).length;

  // По городам
  const cityMap = {};
  orders.forEach(o => {
    const city = o.city || 'Неизвестно';
    if (!cityMap[city]) cityMap[city] = { name: city, orders: 0, revenue: 0 };
    cityMap[city].orders++;
    cityMap[city].revenue += Number(o.total_sum || 0);
  });
  const cityData = Object.values(cityMap).sort((a, b) => b.revenue - a.revenue);

  // По UTM
  const utmMap = {};
  orders.forEach(o => {
    const src = o.utm_source || 'direct';
    if (!utmMap[src]) utmMap[src] = { name: src, count: 0, revenue: 0 };
    utmMap[src].count++;
    utmMap[src].revenue += Number(o.total_sum || 0);
  });
  const utmData = Object.values(utmMap).sort((a, b) => b.count - a.count);

  // По дням (или если все в один день — по индексу)
  const dayMap = {};
  orders.forEach(o => {
    const date = o.created_at ? new Date(o.created_at).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) : 'N/A';
    if (!dayMap[date]) dayMap[date] = { date, orders: 0, revenue: 0 };
    dayMap[date].orders++;
    dayMap[date].revenue += Number(o.total_sum || 0);
  });
  const dailyData = Object.values(dayMap);

  // Распределение сумм заказов
  const ranges = [
    { name: '< 20K', min: 0, max: 20000 },
    { name: '20-40K', min: 20000, max: 40000 },
    { name: '40-60K', min: 40000, max: 60000 },
    { name: '60-80K', min: 60000, max: 80000 },
    { name: '> 80K', min: 80000, max: Infinity },
  ];
  const rangeData = ranges.map(r => ({
    name: r.name,
    count: orders.filter(o => Number(o.total_sum) >= r.min && Number(o.total_sum) < r.max).length
  }));

  // Топ товаров
  const productMap = {};
  orders.forEach(o => {
    try {
      const items = typeof o.items === 'string' ? JSON.parse(o.items) : (o.items || []);
      items.forEach(item => {
        const name = item.name || 'Неизвестно';
        if (!productMap[name]) productMap[name] = { name, quantity: 0, revenue: 0 };
        productMap[name].quantity += item.quantity || 1;
        productMap[name].revenue += (item.price || 0) * (item.quantity || 1);
      });
    } catch {}
  });
  const topProducts = Object.values(productMap).sort((a, b) => b.revenue - a.revenue).slice(0, 5);

  return (
    <>
      <Head>
        <title>Orders Dashboard — Mini CRM</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div className="min-h-screen bg-[#0a0e1a]">
        {/* Header */}
        <header className="border-b border-slate-800 bg-[#0a0e1a]/80 backdrop-blur-xl sticky top-0 z-50">
          <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center font-bold text-sm">
                OD
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight">Orders Dashboard</h1>
                <p className="text-xs text-slate-500">RetailCRM → Supabase → Vercel</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1.5 text-xs text-green-400 bg-green-400/10 px-3 py-1.5 rounded-full">
                <span className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse" />
                Live
              </span>
              <span className="text-xs text-slate-500">
                {totalOrders} заказов
              </span>
            </div>
          </div>
        </header>

        <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
          {/* KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard icon="📦" label="Всего заказов" value={totalOrders} color="#0c93e7" />
            <KpiCard icon="💰" label="Общая выручка" value={`${formatMoney(totalRevenue)} ₸`} color="#10b981" />
            <KpiCard icon="🧾" label="Средний чек" value={`${avgCheck.toLocaleString()} ₸`} color="#f59e0b" />
            <KpiCard icon="🔥" label="Крупные заказы" value={bigOrders} sub="> 50,000 ₸" color="#f43f5e" />
          </div>

          {/* Charts Row 1 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Revenue by City */}
            <div className="card card-glow">
              <h3 className="text-sm font-semibold text-slate-300 mb-4">Выручка по городам</h3>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={cityData} barSize={36}>
                  <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false}
                    tickFormatter={v => formatMoney(v)} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="revenue" name="Выручка, ₸" fill="#0c93e7" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* UTM Sources */}
            <div className="card card-glow">
              <h3 className="text-sm font-semibold text-slate-300 mb-4">Источники трафика (UTM)</h3>
              <div className="flex items-center gap-6">
                <ResponsiveContainer width="50%" height={240}>
                  <PieChart>
                    <Pie data={utmData} dataKey="count" nameKey="name" cx="50%" cy="50%"
                      innerRadius={50} outerRadius={90} strokeWidth={2} stroke="#0a0e1a">
                      {utmData.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex-1 space-y-3">
                  {utmData.map((item, i) => (
                    <div key={item.name} className="flex items-center gap-3">
                      <span className="w-3 h-3 rounded-full flex-shrink-0"
                        style={{ background: COLORS[i % COLORS.length] }} />
                      <span className="text-sm text-slate-300 flex-1">{item.name}</span>
                      <span className="text-sm font-mono text-slate-400">{item.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Charts Row 2 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Distribution */}
            <div className="card card-glow">
              <h3 className="text-sm font-semibold text-slate-300 mb-4">Распределение сумм заказов</h3>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={rangeData} barSize={40}>
                  <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" name="Заказов" fill="#8b5cf6" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Top Products */}
            <div className="card card-glow">
              <h3 className="text-sm font-semibold text-slate-300 mb-4">Топ-5 товаров по выручке</h3>
              <div className="space-y-4 mt-2">
                {topProducts.map((p, i) => {
                  const maxRev = topProducts[0]?.revenue || 1;
                  const pct = Math.round((p.revenue / maxRev) * 100);
                  return (
                    <div key={p.name}>
                      <div className="flex justify-between mb-1.5">
                        <span className="text-sm text-slate-300 truncate max-w-[240px]">{p.name}</span>
                        <span className="text-sm font-mono text-slate-400 flex-shrink-0 ml-3">
                          {p.revenue.toLocaleString()} ₸
                        </span>
                      </div>
                      <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-700"
                          style={{
                            width: `${pct}%`,
                            background: `linear-gradient(90deg, ${COLORS[i % COLORS.length]}, ${COLORS[(i + 1) % COLORS.length]})`
                          }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Orders Table */}
          <div className="card card-glow">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-300">Последние заказы</h3>
              <span className="text-xs text-slate-500">{orders.length} записей</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 uppercase tracking-wider border-b border-slate-800">
                    <th className="pb-3 pr-4">#</th>
                    <th className="pb-3 pr-4">Клиент</th>
                    <th className="pb-3 pr-4">Город</th>
                    <th className="pb-3 pr-4">Сумма</th>
                    <th className="pb-3 pr-4">UTM</th>
                    <th className="pb-3">Дата</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.slice(-20).reverse().map((o, i) => (
                    <tr key={o.id || i} className="border-b border-slate-800/50 hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 pr-4 font-mono text-slate-500 text-xs">{o.retailcrm_id || o.id}</td>
                      <td className="py-3 pr-4 font-medium">{o.first_name} {o.last_name}</td>
                      <td className="py-3 pr-4 text-slate-400">{o.city}</td>
                      <td className="py-3 pr-4">
                        <span className={Number(o.total_sum) > 50000 ? 'text-rose-400 font-semibold' : 'text-slate-300'}>
                          {Number(o.total_sum).toLocaleString()} ₸
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <span className="inline-block px-2 py-0.5 rounded-md text-xs bg-slate-800 text-slate-400">
                          {o.utm_source || '—'}
                        </span>
                      </td>
                      <td className="py-3 text-slate-500 text-xs">
                        {o.created_at ? new Date(o.created_at).toLocaleDateString('ru-RU') : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Footer */}
          <footer className="text-center py-6 text-xs text-slate-600">
            Built with RetailCRM + Supabase + Next.js + Vercel
          </footer>
        </main>
      </div>
    </>
  );
}
