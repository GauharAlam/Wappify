"use client";

import * as React from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
} from "recharts";
import { TrendingUp, ShoppingBag } from "lucide-react";

interface ChartsProps {
  lineData: { name: string; revenue: number }[];
  barData: { name: string; sales: number }[];
}

const INDIGO_BAR_PALETTE = [
  "#4F46E5",
  "#6366F1",
  "#818CF8",
  "#A5B4FC",
  "#C7D2FE",
];

export default function AnalyticsCharts({ lineData, barData }: ChartsProps) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <div className="h-[320px] w-full animate-pulse rounded-xl border bg-card" />;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-xl border bg-card p-6 shadow-xs">
        <h4 className="mb-6 flex items-center gap-2 font-display text-sm font-semibold text-foreground">
          <TrendingUp className="h-4 w-4 text-primary" />
          Revenue Trends (Last 30 Days)
        </h4>
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={lineData}>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="currentColor"
                strokeOpacity={0.1}
              />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: "currentColor", opacity: 0.6 }}
                dy={10}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: "currentColor", opacity: 0.6 }}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: "12px",
                  border: "1px solid hsl(var(--border))",
                  backgroundColor: "hsl(var(--card))",
                  color: "hsl(var(--foreground))",
                }}
              />
              <Line
                type="monotone"
                dataKey="revenue"
                stroke="#059669"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: "#059669", strokeWidth: 2, stroke: "#ffffff" }}
                activeDot={{ r: 5.5, fill: "#10B981", strokeWidth: 0 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-xl border bg-card p-6 shadow-xs">
        <h4 className="mb-6 flex items-center gap-2 font-display text-sm font-semibold text-foreground">
          <ShoppingBag className="h-4 w-4 text-ai" />
          Best Sellers (Units Sold)
        </h4>
        <div className="h-[300px] w-full">
          {barData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              No settled product sales yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} layout="vertical" margin={{ left: 32, right: 20 }}>
                <XAxis type="number" hide />
                <YAxis
                  dataKey="name"
                  type="category"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fontWeight: 500, fill: "currentColor", opacity: 0.8 }}
                  width={110}
                />
                <Tooltip
                  cursor={{ fill: "rgba(148, 163, 184, 0.08)" }}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid hsl(var(--border))",
                    backgroundColor: "hsl(var(--card))",
                    color: "hsl(var(--foreground))",
                  }}
                />
                <Bar dataKey="sales" radius={[0, 6, 6, 0]} barSize={22}>
                  {barData.map((_, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={INDIGO_BAR_PALETTE[index % INDIGO_BAR_PALETTE.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}
