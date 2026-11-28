import {
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const COLORS = {
  petrol: "#2563EB",
  diesel: "#15803D",
  cash: "#F59E0B",
  upi: "#7C3AED",
  card: "#DB2777",
  sales: "#0F3D56",
  payment: "#0891B2",
  ledger: "#EF4444",
};

const roundMoney = (value) =>
  Number(Number(value || 0).toFixed(2));

const money = (value) =>
  roundMoney(value).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const ChartPanel = ({
  title,
  description,
  wide = false,
  children,
}) => (
  <section
    className={`content-panel report-chart-card${wide ? " report-chart-card-wide" : ""}`}
  >
    <div className="content-panel-header">
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
    </div>
    <div className="report-chart-body">
      {children}
    </div>
  </section>
);

const EmptyChart = ({ children }) => (
  <div className="report-chart-empty">
    {children}
  </div>
);

const PiePanel = ({
  title,
  description,
  data,
  emptyMessage,
}) => {
  const total = data.reduce(
    (sum, item) => sum + item.value,
    0
  );

  return (
    <ChartPanel title={title} description={description}>
      {total > 0 ? (
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="45%"
              outerRadius={88}
              label={({ name, percent }) =>
                `${name} ${(percent * 100).toFixed(0)}%`
              }
              labelLine={false}
            >
              {data.map((item) => (
                <Cell key={item.name} fill={item.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, name) => [
                `₹ ${money(value)}`,
                name,
              ]}
            />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      ) : (
        <EmptyChart>{emptyMessage}</EmptyChart>
      )}
    </ChartPanel>
  );
};

const ReportCharts = ({
  summary = {},
  dailyTrends = [],
  includeSalesLedger = false,
  includeDailyTrends = false,
}) => {
  const petrolSales = roundMoney(summary.petrolSales);
  const dieselSales = roundMoney(summary.dieselSales);
  const cash = roundMoney(summary.cash);
  const upi = roundMoney(summary.upi);
  const card = roundMoney(summary.card);
  const totalSales = roundMoney(petrolSales + dieselSales);
  const totalPayment = roundMoney(cash + upi + card);
  const ledger = roundMoney(totalSales - totalPayment);
  const fuelData = [
    {
      name: "Petrol (MS)",
      value: petrolSales,
      color: COLORS.petrol,
    },
    {
      name: "Diesel (HS)",
      value: dieselSales,
      color: COLORS.diesel,
    },
  ];
  const paymentData = [
    { name: "Cash", value: cash, color: COLORS.cash },
    { name: "UPI", value: upi, color: COLORS.upi },
    { name: "Card", value: card, color: COLORS.card },
  ];
  const salesLedgerData = [
    { name: "Total Sales", value: totalSales, color: COLORS.sales },
    { name: "Total Payment", value: totalPayment, color: COLORS.payment },
    {
      name: "Outstanding Ledger",
      value: Math.max(0, ledger),
      color: COLORS.ledger,
    },
  ];
  const hasPaymentOverage = ledger < 0;

  return (
    <div className="report-chart-grid">
      <PiePanel
        title="Fuel Sales Distribution"
        description="Nozzle-reading sales by fuel type"
        data={fuelData}
        emptyMessage="No nozzle sales for this date range."
      />

      <PiePanel
        title="Payment Distribution"
        description="Payment Management collections"
        data={paymentData}
        emptyMessage="No payment records for this date range."
      />

      {includeSalesLedger && (
        <ChartPanel
          title="Sales vs Payment"
          description="Sales, collections, and outstanding ledger"
        >
          {totalSales > 0 && !hasPaymentOverage ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={salesLedgerData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  outerRadius={88}
                  label={({ name, percent }) =>
                    `${name} ${(percent * 100).toFixed(0)}%`
                  }
                  labelLine={false}
                >
                  {salesLedgerData.map((item) => (
                    <Cell key={item.name} fill={item.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value, name) => [
                    `₹ ${money(value)}`,
                    name,
                  ]}
                />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChart>
              {hasPaymentOverage
                ? "Payment total exceeds nozzle sales; pie distribution is unavailable."
                : "No sales or payment data for this date."}
            </EmptyChart>
          )}
        </ChartPanel>
      )}

      {includeDailyTrends && (
        <ChartPanel
          title="Daily Sales and Payment Trends"
          description="Nozzle sales and Payment Management totals by business date"
          wide
        >
          {dailyTrends.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={dailyTrends}
                margin={{ top: 12, right: 20, left: 8, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tickFormatter={(value) => String(value).slice(5)}
                  minTickGap={12}
                />
                <YAxis
                  tickFormatter={(value) => `₹${money(value)}`}
                  width={88}
                />
                <Tooltip
                  labelFormatter={(value) => `Date: ${value}`}
                  formatter={(value, name) => [
                    `₹ ${money(value)}`,
                    name,
                  ]}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="petrolSales"
                  name="Petrol (MS)"
                  stroke={COLORS.petrol}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="dieselSales"
                  name="Diesel (HS)"
                  stroke={COLORS.diesel}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="totalSales"
                  name="Total Sales"
                  stroke={COLORS.sales}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="totalPayment"
                  name="Total Payment"
                  stroke={COLORS.payment}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="ledger"
                  name="Outstanding Ledger"
                  stroke={COLORS.ledger}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChart>
              No dates are available for this report range.
            </EmptyChart>
          )}
        </ChartPanel>
      )}
    </div>
  );
};

export default ReportCharts;
